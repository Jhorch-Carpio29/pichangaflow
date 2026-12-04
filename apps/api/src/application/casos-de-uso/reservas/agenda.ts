import { ESTADOS_ACTIVOS, type Agenda } from "@pichangaflow/shared";
import { DESFASE_LIMA, sumarDias } from "../../../domain/complejo/turnos";
import type { Dependencias } from "../../dependencias";
import { nombresDeCanchas, vistaDeReserva, type ContextoReserva } from "./comun";

type Deps = Pick<Dependencias, "reservasDe" | "canchasDe" | "politicasDe" | "leerJunto">;

/** Las reservas activas que empiezan ese día en Lima, en orden de hora, con su cliente (para el personal). */
export async function agendaDelDia(fecha: string, contexto: ContextoReserva, deps: Deps): Promise<Agenda> {
  const desde = new Date(`${fecha}T00:00:00${DESFASE_LIMA}`);
  const hasta = new Date(`${sumarDias(fecha, 1)}T00:00:00${DESFASE_LIMA}`);

  const [reservas, nombres] = await deps.leerJunto(contexto.empresa, () =>
    Promise.all([deps.reservasDe(contexto.empresa).delRango(desde, hasta), nombresDeCanchas(contexto, deps)]),
  );

  const activas = reservas
    .filter((reserva) => (ESTADOS_ACTIVOS as readonly string[]).includes(reserva.estado) && reserva.inicio >= desde && reserva.inicio < hasta)
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  return { fecha, reservas: await Promise.all(activas.map((reserva) => vistaDeReserva(reserva, contexto, deps, nombres))) };
}
