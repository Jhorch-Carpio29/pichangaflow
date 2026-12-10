import type { MouseEvent, ReactNode } from "react";
import { Menu } from "lucide-react";
import { Boton } from "@/components/ui/boton";
import type { MenuRol, OpcionMenu } from "@/config/menus";
import { inicialesDe } from "@/lib/iniciales";
import { BotonTema } from "./boton-tema";
import { Buscador } from "./buscador";

export type UsuarioPanel = { nombre: string; detalle: string };

type BarraSuperiorProps = {
  menu: MenuRol;
  usuario: UsuarioPanel;
  acciones?: ReactNode;
  alAbrirMenu: () => void;
  alElegir?: (opcion: OpcionMenu, evento: MouseEvent<HTMLAnchorElement>) => void;
};

/** Barra flotante sobre el fondo: buscador, avisos y cuenta. El título va en el encabezado de la página. */
export function BarraSuperior({ menu, usuario, acciones, alAbrirMenu, alElegir }: BarraSuperiorProps) {
  return (
    <header className="sticky top-0 z-30 bg-fondo/85 px-4 pt-3 backdrop-blur-md sm:px-6">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-2">
        <Boton variante="fantasma" tamano="icono" className="lg:hidden" aria-label="Abrir menú" onClick={alAbrirMenu}>
          <Menu />
        </Boton>
        <Buscador menu={menu} alElegir={alElegir} />
        <div className="flex-1" />
        <BotonTema />
        {acciones}
        <div className="ml-1 flex items-center gap-2.5 border-l border-borde pl-3">
          <span className="relative grid size-9 shrink-0 place-items-center rounded-full degradado-marca text-sm font-semibold text-white shadow-marca" aria-hidden="true">
            {inicialesDe(usuario.nombre)}
            <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-fondo bg-exito" />
          </span>
          <div className="hidden leading-tight md:block">
            <p className="max-w-44 truncate text-sm font-semibold text-texto">{usuario.nombre}</p>
            <p className="text-xs text-texto-suave">{usuario.detalle}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
