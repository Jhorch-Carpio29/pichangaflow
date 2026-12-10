import type { ReactNode } from "react";
import { FONDO, type Color } from "@/components/graficos/paleta";
import { cn } from "@/lib/cn";

export type Chip = { valor: string; nombre: string; cantidad?: number; color?: Color };

type FiltroChipsProps = {
  etiqueta: string;
  chips: readonly Chip[];
  valor: string;
  alCambiar: (valor: string) => void;
  className?: string;
  extra?: ReactNode;
};

/** Pastillas para filtrar una lista; cada una con su color y cuántos hay. */
export function FiltroChips({ etiqueta, chips, valor, alCambiar, className, extra }: FiltroChipsProps) {
  return (
    <div role="group" aria-label={etiqueta} className={cn("flex flex-wrap items-center gap-2", className)}>
      {chips.map((chip) => {
        const elegido = chip.valor === valor;
        return (
          <button
            key={chip.valor}
            type="button"
            aria-pressed={elegido}
            onClick={() => alCambiar(chip.valor)}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[0.8125rem] font-semibold transition-colors",
              elegido ? "border-transparent bg-texto text-superficie" : "border-borde bg-superficie text-texto hover:border-borde-fuerte",
            )}
          >
            {chip.color && <span className={cn("size-2 rounded-full", FONDO[chip.color])} aria-hidden="true" />}
            {chip.nombre}
            {chip.cantidad !== undefined && (
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", elegido ? "bg-superficie/20" : "bg-fondo text-texto-suave")}>{chip.cantidad}</span>
            )}
          </button>
        );
      })}
      {extra}
    </div>
  );
}

/** Barra apilada de colores: cuánto pesa cada parte del total. */
export function BarraApilada({ partes, etiqueta }: { partes: readonly { nombre: string; valor: number; color: Color }[]; etiqueta: string }) {
  const total = partes.reduce((suma, parte) => suma + parte.valor, 0);
  if (total === 0) return null;
  return (
    <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-fondo" role="img" aria-label={`${etiqueta}: ${partes.map((parte) => `${parte.nombre} ${parte.valor}`).join(", ")}`}>
      {partes
        .filter((parte) => parte.valor > 0)
        .map((parte) => (
          <span key={parte.nombre} className={cn("h-full first:rounded-l-full last:rounded-r-full", FONDO[parte.color])} style={{ width: `${(parte.valor / total) * 100}%` }} />
        ))}
    </div>
  );
}
