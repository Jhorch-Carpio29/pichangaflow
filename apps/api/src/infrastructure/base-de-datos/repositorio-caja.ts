import type { PorMedio } from "@pichangaflow/shared";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { MovimientoGuardado, RepositorioCaja, TurnoConMovimientos, TurnoGuardado } from "../../application/puertos/caja";
import { ErrorDeNegocio } from "../../domain/errores";
import { SIN_TURNO } from "../../domain/caja/caja";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, movimientoCaja, turnoCaja } from "./esquema-empresa";

/** Código de PostgreSQL cuando se viola un índice único: aquí, un segundo turno abierto. */
const UNICO = "23505";

/**
 * Turno con la suma de sus movimientos por medio, calculada en la misma consulta.
 * `turno_caja.id` va escrito con su tabla: Drizzle lo nombraría solo `id` y la subconsulta lo confundiría.
 */
const CAMPOS_TURNO = {
  id: turnoCaja.id,
  usuarioId: turnoCaja.usuarioId,
  usuarioNombre: turnoCaja.usuarioNombre,
  inicial: turnoCaja.inicial,
  estado: turnoCaja.estado,
  abiertoEn: turnoCaja.abiertoEn,
  cerradoEn: turnoCaja.cerradoEn,
  esperadoEfectivo: turnoCaja.esperadoEfectivo,
  esperadoYape: turnoCaja.esperadoYape,
  esperadoPlin: turnoCaja.esperadoPlin,
  contadoEfectivo: turnoCaja.contadoEfectivo,
  contadoYape: turnoCaja.contadoYape,
  contadoPlin: turnoCaja.contadoPlin,
  sumaEfectivo: sql<number>`coalesce((select sum(monto) from movimiento_caja m where m.turno_id = turno_caja.id and m.medio = 'efectivo'), 0)::int`,
  sumaYape: sql<number>`coalesce((select sum(monto) from movimiento_caja m where m.turno_id = turno_caja.id and m.medio = 'yape'), 0)::int`,
  sumaPlin: sql<number>`coalesce((select sum(monto) from movimiento_caja m where m.turno_id = turno_caja.id and m.medio = 'plin'), 0)::int`,
  movimientos: sql<number>`(select count(*) from movimiento_caja m where m.turno_id = turno_caja.id)::int`,
};

type FilaTurno = {
  [Campo in keyof typeof CAMPOS_TURNO]: Campo extends "estado"
    ? "abierto" | "cerrado"
    : Campo extends "abiertoEn"
      ? Date
      : Campo extends "cerradoEn"
        ? Date | null
        : Campo extends "id" | "usuarioId" | "usuarioNombre"
          ? string
          : number | null;
};

const porMedio = (efectivo: number | null, yape: number | null, plin: number | null): PorMedio | null =>
  efectivo === null || yape === null || plin === null ? null : { efectivo, yape, plin };

function aTurno(fila: FilaTurno): TurnoGuardado {
  return {
    id: fila.id,
    usuarioId: fila.usuarioId,
    usuarioNombre: fila.usuarioNombre,
    inicial: Number(fila.inicial),
    estado: fila.estado,
    abiertoEn: fila.abiertoEn,
    cerradoEn: fila.cerradoEn,
    sumas: { efectivo: Number(fila.sumaEfectivo), yape: Number(fila.sumaYape), plin: Number(fila.sumaPlin) },
    movimientos: Number(fila.movimientos),
    esperado: porMedio(fila.esperadoEfectivo, fila.esperadoYape, fila.esperadoPlin),
    contado: porMedio(fila.contadoEfectivo, fila.contadoYape, fila.contadoPlin),
  };
}

const CAMPOS_MOVIMIENTO = {
  id: movimientoCaja.id,
  tipo: movimientoCaja.tipo,
  medio: movimientoCaja.medio,
  monto: movimientoCaja.monto,
  motivo: movimientoCaja.motivo,
  numeroOperacion: movimientoCaja.numeroOperacion,
  creadoPor: movimientoCaja.creadoPor,
  creadoEn: movimientoCaja.creadoEn,
};

