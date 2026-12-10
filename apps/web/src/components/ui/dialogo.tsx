"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";

export const CerrarDialogo = Dialog.Close;

type DialogoProps = {
  /** El botón que lo abre. Puede faltar si se abre desde fuera con `abierto`. */
  disparador?: ReactNode;
  titulo: string;
  descripcion?: string;
  /** Opcional: para abrirlo o cerrarlo desde fuera, por ejemplo al guardar. */
  abierto?: boolean;
  alCambiarAbierto?: (abierto: boolean) => void;
  /** Los formularios largos piden un diálogo más ancho. */
  ancho?: "md" | "lg";
  children: ReactNode;
};

export function Dialogo({ disparador, titulo, descripcion, abierto, alCambiarAbierto, ancho = "md", children }: DialogoProps) {
  return (
    <Dialog.Root open={abierto} onOpenChange={alCambiarAbierto}>
      {disparador && <Dialog.Trigger asChild>{disparador}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-texto/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={`fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-tarjeta bg-superficie p-6 shadow-elevada sm:p-7 ${ancho === "lg" ? "max-w-xl" : "max-w-md"}`}
        >
          <Dialog.Title className="pr-8 font-titulo text-xl font-semibold text-texto">{titulo}</Dialog.Title>
          <Dialog.Description className={descripcion ? "mt-1 text-sm text-texto-suave" : "sr-only"}>
            {descripcion ?? titulo}
          </Dialog.Description>
          <div className="mt-5">{children}</div>
          <Dialog.Close
            aria-label="Cerrar"
            className="absolute top-5 right-5 grid size-8 place-items-center rounded-lg text-texto-suave transition-colors hover:bg-fondo hover:text-texto"
          >
            <X className="size-4" aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
