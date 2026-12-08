/** Minutos entre el ingreso y la salida, redondeados hacia abajo. */
export function minutosDeEstadia(ingreso: Date, salida: Date): number {
  return Math.max(0, Math.floor((salida.getTime() - ingreso.getTime()) / 60_000));
}

/**
 * Cada hora iniciada se cobra completa; quien tiene una reserva pagada del día no paga sus horas gratis.
 * Ejemplo: 2 h 10 min a S/ 3 sin reserva = 3 horas = S/ 9.
 */
export function montoDeEstadia(datos: { minutos: number; tarifaHora: number; horasGratis: number; conReserva: boolean }): number {
  const horas = Math.max(1, Math.ceil(datos.minutos / 60));
  return Math.max(0, horas - (datos.conReserva ? datos.horasGratis : 0)) * datos.tarifaHora;
}
