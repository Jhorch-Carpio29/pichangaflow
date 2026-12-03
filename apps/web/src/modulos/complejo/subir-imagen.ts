import { LIMITES_IMAGEN } from "@pichangaflow/shared";

const TIPOS_ACEPTADOS = ["image/png", "image/jpeg", "image/webp"];

/** Lo que acepta el selector de archivos. */
export const ACEPTA_IMAGENES = TIPOS_ACEPTADOS.join(",");

/**
 * Reduce la imagen a `ladoMaximo` píxeles y la convierte a WebP antes de subirla.
 * Así las fotos pesan poco, cargan rápido en celulares y no se paga por procesarlas.
 */
export async function prepararImagen(archivo: File, ladoMaximo: number = LIMITES_IMAGEN.ladoMaximo): Promise<Blob> {
  if (!TIPOS_ACEPTADOS.includes(archivo.type)) throw new Error("Usa una imagen PNG, JPG o WebP.");

  const imagen = await createImageBitmap(archivo).catch(() => {
    throw new Error("No pudimos leer esa imagen. Prueba con otra.");
  });

  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext("2d")?.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();

  const reducida = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, "image/webp", 0.85));

  // Algunos navegadores antiguos no generan WebP: se sube la original si no es muy pesada.
  return reducida?.type === "image/webp" ? reducida : archivo;
}
