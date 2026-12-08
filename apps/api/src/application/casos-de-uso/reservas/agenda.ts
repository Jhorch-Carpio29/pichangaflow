import { ESTADOS_ACTIVOS, type Agenda } from "@pichangaflow/shared";
import { DESFASE_LIMA, sumarDias } from "../../../domain/complejo/turnos";
import type { Dependencias } from "../../dependencias";
import { nombresDeCanchas, vistaDeReserva, type ContextoReserva } from "./comun";
import { accionesDe } from "./mis-reservas";

type Deps = Pick<Dependencias, "reservasDe" | "canchasDe" | "politicasDe" | "leerJunto">;

/** En la agenda quedan las activas y las marcadas como inasistencia: así el día se ve completo. */
const EN_AGENDA: readonly string[] = [...ESTADOS_ACTIVOS, "no_se_presento"];

/**
 * Las reservas que empiezan ese día en Lima, en orden de hora, con su cliente y lo que el personal
 * puede hacer con cada una: cancelar, reprogramar o marcar la inasistencia (FR-011, FR-013).
 */
export async function agendaDelDia(fecha: string, contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<Agenda> {
  const desde = new Date(`${fecha}T00:00:00${DESFASE_LIMA}`);
  const hasta = new Date(`${sumarDias(fecha, 1)}T00:00:00${DESFASE_LIMA}`);

  const [reservas, nombres, politicas] = await deps.leerJunto(contexto.empresa, () =>
    Promise.all([deps.reservasDe(contexto.empresa).delRango(desde, hasta), nombresDeCanchas(contexto, deps), deps.politicasDe(contexto.empresa).obtener()]),
  );

  const delDia = reservas
    .filter((reserva) => EN_AGENDA.includes(reserva.estado) && reserva.inicio >= desde && reserva.inicio < hasta)
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  return {
    fecha,
    reservas: await Promise.all(
      delDia.map(async (reserva) => ({ ...(await vistaDeReserva(reserva, contexto, deps, nombres)), acciones: accionesDe(reserva, politicas, ahora, true) })),
    ),
  };
}
