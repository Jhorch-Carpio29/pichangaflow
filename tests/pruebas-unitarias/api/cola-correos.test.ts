import { describe, expect, it, vi } from "vitest";
import type { Correo } from "../../../apps/api/src/application/puertos/acceso";
import { CorreoEnCola, entregarCorreos, SEGUNDOS_REINTENTO, type MensajeCorreo } from "../../../apps/api/src/infrastructure/correo/cola-correos";

/** 017: los correos pasan por Cloudflare Queues (arquitectura §1, paso 6). */

const CORREO: Correo = { para: "ana@prueba.pe", asunto: "Hola", texto: "Bienvenida" };

function mensaje(body: Correo) {
  return { body, attempts: 1, ack: vi.fn<MensajeCorreo["ack"]>(), retry: vi.fn<MensajeCorreo["retry"]>() } satisfies MensajeCorreo;
}

describe("cola de correos", () => {
  it("el caso de uso solo deja el correo en la cola", async () => {
    const enviados: Correo[] = [];
    await new CorreoEnCola({ send: async (correo) => void enviados.push(correo) }).enviar(CORREO);
    expect(enviados).toEqual([CORREO]);
  });

  it("el consumidor envía y confirma; si Resend falla, reintenta en un minuto", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bien = mensaje(CORREO);
    const mal = mensaje({ ...CORREO, para: "falla@prueba.pe" });
    const entregados: string[] = [];
    await entregarCorreos([bien, mal], {
      enviar: async ({ para }) => {
        if (para.startsWith("falla")) throw new Error("Resend caído");
        entregados.push(para);
      },
    });

    expect(entregados).toEqual(["ana@prueba.pe"]);
    expect(bien.ack).toHaveBeenCalledOnce();
    expect(bien.retry).not.toHaveBeenCalled();
    expect(mal.ack).not.toHaveBeenCalled();
    expect(mal.retry).toHaveBeenCalledWith({ delaySeconds: SEGUNDOS_REINTENTO });
  });
});
