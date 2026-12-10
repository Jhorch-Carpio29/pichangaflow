import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight } from "lucide-react";
import { DEGRADADO, PASTILLA, type Color } from "@/components/graficos/paleta";
import { cn } from "@/lib/cn";

type IndicadorProps = {
  titulo: string;
  valor: ReactNode;
  detalle?: ReactNode;
  icono: ReactNode;
  color: Color;
  /** "destacado": fondo en degradado y texto blanco. "claro": tarjeta blanca con ícono de color. */
  variante?: "destacado" | "claro";
  /** Cambio frente al periodo anterior, por ejemplo "+12 %". */
  tendencia?: { texto: string; sube: boolean };
  /** Gráfico pequeño abajo o a la derecha (mini línea o anillo). */
  grafico?: ReactNode;
  href?: string;
  className?: string;
};

/** Tarjeta de un número clave: ícono de color, valor grande, tendencia y un gráfico pequeño. */
export function Indicador({ titulo, valor, detalle, icono, color, variante = "claro", tendencia, grafico, href, className }: IndicadorProps) {
  const destacado = variante === "destacado";
  const contenido = (
    <>
      {destacado && <span className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-white/10" aria-hidden="true" />}
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("text-sm font-medium", destacado ? "text-white/85" : "text-texto-suave")}>{titulo}</p>
          <p className={cn("mt-2 font-titulo text-[1.75rem] leading-none font-bold tabular-nums", destacado ? "text-white" : "text-texto")}>{valor}</p>
        </div>
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl [&_svg]:size-5", destacado ? "bg-white/20 text-white" : PASTILLA[color])}>{icono}</span>
      </div>
      <div className="relative mt-3 flex items-end justify-between gap-3">
        <div className={cn("flex min-w-0 flex-wrap items-center gap-2 text-xs", destacado ? "text-white/85" : "text-texto-suave")}>
          {tendencia && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold",
                destacado ? "bg-white/20 text-white" : tendencia.sube ? "bg-exito-suave text-exito" : "bg-error-suave text-error",
              )}
            >
              {tendencia.sube ? <ArrowUpRight className="size-3.5" aria-hidden="true" /> : <ArrowDownRight className="size-3.5" aria-hidden="true" />}
              {tendencia.texto}
            </span>
          )}
          {detalle && <span className="truncate">{detalle}</span>}
          {href && <ChevronRight className="size-4" aria-hidden="true" />}
        </div>
        {grafico}
      </div>
    </>
  );
  const clases = cn(
    "relative block overflow-hidden rounded-tarjeta p-5",
    destacado ? cn(DEGRADADO[color], "shadow-flotante") : "border border-borde/70 bg-superficie shadow-tarjeta",
    className,
  );

  return href ? (
    <Link href={href} className={cn(clases, "transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-marca focus-visible:outline-none")}>
      {contenido}
    </Link>
  ) : (
    <div className={clases}>{contenido}</div>
  );
}
