import type { EstadoEmpresa } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

export type Empresa = {
  id: string;
  nombre: string;
  ruc: string;
  subdominio: string;
  estado: EstadoEmpresa;
  planId: string;
  plan: string;
  /** Cuántas canchas permite su plan. */
  maxCanchas: number;
  maxPersonal: number;
  nombreBase: string;
  colorMarca: string | null;
  /** Clave del logo en el almacén de archivos, o `null` si usa sus iniciales. */
  logoClave: string | null;
  creadoEn: Date;
};

const TRANSICIONES: Record<EstadoEmpresa, readonly EstadoEmpresa[]> = {
  preparando: ["activa", "con_error"],
  con_error: ["activa"],
  activa: ["suspendida"],
  suspendida: ["activa"],
};

/** Valida que la empresa pueda pasar al estado pedido. */
export function validarTransicion(actual: EstadoEmpresa, nuevo: EstadoEmpresa): void {
  if (!TRANSICIONES[actual].includes(nuevo)) {
    throw new ErrorDeNegocio("transicion_invalida", "Esta acción no se puede hacer en el estado actual de la empresa.");
  }
}

/** Marca de la empresa para sus correos. El logo necesita la dirección completa. */
export function marcaDe(empresa: Pick<Empresa, "nombre" | "colorMarca" | "logoClave">, direccion: string) {
  return {
    nombre: empresa.nombre,
    color: empresa.colorMarca,
    logoUrl: empresa.logoClave ? `${direccion}/api/archivos/${empresa.logoClave}` : null,
  };
}

/** Nombre de la base de una empresa: `canchas-lima` da `pf_canchas_lima`. */
export function nombreDeBase(subdominio: string): string {
  return `pf_${subdominio.replaceAll("-", "_")}`;
}
