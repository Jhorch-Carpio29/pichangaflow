import { useId } from "react";
import { curvaSuave } from "./curva";
import { css, type Color } from "./paleta";

/** Línea pequeña de tendencia, sin ejes: acompaña a un indicador. Es decorativa. */
export function MiniLinea({ valores, color = "violeta", className }: { valores: readonly number[]; color?: Color | "blanco"; className?: string }) {
  const id = useId().replace(/:/g, "");
  if (valores.length < 2) return null;
  const ancho = 120;
  const alto = 40;
  const maximo = Math.max(...valores);
  const minimo = Math.min(...valores);
  const rango = maximo - minimo || 1;
  const puntos = valores.map((valor, i) => [(i * ancho) / (valores.length - 1), 4 + (alto - 8) * (1 - (valor - minimo) / rango)] as [number, number]);
  const linea = curvaSuave(puntos);

  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className={className} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={css(color)} stopOpacity={0.35} />
          <stop offset="100%" stopColor={css(color)} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${linea} L${ancho},${alto} L0,${alto} Z`} fill={`url(#${id})`} />
      <path d={linea} fill="none" stroke={css(color)} strokeWidth={2.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
