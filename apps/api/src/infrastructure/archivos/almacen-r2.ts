import type { AlmacenArchivos, ArchivoGuardado } from "../../application/puertos/complejo";

/** Lo que usamos del bucket R2 que Cloudflare entrega al Worker. */
export type CubetaR2 = {
  put(clave: string, valor: Uint8Array, opciones?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(clave: string): Promise<{
    body: ReadableStream;
    httpMetadata?: { contentType?: string };
  } | null>;
  delete(clave: string): Promise<void>;
};

export class AlmacenR2 implements AlmacenArchivos {
  constructor(private readonly cubeta: CubetaR2) {}

  async guardar(clave: string, bytes: Uint8Array, tipo: string): Promise<void> {
    await this.cubeta.put(clave, bytes, {
      httpMetadata: { contentType: tipo },
    });
  }

  async leer(clave: string): Promise<ArchivoGuardado | null> {
    const objeto = await this.cubeta.get(clave);
    return objeto
      ? {
          cuerpo: objeto.body,
          tipo: objeto.httpMetadata?.contentType ?? "application/octet-stream",
        }
      : null;
  }

  async borrar(clave: string): Promise<void> {
    await this.cubeta.delete(clave);
  }
}

/** Para pruebas y scripts sin Worker. Lo guardado se pierde al terminar. */
export class AlmacenEnMemoria implements AlmacenArchivos {
  readonly archivos = new Map<string, { bytes: Uint8Array; tipo: string }>();

  async guardar(clave: string, bytes: Uint8Array, tipo: string): Promise<void> {
    this.archivos.set(clave, { bytes, tipo });
  }

  async leer(clave: string): Promise<ArchivoGuardado | null> {
    const archivo = this.archivos.get(clave);
    return archivo ? { cuerpo: archivo.bytes, tipo: archivo.tipo } : null;
  }

  async borrar(clave: string): Promise<void> {
    this.archivos.delete(clave);
  }
}
