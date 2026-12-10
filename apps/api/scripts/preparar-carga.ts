import type { DiaSemana } from "@pichangaflow/shared";
import { abrirConexion, cadenaParaBase, type ConexionSql } from "../src/infrastructure/base-de-datos/conexion";
import { ConexionesDeEmpresa } from "../src/infrastructure/base-de-datos/conexion-empresa";
import { migrarBaseEmpresa } from "../src/infrastructure/base-de-datos/migrador";
import { CanchasPostgres } from "../src/infrastructure/base-de-datos/repositorio-canchas";
import { HorarioPostgres } from "../src/infrastructure/base-de-datos/repositorio-horario";
import { PoliticasPostgres } from "../src/infrastructure/base-de-datos/repositorio-politicas";
import { HashPbkdf2 } from "../src/infrastructure/seguridad/hash-pbkdf2";
import { cargarEntornoLocal } from "./entorno-local";

const MAXIMO = 2000;
const SUBDOMINIO = "carga";
/** Prefijo de las bases de prueba: se pueden borrar sin riesgo. */
const BASE = "pfprueba_carga";
const DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 7];
const BASE_YA_EXISTE = "42P04";

/** Cuentas carga-001@pfprueba.pe … con la contraseña de `CLAVE_CARGA`. Repetirlo no cambia nada. */
async function crearClientes(sql: ConexionSql, clave: string, cantidad: number) {
  // El hash es lento a propósito (PBKDF2): se calcula una vez para todas las cuentas.
  const hashClave = await new HashPbkdf2().generar(clave);
  const filas = Array.from({ length: cantidad }, (_, indice) => {
    const numero = String(indice + 1).padStart(3, "0");
    return { correo: `carga-${numero}@pfprueba.pe`, hash_clave: hashClave, nombre: `Cliente de carga ${numero}`, correo_confirmado: true };
  });
  const creados = await sql`insert into usuario ${sql(filas)} on conflict (correo) do nothing returning id`;
  console.log(`Clientes: ${creados.length} nuevos, ${cantidad - creados.length} ya existían.`);
}

/** Complejo `carga` con 2 canchas, horario de 8:00 a 23:00, tarifas y Yape activo, en su propia base de prueba. */
async function crearComplejo(cadena: string, sql: ConexionSql) {
  const [existente] = await sql<{ id: string }[]>`select id from empresa where subdominio = ${SUBDOMINIO}`;
  if (existente) {
    console.log(`Complejo: "${SUBDOMINIO}" ya existe.`);
    return;
  }

  try {
    await sql.unsafe(`create database "${BASE}"`);
  } catch (error) {
    if ((error as { code?: string }).code !== BASE_YA_EXISTE) throw error;
  }

  const [empresa] = await sql<{ id: string }[]>`
    insert into empresa (nombre, ruc, subdominio, estado, plan_id, nombre_base)
    select 'Complejo de carga', '20999999992', ${SUBDOMINIO}, 'activa', id, ${BASE} from plan order by max_canchas desc limit 1
    returning id
  `;
  if (!empresa) throw new Error("No hay planes en la base de control: crea uno desde el panel global.");

  const sqlEmpresa = abrirConexion(cadenaParaBase(cadena, BASE));
  const conexiones = new ConexionesDeEmpresa(cadena);
  try {
    await migrarBaseEmpresa(sqlEmpresa, sql, empresa.id);
    await sqlEmpresa.begin(async (tx) => {
      await tx`select set_config('app.empresa_id', ${empresa.id}, true)`;
      await tx`insert into complejo (empresa_id, nombre) values (${empresa.id}, 'Complejo de carga') on conflict (empresa_id) do nothing`;
    });

    const db = conexiones.base(BASE);
    const horario = new HorarioPostgres(db, empresa.id);
    await horario.guardarHorario({ duracionTurno: 60, dias: DIAS.map((dia) => ({ dia, abre: true, apertura: "08:00", cierre: "23:00" })) });

    const canchas = new CanchasPostgres(db, empresa.id);
    for (const [indice, nombre] of ["Cancha 1", "Cancha 2"].entries()) {
      const cancha = await canchas.crear({ nombre, deporte: "futbol", superficie: "grass_sintetico", techada: indice === 1, capacidad: 14 }, { x: 20 + indice * 40, y: 20, giro: 0 });
      await horario.guardarTarifas(cancha.id, { tarifas: [{ dias: DIAS, desde: "08:00", hasta: "23:00", precio: 6000 }], precioFeriado: null });
    }

    await new PoliticasPostgres(db, empresa.id).guardarMedio("yape", { numero: "999999999", titular: "Complejo de carga", activo: true });
    console.log(`Complejo: "${SUBDOMINIO}" creado en la base ${BASE}.`);
  } finally {
    await conexiones.cerrar();
    await sqlEmpresa.end({ timeout: 5 });
  }
}

