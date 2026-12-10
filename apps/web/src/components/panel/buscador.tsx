"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import Link from "next/link";
import { CornerDownLeft, Search } from "lucide-react";
import { Dialog } from "radix-ui";
import type { MenuRol, OpcionMenu } from "@/config/menus";
import { cn } from "@/lib/cn";

type BuscadorProps = {
  menu: MenuRol;
  alElegir?: (opcion: OpcionMenu, evento: MouseEvent<HTMLAnchorElement>) => void;
};

/** Sin tildes ni mayúsculas: "Gestión" se encuentra escribiendo "gestion". */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Ir a cualquier pantalla del rol escribiendo su nombre (Ctrl + K). Se usa solo con el teclado. */
export function Buscador({ menu, alElegir }: BuscadorProps) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const lista = useRef<HTMLUListElement>(null);

  useEffect(() => {
    function alPulsar(evento: globalThis.KeyboardEvent) {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        setAbierto((actual) => !actual);
      }
    }
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  const resultados = useMemo(() => {
    const buscado = normalizar(texto);
    const todas = menu.grupos.flatMap((grupo) => grupo.opciones.map((opcion) => ({ opcion, grupo: grupo.titulo })));
    if (!buscado) return todas;
    // Primero las que coinciden por su nombre; luego las que solo coinciden por su grupo.
    const porNombre = todas.filter(({ opcion }) => normalizar(opcion.nombre).includes(buscado));
    const porGrupo = todas.filter(({ opcion, grupo }) => !porNombre.some((otra) => otra.opcion === opcion) && normalizar(grupo).includes(buscado));
    return [...porNombre, ...porGrupo];
  }, [menu, texto]);

  const enlaces = () => Array.from(lista.current?.querySelectorAll("a") ?? []);

  function moverCon(evento: KeyboardEvent<HTMLElement>) {
    const todos = enlaces();
    const posicion = todos.indexOf(document.activeElement as HTMLAnchorElement);
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      todos[Math.min(posicion + 1, todos.length - 1)]?.focus();
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      if (posicion <= 0) document.getElementById("buscador-pantallas")?.focus();
      else todos[posicion - 1]?.focus();
    } else if (evento.key === "Enter" && posicion === -1) {
      evento.preventDefault();
      todos[0]?.click();
    }
  }

  return (
    <Dialog.Root
      open={abierto}
      onOpenChange={(valor) => {
        setAbierto(valor);
        if (!valor) setTexto("");
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="flex h-10 items-center gap-2.5 rounded-control text-sm text-texto-suave transition-colors hover:text-texto sm:w-64 sm:border sm:border-borde sm:bg-superficie sm:px-3 sm:shadow-tarjeta"
        >
          <Search className="size-[1.15rem] shrink-0" aria-hidden="true" />
          <span className="max-sm:sr-only">Buscar pantalla</span>
          <kbd className="ml-auto hidden rounded-md border border-borde bg-fondo px-1.5 py-0.5 font-sans text-[0.6875rem] font-medium sm:inline">Ctrl K</kbd>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-texto/40 backdrop-blur-[2px]" />
        <Dialog.Content
          onKeyDown={moverCon}
          className="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-tarjeta border border-borde bg-superficie shadow-elevada"
        >
          <Dialog.Title className="sr-only">Buscar pantalla</Dialog.Title>
          <Dialog.Description className="sr-only">Escribe el nombre de una pantalla y pulsa Enter para ir.</Dialog.Description>
          <div className="flex items-center gap-3 border-b border-borde px-4">
            <Search className="size-5 shrink-0 text-texto-suave" aria-hidden="true" />
            <label htmlFor="buscador-pantallas" className="sr-only">
              Nombre de la pantalla
            </label>
            <input
              id="buscador-pantallas"
              type="search"
              autoComplete="off"
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              placeholder="Ir a… (tienda, reportes, caja)"
              className="h-14 flex-1 bg-transparent text-base text-texto outline-none placeholder:text-texto-suave"
            />
          </div>
          {resultados.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-texto-suave" role="status">
              Sin resultados para “{texto}”.
            </p>
          ) : (
            <ul ref={lista} className="max-h-80 overflow-y-auto p-2" aria-label="Pantallas">
              {resultados.map(({ opcion, grupo }) => {
                const Icono = opcion.icono;
                return (
                  <li key={opcion.destino}>
                    <Link
                      href={opcion.destino}
                      onClick={(evento) => {
                        alElegir?.(opcion, evento);
                        setAbierto(false);
                        setTexto("");
                      }}
                      className={cn(
                        "group flex items-center gap-3 rounded-control px-3 py-2.5 text-sm outline-none",
                        "hover:bg-marca-suave focus-visible:bg-marca-suave focus-visible:outline-none",
                      )}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-fondo text-texto-suave group-hover:bg-superficie group-hover:text-marca group-focus-visible:bg-superficie group-focus-visible:text-marca">
                        <Icono className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-texto">{opcion.nombre}</span>
                        <span className="block truncate text-xs text-texto-suave">{grupo}</span>
                      </span>
                      <CornerDownLeft className="size-4 text-marca opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
