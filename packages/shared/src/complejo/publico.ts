import { z } from "zod";
import { esquemaDatosCancha, esquemaEstadoCancha, esquemaPosicion } from "./canchas";
import { esquemaFoto } from "./foto";
import { esquemaDiaHorario } from "./horario";

const SERVICIOS_PUBLICOS = ["cochera", "vestuarios", "duchas", "cafeteria", "tienda", "wifi"] as const;

/** Una cancha tal como la ve el público: sin datos internos, con su precio más bajo. */
export const esquemaCanchaPublica = esquemaDatosCancha.extend({
  id: z.uuid(),
  estado: esquemaEstadoCancha.exclude(["inactiva"]),
  plano: esquemaPosicion,
  fotos: z.array(esquemaFoto),
  /** Céntimos. `null` si aún no tiene tarifas. */
  precioDesde: z.number().int().nullable(),
});

/**
 * Lo que cualquiera ve sin cuenta en la página del complejo (RF-RES-12).
 * Nunca incluye políticas, personal, medios de pago ni auditoría.
 */
export const esquemaComplejoPublico = z.object({
  nombre: z.string(),
  descripcion: z.string().nullable(),
  direccion: z.string().nullable(),
  latitud: z.number().nullable(),
  longitud: z.number().nullable(),
  telefono: z.string().nullable(),
  whatsapp: z.string().nullable(),
  horarioAtencion: z.string().nullable(),
  servicios: z.array(z.enum(SERVICIOS_PUBLICOS)),
  colorMarca: z.string().nullable(),
  logoUrl: z.string().nullable(),
  fotos: z.array(esquemaFoto),
  horario: z.object({ duracionTurno: z.number().int(), dias: z.array(esquemaDiaHorario) }),
  canchas: z.array(esquemaCanchaPublica),
});

export type CanchaPublica = z.infer<typeof esquemaCanchaPublica>;
export type ComplejoPublico = z.infer<typeof esquemaComplejoPublico>;
