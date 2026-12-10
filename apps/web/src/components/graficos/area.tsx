"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { curvaSuave } from "./curva";
import { css, FONDO, type Color } from "./paleta";

export type Serie = { nombre: string; color: Color; valores: readonly number[] };

type AreaProps = {
  /** Describe el gráfico para lectores de pantalla. */
  titulo: string;
  etiquetas: readonly string[];
  series: readonly Serie[];
  formatear: (valor: number) => string;
  /** Formato corto para el eje (por ejemplo "S/ 1.2 mil"). */
  formatearEje?: (valor: number) => string;
  alto?: number;
  className?: string;
};

const ANCHO = 720;
const IZQ = 56;
const DER = 12;
const ARRIBA = 14;
const ABAJO = 28;
const LINEAS = 4;

/** Áreas suaves con degradado, una por serie; al pasar el mouse muestra los valores del día. */
export function Area({ titulo, etiquetas, series, formatear, formatearEje = formatear, alto = 260, className }: AreaProps) {
  const id = useId().replace(/:/g, "");
  const [activo, setActivo] = useState<number | null>(null);
  const maximo = Math.max(1, ...series.flatMap((serie) => serie.valores)) * 1.1;
  const util = alto - ARRIBA - ABAJO;
  const paso = etiquetas.length > 1 ? (ANCHO - IZQ - DER) / (etiquetas.length - 1) : 0;
  const x = (i: number) => IZQ + i * paso;
  const y = (valor: number) => ARRIBA + util - (util * valor) / maximo;
  const cadaCuanto = Math.ceil(etiquetas.length / 8);

  return (
    <div className={cn("relative", className)}>
      <svg role="img" aria-label={titulo} viewBox={`0 0 ${ANCHO} ${alto}`} className="h-auto w-full overflow-visible" onMouseLeave={() => setActivo(null)}>
        <defs>
          {series.map((serie) => (
            <linearGradient key={serie.nombre} id={`${id}-${serie.color}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={css(serie.color)} stopOpacity={0.32} />
              <stop offset="100%" stopColor={css(serie.color)} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {Array.from({ length: LINEAS + 1 }, (_, i) => {
          const valor = (maximo * i) / LINEAS;
          return (
            <g key={i}>
              <line x1={IZQ} x2={ANCHO - DER} y1={y(valor)} y2={y(valor)} className="stroke-borde" strokeDasharray={i === 0 ? undefined : "4 4"} />
              <text x={IZQ - 8} y={y(valor) + 4} textAnchor="end" className="fill-texto-suave text-[11px]">
                {formatearEje(valor)}
              </text>
            </g>
          );
        })}
        {etiquetas.map((etiqueta, i) =>
          i % cadaCuanto === 0 || i === etiquetas.length - 1 ? (
            <text key={etiqueta + i} x={x(i)} y={alto - 8} textAnchor="middle" className="fill-texto-suave text-[11px]">
              {etiqueta}
            </text>
          ) : null,
        )}
        {series.map((serie) => {
          const puntos = serie.valores.map((valor, i) => [x(i), y(valor)] as [number, number]);
          const linea = curvaSuave(puntos);
          return (
            <g key={serie.nombre}>
              <path d={`${linea} L${x(serie.valores.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${id}-${serie.color})`} />
              <path d={linea} fill="none" stroke={css(serie.color)} strokeWidth={2.5} strokeLinecap="round" />
            </g>
          );
        })}
        {activo !== null && (
          <g aria-hidden="true">
            <line x1={x(activo)} x2={x(activo)} y1={ARRIBA} y2={y(0)} className="stroke-borde-fuerte" strokeDasharray="4 4" />
            {series.map((serie) => (
              <circle key={serie.nombre} cx={x(activo)} cy={y(serie.valores[activo] ?? 0)} r={5} fill={css(serie.color)} className="stroke-superficie" strokeWidth={2.5} />
            ))}
          </g>
        )}
        {etiquetas.map((etiqueta, i) => (
          <rect key={`zona-${i}`} x={x(i) - paso / 2} y={0} width={Math.max(paso, 1)} height={alto} fill="transparent" onMouseEnter={() => setActivo(i)}>
            <title>{`${etiqueta}: ${series.map((serie) => `${serie.nombre} ${formatear(serie.valores[i] ?? 0)}`).join(", ")}`}</title>
          </rect>
        ))}
      </svg>
      {activo !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 min-w-36 -translate-x-1/2 rounded-control border border-borde bg-superficie px-3 py-2 text-xs shadow-flotante"
          style={{ left: `${(x(activo) / ANCHO) * 100}%` }}
          aria-hidden="true"
        >
          <p className="mb-1 font-semibold text-texto">{etiquetas[activo]}</p>
          {series.map((serie) => (
            <p key={serie.nombre} className="flex items-center justify-between gap-3 text-texto-suave">
              <span className="flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", FONDO[serie.color])} />
                {serie.nombre}
              </span>
              <span className="font-semibold text-texto tabular-nums">{formatear(serie.valores[activo] ?? 0)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Leyenda de colores para gráficos con varias series. */
export function Leyenda({ elementos, className }: { elementos: readonly { nombre: string; color: Color; valor?: string }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-xs", className)}>
      {elementos.map((elemento) => (
        <li key={elemento.nombre} className="flex items-center gap-1.5 text-texto-suave">
          <span className={cn("size-2.5 rounded-full", FONDO[elemento.color])} aria-hidden="true" />
          {elemento.nombre}
          {elemento.valor && <strong className="font-semibold text-texto tabular-nums">{elemento.valor}</strong>}
        </li>
      ))}
    </ul>
  );
}
