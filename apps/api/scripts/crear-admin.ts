import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { abrirConexion } from "../src/infrastructure/base-de-datos/conexion";
import { cargarEntornoLocal } from "./entorno-local";
import { HashPbkdf2 } from "../src/infrastructure/seguridad/hash-pbkdf2";

const LARGO_MINIMO_CLAVE = 12;

/** Pide un dato sin mostrar en pantalla lo que se escribe. */
async function preguntarOculto(pregunta: string) {
  process.stdout.write(pregunta);

  const silencio = new Writable({ write: (_datos, _codificacion, listo) => listo() });
  const lector = createInterface({ input: process.stdin, output: silencio, terminal: true });
  const respuesta = await lector.question("");

  lector.close();
  process.stdout.write("\n");

  return respuesta;
}

/** Crea el primer Admin Global. No existe registro público (FR-006). */
async function crearAdmin() {
  cargarEntornoLocal();
  const cadena = process.env.DATABASE_URL;
  if (!cadena) throw new Error("Falta DATABASE_URL en apps/api/.dev.vars o en el entorno");

  const lector = createInterface({ input: process.stdin, output: process.stdout });
  const correo = (await lector.question("Correo: ")).trim().toLowerCase();
  const nombre = (await lector.question("Nombre: ")).trim();
  lector.close();

  const clave = await preguntarOculto(`Contraseña (mínimo ${LARGO_MINIMO_CLAVE} caracteres): `);

  if (!correo.includes("@") || !nombre) throw new Error("Escribe un correo y un nombre válidos.");
  if (clave.length < LARGO_MINIMO_CLAVE) throw new Error(`La contraseña debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`);

  const sql = abrirConexion(cadena);

  try {
    const hashClave = await new HashPbkdf2().generar(clave);
    const creados = await sql`
      insert into usuario (correo, hash_clave, nombre, es_admin_global, correo_confirmado)
      values (${correo}, ${hashClave}, ${nombre}, true, true)
      on conflict (correo) do nothing
      returning id
    `;

    console.log(creados.length > 0 ? "Admin Global creado." : "Ese correo ya existe. No se cambió nada.");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

crearAdmin().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo crear el Admin Global");
  process.exitCode = 1;
});
