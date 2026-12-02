import type { ComponentProps } from "react";
import type { EstadoEmpresa } from "@pichangaflow/shared";
import { Etiqueta } from "@/components/ui/etiqueta";

const ESTADOS: Record<EstadoEmpresa, { nombre: string; tono: ComponentProps<typeof Etiqueta>["tono"] }> = {
  activa: { nombre: "Activa", tono: "exito" },
  preparando: { nombre: "Preparando", tono: "info" },
  suspendida: { nombre: "Suspendida", tono: "aviso" },
  con_error: { nombre: "Con error", tono: "error" },
};

export function EstadoEmpresaEtiqueta({ estado }: { estado: EstadoEmpresa }) {
  const { nombre, tono } = ESTADOS[estado];

  return <Etiqueta tono={tono}>{nombre}</Etiqueta>;
}
