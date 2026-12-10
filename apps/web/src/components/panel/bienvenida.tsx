import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type BienvenidaProps = {
  /** Línea pequeña de arriba, por ejemplo la fecha. */
  antetitulo: string;
  titulo: string;
  descripcion?: ReactNode;
  accesos?: readonly { href: string; nombre: string; icono: LucideIcon }[];
  datos?: readonly { nombre: string; valor: ReactNode }[];
  etiqueta?: string;
};

/** Banner de inicio de cada dashboard: degradado de la marca con accesos rápidos y 2 o 3 datos. */
export function Bienvenida({ antetitulo, titulo, descripcion, accesos = [], datos = [], etiqueta = "Resumen del día" }: BienvenidaProps) {
  return (
    <section aria-label={etiqueta} className="degradado-bienvenida relative overflow-hidden rounded-tarjeta p-6 text-white shadow-flotante sm:p-7">
      <span className="pointer-events-none absolute -right-16 -bottom-24 size-64 rounded-full border-[28px] border-white/10" aria-hidden="true" />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-sm font-medium text-white/80 first-letter:uppercase">{antetitulo}</p>
          <p className="mt-1 font-titulo text-2xl font-semibold sm:text-[1.75rem]">{titulo}</p>
          {descripcion && <p className="mt-1 text-sm text-white/80">{descripcion}</p>}
          {accesos.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {accesos.map(({ href, nombre, icono: Icono }) => (
                <Link key={href} href={href} className="inline-flex h-9 items-center gap-2 rounded-control bg-white/15 px-3.5 text-sm font-semibold backdrop-blur transition-colors hover:bg-white hover:text-[#4f46c8] focus-visible:outline-white">
                  <Icono className="size-4" aria-hidden="true" />
                  {nombre}
                </Link>
              ))}
            </div>
          )}
        </div>
        {datos.length > 0 && (
          <dl className="grid grid-cols-3 gap-2 sm:gap-3">
            {datos.map((dato) => (
              <div key={dato.nombre} className="rounded-xl bg-white/12 px-3 py-2.5 backdrop-blur sm:px-4">
                <dt className="text-xs text-white/80">{dato.nombre}</dt>
                <dd className="mt-0.5 font-titulo text-lg font-semibold tabular-nums">{dato.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
