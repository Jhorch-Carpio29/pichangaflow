import { cargarFeriados } from "../application/casos-de-uso/complejo/calendario";
import { vencerSeparaciones } from "../application/casos-de-uso/reservas/vencer";
import type { Dependencias } from "../application/dependencias";

/** Horarios de `wrangler.jsonc` (Cron Triggers). */
export const CADA_DIA = "0 11 * * *";
export const CADA_MINUTO = "* * * * *";

/**
 * Tareas que Cloudflare corre por horario:
 * - cada día a las 06:00 de Lima, cargar los feriados del Perú;
 * - cada minuto, vencer las separaciones sin captura y avisar en vivo.
 */
export function crearTareasProgramadas<Env>(abrirDependencias: (entorno: Env) => Dependencias) {
  return async (evento: { cron?: string }, entorno: Env): Promise<void> => {
    const deps = abrirDependencias(entorno);

    try {
      if (evento.cron === CADA_MINUTO) {
        const vencidas = await vencerSeparaciones(deps);
        if (vencidas > 0) console.log(`Separaciones vencidas: ${vencidas}.`);
        return;
      }

      for (const { anio, nuevos, error } of await cargarFeriados(deps)) {
        if (error) console.error(`Feriados ${anio}: no se pudieron cargar (${error}). Se intentará mañana.`);
        else if (nuevos > 0) console.log(`Feriados ${anio}: ${nuevos} cargados.`);
      }
    } finally {
      await deps.cerrar();
    }
  };
}
