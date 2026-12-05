import { ErrorDeNegocio } from "../errores";

export type TipoImagen = "image/png" | "image/jpeg" | "image/webp";

const EXTENSION: Record<TipoImagen, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Reconoce el tipo real por los primeros bytes. No confía en el nombre ni en lo que declara el navegador. */
export function tipoRealDeImagen(bytes: Uint8Array): TipoImagen | null {
  const empiezaCon = (firma: number[], desde = 0) => firma.every((byte, indice) => bytes[desde + indice] === byte);

  if (empiezaCon([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (empiezaCon([0xff, 0xd8, 0xff])) return "image/jpeg";
  // "RIFF" … "WEBP"
  if (empiezaCon([0x52, 0x49, 0x46, 0x46]) && empiezaCon([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";

  return null;
}

/** Valida una imagen subida y devuelve su tipo y su extensión. */
export function validarImagen(bytes: Uint8Array, pesoMaximo: number): { tipo: TipoImagen; extension: string } {
  if (bytes.byteLength === 0) throw new ErrorDeNegocio("datos_invalidos", "Elige una imagen.");

  if (bytes.byteLength > pesoMaximo) {
    const megas = Math.round(pesoMaximo / (1024 * 1024));
    throw new ErrorDeNegocio("archivo_muy_pesado", `La imagen pesa demasiado. El máximo es ${megas} MB.`);
  }

  const tipo = tipoRealDeImagen(bytes);
  if (!tipo) throw new ErrorDeNegocio("tipo_no_permitido", "Usa una imagen PNG, JPG o WebP.");

  return { tipo, extension: EXTENSION[tipo] };
}

/** Las claves de archivos siempre empiezan con el id de la empresa: así nunca se cruzan. */
export function claveDeArchivo(empresaId: string, carpeta: "logo" | "fotos" | "canchas" | "pagos" | "capturas" | "productos", id: string, extension: string): string {
  return `${empresaId}/${carpeta}/${id}.${extension}`;
}

const CLAVE_SEGURA = /^[0-9a-f-]{36}\/(logo|fotos|canchas|pagos|productos)\/[0-9a-f-]{36}\.(png|jpg|webp)$/;

/** Solo se sirven claves con la forma que crea `claveDeArchivo`. */
export function esClaveSegura(clave: string): boolean {
  return CLAVE_SEGURA.test(clave);
}

/** Dirección pública de un archivo, relativa al complejo. */
export function urlDeArchivo(clave: string | null): string | null {
  return clave ? `/api/archivos/${clave}` : null;
}
