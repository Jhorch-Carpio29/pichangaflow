import type { DatosPlan, EditarEmpresa, EstadoEmpresa, PlanResumen } from "@pichangaflow/shared";
import { asc, desc, eq, ilike, or } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Auditoria, CambiosMarca, EventoAuditoria, NuevaEmpresa, RepositorioEmpresas, RepositorioPlanes } from "../../application/puertos/empresas";
import type { Empresa } from "../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../domain/errores";
import { auditoriaGlobal, empresa, plan } from "./esquema-control";

type BaseDatos = PostgresJsDatabase;

const VALOR_DUPLICADO = "23505";

const CAMPOS_EMPRESA = {
  id: empresa.id,
  nombre: empresa.nombre,
  ruc: empresa.ruc,
  subdominio: empresa.subdominio,
  estado: empresa.estado,
  planId: empresa.planId,
  plan: plan.nombre,
  maxCanchas: plan.maxCanchas,
  maxPersonal: plan.maxPersonal,
  nombreBase: empresa.nombreBase,
  colorMarca: empresa.colorMarca,
  logoClave: empresa.logoClave,
  creadoEn: empresa.creadoEn,
};

/** Convierte un valor duplicado de PostgreSQL en un error que el usuario entiende. */
function traducirDuplicado(error: unknown): unknown {
  const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string; constraint_name?: string };

  if (causa.code !== VALOR_DUPLICADO) return error;

  return causa.constraint_name?.includes("ruc")
    ? new ErrorDeNegocio("ruc_duplicado", "Ya existe una empresa con ese RUC.")
    : new ErrorDeNegocio("subdominio_duplicado", "Ese subdominio ya está en uso. Elige otro.");
}

const CAMPOS_PLAN = { id: plan.id, nombre: plan.nombre, precioMensual: plan.precioMensual, maxCanchas: plan.maxCanchas, maxPersonal: plan.maxPersonal };

function planDuplicado(error: unknown): unknown {
  const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
  return causa.code === VALOR_DUPLICADO ? new ErrorDeNegocio("plan_duplicado", "Ya existe un plan con ese nombre.") : error;
}

function escaparBusqueda(texto: string) {
  return texto.replace(/[\\%_]/g, "\\$&");
}

export class EmpresasPostgres implements RepositorioEmpresas {
  constructor(private readonly db: BaseDatos) {}

  private consulta() {
    return this.db.select(CAMPOS_EMPRESA).from(empresa).innerJoin(plan, eq(empresa.planId, plan.id));
  }

  async listar(buscar?: string): Promise<Empresa[]> {
    const patron = buscar ? `%${escaparBusqueda(buscar)}%` : null;
    const filtro = patron ? or(ilike(empresa.nombre, patron), ilike(empresa.ruc, patron), ilike(empresa.subdominio, patron)) : undefined;

    return this.consulta().where(filtro).orderBy(desc(empresa.creadoEn));
  }

  async buscarPorId(id: string): Promise<Empresa | null> {
    const [fila] = await this.consulta().where(eq(empresa.id, id)).limit(1);
    return fila ?? null;
  }

  async buscarPorSubdominio(subdominio: string): Promise<Empresa | null> {
    const [fila] = await this.consulta().where(eq(empresa.subdominio, subdominio)).limit(1);
    return fila ?? null;
  }

  private async recargar(id: string): Promise<Empresa> {
    const fila = await this.buscarPorId(id);
    if (!fila) throw new Error("La empresa desapareció durante la operación");
    return fila;
  }

  async crear(datos: NuevaEmpresa): Promise<Empresa> {
    try {
      const [creada] = await this.db
        .insert(empresa)
        .values({ ...datos, estado: "preparando" })
        .returning({ id: empresa.id });

      return await this.recargar(creada?.id ?? "");
    } catch (error) {
      throw traducirDuplicado(error);
    }
  }

  async actualizar(id: string, cambios: EditarEmpresa): Promise<Empresa> {
    try {
      if (Object.keys(cambios).length > 0) await this.db.update(empresa).set(cambios).where(eq(empresa.id, id));
      return await this.recargar(id);
    } catch (error) {
      throw traducirDuplicado(error);
    }
  }

  async cambiarEstado(id: string, estado: EstadoEmpresa): Promise<Empresa> {
    await this.db.update(empresa).set({ estado }).where(eq(empresa.id, id));
    return this.recargar(id);
  }

  async actualizarMarca(id: string, cambios: CambiosMarca): Promise<Empresa> {
    if (Object.keys(cambios).length > 0) await this.db.update(empresa).set(cambios).where(eq(empresa.id, id));
    return this.recargar(id);
  }
}

export class PlanesPostgres implements RepositorioPlanes {
  constructor(private readonly db: BaseDatos) {}

  listar(): Promise<PlanResumen[]> {
    return this.db.select(CAMPOS_PLAN).from(plan).orderBy(asc(plan.precioMensual), asc(plan.nombre));
  }

  async crear(datos: DatosPlan): Promise<PlanResumen> {
    try {
      const [fila] = await this.db.insert(plan).values(datos).returning(CAMPOS_PLAN);
      return fila as PlanResumen;
    } catch (error) {
      throw planDuplicado(error);
    }
  }

  async editar(id: string, datos: DatosPlan): Promise<PlanResumen | null> {
    try {
      const [fila] = await this.db.update(plan).set(datos).where(eq(plan.id, id)).returning(CAMPOS_PLAN);
      return fila ?? null;
    } catch (error) {
      throw planDuplicado(error);
    }
  }
}

export class AuditoriaPostgres implements Auditoria {
  constructor(private readonly db: BaseDatos) {}

  async registrar(evento: EventoAuditoria): Promise<void> {
    await this.db.insert(auditoriaGlobal).values(evento);
  }
}
