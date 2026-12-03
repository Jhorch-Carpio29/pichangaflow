import { z } from "zod";
import { esquemaColorLibre, esquemaNombre } from "../empresa";

/** Servicios que un complejo puede ofrecer, con su nombre para mostrar. */
export const SERVICIOS = {
  cochera: "Cochera",
  vestuarios: "Vestuarios",
  duchas: "Duchas",
  cafeteria: "Cafetería",
  tienda: "Tienda",
  wifi: "Wi-Fi",
} as const;

export type Servicio = keyof typeof SERVICIOS;

const CLAVES_SERVICIO = Object.keys(SERVICIOS) as [Servicio, ...Servicio[]];

/** Límites de las imágenes. Las fotos se reducen en el navegador antes de subirlas. */
export const LIMITES_IMAGEN = {
  pesoLogo: 2 * 1024 * 1024,
  pesoFoto: 5 * 1024 * 1024,
  fotosComplejo: 8,
  fotosCancha: 4,
  ladoMaximo: 1600,
} as const;

/** Un texto opcional: vacío equivale a no tenerlo. */
const textoOpcional = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensaje)
    .transform((texto) => texto || null)
    .nullable();

/** El Perú cabe en este recuadro. Evita puntos marcados por error en otro país. */
const esquemaLatitud = z.number().min(-18.4, "El punto debe estar en el Perú.").max(-0.03, "El punto debe estar en el Perú.");
const esquemaLongitud = z.number().min(-81.4, "El punto debe estar en el Perú.").max(-68.6, "El punto debe estar en el Perú.");

export const esquemaPerfilComplejo = z
  .object({
    nombre: esquemaNombre,
    descripcion: textoOpcional(300, "Usa como máximo 300 caracteres."),
    direccion: textoOpcional(160, "Usa como máximo 160 caracteres."),
    latitud: esquemaLatitud.nullable(),
    longitud: esquemaLongitud.nullable(),
    telefono: z
      .string()
      .trim()
      .regex(/^(\+?\d[\d ]{5,14})?$/, "Escribe un teléfono válido.")
      .transform((telefono) => telefono || null)
      .nullable(),
    whatsapp: z
      .string()
      .trim()
      .regex(/^(9\d{8})?$/, "El WhatsApp debe ser un celular de 9 dígitos que empiece con 9.")
      .transform((numero) => numero || null)
      .nullable(),
    horarioAtencion: textoOpcional(120, "Usa como máximo 120 caracteres."),
    servicios: z.array(z.enum(CLAVES_SERVICIO)).max(CLAVES_SERVICIO.length),
  })
  .refine((perfil) => (perfil.latitud === null) === (perfil.longitud === null), {
    message: "Marca el punto en el mapa o deja ambos campos vacíos.",
    path: ["latitud"],
  });

export const esquemaMarca = z.object({ colorMarca: esquemaColorLibre });

export const esquemaFoto = z.object({ id: z.uuid(), url: z.string() });

export const esquemaOrdenFotos = z.object({
  ids: z.array(z.uuid()).max(LIMITES_IMAGEN.fotosComplejo),
});

/** Lo que el Admin de empresa ve y edita en "Mi complejo". */
export const esquemaPerfilCompleto = z.object({
  nombre: z.string(),
  descripcion: z.string().nullable(),
  direccion: z.string().nullable(),
  latitud: z.number().nullable(),
  longitud: z.number().nullable(),
  telefono: z.string().nullable(),
  whatsapp: z.string().nullable(),
  horarioAtencion: z.string().nullable(),
  servicios: z.array(z.enum(CLAVES_SERVICIO)),
  colorMarca: z.string().nullable(),
  logoUrl: z.string().nullable(),
  fotos: z.array(esquemaFoto),
});

export type PerfilComplejo = z.infer<typeof esquemaPerfilComplejo>;
export type PerfilCompleto = z.infer<typeof esquemaPerfilCompleto>;
export type FotoPublica = z.infer<typeof esquemaFoto>;
