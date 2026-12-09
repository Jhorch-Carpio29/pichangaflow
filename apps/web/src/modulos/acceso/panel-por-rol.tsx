"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Rol } from "@pichangaflow/shared";
import type { MarcaMenu } from "@/components/panel/menu-lateral";
import { PlantillaPanel } from "@/components/panel/plantilla-panel";
import { Aviso } from "@/components/ui/aviso";
import { Esqueleto } from "@/components/ui/esqueleto";
import { destinoActivo, INICIO_DE_ROL, MENU_DE_ROL, MENUS } from "@/config/menus";
import { ErrorApi } from "@/lib/api";
import { Campana } from "@/modulos/avisos/campana";
import { useSesion } from "./api";
import { MenuCuenta } from "./menu-cuenta";

type PanelPorRolProps = {
  /** Roles que pueden ver este panel. Los demás vuelven a su inicio. */
  roles: readonly Rol[];
  /** En un complejo, su marca reemplaza a la de PichangaFlow en el menú. */
  marca?: MarcaMenu;
  /** Solo en un complejo: la campana de avisos. */
  conCampana?: boolean;
  children: ReactNode;
};

function Cargando({ children }: { children: ReactNode }) {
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

/**
 * Plantilla de panel según el rol de la sesión. La pantalla solo decide qué mostrar:
 * el back valida rol y empresa en cada petición.
 */
export function PanelPorRol({ roles, marca, conCampana = false, children }: PanelPorRolProps) {
  const router = useRouter();
  const ruta = usePathname();
  const sesion = useSesion();
  const sinSesion = sesion.error instanceof ErrorApi && sesion.error.estado === 401;
  const rol = sesion.data?.rol;
  const menu = rol ? MENUS[MENU_DE_ROL[rol]] : null;
  const activa = menu ? destinoActivo(menu, ruta) : undefined;
  const fueraDeSuPanel = Boolean(rol && (!roles.includes(rol) || !activa));

  useEffect(() => {
    if (sinSesion) router.replace(`/ingresar?volver=${encodeURIComponent(ruta)}`);
    else if (rol && fueraDeSuPanel) router.replace(INICIO_DE_ROL[rol]);
  }, [sinSesion, rol, fueraDeSuPanel, router, ruta]);

  if (sesion.error && !sinSesion) {
    return (
      <main className="mx-auto max-w-md p-6">
        <Aviso tono="error" titulo="No pudimos abrir el panel">
          {sesion.error.message}
        </Aviso>
      </main>
    );
  }

  if (!sesion.data || !menu || !activa || fueraDeSuPanel) return <Cargando>{children}</Cargando>;

  return (
    <PlantillaPanel
      menu={menu}
      rutaActual={activa.destino}
      titulo={activa.nombre}
      usuario={{ nombre: sesion.data.nombre, detalle: menu.nombreRol }}
      acciones={
        <>
          {conCampana && <Campana />}
          <MenuCuenta />
        </>
      }
      marca={marca}
    >
      {!sesion.data.correoConfirmado && (
        <Aviso tono="aviso" titulo="Confirma tu correo" className="mb-5">
          Te enviamos un enlace al registrarte. Lo necesitas para reservar.
        </Aviso>
      )}
      {children}
    </PlantillaPanel>
  );
}
