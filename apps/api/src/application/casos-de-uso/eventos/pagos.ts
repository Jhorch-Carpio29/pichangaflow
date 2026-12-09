import type { CancelacionEvento, CobroEvento, Evento, EventoCancelado, PagoEvento, PagoEventoNuevo } from "@pichangaflow/shared";
import { calcularVuelto } from "../../../domain/caja/caja";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import { marcaDe } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import { montoADevolver, rangoDelEvento } from "../../../domain/eventos/eventos";
import type { Dependencias, DireccionDe } from "../../dependencias";
import type { EventoGuardado } from "../../puertos/eventos";
import { notificar } from "../avisos/avisos";
import { aEvento, aPagos, avisarDias, eventoEnTexto, NO_ENCONTRADO, type ContextoEvento } from "./solicitudes";

const COBRAN = ["admin_empresa", "cajero"];
/**
 * Cobra el adelanto o el saldo en el turno de caja de quien cobra (RF-EVE-07): nunca más que el saldo, y
 * con el adelanto completo el evento queda confirmado. Repetir el cobro con el mismo `id` no cobra dos veces.
 */
export async function cobrarEvento(
  id: string,
  datos: PagoEventoNuevo,
  contexto: ContextoEvento,
  deps: Pick<Dependencias, "eventosDe" | "usuarios" | "sala">,
): Promise<CobroEvento> {
  if (!COBRAN.includes(contexto.rol)) throw new ErrorDeNegocio("sin_permiso", "Solo caja o el administrador cobran eventos.");
  const vuelto = calcularVuelto(datos.monto, datos.medio, datos.recibido);
  const cobrado = await deps.eventosDe(contexto.empresa).pagar(id, {
    id: datos.id,
    monto: datos.monto,
    medio: datos.medio,
    recibido: datos.medio === "efectivo" ? (datos.recibido ?? datos.monto) : null,
    numeroOperacion: datos.medio === "efectivo" ? null : (datos.operacion ?? null),
    creadoPor: contexto.usuario.id,
  });
  if (!cobrado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);

  if (cobrado.nuevo) {
    await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos", eventoId: id });
    await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
  }
  const [pago] = await aPagos([cobrado.pago], deps);
  return { evento: aEvento(cobrado.evento), pago: pago as PagoEvento, vuelto: cobrado.nuevo ? vuelto : null };
}

/**
 * El admin cancela un evento aprobado o confirmado (RF-EVE-10): libera sus días y deja pendiente la
 * devolución de la política (todo si avisa a tiempo o si decide devolver todo; si no, lo pagado sobre el adelanto).
 */
export async function cancelarEvento(
  id: string,
  datos: CancelacionEvento,
  contexto: ContextoEvento,
  direccionDe: DireccionDe,
  deps: Pick<Dependencias, "eventosDe" | "politicasDe" | "sala" | "cacheDisponibilidad" | "correo" | "avisosDe">,
  ahora = new Date(),
): Promise<EventoCancelado> {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Solo el administrador cancela eventos.");
  const politicas = await deps.politicasDe(contexto.empresa).obtener();
  const cancelado = await deps.eventosDe(contexto.empresa).cancelar(id, {
    motivo: datos.motivo,
    usuarioId: contexto.usuario.id,
    devolucion: (evento) =>
      montoADevolver({
        pagado: evento.pagado,
        adelanto: evento.adelanto,
        inicio: rangoDelEvento(evento.primerDia, evento.ultimoDia).inicio,
        ahora,
        cancelacionHoras: politicas.cancelacionHoras,
        devolverTodo: datos.devolverTodo,
      }),
  });
  if (!cancelado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);

  await avisarCancelado(contexto, cancelado.evento, cancelado.devolucion, deps);
  await escribirAlCliente(contexto, direccionDe, cancelado.evento, `Hola, ${cancelado.evento.cliente.nombre}. Tu evento fue cancelado: ${datos.motivo}.`, cancelado.devolucion, deps);
  const { usuarioId } = cancelado.evento.cliente;
  if (usuarioId) await notificar(contexto.empresa, { usuarioId }, "evento.cancelado", { evento: eventoEnTexto(cancelado.evento), motivo: datos.motivo }, deps);
  return { evento: aEvento(cancelado.evento), devolucion: cancelado.devolucion };
}

async function avisarCancelado(contexto: Pick<ContextoEvento, "empresa">, evento: EventoGuardado, devolucion: number, deps: Pick<Dependencias, "sala" | "cacheDisponibilidad">) {
  await deps.sala.avisar(contexto.empresa.id, { tipo: "eventos", eventoId: evento.id });
  await avisarDias(contexto as ContextoEvento, evento, deps);
  if (devolucion > 0) await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
}

/** Un correo que no sale no deshace la cancelación: queda en el registro de errores. */
async function escribirAlCliente(contexto: ContextoEvento, direccionDe: DireccionDe, evento: EventoGuardado, texto: string, devolucion: number, deps: Pick<Dependencias, "correo">) {
  if (!evento.cliente.correo) return;
  const direccion = direccionDe(contexto.empresa.subdominio);
  try {
    await deps.correo.enviar({
      para: evento.cliente.correo,
      asunto: `Tu evento fue cancelado en ${contexto.empresa.nombre}`,
      texto: devolucion > 0 ? `${texto} El complejo te devolverá lo que corresponde y te contactará.` : texto,
      enlace: `${direccion}/cuenta/eventos`,
      textoBoton: "Ver mis eventos",
      marca: marcaDe(contexto.empresa, direccion),
    });
  } catch (error) {
    console.error("No se pudo enviar el correo de la cancelación del evento", error);
  }
}

/** Los eventos del cliente, los más próximos primero (RF-EVE-11). Nunca los de otro. */
export async function misEventos(contexto: ContextoEvento, deps: Pick<Dependencias, "eventosDe">): Promise<Evento[]> {
  if (contexto.rol !== "cliente") throw new ErrorDeNegocio("sin_permiso", "Esta lista es de los clientes.");
  return (await deps.eventosDe(contexto.empresa).listar({ usuarioId: contexto.usuario.id })).map(aEvento);
}

/**
 * Tarea de cada minuto en todas las empresas activas: cancela los aprobados cuyo adelanto venció
 * (RF-EVE-08) y finaliza los confirmados que ya pasaron (FR-013). Una empresa con problemas no detiene a las demás.
 */
export async function vencerEventos(deps: Pick<Dependencias, "empresas" | "eventosDe" | "sala" | "cacheDisponibilidad">, ahora = new Date()): Promise<number> {
  const empresas = (await deps.empresas.listar()).filter((empresa) => empresa.estado === "activa");
  let total = 0;
  for (const empresa of empresas) {
    try {
      const repositorio = deps.eventosDe(empresa);
      const vencidos = await repositorio.vencer();
      for (const evento of vencidos) await avisarCancelado({ empresa }, evento, evento.pagado, deps);
      const finalizados = await repositorio.finalizar(hoyEnLima(ahora));
      for (const { id } of finalizados) await deps.sala.avisar(empresa.id, { tipo: "eventos", eventoId: id });
      total += vencidos.length + finalizados.length;
    } catch (error) {
      console.error(`No se pudieron vencer los eventos de ${empresa.subdominio}`, error);
    }
  }
  return total;
}
