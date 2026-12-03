import { pedirPorRed } from "../red/pedir-por-red";
import type { VerificadorHumano } from "../../application/puertos/acceso";

const API_TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Comprueba con Cloudflare el token que entrega el widget de Turnstile. */
export class TurnstileCloudflare implements VerificadorHumano {
  constructor(
    private readonly secreto: string,
    private readonly pedir: typeof fetch = pedirPorRed,
  ) {}

  async esHumano(token: string | undefined, ip: string): Promise<boolean> {
    if (!token) return false;

    const datos = new FormData();
    datos.append("secret", this.secreto);
    datos.append("response", token);
    if (ip !== "local") datos.append("remoteip", ip);

    const respuesta = await this.pedir(API_TURNSTILE, { method: "POST", body: datos }).catch(() => null);
    const resultado = (await respuesta?.json().catch(() => null)) as { success?: boolean } | null;

    return resultado?.success === true;
  }
}

/** Solo para desarrollo local, donde no hay widget. La configuración impide usarlo en producción. */
export class VerificacionDesactivada implements VerificadorHumano {
  async esHumano(): Promise<boolean> {
    return true;
  }
}
