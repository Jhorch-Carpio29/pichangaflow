import { MIGRACIONES_CONTROL } from "../../../../../db/migrations/control";
import { MIGRACIONES_EMPRESA } from "../../../../../db/migrations/tenant";
import type { Migracion } from "../../../../../db/migrations/tipos";
import type { ConexionSql } from "./conexion";

/** Aplica en orden las migraciones pendientes. Cada base guarda las que ya tiene. */
async function aplicarPendientes(sql: ConexionSql, migraciones: readonly Migracion[]): Promise<number[]> {
  await sql`
    create table if not exists migracion_aplicada (
      version integer primary key,
      nombre text not null,
      aplicada_en timestamptz not null default now()
    )
  `;

  const filas = await sql<{ version: number }[]>`select version from migracion_aplicada`;
  const aplicadas = new Set(filas.map((fila) => fila.version));
  const pendientes = migraciones.filter((migracion) => !aplicadas.has(migracion.version));

  for (const migracion of pendientes) {
    await sql.begin(async (transaccion) => {
      await transaccion.unsafe(migracion.sql);
      await transaccion`insert into migracion_aplicada (version, nombre) values (${migracion.version}, ${migracion.nombre})`;
    });
  }

  return pendientes.map((migracion) => migracion.version);
}

export function migrarBaseControl(sql: ConexionSql): Promise<number[]> {
  return aplicarPendientes(sql, MIGRACIONES_CONTROL);
}

/** Migra la base de una empresa y deja su versión registrada en la base de control. */
export async function migrarBaseEmpresa(sqlEmpresa: ConexionSql, sqlControl: ConexionSql, empresaId: string): Promise<number[]> {
  const nuevas = await aplicarPendientes(sqlEmpresa, MIGRACIONES_EMPRESA);

  for (const { version } of MIGRACIONES_EMPRESA) {
    await sqlControl`
      insert into version_migracion (empresa_id, version) values (${empresaId}, ${version})
      on conflict do nothing
    `;
  }

  return nuevas;
}
