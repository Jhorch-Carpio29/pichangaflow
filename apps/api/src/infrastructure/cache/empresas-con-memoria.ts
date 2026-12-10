import type { EstadoEmpresa } from "@pichangaflow/shared";
import type { Empresa } from "../../domain/empresa/empresa";
import type { CambiosMarca, RepositorioEmpresas } from "../../application/puertos/empresas";
import { MemoriaConVencimiento } from "./memoria";

/** 15 s: tras suspender una empresa, ningún Worker la atiende más allá de ese tiempo. */
export const SEGUNDOS_EMPRESA = 15;

/** Compartida por todas las peticiones del mismo Worker (vive a nivel de módulo). */
const memoriaCompartida = new MemoriaConVencimiento<Empresa | null>(SEGUNDOS_EMPRESA * 1000);

/**
 * Envuelve el repositorio de empresas: cada petición dice su complejo por el subdominio,
 * y así esa búsqueda no va a la base de control en cada petición. También recuerda los
 * subdominios que no existen, para que pedir subdominios inventados no cargue la base.
 */
export class EmpresasConMemoria implements RepositorioEmpresas {
  constructor(
    private readonly base: RepositorioEmpresas,
    private readonly memoria: MemoriaConVencimiento<Empresa | null> = memoriaCompartida,
  ) {}

  listar(buscar?: string) {
    return this.base.listar(buscar);
  }

  buscarPorId(id: string) {
    return this.base.buscarPorId(id);
  }

  async buscarPorSubdominio(subdominio: string): Promise<Empresa | null> {
    const guardada = this.memoria.leer(subdominio);
    if (guardada !== undefined) return guardada;
    const empresa = await this.base.buscarPorSubdominio(subdominio);
    this.memoria.guardar(subdominio, empresa);
    return empresa;
  }

  async crear(...datos: Parameters<RepositorioEmpresas["crear"]>) {
    return this.olvidar(await this.base.crear(...datos));
  }

  async actualizar(id: string, cambios: Parameters<RepositorioEmpresas["actualizar"]>[1]) {
    this.olvidarId(id);
    return this.olvidar(await this.base.actualizar(id, cambios));
  }

  async cambiarEstado(id: string, estado: EstadoEmpresa) {
    return this.olvidar(await this.base.cambiarEstado(id, estado));
  }

  async actualizarMarca(id: string, cambios: CambiosMarca) {
    return this.olvidar(await this.base.actualizarMarca(id, cambios));
  }

  /** Olvida su subdominio (y el que tenía antes, si lo cambió). */
  private olvidar(empresa: Empresa): Empresa {
    this.memoria.olvidar(empresa.subdominio);
    this.olvidarId(empresa.id);
    return empresa;
  }

  private olvidarId(id: string) {
    this.memoria.olvidarSi((guardada) => guardada?.id === id);
  }
}
