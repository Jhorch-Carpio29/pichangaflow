import { aHora, aMinutos, type DiaSemana, type DiaTurnos, type EstadoCancha, type Horario, type Tarifa, type Turno } from "@pichangaflow/shared";
import { precioEn } from "./tarifas";

/** El Perú está en UTC−5 todo el año: no hay horario de verano. */
export const DESFASE_LIMA = "-05:00";

const MINUTOS_DIA = 24 * 60;

export type CanchaParaTurnos = {
  id: string;
  estado: EstadoCancha;
  precioFeriado: number | null;
  tarifas: readonly Tarifa[];
};

export type BloqueoParaTurnos = { canchaId: string | null; inicio: Date; fin: Date; motivo: string };

/** Una reserva que ocupa el horario: separada (vigente), por verificar o pagada. */
export type ReservaParaTurnos = { canchaId: string; inicio: Date; fin: Date; estado: "separada" | "por_verificar" | "pagada" | "evento" };

export type EntradaTurnos = {
  /** Día a calcular, "AAAA-MM-DD", en hora de Lima. */
  fecha: string;
  horario: Horario;
  canchas: readonly CanchaParaTurnos[];
  /** Feriados que abren, con su nombre: usan el precio de feriado. */
  feriados: ReadonlyMap<string, string>;
  /** Días cerrados (feriado cerrado o cierre propio), con su motivo. */
  cierres: ReadonlyMap<string, string>;
  bloqueos: readonly BloqueoParaTurnos[];
  /** Reservas activas del día. Sin ellas, todos los turnos con precio salen libres. */
  reservas?: readonly ReservaParaTurnos[];
};

/** Suma días a una fecha "AAAA-MM-DD" sin depender de la zona horaria del servidor. */
export function sumarDias(fecha: string, dias: number): string {
  const dia = new Date(`${fecha}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

/** La fecha de hoy en Lima, "AAAA-MM-DD", sin depender de la zona horaria del servidor. */
export function hoyEnLima(ahora: Date): string {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
export function diaDeLaSemana(fecha: string): DiaSemana {
  const dia = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  return (dia === 0 ? 7 : dia) as DiaSemana;
}

/** Fecha y hora de Lima en formato ISO con su desfase. */
function enLima(fecha: string, minutos: number): string {
  return `${sumarDias(fecha, Math.floor(minutos / MINUTOS_DIA))}T${aHora(minutos)}:00${DESFASE_LIMA}`;
}

/**
 * Calcula los turnos de un día con su precio y su estado (FR-010). Es una función pura:
 * no lee la base de datos, por eso se prueba a fondo y la reutilizan las reservas.
 *
 * Reglas:
 * - Un día cerrado (por horario, feriado cerrado o cierre propio) no tiene turnos.
 * - Si el cierre es igual o anterior a la apertura, el horario cruza la medianoche:
 *   el turno de las 00:00 es del día siguiente y usa su tarifa y su feriado.
 * - El último turno que no alcanza la duración completa no se ofrece.
 * - Estado por prioridad: en mantenimiento > bloqueado > evento > reservado > en proceso > sin precio > disponible.
 */
export function calcularTurnos({ fecha, horario, canchas, feriados, cierres, bloqueos, reservas = [] }: EntradaTurnos): DiaTurnos {
  const jornada = horario.dias.find((dia) => dia.dia === diaDeLaSemana(fecha));
  const cierre = cierres.get(fecha);
  const feriado = feriados.get(fecha) ?? null;

  if (cierre !== undefined) return { fecha, cerrado: true, motivo: cierre, feriado, turnos: [] };
  if (!jornada?.abre) return { fecha, cerrado: true, motivo: "No se atiende este día.", feriado, turnos: [] };

  const apertura = aMinutos(jornada.apertura);
  const cierreJornada = aMinutos(jornada.cierre) + (aMinutos(jornada.cierre) <= apertura ? MINUTOS_DIA : 0);
  const turnos: Turno[] = [];

  for (const cancha of canchas.filter((actual) => actual.estado !== "inactiva")) {
    for (let minuto = apertura; minuto + horario.duracionTurno <= cierreJornada; minuto += horario.duracionTurno) {
      const fechaDelTurno = sumarDias(fecha, Math.floor(minuto / MINUTOS_DIA));
      const minutoDelDia = minuto % MINUTOS_DIA;
      const esFeriado = feriados.has(fechaDelTurno);
      const inicio = enLima(fecha, minuto);
      const fin = enLima(fecha, minuto + horario.duracionTurno);

      const precio = esFeriado && cancha.precioFeriado !== null ? cancha.precioFeriado : precioEn(cancha.tarifas, diaDeLaSemana(fechaDelTurno), minutoDelDia);
      const bloqueo = bloqueos.find(
        (actual) => (actual.canchaId === null || actual.canchaId === cancha.id) && actual.inicio < new Date(fin) && actual.fin > new Date(inicio),
      );

      const reserva = reservas.find((actual) => actual.canchaId === cancha.id && actual.inicio < new Date(fin) && actual.fin > new Date(inicio));

      const estado =
        cancha.estado === "mantenimiento"
          ? "mantenimiento"
          : bloqueo
            ? "bloqueado"
            : reserva?.estado === "evento"
              ? "evento"
              : reserva?.estado === "pagada"
              ? "reservado"
              : reserva
                ? "en_proceso"
                : precio === null
                  ? "sin_precio"
                  : "disponible";

      turnos.push({ canchaId: cancha.id, inicio, fin, precio, estado, motivo: estado === "bloqueado" ? (bloqueo?.motivo ?? null) : null });
    }
  }

  return { fecha, cerrado: false, motivo: null, feriado, turnos };
}
