import { CATEGORIAS_AUDITORIA, TAMANO_PAGINA, type FiltrosAuditoria, type PaginaAuditoria } from "@pichangaflow/shared";
import { textoDeAccion, validarRango } from "../../../domain/reportes/reportes";
import type { Dependencias } from "../../dependencias";
import type { ContextoReserva } from "../reservas/comun";
import { exigirAdmin, instantesDe } from "./reportes";

type Deps = Pick<Dependencias, "reportesDe" | "membresias" | "usuarios">;

/** Quién hizo qué y cuándo en la empresa, de lo más reciente a lo más antiguo (RF-REP-06). Solo lectura. */
export async function listarAuditoria(filtros: FiltrosAuditoria, contexto: ContextoReserva, deps: Deps): Promise<PaginaAuditoria> {
  exigirAdmin(contexto);
  if (filtros.desde && filtros.hasta) validarRango(filtros.desde, filtros.hasta);
  const [registros, personal] = await Promise.all([
    deps.reportesDe(contexto.empresa).auditoria({
      desde: filtros.desde ? instantesDe(filtros.desde, filtros.desde).desde : undefined,
      hasta: filtros.hasta ? instantesDe(filtros.hasta, filtros.hasta).hasta : undefined,
      usuarioId: filtros.usuarioId,
      prefijos: filtros.categoria ? CATEGORIAS_AUDITORIA[filtros.categoria].prefijos : undefined,
      antesDe: filtros.antesDe,
      limite: TAMANO_PAGINA + 1,
    }),
    deps.membresias.listarPersonal(contexto.empresa.id),
  ]);

  const nombres = new Map(personal.map((persona) => [persona.id, persona.nombre]));
  // Quien no es del personal (un cliente que pidió un evento, o alguien que ya se fue) se busca una sola vez.
  for (const id of new Set(registros.map((registro) => registro.usuarioId))) {
    if (!nombres.has(id)) nombres.set(id, (await deps.usuarios.buscarPorId(id))?.nombre ?? "Usuario eliminado");
  }

  const pagina = registros.slice(0, TAMANO_PAGINA);
  return {
    filas: pagina.map((registro) => ({
      id: registro.id,
      creadoEn: registro.creadoEn.toISOString(),
      usuarioId: registro.usuarioId,
      usuarioNombre: nombres.get(registro.usuarioId) ?? "Usuario eliminado",
      accion: registro.accion,
      texto: textoDeAccion(registro.accion),
      antes: registro.antes ?? null,
      despues: registro.despues ?? null,
    })),
    hayMas: registros.length > TAMANO_PAGINA,
    personas: personal.map((persona) => ({ id: persona.id, nombre: persona.nombre })),
  };
}
