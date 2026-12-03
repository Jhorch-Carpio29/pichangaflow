import type { PerfilComplejo } from "@pichangaflow/shared";

export type FotoGuardada = { id: string; clave: string; orden: number };

export type CambioAuditado = {
  usuarioId: string;
  accion: string;
  antes?: unknown;
  despues?: unknown;
};

/** Configuración de un complejo, guardada en la base de su empresa. */
export interface RepositorioComplejo {
  obtenerPerfil(): Promise<PerfilComplejo>;
  guardarPerfil(perfil: PerfilComplejo): Promise<void>;
  listarFotos(): Promise<FotoGuardada[]>;
  agregarFoto(clave: string): Promise<FotoGuardada>;
  /** Devuelve la clave de la foto quitada, o `null` si no existía. */
  quitarFoto(id: string): Promise<string | null>;
  ordenarFotos(ids: readonly string[]): Promise<void>;
  /** Auditoría de solo inserción de la empresa. */
  auditar(cambio: CambioAuditado): Promise<void>;
}

export type ArchivoGuardado = {
  cuerpo: ReadableStream | Uint8Array;
  tipo: string;
};

/** Imágenes de cada empresa: logos, fotos y QR de pago. */
export interface AlmacenArchivos {
  guardar(clave: string, bytes: Uint8Array, tipo: string): Promise<void>;
  leer(clave: string): Promise<ArchivoGuardado | null>;
  borrar(clave: string): Promise<void>;
}

/** Copia ya armada de lo que se muestra al público, para no abrir la base en cada visita. */
export interface CachePublica {
  leer(empresaId: string): Promise<unknown>;
  guardar(empresaId: string, vista: unknown): Promise<void>;
  /** Se llama tras cada cambio del admin: la siguiente visita arma una copia nueva. */
  olvidar(empresaId: string): Promise<void>;
}
