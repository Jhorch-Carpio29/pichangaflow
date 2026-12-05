import type { PorMedio } from "@pichangaflow/shared";
import type { MovimientoGuardado, RepositorioCaja, TurnoGuardado } from "../../../apps/api/src/application/puertos/caja";
import type { CambioAuditado } from "../../../apps/api/src/application/puertos/complejo";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";
import { SIN_TURNO } from "../../../apps/api/src/domain/caja/caja";

type TurnoEnMemoria = Omit<TurnoGuardado, "sumas" | "movimientos">;

/** La caja de una empresa en memoria. Como en la base, el trabajo de un turno se aplica entero o nada. */
export function cajaEnMemoria(reloj: { ahora: Date }) {
  const datos = {
    turnos: [] as TurnoEnMemoria[],
    movimientos: [] as { turnoId: string; movimiento: MovimientoGuardado }[],
    auditoria: [] as CambioAuditado[],
  };

  const movimientosDe = (turnoId: string) => datos.movimientos.filter((guardado) => guardado.turnoId === turnoId).map(({ movimiento }) => movimiento);

  const conSumas = (turno: TurnoEnMemoria): TurnoGuardado => {
    const movimientos = movimientosDe(turno.id);
    const sumas: PorMedio = { efectivo: 0, yape: 0, plin: 0 };
    for (const { medio, monto } of movimientos) sumas[medio] += monto;
    return { ...turno, sumas, movimientos: movimientos.length };
  };

  const abiertoDe = (usuarioId: string) => datos.turnos.find((turno) => turno.usuarioId === usuarioId && turno.estado === "abierto");

  const repositorio: RepositorioCaja = {
    abrir: async ({ usuarioId, usuarioNombre, inicial }) => {
      if (abiertoDe(usuarioId)) throw new ErrorDeNegocio("caja_abierta", "Ya tienes un turno de caja abierto.");
      const turno: TurnoEnMemoria = { id: crypto.randomUUID(), usuarioId, usuarioNombre, inicial, estado: "abierto", abiertoEn: new Date(reloj.ahora), cerradoEn: null, esperado: null, contado: null };
      datos.turnos.push(turno);
      datos.auditoria.push({ usuarioId, accion: "caja.abrir", despues: { turnoId: turno.id, inicial } });
      return conSumas(turno);
    },
    enTurnoAbierto: async (usuarioId, trabajo) => {
      const turno = abiertoDe(usuarioId);
      if (!turno) throw new ErrorDeNegocio("sin_turno_caja", SIN_TURNO);

      const nuevos: typeof datos.movimientos = [];
      const auditados: CambioAuditado[] = [];
      let cierre: { esperado: PorMedio; contado: PorMedio } | null = null;

      const resultado = await trabajo(
        { turno: conSumas(turno), movimientos: movimientosDe(turno.id) },
        {
          agregarMovimiento: async ({ creadoPor, tipo, medio, monto, motivo, numeroOperacion }) => {
            const movimiento = { id: crypto.randomUUID(), tipo, medio, monto, motivo, numeroOperacion, creadoPor, creadoEn: new Date(reloj.ahora) };
            nuevos.push({ turnoId: turno.id, movimiento });
            return movimiento;
          },
          cerrar: async (datosCierre) => {
            cierre = datosCierre;
          },
          auditar: async (cambio) => void auditados.push(cambio),
        },
      );

      // Solo si el trabajo terminó bien se guarda todo.
      datos.movimientos.push(...nuevos);
      datos.auditoria.push(...auditados);
      if (cierre) Object.assign(turno, { estado: "cerrado", cerradoEn: new Date(reloj.ahora), ...(cierre as object) });
      return resultado;
    },
    turnoAbierto: async (usuarioId) => {
      const turno = abiertoDe(usuarioId);
      return turno ? { turno: conSumas(turno), movimientos: movimientosDe(turno.id) } : null;
    },
    listar: async ({ usuarioId, desde, hasta }) =>
      datos.turnos
        .filter((turno) => turno.abiertoEn >= desde && turno.abiertoEn < hasta && (!usuarioId || turno.usuarioId === usuarioId))
        .sort((a, b) => b.abiertoEn.getTime() - a.abiertoEn.getTime())
        .map(conSumas),
    detalle: async (id) => {
      const turno = datos.turnos.find((actual) => actual.id === id);
      return turno ? { turno: conSumas(turno), movimientos: movimientosDe(turno.id) } : null;
    },
  };

  return { datos, repositorio };
}
