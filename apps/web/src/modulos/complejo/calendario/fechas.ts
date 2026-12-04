/** Lima está en UTC−5 todo el año. */
export const DESFASE_LIMA = "-05:00";

/** Hoy en Lima, "AAAA-MM-DD", sin depender de la zona horaria del equipo. */
export function hoyEnLima(ahora = new Date()): string {
  return new Date(ahora.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function sumarDias(fecha: string, dias: number): string {
  const dia = new Date(`${fecha}T12:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

const formatoDia = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoDiaCorto = new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short", timeZone: "America/Lima" });
const formatoHora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/** "2026-12-08" → "martes, 8 de diciembre". */
export function nombreDelDia(fecha: string): string {
  return formatoDia.format(new Date(`${fecha}T12:00:00Z`));
}

/** Rango de un bloqueo en hora de Lima: "lun, 7 dic · 14:00 – 16:00". */
export function rangoEnLima(inicio: string, fin: string): string {
  const desde = new Date(inicio);
  const hasta = new Date(fin);
  const mismoDia = formatoDiaCorto.format(desde) === formatoDiaCorto.format(new Date(hasta.getTime() - 1));
  const finTexto = mismoDia ? formatoHora.format(hasta) : `${formatoDiaCorto.format(hasta)} ${formatoHora.format(hasta)}`;

  return `${formatoDiaCorto.format(desde)} · ${formatoHora.format(desde)} – ${finTexto === "00:00" ? "24:00" : finTexto}`;
}
