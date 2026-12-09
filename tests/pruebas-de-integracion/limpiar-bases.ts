import { abrirConexion } from "../../apps/api/src/infrastructure/base-de-datos/conexion";

/**
 * Cada archivo de integración crea sus bases temporales `pfprueba_*` y las borra al terminar. Si una
 * corrida se corta a la mitad, quedan huérfanas: se borran al empezar y al terminar la siguiente.
 * Solo toca bases con ese prefijo; nunca las de las empresas ni la de control.
 */
const PREFIJO = /^pfprueba_[a-z0-9_]+$/;

async function borrarBasesDePrueba() {
  const cadena = process.env.TEST_DATABASE_URL;
  if (!cadena) return;
  const sql = abrirConexion(cadena);
  try {
    // Prefijo exacto y sin comodines: una empresa siempre es `pf_<subdominio>`, nunca `pfprueba_…`.
    const bases = (await sql<{ datname: string }[]>`select datname from pg_database`).filter(({ datname }) => PREFIJO.test(datname));
    for (const { datname } of bases) await sql.unsafe(`drop database if exists "${datname}" with (force)`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

export async function setup() {
  await borrarBasesDePrueba();
}

export async function teardown() {
  await borrarBasesDePrueba();
}
