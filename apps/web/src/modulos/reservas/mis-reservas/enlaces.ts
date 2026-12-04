import { formatearSoles, type ComplejoPublico, type Reserva } from "@pichangaflow/shared";
import { rangoEnLima } from "@/modulos/complejo/calendario/fechas";

/** "2030-01-08T00:00:00.000Z" → "20300108T000000Z", el formato de Google Calendar. */
const fechaCalendario = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Agregar la reserva a Google Calendar, con el lugar del complejo. */
export function enlaceCalendario(reserva: Reserva, complejo: ComplejoPublico): string {
  const parametros = new URLSearchParams({
    action: "TEMPLATE",
    text: `${reserva.canchaNombre} · ${complejo.nombre}`,
    dates: `${fechaCalendario(reserva.inicio)}/${fechaCalendario(reserva.fin)}`,
    details: `Reserva en ${complejo.nombre}. Total: ${formatearSoles(reserva.monto)}.`,
  });
  if (complejo.direccion) parametros.set("location", complejo.direccion);
  return `https://calendar.google.com/calendar/render?${parametros}`;
}

/** Un mensaje ya escrito al WhatsApp del complejo sobre esta reserva. */
export function enlaceWhatsApp(reserva: Reserva, complejo: ComplejoPublico): string | null {
  if (!complejo.whatsapp) return null;
  const texto = `Hola, tengo una reserva en ${complejo.nombre}: ${reserva.canchaNombre}, ${rangoEnLima(reserva.inicio, reserva.fin)}.`;
  return `https://wa.me/51${complejo.whatsapp}?text=${encodeURIComponent(texto)}`;
}
