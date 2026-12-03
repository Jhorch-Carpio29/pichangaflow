import { pedirPorRed } from "../red/pedir-por-red";
import type { Correo, EnviadorCorreos } from "../../application/puertos/acceso";
import { ErrorDeNegocio } from "../../domain/errores";
import { htmlConMarca, textoPlano } from "./plantilla";

const API_RESEND = "https://api.resend.com/emails";

/** Envía los correos con Resend. La clave nunca se escribe en los registros. */
export class CorreoResend implements EnviadorCorreos {
  constructor(
    private readonly clave: string,
    private readonly remitente: string,
    private readonly pedir: typeof fetch = pedirPorRed,
  ) {}

  async enviar(correo: Correo): Promise<void> {
    const respuesta = await this.pedir(API_RESEND, {
      method: "POST",
      headers: { authorization: `Bearer ${this.clave}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: this.remitente,
        to: [correo.para],
        subject: correo.asunto,
        html: htmlConMarca(correo),
        text: textoPlano(correo),
      }),
    }).catch(() => null);

    if (!respuesta?.ok) {
      console.error("Resend rechazó el envío", respuesta?.status ?? "sin respuesta");
      throw new ErrorDeNegocio("correo_no_enviado", "No pudimos enviar el correo. Vuelve a intentarlo en unos minutos.");
    }
  }
}
