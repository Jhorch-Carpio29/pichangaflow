import { cargarFeriados } from "../application/casos-de-uso/complejo/calendario";
import { vencerEventos } from "../application/casos-de-uso/eventos/pagos";
import { vencerSeparaciones } from "../application/casos-de-uso/reservas/vencer";
import { enviarRecordatorios, limpiarAvisos } from "../application/casos-de-uso/avisos/recordar";
import type { Dependencias, DireccionDe } from "../application/dependencias";
import { avisarVencimientos } from "../application/casos-de-uso/plataforma/planes-y-suscripciones";

/** Horarios de `wrangler.jsonc` (Cron Triggers). */
export const CADA_DIA = "0 11 * * *";
export const CADA_MINUTO = "* * * * *";

/**
 * Tareas que Cloudflare corre por horario:
 * - cada día a las 06:00 de Lima, cargar los feriados del Perú, borrar los avisos de más de 90 días y
 *   avisar a los admins cuya suscripción vence en 7 días (RF-AG-09);
 * - cada minuto, vencer las separaciones sin captura y los eventos sin adelanto, finalizar los que
 *   terminaron, avisar en vivo y mandar los recordatorios de 2 horas antes (RF-NOT-07).
 */
export function crearTareasProgramadas<Env>(abrirDependencias: (entorno: Env) => Dependencias, direccionPara: (entorno: Env) => DireccionDe) {
  return async (evento: { cron?: string }, entorno: Env): Promise<void> => {
    const deps = abrirDependencias(entorno);

    try {
      if (evento.cron === CADA_MINUTO) {
        const vencidas = await vencerSeparaciones(deps);
        if (vencidas > 0) console.log(`Separaciones vencidas: ${vencidas}.`);
        const eventos = await vencerEventos(deps);
        if (eventos > 0) console.log(`Eventos vencidos o finalizados: ${eventos}.`);
        const recordatorios = await enviarRecordatorios(direccionPara(entorno), deps);
        if (recordatorios > 0) console.log(`Recordatorios enviados: ${recordatorios}.`);
        return;
      }

      const vencimientos = await avisarVencimientos(direccionPara(entorno), deps).catch((error: unknown) => {
        console.error("No se pudieron avisar los vencimientos. Se intentará mañana.", error);
        return 0;
      });
      if (vencimientos > 0) console.log(`Empresas avisadas de su vencimiento: ${vencimientos}.`);

      const borrados = await limpiarAvisos(deps);
      if (borrados > 0) console.log(`Avisos de más de 90 días borrados: ${borrados}.`);

      for (const { anio, nuevos, error } of await cargarFeriados(deps)) {
        if (error) console.error(`Feriados ${anio}: no se pudieron cargar (${error}). Se intentará mañana.`);
        else if (nuevos > 0) console.log(`Feriados ${anio}: ${nuevos} cargados.`);
      }
    } finally {
      await deps.cerrar();
    }
  };
}
