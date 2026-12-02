import postgres from "postgres";

export type ConexionSql = postgres.Sql;

export function abrirConexion(cadena: string): ConexionSql {
  return postgres(cadena, { max: 1, fetch_types: false, connect_timeout: 10, onnotice: () => {} });
}

/** Cambia la base de una cadena de conexión y conserva todo lo demás. */
export function cadenaParaBase(cadena: string, nombreBase: string): string {
  const url = new URL(cadena);
  url.pathname = `/${nombreBase}`;
  return url.toString();
}
