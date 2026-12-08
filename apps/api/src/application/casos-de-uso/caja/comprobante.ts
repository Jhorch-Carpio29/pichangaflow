import { formatearSoles, LEYENDA_COMPROBANTE, MEDIOS_CAJA, TIPOS_EVENTO, type Comprobante, type NuevoComprobante } from "@pichangaflow/shared";
import { marcaDe } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias, DireccionDe } from "../../dependencias";
import type { ComprobanteGuardado } from "../../puertos/caja";
import { horarioEnTexto, type ContextoReserva } from "../reservas/comun";

type Deps = Pick<Dependencias, "mostradorDe" | "reservasDe" | "canchasDe" | "complejoDe" | "usuarios" | "tiendaDe" | "eventosDe">;

const NO_ENCONTRADO = "No encontramos ese comprobante.";

/** El número como se imprime: `000123`. */
export const numeroImpreso = (numero: number) => String(numero).padStart(6, "0");

/**
 * Emite el comprobante interno de un cobro (FR-009): copia fija del detalle, del cliente y del total.
 * Si ese cobro ya tiene uno, devuelve el mismo: uno por cobro.
 */
export async function emitirComprobante(pedido: NuevoComprobante, contexto: ContextoReserva, deps: Deps): Promise<Comprobante> {
  const { empresa, usuario } = contexto;
  const documento = pedido.documento ? { tipo: pedido.documento.tipo, numero: pedido.documento.numero } : null;

  if (pedido.ventaId) {
    const venta = await deps.tiendaDe(empresa).venta(pedido.ventaId);
    if (!venta || venta.estado !== "cobrada") throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa venta cobrada.");
    const guardado = await deps.mostradorDe(empresa).emitirComprobante({
      ventaId: venta.id,
      reservaId: null,
      pagoEventoId: null,
      documento,
      clienteNombre: pedido.documento?.nombre ?? null,
      detalle: venta.lineas.map(({ nombre, cantidad, precio }) => ({ descripcion: nombre, cantidad, precio })),
      total: venta.total,
      medio: venta.medio,
      emitidoPor: usuario.id,
    });
    return armar(guardado, contexto, deps);
  }

  if (pedido.pagoEventoId) {
    const repositorio = deps.eventosDe(empresa);
    const pago = await repositorio.pago(pedido.pagoEventoId);
    const evento = pago ? await repositorio.buscar(pago.eventoId) : null;
    if (!pago || !evento) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos ese pago del evento.");
    const dias = evento.primerDia === evento.ultimoDia ? evento.primerDia : `${evento.primerDia} al ${evento.ultimoDia}`;
    const guardado = await deps.mostradorDe(empresa).emitirComprobante({
      ventaId: null,
      reservaId: null,
      pagoEventoId: pago.id,
      documento,
      clienteNombre: pedido.documento?.nombre ?? evento.cliente.nombre,
      detalle: [{ descripcion: `Pago del evento (${TIPOS_EVENTO[evento.tipo]}), ${dias}`, cantidad: 1, precio: pago.monto }],
      total: pago.monto,
      medio: pago.medio,
      emitidoPor: usuario.id,
    });
    return armar(guardado, contexto, deps);
  }

  const reserva = await deps.reservasDe(empresa).buscar(pedido.reservaId as string);
  const medio = reserva?.pago?.estado === "confirmado" ? reserva.pago.medio : null;
  if (!reserva || reserva.estado !== "pagada" || !medio || medio === "culqi") {
    throw new ErrorDeNegocio("recurso_no_encontrado", "Esa reserva no tiene un cobro confirmado para el comprobante.");
  }

  const cancha = (await deps.canchasDe(empresa).buscar(reserva.canchaId))?.nombre ?? "Cancha";
  const turnos = reserva.turnos === 1 ? "1 turno" : `${reserva.turnos} turnos`;
  const guardado = await deps.mostradorDe(empresa).emitirComprobante({
    ventaId: null,
    reservaId: reserva.id,
    pagoEventoId: null,
    documento,
    clienteNombre: pedido.documento?.nombre ?? reserva.cliente.nombre,
    detalle: [{ descripcion: `Alquiler de ${cancha} (${turnos}), ${horarioEnTexto(reserva)}`, cantidad: 1, precio: reserva.monto }],
    total: reserva.monto,
    medio,
    emitidoPor: usuario.id,
  });

  return armar(guardado, contexto, deps);
}

/** El comprobante con los datos del complejo, para imprimir o compartir. */
export async function verComprobante(numero: number, contexto: ContextoReserva, deps: Deps): Promise<Comprobante> {
  const guardado = await deps.mostradorDe(contexto.empresa).comprobante(numero);
  if (!guardado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  return armar(guardado, contexto, deps);
}

async function armar(guardado: ComprobanteGuardado, { empresa }: ContextoReserva, deps: Deps): Promise<Comprobante> {
  const [perfil, emisor, reserva] = await Promise.all([
    deps.complejoDe(empresa).obtenerPerfil(),
    deps.usuarios.buscarPorId(guardado.emitidoPor),
    guardado.reservaId ? deps.reservasDe(empresa).buscar(guardado.reservaId) : Promise.resolve(null),
  ]);

  return {
    numero: guardado.numero,
    documento: guardado.documento,
    clienteNombre: guardado.clienteNombre,
    detalle: guardado.detalle,
    total: guardado.total,
    medio: guardado.medio,
    emitidoPor: emisor?.nombre ?? "Personal del complejo",
    emitidoEn: guardado.emitidoEn.toISOString(),
    complejo: { nombre: perfil.nombre || empresa.nombre, direccion: perfil.direccion, telefono: perfil.telefono },
    clienteCelular: reserva?.cliente.celular ?? null,
  };
}

/** Envía el comprobante por correo con la marca del complejo. */
export async function enviarComprobante(numero: number, correo: string, contexto: ContextoReserva, direccionDe: DireccionDe, deps: Deps & Pick<Dependencias, "correo">) {
  const comprobante = await verComprobante(numero, contexto, deps);
  const direccion = direccionDe(contexto.empresa.subdominio);
  const lineas = comprobante.detalle.map(({ descripcion, cantidad, precio }) => `${cantidad} × ${descripcion}: ${formatearSoles(cantidad * precio)}`).join(". ");

  await deps.correo.enviar({
    para: correo,
    asunto: `Tu comprobante N.° ${numeroImpreso(comprobante.numero)} de ${comprobante.complejo.nombre}`,
    texto: `Gracias por tu compra. ${lineas}. Total: ${formatearSoles(comprobante.total)}, pagado con ${MEDIOS_CAJA[comprobante.medio]}. ${LEYENDA_COMPROBANTE}.`,
    marca: marcaDe(contexto.empresa, direccion),
  });
}
