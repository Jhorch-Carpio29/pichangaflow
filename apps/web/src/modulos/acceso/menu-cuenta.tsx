"use client";

import { useRouter } from "next/navigation";
import { LogOut, MonitorSmartphone, UserRound } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Boton } from "@/components/ui/boton";
import { useSalir, useSalirDeTodo } from "./api";

const OPCION = "flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm text-texto outline-none select-none data-highlighted:bg-marca-suave data-highlighted:text-marca-fuerte [&_svg]:size-4";

/** Opciones de la cuenta: cerrar esta sesión o todas. */
export function MenuCuenta() {
  const router = useRouter();
  const salir = useSalir();
  const salirDeTodo = useSalirDeTodo();
  const alTerminar = { onSuccess: () => router.replace("/ingresar") };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Boton variante="fantasma" tamano="icono" aria-label="Opciones de mi cuenta" title="Mi cuenta" cargando={salir.isPending || salirDeTodo.isPending}>
          {!(salir.isPending || salirDeTodo.isPending) && <UserRound />}
        </Boton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 min-w-56 rounded-control border border-borde bg-superficie p-1 shadow-elevada">
          <DropdownMenu.Item className={OPCION} onSelect={() => salir.mutate(undefined, alTerminar)}>
            <LogOut aria-hidden="true" />
            Cerrar sesión
          </DropdownMenu.Item>
          <DropdownMenu.Item className={OPCION} onSelect={() => salirDeTodo.mutate(undefined, alTerminar)}>
            <MonitorSmartphone aria-hidden="true" />
            Cerrar sesión en todos los equipos
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
