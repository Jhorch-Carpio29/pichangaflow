import type { MouseEvent } from "react";
import Link from "next/link";
import type { MenuRol, OpcionMenu } from "@/config/menus";
import { cn } from "@/lib/cn";

/** Color del ícono de cada grupo del menú: ayuda a ubicar las secciones de un vistazo. */
const COLOR_GRUPO = ["text-violeta", "text-azul", "text-cian", "text-verde", "text-ambar", "text-coral"];

type NavegacionMenuProps = {
  menu: MenuRol;
  rutaActual: string;
  contraido?: boolean;
  /** Se llama al elegir una opción. */
  alElegir?: (opcion: OpcionMenu, evento: MouseEvent<HTMLAnchorElement>) => void;
};

export function NavegacionMenu({ menu, rutaActual, contraido = false, alElegir }: NavegacionMenuProps) {
  return (
    <nav aria-label={`Menú de ${menu.nombreRol}`} className="barra-fina flex-1 space-y-5 overflow-y-auto px-3.5 py-4">
      {menu.grupos.map((grupo, indice) => (
        <div key={grupo.titulo}>
          {contraido ? (
            <p className="sr-only">{grupo.titulo}</p>
          ) : (
            <p className="mb-1.5 flex items-center gap-2.5 px-3 text-[0.6875rem] font-semibold tracking-wider text-texto-suave uppercase">
              {grupo.titulo}
              <span className="h-px flex-1 bg-borde" aria-hidden="true" />
            </p>
          )}
          <ul className="space-y-1">
            {grupo.opciones.map((opcion) => {
              const activa = opcion.destino === rutaActual;
              const Icono = opcion.icono;

              return (
                <li key={opcion.destino}>
                  <Link
                    href={opcion.destino}
                    aria-current={activa ? "page" : undefined}
                    title={contraido ? opcion.nombre : undefined}
                    onClick={(evento) => alElegir?.(opcion, evento)}
                    className={cn(
                      "group flex h-10 items-center gap-3 rounded-control px-3 text-sm font-medium transition-all",
                      contraido && "justify-center px-0",
                      activa ? "degradado-marca text-white shadow-marca" : "text-texto hover:bg-fondo hover:text-marca-fuerte",
                    )}
                  >
                    <Icono className={cn("size-[1.15rem] shrink-0", !activa && COLOR_GRUPO[indice % COLOR_GRUPO.length])} aria-hidden="true" />
                    <span className={cn("truncate", contraido && "sr-only")}>{opcion.nombre}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
