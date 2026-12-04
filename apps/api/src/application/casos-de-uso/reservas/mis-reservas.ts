import type { Cancelacion, Politicas, Reprogramacion, Reserva } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../../../domain/errores";
import { correspondeDevolucion, elegirTurnosSeguidos, validarAnticipacion, validarReprogramacion } from "../../../domain/reservas/reglas";
import type { Dependencias } from "../../dependencias";
import type { ReservaGuardada } from "../../puertos/reservas";
import { avisarCambio, exigirReservaVisible, NO_ENCONTRADA, nombresDeCanchas, soltarCandados, vistaDeReserva, type ContextoReserva } from "./comun";
import { turnosDeLaCancha } from "./separar";

type Deps = Pick<
  Dependencias,
  "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe" | "politicasDe" | "candado" | "cacheDisponibilidad" | "sala" | "leerJunto"
>;

const HORA = 60 * 60 * 1000;
const ACTIVAS = ["separada", "por_verificar", "pagada"];

/** Qué puede hacer el cliente hoy con su reserva, según la política (RF-RES-05, RF-RES-06, RF-PAG-07). */
function accionesDe(reserva: ReservaGuardada, politicas: Politicas, ahora: Date): NonNullable<Reserva["acciones"]> {
  const noEmpezo = reserva.inicio > ahora;
  const aTiempo = correspondeDevolucion(reserva.inicio, ahora, politicas.cancelacionHoras);
  const pagada = reserva.estado === "pagada";

  return {
    cancelar: noEmpezo && ACTIVAS.includes(reserva.estado),
    devolucion: pagada && aTiempo ? reserva.monto : null,
    reprogramar: pagada && aTiempo && !reserva.reprogramada,
    plazoHasta: new Date(reserva.inicio.getTime() - politicas.cancelacionHoras * HORA).toISOString(),
  };
}

/** El dueño, o nadie: a otro cliente se le dice que no existe. */
async function exigirDueno(id: string, contexto: ContextoReserva, deps: Deps) {
  const reserva = await exigirReservaVisible(id, contexto, deps);
  if (reserva.cliente.usuarioId !== contexto.usuario.id) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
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
 * El cliente cancela su reserva (RF-RES-05). Una pagada a tiempo deja una devolución pendiente
 * para el cajero (RF-PAG-07); fuera de plazo, o si aún no estaba pagada, se cancela sin devolución.
 */
export async function cancelarReserva(id: string, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Cancelacion> {
  const reserva = await exigirDueno(id, contexto, deps);
  const politicas = await deps.politicasDe(contexto.empresa).obtener();
  const acciones = accionesDe(reserva, politicas, ahora);

  if (!acciones.cancelar) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva ya no se puede cancelar.");

  const cancelada = await deps.reservasDe(contexto.empresa).cancelar(id, { usuarioId: contexto.usuario.id, motivo: "Cancelada por el cliente", devolucion: acciones.devolucion });
  if (!cancelada) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva cambió hace un momento. Recarga la página.");

  if (reserva.estado === "separada") await soltarCandados(reserva, contexto.empresa.id, deps);
  await avisarCambio(contexto.empresa.id, cancelada, deps, { pagos: reserva.estado === "por_verificar" });
  return { reserva: await vistaDeReserva(cancelada, contexto, deps), devolucion: acciones.devolucion };
}

/**
 * Mueve una reserva pagada a otros turnos libres con la misma cantidad de turnos, una sola vez y
 * dentro del plazo (RF-RES-06). No se vuelve a pagar: si el nuevo horario cuesta más, la
 * diferencia queda por cobrar en caja; si cuesta menos, no se devuelve.
 */
export async function reprogramarReserva(id: string, pedido: Reprogramacion, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Reserva> {
  const reserva = await exigirDueno(id, contexto, deps);
  const politicas = await deps.politicasDe(contexto.empresa).obtener();

  validarReprogramacion(reserva, ahora, politicas.cancelacionHoras);
  const inicioPedido = new Date(pedido.inicio);
  validarAnticipacion(inicioPedido, ahora, politicas);

  const turnos = await turnosDeLaCancha(pedido.canchaId, inicioPedido, contexto, deps);
  const elegidos = elegirTurnosSeguidos(turnos, pedido.inicio, reserva.turnos);

  const movida = await deps.reservasDe(contexto.empresa).reprogramar(id, {
    canchaId: pedido.canchaId,
    inicio: new Date(elegidos.inicio),
    fin: new Date(elegidos.fin),
    diferencia: Math.max(0, elegidos.monto - reserva.monto),
    usuarioId: contexto.usuario.id,
  });
  if (!movida) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva ya no se puede reprogramar.");

  // Se libera el horario anterior y se ocupa el nuevo: los dos días se actualizan en vivo.
  await avisarCambio(contexto.empresa.id, reserva, deps);
  await avisarCambio(contexto.empresa.id, movida, deps);
  return { ...(await vistaDeReserva(movida, contexto, deps)), acciones: accionesDe(movida, politicas, ahora) };
}
