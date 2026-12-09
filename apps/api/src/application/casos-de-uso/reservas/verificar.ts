import { formatearSoles, type PagosPorVerificar, type Reserva } from "@pichangaflow/shared";
import { marcaDe } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias, DireccionDe } from "../../dependencias";
import type { ReservaGuardada } from "../../puertos/reservas";
import { notificar } from "../avisos/avisos";
import { avisarCambio, datosDeAviso, exigirReservaVisible, horarioEnTexto, nombresDeCanchas, vistaDeReserva, type ContextoReserva } from "./comun";

type Deps = Pick<Dependencias, "reservasDe" | "canchasDe" | "politicasDe" | "cacheDisponibilidad" | "sala" | "correo" | "leerJunto" | "avisosDe">;

const YA_DECIDIDO = "Este pago ya fue revisado por otra persona. La lista se actualizó.";

/**
 * Los pagos que esperan al cajero, del más antiguo al más reciente (RF-CAJ-02). Los que llevan
 * más minutos que el aviso de la política salen resaltados (RF-PAG-04).
 */
export async function pagosPorVerificar(contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<PagosPorVerificar> {
  const [reservas, politicas, nombres] = await deps.leerJunto(contexto.empresa, () =>
    Promise.all([deps.reservasDe(contexto.empresa).porVerificar(), deps.politicasDe(contexto.empresa).obtener(), nombresDeCanchas(contexto, deps)]),
  );

  const pagos = await Promise.all(
    reservas.map(async (reserva) => {
      const subidoEn = reserva.pago?.creadoEn ?? reserva.creadaEn;
      const minutos = Math.max(0, Math.floor((ahora.getTime() - subidoEn.getTime()) / 60_000));
      return { reserva: await vistaDeReserva(reserva, contexto, deps, nombres), subidoEn: subidoEn.toISOString(), minutos, atrasado: minutos >= politicas.avisoPagoMin };
    }),
  );

  return { avisoMin: politicas.avisoPagoMin, pagos };
}

type Decision = { estado: "pagada" } | { estado: "cancelada"; motivo: string };

/**
 * Confirma o rechaza un pago (RF-CAJ-03). Solo decide quien llega primero: si otro cajero ya lo
 * hizo, se avisa sin cambiar nada. Luego se avisa en vivo y se escribe al cliente (RF-PAG-06).
 */
async function decidirPago(id: string, decision: Decision, contexto: ContextoReserva, direccionDe: DireccionDe, deps: Deps): Promise<Reserva> {
  await exigirReservaVisible(id, contexto, deps);

  const motivo = decision.estado === "cancelada" ? decision.motivo : null;
  const decidida = await deps.reservasDe(contexto.empresa).decidir(id, { estado: decision.estado, usuarioId: contexto.usuario.id, motivo });
  if (!decidida) throw new ErrorDeNegocio("accion_no_permitida", YA_DECIDIDO);

  await avisarCambio(contexto.empresa.id, decidida, deps, { pagos: true });
  await escribirAlCliente(decidida, contexto, direccionDe, deps);
  if (decidida.cliente.usuarioId) {
    const tipo = decidida.estado === "pagada" ? "pago.confirmado" : "pago.rechazado";
    await notificar(contexto.empresa, { usuarioId: decidida.cliente.usuarioId }, tipo, await datosDeAviso(decidida, contexto.empresa, deps), deps);
  }
  return vistaDeReserva(decidida, contexto, deps);
}

/** Un correo que no sale no deshace la decisión: queda en el registro de errores. */
async function escribirAlCliente(reserva: ReservaGuardada, contexto: ContextoReserva, direccionDe: DireccionDe, deps: Deps) {
  const direccion = direccionDe(contexto.empresa.subdominio);
  const cancha = (await deps.canchasDe(contexto.empresa).buscar(reserva.canchaId))?.nombre ?? "tu cancha";
  const detalle = `${cancha}, ${horarioEnTexto(reserva)}. Total: ${formatearSoles(reserva.monto)}.`;
  const pagada = reserva.estado === "pagada";
  if (!reserva.cliente.correo) return;

  try {
    await deps.correo.enviar({
      para: reserva.cliente.correo,
      asunto: pagada ? `Reserva confirmada en ${contexto.empresa.nombre}` : `No pudimos confirmar tu pago en ${contexto.empresa.nombre}`,
      texto: pagada
        ? `¡Listo, ${reserva.cliente.nombre}! Confirmamos tu pago. ${detalle} Te esperamos en la cancha.`
        : `Hola, ${reserva.cliente.nombre}. Revisamos tu pago y no pudimos confirmarlo: ${reserva.motivo}. ${detalle} El horario quedó libre; si quieres, vuelve a separarlo.`,
      enlace: `${direccion}/cuenta/reservas/${reserva.id}`,
      textoBoton: "Ver mi reserva",
      marca: marcaDe(contexto.empresa, direccion),
    });
  } catch (error) {
    console.error("No se pudo enviar el correo de la decisión del pago", error);
  }
}

export function confirmarPago(id: string, contexto: ContextoReserva, direccionDe: DireccionDe, deps: Deps): Promise<Reserva> {
  return decidirPago(id, { estado: "pagada" }, contexto, direccionDe, deps);
}

export function rechazarPago(id: string, motivo: string, contexto: ContextoReserva, direccionDe: DireccionDe, deps: Deps): Promise<Reserva> {
  return decidirPago(id, { estado: "cancelada", motivo }, contexto, direccionDe, deps);
}
