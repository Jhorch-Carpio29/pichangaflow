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

  // Al llegar la campana (versión 8), se anotan los clientes que ya reservaron aquí para su historial.
  if (nuevas.includes(VERSION_AVISOS)) await anotarClientes(sqlEmpresa, sqlControl, empresaId);

  return nuevas;
}

const VERSION_AVISOS = 8;

/** Copia a `cliente_empresa` quién reservó o pidió un evento en esta empresa. Se puede repetir sin duplicar. */
export async function anotarClientes(sqlEmpresa: ConexionSql, sqlControl: ConexionSql, empresaId: string): Promise<number> {
  const filas = await sqlEmpresa<{ usuario_id: string; primera: Date }[]>`
    select usuario_id, min(creado_en) as primera from (
      select usuario_id, creada_en as creado_en from reserva where usuario_id is not null
      union all
      select usuario_id, creado_en from evento where usuario_id is not null
    ) clientes group by usuario_id
  `;
  if (filas.length === 0) return 0;
  const anotadas = await sqlControl`
    insert into cliente_empresa (usuario_id, empresa_id, reservo_en)
    select u.id, ${empresaId}, f.primera
    from jsonb_to_recordset(${sqlControl.json(filas.map(({ usuario_id, primera }) => ({ usuario_id, primera })))}) as f(usuario_id uuid, primera timestamptz)
    join usuario u on u.id = f.usuario_id and u.eliminado_en is null
    on conflict (usuario_id, empresa_id) do nothing
  `;
  return anotadas.count;
}
