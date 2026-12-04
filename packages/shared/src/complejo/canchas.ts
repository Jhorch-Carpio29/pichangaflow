import { z } from "zod";
import { esquemaFoto } from "./foto";

/** Deportes que se juegan en las canchas, con su nombre para mostrar. */
export const DEPORTES = {
  futbol: "Fútbol",
  futsal: "Fulbito / Futsal",
  voley: "Vóley",
  basquet: "Básquet",
  tenis: "Tenis",
  padel: "Pádel",
} as const;

export const SUPERFICIES = {
  grass_sintetico: "Grass sintético",
  grass_natural: "Grass natural",
  losa: "Losa de cemento",
  parquet: "Parquet",
  arcilla: "Arcilla",
} as const;

export const ESTADOS_CANCHA = {
  activa: "Activa",
  mantenimiento: "En mantenimiento",
  inactiva: "Desactivada",
} as const;

export type Deporte = keyof typeof DEPORTES;
export type Superficie = keyof typeof SUPERFICIES;
export type EstadoCancha = keyof typeof ESTADOS_CANCHA;

const claves = <T extends object>(objeto: T) => Object.keys(objeto) as [keyof T & string, ...(keyof T & string)[]];

export const esquemaEstadoCancha = z.enum(claves(ESTADOS_CANCHA), "Elige un estado.");

export const esquemaDatosCancha = z.object({
  nombre: z.string().trim().min(2, "Escribe al menos 2 caracteres.").max(40, "Usa como máximo 40 caracteres."),
  deporte: z.enum(claves(DEPORTES), "Elige el deporte."),
  superficie: z.enum(claves(SUPERFICIES), "Elige la superficie."),
  techada: z.boolean(),
  capacidad: z.coerce.number("Escribe un número.").int("Escribe un número entero.").min(2, "Mínimo 2 jugadores.").max(60, "Máximo 60 jugadores."),
});

/** Centro de la cancha en el plano, en porcentaje del ancho y del alto, y su giro. */
export const esquemaPosicion = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  giro: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
});

export const esquemaPlano = z.object({
  canchas: z.array(esquemaPosicion.extend({ id: z.uuid() })).max(60),
});

export const esquemaCancha = esquemaDatosCancha.extend({
  id: z.uuid(),
  estado: esquemaEstadoCancha,
  plano: esquemaPosicion,
  fotos: z.array(esquemaFoto),
});

/** La lista de canchas, con el límite que da el plan de la empresa. */
export const esquemaListaCanchas = z.object({
  canchas: z.array(esquemaCancha),
  maximo: z.number().int(),
});

export type DatosCancha = z.infer<typeof esquemaDatosCancha>;
export type Posicion = z.infer<typeof esquemaPosicion>;
export type Cancha = z.infer<typeof esquemaCancha>;
export type ListaCanchas = z.infer<typeof esquemaListaCanchas>;