/** Turnos y movimientos de caja en la base de la empresa, con la RLS activa. */
export class CajaPostgres implements RepositorioCaja {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  private async turnos(tx: TransaccionEmpresa, condicion: ReturnType<typeof and>, bloquear = false): Promise<TurnoGuardado[]> {
    const consulta = tx.select(CAMPOS_TURNO).from(turnoCaja).where(condicion).orderBy(desc(turnoCaja.abiertoEn));
    return ((bloquear ? await consulta.for("update", { of: turnoCaja }) : await consulta) as FilaTurno[]).map(aTurno);
  }

  private movimientosDe(tx: TransaccionEmpresa, turnoId: string): Promise<MovimientoGuardado[]> {
    return tx.select(CAMPOS_MOVIMIENTO).from(movimientoCaja).where(eq(movimientoCaja.turnoId, turnoId)).orderBy(asc(movimientoCaja.creadoEn));
  }

  async abrir(datos: { usuarioId: string; usuarioNombre: string; inicial: number }): Promise<TurnoGuardado> {
    try {
      return await this.en(async (tx) => {
        const [{ id }] = (await tx.insert(turnoCaja).values({ ...datos, estado: "abierto" }).returning({ id: turnoCaja.id })) as [{ id: string }];
        await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "caja.abrir", despues: { turnoId: id, inicial: datos.inicial } });
        return (await this.turnos(tx, and(eq(turnoCaja.id, id))))[0] as TurnoGuardado;
      });
    } catch (error) {
      const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
      if (causa.code === UNICO) throw new ErrorDeNegocio("caja_abierta", "Ya tienes un turno de caja abierto.");
      throw error;
    }
  }

  enTurnoAbierto<Resultado>(usuarioId: string, trabajo: Parameters<RepositorioCaja["enTurnoAbierto"]>[1]): Promise<Resultado> {
    return this.en(async (tx) => {
      // Bloquea la fila: mientras dura el trabajo nadie cobra ni cierra este turno.
      const [turno] = await this.turnos(tx, and(eq(turnoCaja.usuarioId, usuarioId), eq(turnoCaja.estado, "abierto")), true);
      if (!turno) throw new ErrorDeNegocio("sin_turno_caja", SIN_TURNO);

      return trabajo({ turno, movimientos: await this.movimientosDe(tx, turno.id) }, {
        agregarMovimiento: async ({ reservaId, ventaId, devolucionId, ...movimiento }) => {
          const [guardado] = await tx
            .insert(movimientoCaja)
            .values({ ...movimiento, turnoId: turno.id, reservaId, ventaId, devolucionId })
            .returning(CAMPOS_MOVIMIENTO);
          return guardado as MovimientoGuardado;
        },
        cerrar: async ({ esperado, contado }) => {
          await tx
            .update(turnoCaja)
            .set({
              estado: "cerrado",
              cerradoEn: sql`now()`,
              esperadoEfectivo: esperado.efectivo,
              esperadoYape: esperado.yape,
              esperadoPlin: esperado.plin,
              contadoEfectivo: contado.efectivo,
              contadoYape: contado.yape,
              contadoPlin: contado.plin,
            })
            .where(eq(turnoCaja.id, turno.id));
        },
        auditar: async (cambio) => {
          await tx.insert(auditoria).values(cambio);
        },
      }) as Promise<Resultado>;
    });
  }

  turnoAbierto(usuarioId: string): Promise<TurnoConMovimientos | null> {
    return this.en(async (tx) => {
      const [turno] = await this.turnos(tx, and(eq(turnoCaja.usuarioId, usuarioId), eq(turnoCaja.estado, "abierto")));
      return turno ? { turno, movimientos: await this.movimientosDe(tx, turno.id) } : null;
    });
  }

  listar({ usuarioId, desde, hasta }: { usuarioId?: string; desde: Date; hasta: Date }): Promise<TurnoGuardado[]> {
    return this.en((tx) =>
      this.turnos(tx, and(gte(turnoCaja.abiertoEn, desde), lt(turnoCaja.abiertoEn, hasta), usuarioId ? eq(turnoCaja.usuarioId, usuarioId) : undefined)),
    );
  }

  detalle(id: string): Promise<TurnoConMovimientos | null> {
    return this.en(async (tx) => {
      const [turno] = await this.turnos(tx, and(eq(turnoCaja.id, id)));
      return turno ? { turno, movimientos: await this.movimientosDe(tx, turno.id) } : null;
    });
  }
}
