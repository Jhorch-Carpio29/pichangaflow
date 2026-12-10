"use client";

import type { ComponentProps } from "react";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Logo } from "@/components/marca/logo";
import { LogoEmpresa } from "@/components/marca/logo-empresa";
import { cn } from "@/lib/cn";
import { NavegacionMenu } from "./navegacion-menu";
import { useMenuContraido } from "./use-menu-contraido";

type PropsNavegacion = ComponentProps<typeof NavegacionMenu>;

/** Marca del complejo: en sus paneles reemplaza a la de PichangaFlow. */
export type MarcaMenu = { nombre: string; logoUrl: string | null };

type MenuFijoProps = Omit<PropsNavegacion, "contraido"> & { marca?: MarcaMenu };

function MarcaDelMenu({ marca, contraido = false }: { marca?: MarcaMenu; contraido?: boolean }) {
  if (!marca) return <Logo soloSimbolo={contraido} />;

  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <LogoEmpresa nombre={marca.nombre} logoUrl={marca.logoUrl} tamano="sm" />
      <span className={cn("truncate font-titulo text-base font-semibold text-texto", contraido && "sr-only")}>{marca.nombre}</span>
    </span>
  );
}

/** Menú de computadora: fijo a la izquierda y contraíble. */
export function MenuFijo({ marca, ...props }: MenuFijoProps) {
  const { contraido, alternar } = useMenuContraido();
  const IconoAlternar = contraido ? PanelLeftOpen : PanelLeftClose;
  const textoAlternar = contraido ? "Expandir menú" : "Contraer menú";

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-borde bg-superficie transition-[width] duration-200 lg:flex",
        contraido ? "w-19" : "w-66",
      )}
    >
      <div className={cn("flex h-16 shrink-0 items-center", contraido ? "justify-center" : "px-6")}>
        <MarcaDelMenu marca={marca} contraido={contraido} />
      </div>
      <NavegacionMenu {...props} contraido={contraido} />
      <div className="shrink-0 border-t border-borde p-3">
        <button
          type="button"
          onClick={alternar}
          aria-label={textoAlternar}
          title={textoAlternar}
          className={cn(
            "flex h-10 w-full items-center gap-3 rounded-control px-3 text-sm font-medium text-texto-suave transition-colors hover:bg-fondo hover:text-texto",
            contraido && "justify-center px-0",
          )}
        >
          <IconoAlternar className="size-4.5 shrink-0" aria-hidden="true" />
          {!contraido && <span>Contraer menú</span>}
        </button>
      </div>
    </aside>
  );
}

type MenuMovilProps = MenuFijoProps & {
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
};

/** Menú de celular: panel deslizable que se cierra al elegir una opción. */
export function MenuMovil({ abierto, alCambiarAbierto, alElegir, marca, ...props }: MenuMovilProps) {
  return (
    <Dialog.Root open={abierto} onOpenChange={alCambiarAbierto}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-texto/40 backdrop-blur-[2px] lg:hidden" />
        <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-superficie shadow-elevada lg:hidden">
          <Dialog.Title className="sr-only">Menú principal</Dialog.Title>
          <Dialog.Description className="sr-only">Opciones de navegación</Dialog.Description>
          <div className="flex h-16 shrink-0 items-center justify-between px-5">
            <MarcaDelMenu marca={marca} />
            <Dialog.Close
              aria-label="Cerrar menú"
              className="grid size-9 place-items-center rounded-control text-texto-suave transition-colors hover:bg-fondo hover:text-texto"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <NavegacionMenu
            {...props}
            alElegir={(opcion, evento) => {
              alElegir?.(opcion, evento);
              alCambiarAbierto(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
