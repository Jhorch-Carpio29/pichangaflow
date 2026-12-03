import { abrirConexion, cadenaParaBase } from "../src/infrastructure/base-de-datos/conexion";
import { cargarEntornoLocal } from "./entorno-local";
import { migrarBaseControl, migrarBaseEmpresa } from "../src/infrastructure/base-de-datos/migrador";

/** Aplica las migraciones pendientes en la base de control y en cada empresa (RNF-MT-03). */
async function migrar() {
  cargarEntornoLocal();
  const cadena = process.env.DATABASE_URL;
  if (!cadena) throw new Error("Falta DATABASE_URL en apps/api/.dev.vars o en el entorno");

  const control = abrirConexion(cadena);

  try {
    const nuevas = await migrarBaseControl(control);
    console.log(`Base de control: ${nuevas.length} migraciones nuevas`);

    const empresas = await control<{ id: string; nombre_base: string }[]>`
      select id, nombre_base from empresa where estado in ('activa', 'suspendida')
    `;

    for (const { id, nombre_base: nombreBase } of empresas) {
      const sqlEmpresa = abrirConexion(cadenaParaBase(cadena, nombreBase));

      try {
        const aplicadas = await migrarBaseEmpresa(sqlEmpresa, control, id);
        console.log(`${nombreBase}: ${aplicadas.length} migraciones nuevas`);
      } finally {
        await sqlEmpresa.end({ timeout: 5 });
      }
    }
  } finally {
    await control.end({ timeout: 5 });
  }
}

migrar().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "No se pudo migrar");
  process.exitCode = 1;
});
