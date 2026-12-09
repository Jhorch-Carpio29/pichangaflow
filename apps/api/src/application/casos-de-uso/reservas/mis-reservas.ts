import { formatearSoles, type Cancelacion, type Politicas, type Reprogramacion, type Reserva } from "@pichangaflow/shared";
import { marcaDe, type Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import { correspondeDevolucion, elegirTurnosSeguidos, puedeMarcarInasistencia, rangoSeparable, validarAnticipacion, validarReprogramacion } from "../../../domain/reservas/reglas";
import type { Dependencias, DireccionDe } from "../../dependencias";
import { notificar } from "../avisos/avisos";
import type { ReservaGuardada } from "../../puertos/reservas";
import { avisarCambio, datosDeAviso, esPersonalDeCaja, exigirReservaVisible, NO_ENCONTRADA, nombresDeCanchas, soltarCandados, vistaDeReserva, type ContextoReserva } from "./comun";
import { turnosDeLaCancha } from "./separar";

type Deps = Pick<
  Dependencias,
  "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe" | "politicasDe" | "candado" | "cacheDisponibilidad" | "sala" | "leerJunto" | "avisosDe" | "correo"
>;

const HORA = 60 * 60 * 1000;
const ACTIVAS = ["separada", "por_verificar", "pagada"];

/**
 * Qué se puede hacer hoy con la reserva, según la política (RF-RES-05, RF-RES-06, RF-PAG-07).
 * El personal tiene las mismas reglas y, además, marca la inasistencia (FR-013).
 */
export function accionesDe(reserva: ReservaGuardada, politicas: Politicas, ahora: Date, personal = false): NonNullable<Reserva["acciones"]> {
  const noEmpezo = reserva.inicio > ahora;
  const aTiempo = correspondeDevolucion(reserva.inicio, ahora, politicas.cancelacionHoras);
  const pagada = reserva.estado === "pagada";

  return {
    cancelar: noEmpezo && ACTIVAS.includes(reserva.estado),
    devolucion: pagada && aTiempo ? reserva.monto : null,
    reprogramar: pagada && aTiempo && !reserva.reprogramada,
    plazoHasta: new Date(reserva.inicio.getTime() - politicas.cancelacionHoras * HORA).toISOString(),
    inasistencia: personal && puedeMarcarInasistencia(reserva, ahora),
  };
}

/**
 * El cliente solo cambia sus reservas: a otro cliente se le dice que no existe. El cajero y el admin,
 * cualquiera de su complejo (FR-011).
 */
async function exigirQuePuedaCambiarla(id: string, contexto: ContextoReserva, deps: Deps) {
  const reserva = await exigirReservaVisible(id, contexto, deps);
  if (!esPersonalDeCaja(contexto.rol) && reserva.cliente.usuarioId !== contexto.usuario.id) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  return reserva;
}

/** Las reservas del cliente en este complejo: primero las próximas (la más cercana arriba), luego las pasadas. */
export async function misReservas(contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Reserva[]> {
  const [reservas, politicas, nombres] = await deps.leerJunto(contexto.empresa, () =>
    Promise.all([deps.reservasDe(contexto.empresa).deUsuario(contexto.usuario.id), deps.politicasDe(contexto.empresa).obtener(), nombresDeCanchas(contexto, deps)]),
  );

  const proximas = reservas.filter((reserva) => reserva.fin > ahora).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const pasadas = reservas.filter((reserva) => reserva.fin <= ahora).sort((a, b) => b.inicio.getTime() - a.inicio.getTime());

  return Promise.all(
    [...proximas, ...pasadas].map(async (reserva) => ({ ...(await vistaDeReserva(reserva, contexto, deps, nombres)), acciones: accionesDe(reserva, politicas, ahora) })),
  );
}

/**
 * El cliente (RF-RES-05), o el cajero o el admin por él (FR-011), cancela la reserva. Una pagada a tiempo
 * deja una devolución pendiente para el cajero (RF-PAG-07); fuera de plazo, o si aún no estaba pagada,
 * se cancela sin devolución.
 */
export async function cancelarReserva(id: string, contexto: ContextoReserva, direccionDe: DireccionDe, deps: Deps, ahora = new Date()): Promise<Cancelacion> {
  const personal = esPersonalDeCaja(contexto.rol);
  const reserva = await exigirQuePuedaCambiarla(id, contexto, deps);
  const politicas = await deps.politicasDe(contexto.empresa).obtener();
  const acciones = accionesDe(reserva, politicas, ahora);

  if (!acciones.cancelar) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva ya no se puede cancelar.");

  const cancelada = await deps.reservasDe(contexto.empresa).cancelar(id, {
    usuarioId: contexto.usuario.id,
    motivo: personal ? "Cancelada por el complejo" : "Cancelada por el cliente",
    devolucion: acciones.devolucion,
  });
  if (!cancelada) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva cambió hace un momento. Recarga la página.");

  if (reserva.estado === "separada") await soltarCandados(reserva, contexto.empresa.id, deps);
  await avisarCambio(contexto.empresa.id, cancelada, deps, { pagos: reserva.estado === "por_verificar" });
  // La devolución pendiente aparece al instante en "Turno de caja".
  if (acciones.devolucion !== null) await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });

  // Caja se entera de que el cliente canceló; el cliente, de que lo hizo el complejo (RF-NOT-03).
  const datos = await datosDeAviso(cancelada, contexto.empresa, deps);
  if (!personal) await notificar(contexto.empresa, { rol: "caja" }, "reserva.cancelada_por_cliente", datos, deps);
  else if (cancelada.cliente.usuarioId) await notificar(contexto.empresa, { usuarioId: cancelada.cliente.usuarioId }, "reserva.cancelada", datos, deps);
  await escribirCancelacion(cancelada.cliente, contexto.empresa, datos, acciones.devolucion, direccionDe, deps);

  return { reserva: await vistaDeReserva(cancelada, contexto, deps), devolucion: acciones.devolucion };
}

