import type { AvisoEnVivo } from "@pichangaflow/shared";
import type { SalaEnVivo } from "../../application/puertos/reservas";

/** Lo que usamos de un WebSocket de Cloudflare. */
type Conexion = { send(datos: string): void; close(codigo?: number, razon?: string): void };

/** Lo que usamos del estado de un Durable Object (API de WebSocket con hibernación). */
type EstadoSala = { acceptWebSocket(conexion: Conexion): void; getWebSockets(): Conexion[] };

declare const WebSocketPair: new () => { 0: Conexion; 1: Conexion };

/**
 * Sala en vivo de una empresa (una por empresa, `idFromName(empresaId)`). Guarda las conexiones
 * de los navegadores y reenvía cada aviso a todas. Con hibernación, no cuesta mientras nadie habla.
 */
export class SalaEmpresa {
  constructor(private readonly estado: EstadoSala) {}

  async fetch(peticion: Request): Promise<Response> {
    if (new URL(peticion.url).pathname === "/avisar") {
      const aviso = await peticion.text();
      for (const conexion of this.estado.getWebSockets()) {
        try {
          conexion.send(aviso);
        } catch {
          // Una conexión rota no impide avisar a las demás.
        }
      }
      return new Response(null, { status: 204 });
    }

    if (peticion.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Se espera una conexión WebSocket", { status: 426 });
    }

    const { 0: navegador, 1: sala } = new WebSocketPair();
    this.estado.acceptWebSocket(sala);
    return new Response(null, { status: 101, webSocket: navegador } as ResponseInit);
  }

  /** El navegador envía "ping" cada cierto tiempo para mantener viva la conexión. */
  webSocketMessage(conexion: Conexion, mensaje: string | ArrayBuffer): void {
    if (mensaje === "ping") conexion.send("pong");
  }

  webSocketClose(conexion: Conexion, codigo: number): void {
    conexion.close(codigo, "Fin");
  }
}

/** Lo que usamos del espacio de Durable Objects que Cloudflare entrega al Worker. */
export type EspacioSalas = {
  idFromName(nombre: string): unknown;
  get(id: unknown): { fetch(entrada: Request | string, opciones?: RequestInit): Promise<Response> };
};

/** Publica avisos y conecta navegadores a la sala de cada empresa. */
export class SalaDurable implements SalaEnVivo {
  constructor(private readonly espacio: EspacioSalas) {}

  private sala(empresaId: string) {
    return this.espacio.get(this.espacio.idFromName(empresaId));
  }

  async avisar(empresaId: string, aviso: AvisoEnVivo): Promise<void> {
    try {
      await this.sala(empresaId).fetch("https://sala/avisar", { method: "POST", body: JSON.stringify(aviso) });
    } catch (error) {
      // Un aviso perdido no rompe la operación: las pantallas recargan al reconectar.
      console.error("No se pudo avisar en vivo", error);
    }
  }

  async conectar(empresaId: string, peticion: Request): Promise<Response> {
    const respuesta = await this.sala(empresaId).fetch(peticion);
    // La respuesta del Durable Object trae cabeceras de solo lectura; se copia para que las
    // cabeceras de seguridad de la app se puedan sumar sin romper la conexión.
    const { webSocket } = respuesta as Response & { webSocket?: unknown };
    return new Response(respuesta.body, { status: respuesta.status, headers: new Headers(respuesta.headers), webSocket } as ResponseInit);
  }
}

/** Para pruebas y scripts: anota los avisos y no acepta conexiones. */
export class SalaEnMemoria implements SalaEnVivo {
  readonly avisos: { empresaId: string; aviso: AvisoEnVivo }[] = [];

  async avisar(empresaId: string, aviso: AvisoEnVivo): Promise<void> {
    this.avisos.push({ empresaId, aviso });
  }

  async conectar(): Promise<Response> {
    return new Response("Sin sala en vivo", { status: 503 });
  }
}
