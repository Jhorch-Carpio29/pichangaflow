import { AsyncLocalStorage } from "node:async_hooks";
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
  const lectura = lecturaEnCurso.getStore();
  if (lectura?.db === db) {
    // La única conexión ya está tomada por la lectura: otra empresa en ella se quedaría esperando.
    if (lectura.empresaId !== empresaId) throw new Error("Una lectura agrupada es de una sola empresa.");
    return trabajo(lectura.tx);
  }

  return db.transaction(async (tx) => {
    // Rol y empresa en un solo viaje a la base: cada viaje a Neon cuesta cerca de 100 ms.
    await tx.execute(sql`select set_config('role', 'pf_empresa', true), set_config('app.empresa_id', ${empresaId}, true)`);
    return trabajo(tx);
  });
}

/** La lectura agrupada en curso, si la hay: los repositorios de esa empresa la comparten. */
const lecturaEnCurso = new AsyncLocalStorage<{ db: BaseEmpresa; empresaId: string; tx: TransaccionEmpresa }>();

/**
 * Agrupa varias lecturas en una sola transacción: las consultas viajan juntas a la base
 * en vez de abrir una transacción cada una. Solo para leer: dentro no se escribe.
 */
export function enUnaLectura<Resultado>(db: BaseEmpresa, empresaId: string, trabajo: () => Promise<Resultado>): Promise<Resultado> {
  if (lecturaEnCurso.getStore()) return trabajo();
  return enEmpresa(db, empresaId, (tx) => lecturaEnCurso.run({ db, empresaId, tx }, trabajo));
}
