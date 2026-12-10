import { z } from "zod";

/** Límites del chatbot (RF-IA-04, RNF-IA-03). */
export const LIMITES_CHATBOT = {
  /** Mensajes por persona al día en cada complejo. */
  porPersona: 30,
  /** Mensajes por complejo al día: tope de gasto dentro de la cuota gratis. */
  porEmpresa: 300,
  /** Caracteres de cada pregunta. */
  caracteres: 500,
  /** Mensajes de la conversación que se envían a la IA. */
  historia: 10,
  /** Fichas de la base de conocimiento de cada complejo. */
  fichas: 30,
} as const;

export const esquemaMensajeChat = z.object({
  rol: z.enum(["usuario", "asistente"]),
  texto: z.string().trim().min(1, "Escribe tu pregunta.").max(2000),
});

export const esquemaPedidoChat = z.object({
  mensajes: z
    .array(esquemaMensajeChat)
    .min(1)
    .max(LIMITES_CHATBOT.historia)
    .refine((mensajes) => mensajes.at(-1)?.rol === "usuario", "El último mensaje debe ser tu pregunta.")
    .refine(
      (mensajes) => (mensajes.at(-1)?.texto.length ?? 0) <= LIMITES_CHATBOT.caracteres,
      `Escribe como máximo ${LIMITES_CHATBOT.caracteres} caracteres.`,
    ),
});

/** Con quién habla el asistente: el público o un rol de la sesión en este complejo. */
export const ROLES_CHAT = ["publico", "cliente", "admin_empresa", "cajero", "garitero", "admin_global"] as const;

/** Lo que el chat muestra al abrirse. */
export const esquemaInicioChat = z.object({
  nombre: z.string(),
  rol: z.enum(ROLES_CHAT),
  whatsapp: z.string().nullable(),
  telefono: z.string().nullable(),
  ejemplos: z.array(z.string()),
  restantes: z.number().int().min(0),
});

/** Respuesta cuando se llega al límite del día. */
export const esquemaLimiteChat = z.object({
  codigo: z.literal("limite_chatbot"),
  mensaje: z.string(),
  whatsapp: z.string().nullable(),
});

export const esquemaFicha = z.object({
  titulo: z.string().trim().min(1, "Escribe un título.").max(100, "Usa como máximo 100 caracteres."),
  texto: z.string().trim().min(1, "Escribe el texto.").max(1500, "Usa como máximo 1 500 caracteres."),
});

export const esquemaFichaGuardada = esquemaFicha.extend({ id: z.uuid(), actualizadoEn: z.iso.datetime({ offset: true }) });

export type RolChat = (typeof ROLES_CHAT)[number];
export type MensajeChat = z.infer<typeof esquemaMensajeChat>;
export type PedidoChat = z.infer<typeof esquemaPedidoChat>;
export type InicioChat = z.infer<typeof esquemaInicioChat>;
export type Ficha = z.infer<typeof esquemaFicha>;
export type FichaGuardada = z.infer<typeof esquemaFichaGuardada>;
