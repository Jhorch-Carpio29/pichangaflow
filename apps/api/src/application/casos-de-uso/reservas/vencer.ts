import { hoyEnLima } from "../../../domain/complejo/turnos";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "empresas" | "reservasDe" | "sala" | "cacheDisponibilidad">;

/**
 * Vence las separaciones sin captura de todas las empresas activas (RF-PAG-03) y avisa en vivo
 * para que el turno vuelva a verse libre. Lo corre una tarea programada cada minuto.
 * Una empresa con un problema no detiene a las demás.
 */
export async function vencerSeparaciones(deps: Deps): Promise<number> {
  const empresas = (await deps.empresas.listar()).filter((empresa) => empresa.estado === "activa");
  let total = 0;

  for (const empresa of empresas) {
    try {
      const vencidas = await deps.reservasDe(empresa).vencerSeparaciones();
      if (vencidas.length === 0) continue;

      total += vencidas.length;
      const fechas = [...new Set(vencidas.map(({ inicio }) => hoyEnLima(inicio)))];
      await deps.cacheDisponibilidad.olvidar(empresa.id, fechas);
      for (const fecha of fechas) await deps.sala.avisar(empresa.id, { tipo: "disponibilidad", fecha });
      for (const { id } of vencidas) await deps.sala.avisar(empresa.id, { tipo: "reserva", reservaId: id });
    } catch (error) {
      console.error(`No se pudieron vencer las separaciones de ${empresa.subdominio}`, error);
    }
  }

  return total;
}
