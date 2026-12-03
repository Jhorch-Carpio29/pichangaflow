import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "./conexion";

export type BaseEmpresa = PostgresJsDatabase;

/** Una transacción dentro de la base de la empresa, ya con la empresa fijada. */
export type TransaccionEmpresa = Parameters<Parameters<BaseEmpresa["transaction"]>[0]>[0];

/**
 * Abre conexiones a las bases de empresa (`pf_<subdominio>`) solo cuando se usan,
 * una por base, y las cierra todas al terminar la petición.
 */
export class ConexionesDeEmpresa {
  private readonly abiertas = new Map<string, { sql: ConexionSql; db: BaseEmpresa }>();

  constructor(private readonly cadenaDirecta: string) {}

  base(nombreBase: string): BaseEmpresa {
    const existente = this.abiertas.get(nombreBase);
    if (existente) return existente.db;

    const conexion = abrirConexion(cadenaParaBase(this.cadenaDirecta, nombreBase));
    const db = drizzle(conexion);
    this.abiertas.set(nombreBase, { sql: conexion, db });
    return db;
  }

  async cerrar(): Promise<void> {
    await Promise.all([...this.abiertas.values()].map(({ sql: conexion }) => conexion.end({ timeout: 5 })));
    this.abiertas.clear();
  }
}

/**
 * Corre el trabajo en una transacción con el rol `pf_empresa` (que no se salta la RLS)
 * y con `app.empresa_id` fijado. Es la segunda barrera entre empresas.
 */
export function enEmpresa<Resultado>(db: BaseEmpresa, empresaId: string, trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>): Promise<Resultado> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role pf_empresa`);
    await tx.execute(sql`select set_config('app.empresa_id', ${empresaId}, true)`);
    return trabajo(tx);
  });
}
