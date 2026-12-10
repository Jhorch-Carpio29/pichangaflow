import type { Correo, EnviadorCorreos } from "../../application/puertos/acceso";

/** Lo que usamos de una cola de Cloudflare Queues como productor. */
export type ColaCorreos = { send(correo: Correo): Promise<void> };

/** Un mensaje que entrega la cola al consumidor. */
export type MensajeCorreo = { body: Correo; attempts: number; ack(): void; retry(opciones?: { delaySeconds?: number }): void };

/** Segundos entre reintentos si Resend falla. */
export const SEGUNDOS_REINTENTO = 60;

/**
 * Arquitectura §1 paso 6: lo lento va a una cola. El caso de uso deja el correo aquí y responde
 * al instante; el consumidor (`entregarCorreos`) lo envía con Resend en segundo plano.
 */
export class CorreoEnCola implements EnviadorCorreos {
  constructor(private readonly cola: ColaCorreos) {}

  async enviar(correo: Correo): Promise<void> {
    await this.cola.send(correo);
  }
}

/** Consumidor: envía cada correo y, si falla, lo devuelve a la cola para otro intento (hasta `max_retries`). */
export async function entregarCorreos(mensajes: readonly MensajeCorreo[], enviador: EnviadorCorreos): Promise<void> {
  for (const mensaje of mensajes) {
    try {
      await enviador.enviar(mensaje.body);
      mensaje.ack();
    } catch {
      console.error("Correo no enviado; se reintenta", { intento: mensaje.attempts });
      mensaje.retry({ delaySeconds: SEGUNDOS_REINTENTO });
    }
  }
}
