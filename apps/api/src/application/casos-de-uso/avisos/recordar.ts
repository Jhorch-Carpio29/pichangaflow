import { DIAS_DE_AVISOS, VENTANA_RECORDATORIO } from "../../../domain/avisos/avisos";
import type { Dependencias, DireccionDe } from "../../dependencias";
import { marcaDe } from "../../../domain/empresa/empresa";
import { horarioEnTexto } from "../reservas/comun";
import { notificar } from "./avisos";

type Deps = Pick<Dependencias, "empresas" | "avisosDe" | "sala" | "correo" | "complejoDe">;

const DIA = 24 * 60 * 60 * 1000;
const hora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });

/**
 * Recordatorio 2 horas antes de cada turno pagado (RF-NOT-07), por correo y en la campana. Lo corre la tarea
 * de cada minuto; la marca evita repetirlo. Una empresa con un problema no detiene a las demás.
 */
export async function enviarRecordatorios(direccionDe: DireccionDe, deps: Deps, ahora = new Date()): Promise<number> {
  const empresas = (await deps.empresas.listar()).filter(({ estado }) => estado === "activa");
  let total = 0;

  for (const empresa of empresas) {
    try {
      const turnos = await deps.avisosDe(empresa).tomarPorRecordar(
        new Date(ahora.getTime() + VENTANA_RECORDATORIO.desdeMs),
        new Date(ahora.getTime() + VENTANA_RECORDATORIO.hastaMs),
      );
      if (turnos.length === 0) continue;

      const direccion = direccionDe(empresa.subdominio);
      const perfil = await deps.complejoDe(empresa).obtenerPerfil();
      const ubicacion = perfil?.direccion ? ` Dirección: ${perfil.direccion}.` : "";
      for (const turno of turnos) {
        total += 1;
        try {
          await deps.correo.enviar({
            para: turno.correo,
            asunto: `Tu turno en ${empresa.nombre} empieza a las ${hora.format(turno.inicio)}`,
            texto: `Hola, ${turno.nombre}. Te recordamos tu reserva: ${turno.cancha}, ${horarioEnTexto(turno)}.${ubicacion} ¡Te esperamos!`,
            enlace: `${direccion}/cuenta/reservas/${turno.reservaId}`,
            textoBoton: "Ver mi reserva",
            marca: marcaDe(empresa, direccion),
          });
        } catch (error) {
          console.error("No se pudo enviar el recordatorio", error);
        }
        if (turno.usuarioId) {
          await notificar(empresa, { usuarioId: turno.usuarioId }, "reserva.recordatorio", { cancha: turno.cancha, hora: hora.format(turno.inicio), reservaId: turno.reservaId }, deps);
        }
      }
    } catch (error) {
      console.error(`No se pudieron enviar los recordatorios de ${empresa.subdominio}`, error);
    }
  }
  return total;
}

/** Borra los avisos de más de 90 días (FR-014). Corre una vez al día. */
export async function limpiarAvisos(deps: Pick<Dependencias, "empresas" | "avisosDe">, ahora = new Date()): Promise<number> {
  const limite = new Date(ahora.getTime() - DIAS_DE_AVISOS * DIA);
  let total = 0;
  for (const empresa of (await deps.empresas.listar()).filter(({ estado }) => estado === "activa" || estado === "suspendida")) {
    try {
      total += await deps.avisosDe(empresa).borrarAntesDe(limite);
    } catch (error) {
      console.error(`No se pudieron limpiar los avisos de ${empresa.subdominio}`, error);
    }
  }
  return total;
}
