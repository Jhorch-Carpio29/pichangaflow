"use client";

import { useEffect, useRef, useState } from "react";
import { colorNumero, css, type Color } from "./paleta";

type Barra = { etiqueta: string; valor: number; detalle?: string };

type BarrasProps = {
  /** Describe el gráfico para lectores de pantalla. */
  titulo: string;
  barras: readonly Barra[];
  formatear: (valor: number) => string;
  /** Un color para todas las barras, o "varios" para repartir la paleta. */
  color?: Color | "varios";
  /** Conteos: el eje usa solo números enteros. */
  enteros?: boolean;
};

const ALTO = 220;
const MARGEN_IZQ = 64;
const MARGEN_ABAJO = 28;
const LINEAS = 4;

/** Barras verticales en SVG propio, sin librerías: cada barra dice su valor al pasar o tocar. */
export function Barras({ titulo, barras, formatear, color = "violeta", enteros = false }: BarrasProps) {
  const mayor = Math.max(1, ...barras.map(({ valor }) => valor));
  const maximo = enteros ? Math.ceil(mayor / LINEAS) * LINEAS : mayor;
  // Se dibuja al ancho real de la tarjeta, sin estirar el texto; en celular, con un mínimo y desplazable.
  const caja = useRef<HTMLDivElement>(null);
  const [disponible, setDisponible] = useState(0);
  useEffect(() => {
    const elemento = caja.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => entrada && setDisponible(Math.floor(entrada.contentRect.width)));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  const ancho = Math.max(disponible, barras.length * 28 + MARGEN_IZQ, 280);
  const paso = (ancho - MARGEN_IZQ) / Math.max(1, barras.length);
  const grosor = Math.min(paso * 0.62, 44);
  const altoUtil = ALTO - MARGEN_ABAJO - 8;
  // Las etiquetas se espacian para que no se monten cuando hay muchos periodos.
  const cadaCuanto = Math.ceil(barras.length / 12);

  return (
    // En celular el gráfico se desplaza de lado: debe poder enfocarse con el teclado.
    // "w-0 min-w-full": ocupa el ancho de la tarjeta sin empujarla a crecer.
    <div ref={caja} className="relative w-0 min-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={`${titulo} (desplazable)`}>
      <svg role="img" aria-label={titulo} viewBox={`0 0 ${ancho} ${ALTO}`} className="block h-56" style={{ width: ancho }}>
        {Array.from({ length: LINEAS + 1 }, (_, i) => {
          const y = 8 + altoUtil - (altoUtil * i) / LINEAS;
          return (
            <g key={i}>
              <line x1={MARGEN_IZQ} x2={ancho} y1={y} y2={y} className="stroke-borde" strokeDasharray={i === 0 ? undefined : "3 3"} />
              <text x={MARGEN_IZQ - 8} y={y + 4} textAnchor="end" className="fill-texto-suave text-[11px]">
                {formatear((maximo * i) / LINEAS)}
              </text>
            </g>
          );
        })}
        {barras.map((barra, i) => {
          const alto = Math.max(0, (altoUtil * barra.valor) / maximo);
          const x = MARGEN_IZQ + i * paso + (paso - grosor) / 2;
          const radio = Math.min(8, grosor * 0.25);
          return (
            <g key={barra.etiqueta}>
              <rect x={x} y={8} width={grosor} height={altoUtil} rx={radio} className="fill-fondo" aria-hidden="true" />
              <rect x={x} y={8 + altoUtil - alto} width={grosor} height={alto} rx={radio} fill={css(color === "varios" ? colorNumero(i) : color)} className="transition-opacity hover:opacity-80">
                <title>{`${barra.etiqueta}: ${formatear(barra.valor)}${barra.detalle ? ` · ${barra.detalle}` : ""}`}</title>
              </rect>
              {i % cadaCuanto === 0 && (
                <text x={x + grosor / 2} y={ALTO - 8} textAnchor="middle" className="fill-texto-suave text-[11px]">
                  {barra.etiqueta}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
