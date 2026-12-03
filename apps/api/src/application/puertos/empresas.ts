import type { EditarEmpresa, EstadoEmpresa, PlanResumen } from "@pichangaflow/shared";
import type { Empresa } from "../../domain/empresa/empresa";

export type NuevaEmpresa = {
  nombre: string;
  ruc: string;
  subdominio: string;
  planId: string;
  nombreBase: string;
  colorMarca: string | null;
};

export interface RepositorioEmpresas {
  listar(buscar?: string): Promise<Empresa[]>;
  buscarPorId(id: string): Promise<Empresa | null>;
  buscarPorSubdominio(subdominio: string): Promise<Empresa | null>;
  /** Lanza `ErrorDeNegocio` si el subdominio o el RUC ya existen. */
  crear(empresa: NuevaEmpresa): Promise<Empresa>;
  actualizar(id: string, cambios: EditarEmpresa): Promise<Empresa>;
  cambiarEstado(id: string, estado: EstadoEmpresa): Promise<Empresa>;
  /** Cambios que hace el Admin de empresa en su marca. */
  actualizarMarca(id: string, cambios: CambiosMarca): Promise<Empresa>;
}

export type CambiosMarca = {
  nombre?: string;
  colorMarca?: string | null;
  logoClave?: string | null;
};

export interface RepositorioPlanes {
  listar(): Promise<PlanResumen[]>;
}

export interface AprovisionadorBases {
  /** Crea y migra la base de la empresa. Se puede repetir sin duplicar nada. */
  preparar(empresa: Empresa): Promise<void>;
}

export type EventoAuditoria = {
  usuarioId: string;
  accion: string;
  antes?: unknown;
  despues?: unknown;
  ip: string;
};

export interface Auditoria {
  registrar(evento: EventoAuditoria): Promise<void>;
}
