import { MAXIMO_DIAS_REPORTE, type Agrupacion } from "@pichangaflow/shared";
import { diaDeLaSemana, sumarDias } from "../complejo/turnos";
import { ErrorDeNegocio } from "../errores";

const MS_DIA = 86_400_000;

/** Días entre dos fechas "AAAA-MM-DD", contando ambas. */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / MS_DIA) + 1;
}

/** Un rango válido: el inicio no pasa del fin y no supera 366 días (FR-015). */
export function validarRango(desde: string, hasta: string): void {
  if (desde > hasta) throw new ErrorDeNegocio("datos_invalidos", "La fecha de inicio no puede ser posterior a la de fin.");
  if (diasEntre(desde, hasta) > MAXIMO_DIAS_REPORTE) throw new ErrorDeNegocio("datos_invalidos", `Elige un rango de ${MAXIMO_DIAS_REPORTE} días o menos.`);
}

/** Primer día del periodo que contiene la fecha: el mismo día, el lunes de su semana o el día 1 de su mes. */
export function inicioDePeriodo(fecha: string, agrupar: Agrupacion): string {
  if (agrupar === "dia") return fecha;
  if (agrupar === "mes") return `${fecha.slice(0, 8)}01`;
  return sumarDias(fecha, -(diaDeLaSemana(fecha) - 1));
}

/** Inicio de cada periodo del rango, en orden, incluidos los que no tendrán datos. */
export function periodosDelRango(desde: string, hasta: string, agrupar: Agrupacion): string[] {
  const periodos: string[] = [];
  for (let actual = inicioDePeriodo(desde, agrupar); actual <= hasta; ) {
    periodos.push(actual);
    actual = agrupar === "dia" ? sumarDias(actual, 1) : agrupar === "semana" ? sumarDias(actual, 7) : siguienteMes(actual);
  }
  return periodos;
}

function siguienteMes(fecha: string): string {
  const [anio, mes] = fecha.split("-").map(Number) as [number, number];
  return mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;
}

/** Fechas del rango, una por día. */
export function fechasDelRango(desde: string, hasta: string): string[] {
  return Array.from({ length: diasEntre(desde, hasta) }, (_, i) => sumarDias(desde, i));
}

/** Porcentaje entero de ocupación; sin horas abiertas es 0, nunca una división entre cero. */
export function porcentaje(reservadas: number, abiertas: number): number {
  if (abiertas <= 0) return 0;
  return Math.min(100, Math.round((reservadas / abiertas) * 100));
}

/** Cada acción de la auditoría dicha en palabras claras (FR-011). */
const TEXTOS: Record<string, string> = {
  "bloqueo.crear": "Bloqueó un horario",
  "bloqueo.quitar": "Quitó un bloqueo",
  "caja.abrir": "Abrió su turno de caja",
  "caja.cerrar": "Cerró su turno de caja",
  "cancha.crear": "Creó una cancha",
  "cancha.editar": "Editó una cancha",
  "cancha.estado": "Cambió el estado de una cancha",
  "cancha.foto.agregar": "Agregó una foto de cancha",
  "cancha.foto.quitar": "Quitó una foto de cancha",
  "cancha.plano": "Movió una cancha en el plano",
  "cancha.tarifa_dia": "Cambió la tarifa por día de una cancha",
  "cierre.agregar": "Cerró un día",
  "cierre.quitar": "Reabrió un día",
  "cochera.configurar": "Configuró la cochera",
  "cochera.ingreso": "Registró el ingreso de un vehículo",
  "cochera.salida": "Registró la salida de un vehículo",
  "devolucion.hecha": "Hizo una devolución",
  "entrada.anular": "Anuló una entrada",
  "entrada.usar": "Validó una entrada en la puerta",
  "entradas.generar": "Generó entradas",
  "evento.ajustar_total": "Ajustó el total de un evento",
  "evento.aprobar": "Aprobó un evento",
  "evento.cancelar": "Canceló un evento",
  "evento.pagar": "Cobró un pago de evento",
  "evento.rechazar": "Rechazó un evento",
  "evento.registrar": "Registró un evento",
  "evento.solicitar": "Solicitó un evento",
  "horario.editar": "Cambió el horario de atención",
  "inventario.ajuste": "Ajustó el stock",
  "inventario.entrada": "Registró una entrada de stock",
  "inventario.inicial": "Registró el stock inicial",
  "marca.color": "Cambió el color de marca",
  "marca.logo": "Cambió el logo",
  "medio_pago.editar": "Editó un medio de pago",
  "medio_pago.qr": "Cambió el QR de un medio de pago",
  "pago.confirmar": "Confirmó un pago",
  "pago.rechazar": "Rechazó un pago",
  "perfil.editar": "Editó el perfil del complejo",
  "perfil.foto.agregar": "Agregó una foto del complejo",
  "perfil.foto.ordenar": "Ordenó las fotos del complejo",
  "perfil.foto.quitar": "Quitó una foto del complejo",
  "politica.tarifa_complejo_dia": "Cambió la tarifa por día del complejo",
  "politicas.editar": "Cambió las políticas",
  "producto.crear": "Creó un producto",
  "producto.editar": "Editó un producto",
  "producto.estado": "Activó o desactivó un producto",
  "producto.foto": "Cambió la foto de un producto",
  "reserva.cancelar": "Canceló una reserva",
  "reserva.diferencia": "Cobró una diferencia",
  "reserva.inasistencia": "Marcó una inasistencia",
  "reserva.mostrador": "Registró una reserva en mostrador",
  "reserva.reprogramar": "Reprogramó una reserva",
  "tarifas.copiar": "Copió tarifas a otras canchas",
  "tarifas.editar": "Cambió las tarifas",
  "venta.anular": "Anuló una venta",
  "venta.cobrar": "Cobró una venta",
};

export const ACCIONES_AUDITORIA = Object.keys(TEXTOS);

export function textoDeAccion(accion: string): string {
  return TEXTOS[accion] ?? accion;
}
