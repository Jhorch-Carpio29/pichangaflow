import type { RolAviso, TipoAviso } from "@pichangaflow/shared";

export { leToca, rolesQueVe } from "@pichangaflow/shared";

const MINUTO = 60 * 1000;

/** Destino de un aviso: una persona o un rol de la empresa. */
export type DestinoAviso = { usuarioId: string } | { rol: RolAviso };

/** El mensaje en vivo solo dice a quién va, nunca el texto (sin datos personales). */
export function paraDe(destino: DestinoAviso): string {
  return "rol" in destino ? destino.rol : destino.usuarioId;
}

/** Datos para armar el texto de cada aviso. */
export type DatosAviso = {
  cancha?: string;
  cuando?: string;
  cliente?: string;
  motivo?: string | null;
  evento?: string;
  producto?: string;
  stock?: number;
  hora?: string;
  reservaId?: string;
  fecha?: string;
};

const RESERVA = (datos: DatosAviso) => (datos.reservaId ? `/cuenta/reservas/${datos.reservaId}` : "/cuenta/reservas");
const conMotivo = (texto: string, motivo?: string | null) => (motivo ? `${texto}: ${motivo}` : texto);

/** Texto y enlace de cada tipo (data-model.md). */
export function contenidoDe(tipo: TipoAviso, datos: DatosAviso): { texto: string; enlace: string } {
  switch (tipo) {
    case "pago.por_verificar":
      return { texto: `Nuevo pago por verificar: ${datos.cancha}, ${datos.cuando}`, enlace: "/panel/pagos" };
    case "reserva.cancelada_por_cliente":
      return { texto: `${datos.cliente} canceló su reserva de ${datos.cancha}, ${datos.cuando}`, enlace: datos.fecha ? `/panel/agenda?fecha=${datos.fecha}` : "/panel/agenda" };
    case "evento.solicitado":
      return { texto: `Nueva solicitud de evento: ${datos.evento}`, enlace: "/panel/eventos/solicitudes" };
    case "stock.bajo":
      return { texto: `${datos.producto} llegó a su stock mínimo (quedan ${datos.stock})`, enlace: "/panel/inventario" };
    case "pago.confirmado":
      return { texto: `Confirmamos tu pago: ${datos.cancha}, ${datos.cuando}`, enlace: RESERVA(datos) };
    case "pago.rechazado":
      return { texto: conMotivo(`No pudimos confirmar tu pago de ${datos.cancha}`, datos.motivo), enlace: RESERVA(datos) };
    case "reserva.cancelada":
      return { texto: conMotivo(`El complejo canceló tu reserva de ${datos.cancha}, ${datos.cuando}`, datos.motivo), enlace: RESERVA(datos) };
    case "reserva.reprogramada":
      return { texto: `Tu reserva pasó a ${datos.cancha}, ${datos.cuando}`, enlace: RESERVA(datos) };
    case "evento.aprobado":
      return { texto: `Aprobamos tu evento ${datos.evento}`, enlace: "/cuenta/eventos" };
    case "evento.rechazado":
      return { texto: conMotivo(`No pudimos aprobar tu evento ${datos.evento}`, datos.motivo), enlace: "/cuenta/eventos" };
    case "evento.cancelado":
      return { texto: conMotivo(`Tu evento ${datos.evento} fue cancelado`, datos.motivo), enlace: "/cuenta/eventos" };
    case "reserva.recordatorio":
      return { texto: `Tu turno en ${datos.cancha} empieza a las ${datos.hora}`, enlace: RESERVA(datos) };
  }
}

/** El stock avisa solo al cruzar el mínimo hacia abajo, no en cada venta debajo de él. */
export function cruzaElMinimo(antes: number, despues: number, minimo: number): boolean {
  return antes > minimo && despues <= minimo;
}

/** Ventana del recordatorio (RF-NOT-07): turnos que empiezan entre 15 min y 2 h desde ahora. */
export const VENTANA_RECORDATORIO = { desdeMs: 15 * MINUTO, hastaMs: 120 * MINUTO };

export function tocaRecordar(inicio: Date, ahora: Date): boolean {
  const falta = inicio.getTime() - ahora.getTime();
  return falta >= VENTANA_RECORDATORIO.desdeMs && falta <= VENTANA_RECORDATORIO.hastaMs;
}

/** Los avisos se guardan 90 días (FR-014). */
export const DIAS_DE_AVISOS = 90;
