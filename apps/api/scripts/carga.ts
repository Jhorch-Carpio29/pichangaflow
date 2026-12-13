import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { abrirConexion } from "../src/infrastructure/base-de-datos/conexion";
import { limpiarCarga, prepararCarga, revisarCarga } from "./carga-datos";
import { cargarEntornoLocal } from "./entorno-local";

/**
 * Prepara, revisa y limpia la prueba de carga (feature 018). Guía: tests/pruebas-de-carga/README.md.
 *
 *   npm run carga -- preparar carga 500
 *   npm run carga -- revisar carga
 *   npm run carga -- limpiar carga
 */
const ARCHIVO_SESIONES = resolve(import.meta.dirname, "../../../tests/pruebas-de-carga/sesiones.json");

const guardarSesiones = (subdominio: string, sesiones: string[]) => writeFileSync(ARCHIVO_SESIONES, JSON.stringify({ subdominio, sesiones }, null, 2));

async function principal() {
  cargarEntornoLocal();
  const cadena = process.env.DATABASE_URL;
  if (!cadena) throw new Error("Falta DATABASE_URL en apps/api/.dev.vars o en el entorno");
  const [accion, subdominio = "carga", cantidad = "500"] = process.argv.slice(2);

  const control = abrirConexion(cadena);
  try {
    if (accion === "preparar") {
      guardarSesiones(subdominio, await prepararCarga(control, subdominio, Number(cantidad)));
      console.log(`${cantidad} clientes de prueba listos en "${subdominio}". Sesiones en tests/pruebas-de-carga/sesiones.json (vencen en 1 día).`);
    } else if (accion === "revisar") {
      const { estados, cruces } = await revisarCarga(control, cadena, subdominio);
      console.table(estados);
      console.log(cruces === 0 ? "Ninguna reserva activa se cruza con otra. ✔" : `¡${cruces} reservas activas se cruzan!`);
    } else if (accion === "limpiar") {
      const { reservas, usuarios } = await limpiarCarga(control, cadena, subdominio);
      guardarSesiones(subdominio, []);
      console.log(`Borrados: ${usuarios} clientes de prueba con sus sesiones y ${reservas} reservas.`);
    }
    else throw new Error("Usa: npm run carga -- preparar carga 500 | revisar carga | limpiar carga");
  } finally {
    await control.end({ timeout: 5 });
  }
}

principal().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo completar");
  process.exitCode = 1;
});
