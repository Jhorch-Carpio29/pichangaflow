/** Colores de la paleta para series y categorías, en el orden en que se reparten. */
export const COLORES = ["violeta", "azul", "cian", "verde", "ambar", "coral"] as const;
export type Color = (typeof COLORES)[number];

/** Valor CSS del color: sirve en `fill`, `stroke` y `style`. */
export const css = (color: Color | "marca" | "blanco") => (color === "blanco" ? "#ffffff" : `var(--${color})`);

/** Reparte los colores de la paleta en orden, volviendo a empezar si hay más de 6. */
export const colorNumero = (indice: number): Color => COLORES[indice % COLORES.length]!;

/** Clases de fondo suave y texto legible para una pastilla o ícono de ese color. */
export const PASTILLA: Record<Color, string> = {
  violeta: "bg-violeta-suave text-violeta-texto",
  azul: "bg-azul-suave text-azul-texto",
  cian: "bg-cian-suave text-cian-texto",
  verde: "bg-verde-suave text-verde-texto",
  ambar: "bg-ambar-suave text-ambar-texto",
  coral: "bg-coral-suave text-coral-texto",
};

/** Clase del degradado de un indicador destacado (texto blanco). */
export const DEGRADADO: Record<Color, string> = {
  violeta: "degradado-violeta",
  azul: "degradado-azul",
  cian: "degradado-cian",
  verde: "degradado-verde",
  ambar: "degradado-ambar",
  coral: "degradado-coral",
};

/** Clase de fondo sólido (puntos de leyenda, barras). */
export const FONDO: Record<Color, string> = {
  violeta: "bg-violeta",
  azul: "bg-azul",
  cian: "bg-cian",
  verde: "bg-verde",
  ambar: "bg-ambar",
  coral: "bg-coral",
};

/** Borde izquierdo de color: marca a qué cancha o categoría pertenece una fila. */
export const BORDE: Record<Color, string> = {
  violeta: "border-l-violeta",
  azul: "border-l-azul",
  cian: "border-l-cian",
  verde: "border-l-verde",
  ambar: "border-l-ambar",
  coral: "border-l-coral",
};
