import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { css, FONDO, type Color } from "./paleta";

export type Porcion = { nombre: string; valor: number; color: Color };

type DonaProps = {
  titulo: string;
  porciones: readonly Porcion[];
  formatear: (valor: number) => string;
  /** Lo que va al centro (por defecto, el total). */
  centro?: ReactNode;
  detalleCentro?: string;
  className?: string;
};

const RADIO = 42;
const VUELTA = 2 * Math.PI * RADIO;
const SEPARACION = 1.5;

/** Dona con el total al centro y la leyenda con montos y porcentajes. */
export function Dona({ titulo, porciones, formatear, centro, detalleCentro = "Total", className }: DonaProps) {
  const total = porciones.reduce((suma, porcion) => suma + Math.max(0, porcion.valor), 0);
  const visibles = porciones.filter((porcion) => porcion.valor > 0);
  let acumulado = 0;

  return (
    <div className={cn("flex flex-col items-center gap-5 sm:flex-row", className)}>
      <div className="relative size-44 shrink-0">
        <svg role="img" aria-label={`${titulo}: ${porciones.map((p) => `${p.nombre} ${formatear(p.valor)}`).join(", ")}`} viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={RADIO} fill="none" className="stroke-fondo" strokeWidth={12} />
          {total > 0 &&
            visibles.map((porcion) => {
              const largo = (porcion.valor / total) * VUELTA;
              const separacion = visibles.length > 1 ? SEPARACION : 0;
              const trazo = (
                <circle
                  key={porcion.nombre}
                  cx="50"
                  cy="50"
                  r={RADIO}
                  fill="none"
                  stroke={css(porcion.color)}
                  strokeWidth={12}
                  strokeLinecap="round"
                  strokeDasharray={`${Math.max(0.1, largo - separacion * 2)} ${VUELTA}`}
                  strokeDashoffset={-(acumulado + separacion)}
                />
              );
              acumulado += largo;
              return trazo;
            })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <span className="font-titulo text-lg font-bold text-texto tabular-nums">{centro ?? formatear(total)}</span>
          <span className="text-xs text-texto-suave">{detalleCentro}</span>
        </div>
      </div>
      <ul className="w-full space-y-2.5 text-sm">
        {porciones.map((porcion) => (
          <li key={porcion.nombre} className="flex items-center gap-2.5">
            <span className={cn("size-2.5 shrink-0 rounded-full", FONDO[porcion.color])} aria-hidden="true" />
            <span className="flex-1 text-texto-suave">{porcion.nombre}</span>
            <span className="font-semibold text-texto tabular-nums">{formatear(porcion.valor)}</span>
            <span className="w-11 text-right text-xs text-texto-suave tabular-nums">{total > 0 ? Math.round((Math.max(0, porcion.valor) / total) * 100) : 0} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