/** Borra las filas que apuntan a estos ids en las tablas hijas (sesiones, intentos, auditoría…), según sus llaves foráneas. */
async function borrarDependientes(sql: ConexionSql, tabla: string, ids: string[]) {
  const hijas = await sql<{ hija: string; columna: string }[]>`
    select kcu.table_name as hija, kcu.column_name as columna
    from information_schema.referential_constraints rc
    join information_schema.key_column_usage kcu on kcu.constraint_name = rc.constraint_name
    join information_schema.constraint_column_usage ccu on ccu.constraint_name = rc.unique_constraint_name
    where ccu.table_name = ${tabla}
  `;
  for (const { hija, columna } of hijas) await sql`delete from ${sql(hija)} where ${sql(columna)} in ${sql(ids)}`;
}

/** Deja la base de desarrollo como estaba: sin el complejo `carga`, su base de prueba ni las cuentas `carga-*`. */
async function limpiar(sql: ConexionSql) {
  const clientes = await sql<{ id: string }[]>`select id from usuario where correo like 'carga-%@pfprueba.pe'`;
  if (clientes.length > 0) {
    const ids = clientes.map(({ id }) => id);
    await sql.begin(async (tx) => {
      await borrarDependientes(tx as unknown as ConexionSql, "usuario", ids);
      await tx`delete from usuario where id in ${tx(ids)}`;
    });
  }

  const empresas = await sql<{ id: string }[]>`select id from empresa where subdominio = ${SUBDOMINIO} and nombre_base = ${BASE}`;
  if (empresas.length > 0) {
    const ids = empresas.map(({ id }) => id);
    await sql.begin(async (tx) => {
      await borrarDependientes(tx as unknown as ConexionSql, "empresa", ids);
      await tx`delete from empresa where id in ${tx(ids)}`;
    });
  }

  await sql.unsafe(`drop database if exists "${BASE}" with (force)`);
  console.log(`Limpio: ${clientes.length} cuentas, ${empresas.length} complejo y la base ${BASE} borrados.`);
}

/** Prepara las pruebas de carga (014). Úsalo solo con la base de desarrollo, nunca con producción. */
async function prepararCarga() {
  cargarEntornoLocal();
  const cadena = process.env.DATABASE_URL;
  const clave = process.env.CLAVE_CARGA;
  const limpiando = process.argv[2] === "--limpiar";
  const cantidad = Number(limpiando ? 0 : (process.argv[2] ?? 100));

  if (!cadena) throw new Error("Falta DATABASE_URL en apps/api/.dev.vars o en el entorno");
  if (limpiando) {
    const sql = abrirConexion(cadena);
    try {
      await limpiar(sql);
    } finally {
      await sql.end({ timeout: 5 });
    }
    return;
  }
  if (!clave || clave.length < 12) throw new Error("Falta CLAVE_CARGA (mínimo 12 caracteres) en apps/api/.dev.vars");
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAXIMO) throw new Error(`Indica cuántas cuentas, de 1 a ${MAXIMO}.`);

  const sql = abrirConexion(cadena);
  try {
    await crearComplejo(cadena, sql);
    await crearClientes(sql, clave, cantidad);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

prepararCarga().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo preparar la prueba de carga");
  process.exitCode = 1;
});
