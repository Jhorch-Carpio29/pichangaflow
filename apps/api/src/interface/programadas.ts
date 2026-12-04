import { cargarFeriados } from "../application/casos-de-uso/complejo/calendario";
import type { Dependencias } from "../application/dependencias";

/**
 * Tareas que Cloudflare corre por horario (Cron Triggers, `wrangler.jsonc`).
 * Hoy solo hay una: cargar los feriados del Perú cada día a las 06:00 de Lima.
 */
export function crearTareasProgramadas<Env>(abrirDependencias: (entorno: Env) => Dependencias) {
  return async (_evento: unknown, entorno: Env): Promise<void> => {
    const deps = abrirDependencias(entorno);

    try {
      for (const { anio, nuevos, error } of await cargarFeriados(deps)) {
        if (error) console.error(`Feriados ${anio}: no se pudieron cargar (${error}). Se intentará mañana.`);
        else if (nuevos > 0) console.log(`Feriados ${anio}: ${nuevos} cargados.`);
      }
    } finally {
      await deps.cerrar();
    }
  };
}
