"use client";

import type { CSSProperties, ReactNode } from "react";
import { esquemaEmpresaPublica, type EmpresaPublica } from "@pichangaflow/shared";
import { useQuery } from "@tanstack/react-query";
import { PantallaMensaje } from "@/components/marca/pantalla-mensaje";
import { Boton } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { ErrorApi, pedirApi } from "@/lib/api";

/** La empresa del subdominio actual. */
export function useEmpresaActual() {
  return useQuery({
    queryKey: ["empresa-actual"],
    queryFn: () => pedirApi("/api/empresa-actual", { esquema: esquemaEmpresaPublica }),
    staleTime: 5 * 60_000,
  });
}

/** El color de la empresa reemplaza al de PichangaFlow dentro de sus pantallas. */
export function estiloDeMarca(colorMarca: string | null): CSSProperties | undefined {
  return colorMarca ? ({ "--marca": colorMarca, "--marca-fuerte": colorMarca } as CSSProperties) : undefined;
}

function direccionPrincipal() {
  const { protocol, host } = window.location;
  return `${protocol}//${host.split(".").slice(1).join(".")}`;
}

/** Avisos cuando el complejo no atiende: suspendido, inexistente o con un fallo temporal. */
function AvisoDelComplejo({ error }: { error: Error }) {
  const codigo = error instanceof ErrorApi ? error.codigo : "";

  if (codigo === "empresa_suspendida") {
    return (
      <PantallaMensaje titulo="Servicio suspendido" descripcion={error.message}>
        <p className="text-sm text-texto-suave">Si eres el responsable, comunícate con PichangaFlow.</p>
      </PantallaMensaje>
    );
  }

  if (codigo === "empresa_no_encontrada") {
    return (
      <PantallaMensaje titulo="Complejo no encontrado" descripcion="Revisa que la dirección esté bien escrita.">
        <Boton onClick={() => window.location.assign(direccionPrincipal())}>Ir al inicio</Boton>
      </PantallaMensaje>
    );
  }

  return (
    <PantallaMensaje titulo="No pudimos cargar este complejo" descripcion="Es un problema temporal. Vuelve a intentarlo en unos minutos.">
      <Boton onClick={() => window.location.reload()}>Volver a intentar</Boton>
    </PantallaMensaje>
  );
}

/** Carga la empresa del subdominio y aplica su color. Mientras tanto, o si falla, muestra lo que corresponde. */
export function ConMarcaDelComplejo({ children }: { children: (empresa: EmpresaPublica) => ReactNode }) {
  const { data: empresa, error } = useEmpresaActual();

  if (error) return <AvisoDelComplejo error={error} />;

  if (!empresa) {
    return (
      <div className="grid min-h-dvh place-items-center p-6" aria-busy="true">
        <Esqueleto className="h-48 w-full max-w-sm" />
      </div>
    );
  }

  return <div style={estiloDeMarca(empresa.colorMarca)}>{children(empresa)}</div>;
}
