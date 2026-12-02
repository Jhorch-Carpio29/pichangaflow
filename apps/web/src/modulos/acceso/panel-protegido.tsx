"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { PlantillaPanel } from "@/components/panel/plantilla-panel";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { destinoActivo, MENUS } from "@/config/menus";
import { ErrorApi } from "@/lib/api";
import { useSalir, useSesion } from "./api";

const MENU = MENUS["admin-global"];

export function PanelProtegido({ children }: { children: ReactNode }) {
  const router = useRouter();
  const ruta = usePathname();
  const sesion = useSesion();
  const salir = useSalir();
  const sinSesion = sesion.error instanceof ErrorApi && sesion.error.estado === 401;

  useEffect(() => {
    if (sinSesion) router.replace(`/ingresar?volver=${encodeURIComponent(ruta)}`);
  }, [sinSesion, router, ruta]);

  if (sesion.error && !sinSesion) {
    return (
      <main className="mx-auto max-w-md p-6">
        <Aviso tono="error" titulo="No pudimos abrir el panel">
          {sesion.error.message}
        </Aviso>
      </main>
    );
  }

  if (!sesion.data) {
    return (
      <>
        <div className="grid min-h-dvh place-items-center" aria-busy="true">
          <Esqueleto className="h-10 w-48" />
        </div>
        {/* Se monta oculto para que Next pueda validar la página. Sus datos siguen protegidos por el back. */}
        <div hidden>{children}</div>
      </>
    );
  }

  const activa = destinoActivo(MENU, ruta);

  return (
    <PlantillaPanel
      menu={MENU}
      rutaActual={activa?.destino ?? ruta}
      titulo={activa?.nombre ?? "Panel global"}
      usuario={{ nombre: sesion.data.nombre, detalle: MENU.nombreRol }}
      acciones={
        <Boton
          variante="fantasma"
          tamano="icono"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          cargando={salir.isPending}
          onClick={() => salir.mutate(undefined, { onSuccess: () => router.replace("/ingresar") })}
        >
          {!salir.isPending && <LogOut />}
        </Boton>
      }
    >
      {children}
    </PlantillaPanel>
  );
}
