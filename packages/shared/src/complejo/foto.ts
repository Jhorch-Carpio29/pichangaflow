import { z } from "zod";

/** Límites de las imágenes. Las fotos se reducen en el navegador antes de subirlas. */
export const LIMITES_IMAGEN = {
  pesoLogo: 2 * 1024 * 1024,
  pesoFoto: 5 * 1024 * 1024,
  fotosComplejo: 8,
  fotosCancha: 4,
  ladoMaximo: 1600,
} as const;

export const esquemaFoto = z.object({ id: z.uuid(), url: z.string() });

export type FotoPublica = z.infer<typeof esquemaFoto>;
