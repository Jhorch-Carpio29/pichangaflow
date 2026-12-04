import type { DatosMedioPago, TipoMedioPago } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

/**
 * Un medio de pago solo se activa si el cliente tiene con qué pagar: el QR, el número y el titular.
 * La tarjeta (Culqi) solo se activa en la demo: hoy no hay pasarela conectada.
 */
export function validarActivacion(tipo: TipoMedioPago, datos: DatosMedioPago, qrClave: string | null): void {
  if (!datos.activo) return;

  if (tipo === "culqi") {
    throw new ErrorDeNegocio("accion_no_permitida", "El pago con tarjeta estará disponible en la demo.");
  }

  if (!qrClave || !datos.numero || !datos.titular) {
    throw new ErrorDeNegocio("accion_no_permitida", "Para activarlo, sube el QR y completa el número y el titular.");
  }
}
