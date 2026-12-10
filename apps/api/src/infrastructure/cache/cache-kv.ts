import type { CachePublica } from "../../application/puertos/complejo";

/** Lo que usamos del espacio Workers KV que Cloudflare entrega al Worker. */
export type EspacioKV = {
  get(clave: string, tipo: "json"): Promise<unknown>;
  put(clave: string, valor: string, opciones?: { expirationTtl?: number }): Promise<void>;
  delete(clave: string): Promise<void>;
};

const claveDe = (empresaId: string) => `empresa:${empresaId}:publico`;

export class CacheKV implements CachePublica {
  constructor(private readonly espacio: EspacioKV) {}

  leer(empresaId: string): Promise<unknown> {
    return this.espacio.get(claveDe(empresaId), "json");
  }

  guardar(empresaId: string, vista: unknown): Promise<void> {
    return this.espacio.put(claveDe(empresaId), JSON.stringify(vista));
  }

  olvidar(empresaId: string): Promise<void> {
    return this.espacio.delete(claveDe(empresaId));
  }
}

/** Para pruebas y scripts sin Worker. */
export class CacheEnMemoria implements CachePublica {
  readonly vistas = new Map<string, unknown>();

  async leer(empresaId: string): Promise<unknown> {
    return this.vistas.get(empresaId) ?? null;
  }

  async guardar(empresaId: string, vista: unknown): Promise<void> {
    this.vistas.set(empresaId, vista);
  }

  async olvidar(empresaId: string): Promise<void> {
    this.vistas.delete(empresaId);
  }
}
