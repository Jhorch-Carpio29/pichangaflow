import { cn } from "@/lib/cn";
import { css, type Color } from "./paleta";

type AnilloProps = {
  porcentaje: number;
  color?: Color | "blanco";
  /** Para lectores de pantalla, por ejemplo "Ocupación de hoy". */
  etiqueta: string;
  tamano?: number;
  grosor?: number;
  className?: string;
};

/** Anillo de progreso con el porcentaje al centro. */
export function Anillo({ porcentaje, color = "violeta", etiqueta, tamano = 72, grosor = 8, className }: AnilloProps) {
  const valor = Math.max(0, Math.min(100, porcentaje));
  const radio = 50 - grosor / 2 - 1;
  const vuelta = 2 * Math.PI * radio;
  const blanco = color === "blanco";

  return (
    <div className={cn("relative shrink-0", className)} style={{ width: tamano, height: tamano }} role="meter" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={valor}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radio} fill="none" stroke={blanco ? "rgb(255 255 255 / 0.25)" : "var(--fondo)"} strokeWidth={grosor} />
        <circle cx="50" cy="50" r={radio} fill="none" stroke={css(color)} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={`${(valor / 100) * vuelta} ${vuelta}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <span className={cn("absolute inset-0 grid place-content-center text-sm font-bold tabular-nums", blanco ? "text-white" : "text-texto")} aria-hidden="true">
        {Math.round(valor)}%
      </span>
    </div>
  );
}
