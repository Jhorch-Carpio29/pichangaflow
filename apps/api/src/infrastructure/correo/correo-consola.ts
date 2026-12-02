import type { Correo, EnviadorCorreos } from "../../application/puertos/acceso";

/**
 * Envío de prueba para desarrollo: muestra el correo en la terminal del back.
 * En el despliegue se reemplaza por un adaptador de Resend con el mismo puerto.
 */
export class CorreoConsola implements EnviadorCorreos {
  async enviar({ para, asunto, texto, enlace }: Correo): Promise<void> {
    console.log(["", "──── Correo de prueba ────", `Para: ${para}`, `Asunto: ${asunto}`, texto, enlace ? `Enlace: ${enlace}` : "", "──────────────────────────"].join("\n"));
  }
}
