"use client";

import { ExternalLink, Pencil, UserPlus } from "lucide-react";
import type { EmpresaResumen } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { CerrarDialogo, Dialogo } from "@/components/ui/dialogo";
import { useAccionEmpresa } from "./api";
import { FormularioEditarEmpresa } from "./formulario-empresa";
import { FormularioInvitarAdmin } from "./formulario-invitar-admin";

/** La dirección de la empresa, a partir de la dirección actual del panel. */
function direccionDe(subdominio: string) {
  const { protocol, host } = window.location;
  return `${protocol}//${subdominio}.${host.replace(/^admin\./, "")}`;
}

export function AccionesEmpresa({ empresa }: { empresa: EmpresaResumen }) {
  const accion = useAccionEmpresa(empresa.id);

  return (
    <div className="flex items-center justify-end gap-1">
      {empresa.estado === "activa" && (
        <Boton variante="fantasma" tamano="icono" aria-label={`Abrir ${empresa.nombre}`} title="Abrir" onClick={() => window.open(direccionDe(empresa.subdominio), "_blank", "noopener")}>
          <ExternalLink />
        </Boton>
      )}

      <Dialogo
        titulo={`Editar ${empresa.nombre}`}
        descripcion="El subdominio no se puede cambiar."
        disparador={
          <Boton variante="fantasma" tamano="icono" aria-label={`Editar ${empresa.nombre}`} title="Editar">
            <Pencil />
          </Boton>
        }
      >
        <FormularioEditarEmpresa empresa={empresa} />
      </Dialogo>

      {empresa.estado === "activa" && (
        <Dialogo
          titulo={`Admin de ${empresa.nombre}`}
          descripcion="Le enviaremos un enlace para crear su contraseña. Si ya tiene cuenta, solo le avisaremos."
          disparador={
            <Boton variante="fantasma" tamano="icono" aria-label={`Invitar al admin de ${empresa.nombre}`} title="Invitar admin">
              <UserPlus />
            </Boton>
          }
        >
          <FormularioInvitarAdmin empresaId={empresa.id} />
        </Dialogo>
      )}

      {empresa.estado === "activa" && (
        <Dialogo
          titulo={`Suspender ${empresa.nombre}`}
          descripcion="Su página mostrará un aviso y no aceptará reservas ni ventas. Sus datos se conservan."
          disparador={<Boton variante="secundario" tamano="sm">Suspender</Boton>}
        >
          <div className="flex justify-end gap-2">
            <CerrarDialogo asChild>
              <Boton variante="secundario">Cancelar</Boton>
            </CerrarDialogo>
            <CerrarDialogo asChild>
              <Boton variante="peligro" onClick={() => accion.mutate("suspender")}>Suspender</Boton>
            </CerrarDialogo>
          </div>
        </Dialogo>
      )}

      {empresa.estado === "suspendida" && (
        <Boton variante="secundario" tamano="sm" cargando={accion.isPending} onClick={() => accion.mutate("reactivar")}>
          Reactivar
        </Boton>
      )}

      {empresa.estado === "con_error" && (
        <Boton variante="secundario" tamano="sm" cargando={accion.isPending} onClick={() => accion.mutate("reintentar")}>
          Reintentar alta
        </Boton>
      )}

      {accion.error && (
        <Aviso tono="error" titulo={accion.error.message} className="fixed right-4 bottom-4 z-50 max-w-sm whitespace-normal bg-superficie text-left shadow-elevada" />
      )}
    </div>
  );
}
