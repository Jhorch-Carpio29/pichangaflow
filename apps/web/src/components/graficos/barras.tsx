import { colorNumero, css, type Color } from "./paleta";

type Barra = { etiqueta: string; valor: number; detalle?: string };

type BarrasProps = {
  /** Describe el gráfico para lectores de pantalla. */
  titulo: string;
  barras: readonly Barra[];
  formatear: (valor: number) => string;
  /** Un color para todas las barras, o "varios" para repartir la paleta. */
  color?: Color | "varios";
};

const ALTO = 220;
const MARGEN_IZQ = 64;
const MARGEN_ABAJO = 28;
const LINEAS = 4;

/** Barras verticales en SVG propio, sin librerías: cada barra dice su valor al pasar o tocar. */
export function Barras({ titulo, barras, formatear, color = "violeta" }: BarrasProps) {
  const maximo = Math.max(1, ...barras.map(({ valor }) => valor));
  const ancho = Math.max(320, barras.length * 28 + MARGEN_IZQ);
  const paso = (ancho - MARGEN_IZQ) / Math.max(1, barras.length);
  const altoUtil = ALTO - MARGEN_ABAJO - 8;
  // Las etiquetas se espacian para que no se monten cuando hay muchos periodos.
  const cadaCuanto = Math.ceil(barras.length / 12);

  return (
    // En celular el gráfico se desplaza de lado: debe poder enfocarse con el teclado.
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={`${titulo} (desplazable)`}>
      <svg role="img" aria-label={titulo} viewBox={`0 0 ${ancho} ${ALTO}`} className="h-56 min-w-full" style={{ width: ancho }} preserveAspectRatio="none">
        {Array.from({ length: LINEAS + 1 }, (_, i) => {
          const y = 8 + altoUtil - (altoUtil * i) / LINEAS;
          return (
            <g key={i}>
              <line x1={MARGEN_IZQ} x2={ancho} y1={y} y2={y} className="stroke-borde" strokeDasharray={i === 0 ? undefined : "3 3"} />
              <text x={MARGEN_IZQ - 6} y={y + 4} textAnchor="end" className="fill-texto-suave text-[10px]">
                {formatear((maximo * i) / LINEAS)}
              </text>
            </g>
          );
        })}
        {barras.map((barra, i) => {
          const alto = Math.max(0, (altoUtil * barra.valor) / maximo);
          const x = MARGEN_IZQ + i * paso + paso * 0.15;
          return (
            <g key={barra.etiqueta}>
              <rect x={x} y={8} width={paso * 0.7} height={altoUtil} rx={Math.min(8, paso * 0.2)} className="fill-fondo" aria-hidden="true" />
              <rect x={x} y={8 + altoUtil - alto} width={paso * 0.7} height={alto} rx={Math.min(8, paso * 0.2)} fill={css(color === "varios" ? colorNumero(i) : color)} className="transition-opacity hover:opacity-80">
                <title>{`${barra.etiqueta}: ${formatear(barra.valor)}${barra.detalle ? ` · ${barra.detalle}` : ""}`}</title>
              </rect>
              {i % cadaCuanto === 0 && (
                <text x={x + paso * 0.35} y={ALTO - 10} textAnchor="middle" className="fill-texto-suave text-[10px]">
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
