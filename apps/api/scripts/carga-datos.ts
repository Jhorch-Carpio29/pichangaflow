import { abrirConexion, cadenaParaBase, type ConexionSql } from "../src/infrastructure/base-de-datos/conexion";
import { TokensSeguros } from "../src/infrastructure/seguridad/tokens";

/**
 * Prepara y limpia la prueba de carga (feature 018). Solo actúa sobre complejos cuyo subdominio
 * empieza con "carga" y sobre usuarios @carga.pichangaflow.test: nunca toca datos reales.
 * La línea de comandos está en `carga.ts`.
 */
export const DOMINIO_PRUEBA = "carga.pichangaflow.test";
const UN_DIA_MS = 24 * 60 * 60 * 1000;

async function empresaDePrueba(control: ConexionSql, subdominio: string) {
  if (!/^carga[a-z0-9-]*$/.test(subdominio)) throw new Error('Solo se permite un complejo cuyo subdominio empiece con "carga".');
  const [empresa] = await control<{ id: string; nombre_base: string; estado: string }[]>`
    select id, nombre_base, estado from empresa where subdominio = ${subdominio}
  `;
  if (!empresa) throw new Error(`No existe el complejo "${subdominio}" en esta base. ¿La terminal tiene la DATABASE_URL de producción? Si es la correcta, créalo primero desde el panel global.`);
  if (empresa.estado !== "activa") throw new Error(`El complejo "${subdominio}" no está activo.`);
  return empresa;
}

/** Crea los clientes de prueba con sesión de 1 día y devuelve sus tokens. */
export async function prepararCarga(control: ConexionSql, subdominio: string, cantidad: number): Promise<string[]> {
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000) throw new Error("La cantidad va de 1 a 1000.");
  await empresaDePrueba(control, subdominio);

  const tokens = new TokensSeguros();
  const vence = new Date(Date.now() + UN_DIA_MS);
  const sesiones: string[] = [];

  for (let numero = 1; numero <= cantidad; numero++) {
    const correo = `cliente-${numero}@${DOMINIO_PRUEBA}`;
    // Confirmado y sin contraseña: solo puede entrar con la sesión que se crea aquí.
    const [usuario] = await control<{ id: string }[]>`
      insert into usuario (correo, nombre, correo_confirmado) values (${correo}, ${`Cliente de carga ${numero}`}, true)
      on conflict (correo) do update set correo_confirmado = true
      returning id
    `;
    const token = tokens.nuevo();
    await control`insert into sesion (hash_token, usuario_id, vence_en, ambito) values (${await tokens.huella(token)}, ${usuario!.id}, ${vence}, ${subdominio})`;
    sesiones.push(token);
  }

  return sesiones;
}

/** Cuenta las reservas por estado y comprueba que ninguna activa se cruce con otra (principio V). */
/** Reservas por estado y cuántas activas se cruzan (principio V: deben ser cero). */
export async function revisarCarga(control: ConexionSql, cadena: string, subdominio: string) {
  const empresa = await empresaDePrueba(control, subdominio);
  const base = abrirConexion(cadenaParaBase(cadena, empresa.nombre_base));
  try {
    const estados = await base<{ estado: string; total: number }[]>`select estado, count(*)::int as total from reserva group by estado order by estado`;
    const [fila] = await base<{ cruces: number }[]>`
      select count(*)::int as cruces from reserva a join reserva b
        on a.cancha_id = b.cancha_id and a.id < b.id and a.rango && b.rango
      where a.estado in ('separada', 'por_verificar', 'pagada') and b.estado in ('separada', 'por_verificar', 'pagada')
    `;
    return { estados: [...estados], cruces: fila?.cruces ?? 0 };
  } finally {
    await base.end({ timeout: 5 });
  }
}

/** Borra los clientes de prueba, sus sesiones y sus reservas. */
export async function limpiarCarga(control: ConexionSql, cadena: string, subdominio: string) {
  const empresa = await empresaDePrueba(control, subdominio);
  const usuarios = (await control<{ id: string }[]>`select id from usuario where correo like ${`%@${DOMINIO_PRUEBA}`}`).map(({ id }) => id);
  // Arreglo en el formato de texto de Postgres ("{id1,id2}"): las conexiones no cargan los tipos de arreglo.
  const ids = `{${usuarios.join(",")}}`;

  const base = abrirConexion(cadenaParaBase(cadena, empresa.nombre_base));
  try {
    const reservas = await base.begin(async (tx) => {
      await tx`delete from reserva_historial where reserva_id in (select id from reserva where usuario_id = any(${ids}::uuid[]))`;
      return (await tx`delete from reserva where usuario_id = any(${ids}::uuid[])`).count;
    });
    await control.begin(async (tx) => {
      await tx`delete from sesion where usuario_id = any(${ids}::uuid[])`;
      await tx`delete from usuario where id = any(${ids}::uuid[])`;
    });
    return { reservas, usuarios: usuarios.length };
  } finally {
    await base.end({ timeout: 5 });
  }
}
