import { ESTADOS_ACTIVOS, type Agenda } from "@pichangaflow/shared";
import { DESFASE_LIMA, sumarDias } from "../../../domain/complejo/turnos";
import type { Dependencias } from "../../dependencias";
import type { ReservaGuardada } from "../../puertos/reservas";
import { nombresDeCanchas, vistaDeReserva, type ContextoReserva } from "./comun";
import { accionesDe } from "./mis-reservas";

type Deps = Pick<Dependencias, "reservasDe" | "canchasDe" | "politicasDe" | "leerJunto">;

/** En la agenda quedan las activas y las marcadas como inasistencia: así el día se ve completo. */
const EN_AGENDA: readonly string[] = [...ESTADOS_ACTIVOS, "no_se_presento"];

/** Sin mayúsculas ni tildes, para buscar "jose" y encontrar "José". */
const sinTildes = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Por DNI (los clientes de mostrador), celular o parte del nombre (RF-GAR-04). */
function coincide(reserva: ReservaGuardada, buscar: string): boolean {
  const texto = sinTildes(buscar.trim());
  if (!texto) return true;
  if (/^\d+$/.test(texto)) return Boolean(reserva.cliente.dni?.startsWith(texto) || reserva.cliente.celular?.includes(texto));
  return sinTildes(reserva.cliente.nombre).includes(texto);
}

/**
 * Las reservas que empiezan ese día en Lima, en orden de hora, con su cliente y lo que el personal
 * puede hacer con cada una: cancelar, reprogramar o marcar la inasistencia (FR-011, FR-013). Con
 * `buscar`, solo las de ese DNI o nombre. El garitero ve quién y a qué hora, sin montos ni acciones.
 */
export async function agendaDelDia(fecha: string, contexto: ContextoReserva, deps: Deps, ahora = new Date(), buscar = ""): Promise<Agenda> {
  const desde = new Date(`${fecha}T00:00:00${DESFASE_LIMA}`);
  const hasta = new Date(`${sumarDias(fecha, 1)}T00:00:00${DESFASE_LIMA}`);

  const [reservas, nombres, politicas] = await deps.leerJunto(contexto.empresa, () =>
    Promise.all([deps.reservasDe(contexto.empresa).delRango(desde, hasta), nombresDeCanchas(contexto, deps), deps.politicasDe(contexto.empresa).obtener()]),
  );

  const delDia = reservas
    .filter((reserva) => EN_AGENDA.includes(reserva.estado) && reserva.inicio >= desde && reserva.inicio < hasta && coincide(reserva, buscar))
    .sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const esPuerta = contexto.rol === "garitero";

  return {
    fecha,
    reservas: await Promise.all(
      delDia.map(async (reserva) => {
        const vista = await vistaDeReserva(reserva, contexto, deps, nombres);
        if (esPuerta) return { ...vista, monto: 0, diferenciaPorCobrar: 0, pago: null, cliente: { nombre: reserva.cliente.nombre, correo: null, celular: null }, acciones: null };
        return { ...vista, acciones: accionesDe(reserva, politicas, ahora, true) };
      }),
    ),
  };
}
