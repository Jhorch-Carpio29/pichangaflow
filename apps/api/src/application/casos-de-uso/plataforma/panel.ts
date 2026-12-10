import { ACCIONES_AUDITORIA_GLOBAL, type FiltrosAuditoriaGlobal, type PaginaAuditoriaGlobal, type PanelGlobal } from "@pichangaflow/shared";
import { DESFASE_LIMA, hoyEnLima, sumarDias } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "plataforma">;

/** Registros de la auditoría global por página (RF-AG-07). */
export const TAMANO_AUDITORIA_GLOBAL = 50;

const MS_DIA = 86_400_000;

/**
 * Cuenta una reserva o una venta para el panel global (RF-AG-06). Nunca hace fallar la operación:
 * si la base de control no responde, solo se pierde la cuenta y queda en el log.
 */
export async function contarActividad(empresa: Empresa, cambio: { reservas?: number; ventas?: number }, deps: Deps, ahora = new Date()): Promise<void> {
  try {
    await deps.plataforma.sumarActividad(empresa.id, hoyEnLima(ahora), cambio);
  } catch (error) {
    console.error(`No se pudo contar la actividad de ${empresa.subdominio}`, error);
  }
}

/** El panel global: todo sale de la base de control, nunca de la base de cada empresa (RNF-CAR). */
export async function verPanelGlobal(deps: Deps, ahora = new Date()): Promise<PanelGlobal> {
  const hoy = hoyEnLima(ahora);
  const [porEmpresa, errores] = await Promise.all([deps.plataforma.actividad(hoy, `${hoy.slice(0, 8)}01`), deps.plataforma.altasFallidas(new Date(ahora.getTime() - 7 * MS_DIA))]);

  const contar = (estado: string) => porEmpresa.filter((empresa) => empresa.estado === estado).length;
  const sumar = (periodo: "hoy" | "mes") =>
    porEmpresa.reduce(
      (total, empresa) => ({
        reservas: total.reservas + empresa[periodo].reservas,
        ventas: total.ventas + empresa[periodo].ventas,
        mensajes: total.mensajes + empresa[periodo].mensajes,
      }),
      { reservas: 0, ventas: 0, mensajes: 0 },
    );

  return {
    hoy,
    empresas: { activas: contar("activa"), suspendidas: contar("suspendida"), conError: contar("con_error"), preparando: contar("preparando") },
    totalHoy: sumar("hoy"),
    totalMes: sumar("mes"),
    porEmpresa,
    errores: errores.map(({ id, empresa, creadoEn }) => ({ id, empresa, creadoEn: creadoEn.toISOString() })),
  };
}

/** Auditoría global de la más nueva a la más antigua, con filtros por grupo de acciones y fechas de Lima. */
export async function verAuditoriaGlobal({ grupo, desde, hasta, antesDe }: FiltrosAuditoriaGlobal, deps: Deps): Promise<PaginaAuditoriaGlobal> {
  const filas = await deps.plataforma.auditoria({
    acciones: grupo ? ACCIONES_AUDITORIA_GLOBAL[grupo] : null,
    desde: desde ? new Date(`${desde}T00:00:00${DESFASE_LIMA}`) : null,
    hasta: hasta ? new Date(`${sumarDias(hasta, 1)}T00:00:00${DESFASE_LIMA}`) : null,
    antesDe: antesDe ?? null,
    tamano: TAMANO_AUDITORIA_GLOBAL + 1,
  });

  const registros = filas.slice(0, TAMANO_AUDITORIA_GLOBAL).map(({ creadoEn, ...registro }) => ({ ...registro, creadoEn: creadoEn.toISOString() }));
  return { registros, siguiente: filas.length > TAMANO_AUDITORIA_GLOBAL ? (registros.at(-1)?.id ?? null) : null };
}
