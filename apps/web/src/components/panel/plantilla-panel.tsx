"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { MenuRol, OpcionMenu } from "@/config/menus";
import { BarraSuperior, type UsuarioPanel } from "./barra-superior";
import { MenuFijo, MenuMovil, type MarcaMenu } from "./menu-lateral";

type PlantillaPanelProps = {
  menu: MenuRol;
  rutaActual: string;
  titulo: string;
  usuario: UsuarioPanel;
  acciones?: ReactNode;
  alElegir?: (opcion: OpcionMenu, evento: MouseEvent<HTMLAnchorElement>) => void;
  /** En los paneles de un complejo, su nombre y su logo. */
  marca?: MarcaMenu;
  children: ReactNode;
};

/** Encabezado de cada pantalla: dónde está (grupo del menú) y su título, el único `h1`. */
function EncabezadoPagina({ menu, rutaActual, titulo }: Pick<PlantillaPanelProps, "menu" | "rutaActual" | "titulo">) {
  const grupo = menu.grupos.find((opciones) => opciones.opciones.some((opcion) => opcion.destino === rutaActual))?.titulo;

  return (
    <div className="mb-6">
      <nav aria-label="Ubicación">
        <ol className="flex items-center gap-1.5 text-xs font-medium text-texto-suave">
          <li>{menu.nombreRol}</li>
          {grupo && (
            <li className="flex items-center gap-1.5">
              <ChevronRight className="size-3.5" aria-hidden="true" />
              {grupo}
            </li>
          )}
        </ol>
      </nav>
      <h1 className="mt-1 font-titulo text-2xl font-semibold text-texto">{titulo}</h1>
    </div>
  );
}

/** Plantilla común a los paneles de los 5 roles. */
export function PlantillaPanel({ menu, rutaActual, titulo, usuario, acciones, alElegir, marca, children }: PlantillaPanelProps) {
  const [menuAbierto, setMenuAbierto] = useState(false);

  return (
    <div className="flex min-h-dvh">
      <MenuFijo menu={menu} rutaActual={rutaActual} alElegir={alElegir} marca={marca} />
      <MenuMovil menu={menu} rutaActual={rutaActual} alElegir={alElegir} marca={marca} abierto={menuAbierto} alCambiarAbierto={setMenuAbierto} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraSuperior menu={menu} usuario={usuario} acciones={acciones} alAbrirMenu={() => setMenuAbierto(true)} alElegir={alElegir} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-10 sm:px-6">
          <EncabezadoPagina menu={menu} rutaActual={rutaActual} titulo={titulo} />
          {children}
        </main>
      </div>
    </div>
  );
}