/** Correo de cancelación (RF-NOT-04). Si no sale, la cancelación sigue: queda en el registro de errores. */
async function escribirCancelacion(
  cliente: ReservaGuardada["cliente"],
  empresa: Empresa,
  { cancha, cuando, reservaId, motivo }: Awaited<ReturnType<typeof datosDeAviso>>,
  devolucion: number | null,
  direccionDe: DireccionDe,
  deps: Pick<Dependencias, "correo">,
) {
  if (!cliente.correo) return;
  const direccion = direccionDe(empresa.subdominio);
  const devuelve = devolucion ? ` Te devolveremos ${formatearSoles(devolucion)}; el complejo te avisará cuando esté hecho.` : "";
  try {
    await deps.correo.enviar({
      para: cliente.correo,
      asunto: `Tu reserva en ${empresa.nombre} fue cancelada`,
      texto: `Hola, ${cliente.nombre}. Tu reserva de ${cancha}, ${cuando}, quedó cancelada (${motivo ?? "sin motivo"}).${devuelve}`,
      enlace: `${direccion}/cuenta/reservas/${reservaId}`,
      textoBoton: "Ver mi reserva",
      marca: marcaDe(empresa, direccion),
    });
  } catch (error) {
    console.error("No se pudo enviar el correo de cancelación", error);
  }
}

/**
 * Mueve una reserva pagada a otros turnos libres con la misma cantidad de turnos, una sola vez y
 * dentro del plazo (RF-RES-06). No se vuelve a pagar: si el nuevo horario cuesta más, la diferencia
 * queda por cobrar en caja; si cuesta menos, no se devuelve. Si reprograma el cajero o el admin (FR-011),
 * cobra la diferencia en ese momento en su turno de caja y, como en el mostrador, no aplica la anticipación mínima.
 */
export async function reprogramarReserva(id: string, pedido: Reprogramacion, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Reserva> {
  const personal = esPersonalDeCaja(contexto.rol);
  const reserva = await exigirQuePuedaCambiarla(id, contexto, deps);
  const politicas = await deps.politicasDe(contexto.empresa).obtener();

  validarReprogramacion(reserva, ahora, politicas.cancelacionHoras);
  const inicioPedido = new Date(pedido.inicio);
  if (!personal) validarAnticipacion(inicioPedido, ahora, politicas);
  else if (inicioPedido > rangoSeparable(ahora, politicas).hasta) {
    throw new ErrorDeNegocio("datos_invalidos", `Solo se puede reservar hasta ${politicas.anticipacionMaxDias} días antes.`);
  }

  const turnos = await turnosDeLaCancha(pedido.canchaId, inicioPedido, contexto, deps);
  const elegidos = elegirTurnosSeguidos(turnos, pedido.inicio, reserva.turnos);
  if (new Date(elegidos.inicio) <= ahora) throw new ErrorDeNegocio("datos_invalidos", "Ese turno ya empezó. Elige otro horario.");

  const diferencia = Math.max(0, elegidos.monto - reserva.monto);
  const cobra = personal && diferencia > 0;
  if (cobra && !pedido.medio) throw new ErrorDeNegocio("datos_invalidos", "Elige con qué medio cobras la diferencia.");

  const movida = await deps.reservasDe(contexto.empresa).reprogramar(id, {
    canchaId: pedido.canchaId,
    inicio: new Date(elegidos.inicio),
    fin: new Date(elegidos.fin),
    diferencia,
    usuarioId: contexto.usuario.id,
    cobro:
      cobra && pedido.medio
        ? { usuarioId: contexto.usuario.id, medio: pedido.medio, numeroOperacion: pedido.medio === "efectivo" ? null : (pedido.operacion ?? null) }
        : undefined,
  });
  if (!movida) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva ya no se puede reprogramar.");

  // Se libera el horario anterior y se ocupa el nuevo: los dos días se actualizan en vivo.
  await avisarCambio(contexto.empresa.id, reserva, deps);
  await avisarCambio(contexto.empresa.id, movida, deps);
  if (cobra) await deps.sala.avisar(contexto.empresa.id, { tipo: "caja" });
  if (personal && movida.cliente.usuarioId) {
    await notificar(contexto.empresa, { usuarioId: movida.cliente.usuarioId }, "reserva.reprogramada", await datosDeAviso(movida, contexto.empresa, deps), deps);
  }
  return { ...(await vistaDeReserva(movida, contexto, deps)), acciones: accionesDe(movida, politicas, ahora, personal) };
}
