import { and, asc, desc, eq, gt, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { NuevaReservaGuardada, PagoGuardado, RepositorioReservas, ReservaGuardada } from "../../application/puertos/reservas";
import type { ReservaParaTurnos } from "../../domain/complejo/turnos";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { devolucion, pago, reserva, reservaHistorial } from "./esquema-empresa";

/** Código de PostgreSQL cuando la restricción EXCLUDE impide una reserva cruzada. */
const RESERVA_CRUZADA = "23P01";

const OCUPADO = "Alguien acaba de tomar ese horario. Elige otro turno.";

/** Un rango `[inicio, fin)` con zona horaria, armado en PostgreSQL. */
const rango = (inicio: Date, fin: Date) => sql`tstzrange(${inicio.toISOString()}::timestamptz, ${fin.toISOString()}::timestamptz)` as unknown as string;

/** Los extremos del rango se leen en segundos: así no dependen del formato de fecha del driver. */
const CAMPOS = {
  id: reserva.id,
  canchaId: reserva.canchaId,
  inicio: sql<number>`extract(epoch from lower(${reserva.rango}))::float8`,
  fin: sql<number>`extract(epoch from upper(${reserva.rango}))::float8`,
  turnos: reserva.turnos,
  monto: reserva.monto,
  estado: reserva.estado,
  venceEn: reserva.venceEn,
  usuarioId: reserva.usuarioId,
  clienteNombre: reserva.clienteNombre,
  clienteCorreo: reserva.clienteCorreo,
  clienteCelular: reserva.clienteCelular,
  motivo: reserva.motivo,
  reprogramada: sql<boolean>`${reserva.reprogramadaDesde} is not null`,
  diferenciaPorCobrar: reserva.diferenciaPorCobrar,
  creadaEn: reserva.creadaEn,
};

type Fila = {
  id: string;
  canchaId: string;
  inicio: number;
  fin: number;
  turnos: number;
  monto: number;
  estado: ReservaGuardada["estado"];
  venceEn: Date | null;
  usuarioId: string;
  clienteNombre: string;
  clienteCorreo: string;
  clienteCelular: string | null;
  motivo: string | null;
  reprogramada: boolean;
  diferenciaPorCobrar: number;
  creadaEn: Date;
};

const segundos = (valor: number) => new Date(Number(valor) * 1000);

function aReserva(fila: Fila, pagoGuardado: PagoGuardado | null): ReservaGuardada {
  return {
    id: fila.id,
    canchaId: fila.canchaId,
    inicio: segundos(fila.inicio),
    fin: segundos(fila.fin),
    turnos: fila.turnos,
    monto: fila.monto,
    estado: fila.estado,
    venceEn: fila.venceEn,
    cliente: { usuarioId: fila.usuarioId, nombre: fila.clienteNombre, correo: fila.clienteCorreo, celular: fila.clienteCelular },
    motivo: fila.motivo,
    reprogramada: Boolean(fila.reprogramada),
    diferenciaPorCobrar: fila.diferenciaPorCobrar,
    creadaEn: fila.creadaEn,
    pago: pagoGuardado,
  };
}

/** Separadas vigentes, por verificar y pagadas: las que ocupan el horario. */
const ACTIVA: SQL = sql`(${reserva.estado} in ('por_verificar', 'pagada') or (${reserva.estado} = 'separada' and ${reserva.venceEn} > now()))`;

/** Si dos clientes chocan por el mismo horario, Postgres puede cortar a uno con un "deadlock": también perdió la carrera. */
const BLOQUEO_MUTUO = "40P01";

function traducirCruce(error: unknown): unknown {
  const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
  return causa.code === RESERVA_CRUZADA || causa.code === BLOQUEO_MUTUO ? new ErrorDeNegocio("turno_ocupado", OCUPADO) : error;
}

/**
 * Pone en fila los cambios de horario de una misma cancha hasta el fin de la transacción.
 * Así cada intento ve al anterior ya terminado y el choque llega como "turno ocupado",
 * sin que Postgres tenga que cortar transacciones que se esperan entre sí.
 */
async function enFilaPorCancha(tx: TransaccionEmpresa, canchaId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${canchaId}, 0))`);
}

/** Reservas en la base de la empresa. Cada operación corre con la RLS activa. */
export class ReservasPostgres implements RepositorioReservas {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  /** Lee reservas con su último pago. */
  private async conPagos(tx: TransaccionEmpresa, filas: Fila[]): Promise<ReservaGuardada[]> {
    if (filas.length === 0) return [];

    const pagos = await tx
      .select()
      .from(pago)
      .where(
        inArray(
          pago.reservaId,
          filas.map((fila) => fila.id),
        ),
      )
      .orderBy(desc(pago.creadoEn));

    return filas.map((fila) => {
      const ultimo = pagos.find((actual) => actual.reservaId === fila.id);
      return aReserva(fila, ultimo ? { ...ultimo } : null);
    });
  }

  private async leer(tx: TransaccionEmpresa, condicion: SQL | undefined, orden: SQL = sql`lower(${reserva.rango})`) {
    return this.conPagos(tx, (await tx.select(CAMPOS).from(reserva).where(condicion).orderBy(orden)) as Fila[]);
  }

  private async historial(tx: TransaccionEmpresa, reservaId: string, de: string | null, a: string, usuarioId: string | null, motivo: string | null = null) {
    await tx.insert(reservaHistorial).values({ reservaId, de, a, usuarioId, motivo });
  }

  activasEntre(desde: Date, hasta: Date): Promise<ReservaParaTurnos[]> {
    return this.en(async (tx) => {
      const filas = (await tx
        .select({ canchaId: CAMPOS.canchaId, inicio: CAMPOS.inicio, fin: CAMPOS.fin, estado: CAMPOS.estado })
        .from(reserva)
        .where(and(ACTIVA, sql`${reserva.rango} && ${rango(desde, hasta)}`))) as Pick<Fila, "canchaId" | "inicio" | "fin" | "estado">[];

      return filas.map((fila) => ({ canchaId: fila.canchaId, inicio: segundos(fila.inicio), fin: segundos(fila.fin), estado: fila.estado as ReservaParaTurnos["estado"] }));
    });
  }

  async separar(nueva: NuevaReservaGuardada): Promise<ReservaGuardada> {
    try {
      return await this.en(async (tx) => {
        await enFilaPorCancha(tx, nueva.canchaId);

        // Las separaciones vencidas de esta cancha se liberan antes: así el turno se puede volver a tomar al instante.
        const vencidas = await tx
          .update(reserva)
          .set({ estado: "vencida" })
          .where(and(eq(reserva.canchaId, nueva.canchaId), eq(reserva.estado, "separada"), lte(reserva.venceEn, sql`now()`)))
          .returning({ id: reserva.id });
        for (const { id } of vencidas) await this.historial(tx, id, "separada", "vencida", null);

        const [creada] = (await tx
          .insert(reserva)
          .values({
            canchaId: nueva.canchaId,
            rango: rango(nueva.inicio, nueva.fin),
            turnos: nueva.turnos,
            monto: nueva.monto,
            estado: "separada",
            venceEn: nueva.venceEn,
            usuarioId: nueva.cliente.usuarioId,
            clienteNombre: nueva.cliente.nombre,
            clienteCorreo: nueva.cliente.correo,
            clienteCelular: nueva.cliente.celular,
            diferenciaPorCobrar: 0,
            origen: "web",
          })
          .returning(CAMPOS)) as Fila[];

        if (!creada) throw new Error("No se pudo guardar la reserva");
        await this.historial(tx, creada.id, null, "separada", nueva.cliente.usuarioId);
        return aReserva(creada, null);
      });
    } catch (error) {
      throw traducirCruce(error);
    }
  }

  buscar(id: string): Promise<ReservaGuardada | null> {
    return this.en(async (tx) => (await this.leer(tx, eq(reserva.id, id)))[0] ?? null);
  }

  deUsuario(usuarioId: string): Promise<ReservaGuardada[]> {
    return this.en((tx) => this.leer(tx, eq(reserva.usuarioId, usuarioId), sql`lower(${reserva.rango}) desc`));
  }

  separadasVigentesDe(usuarioId: string): Promise<number> {
    return this.en(async (tx) => {
      const [fila] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(reserva)
        .where(and(eq(reserva.usuarioId, usuarioId), eq(reserva.estado, "separada"), gt(reserva.venceEn, sql`now()`)));
      return Number(fila?.total ?? 0);
    });
  }

  registrarCaptura(id: string, datos: Pick<PagoGuardado, "medio" | "monto" | "capturaClave" | "numeroOperacion">, usuarioId: string): Promise<ReservaGuardada | null> {
    return this.en(async (tx) => {
      const [cambiada] = await tx
        .update(reserva)
        .set({ estado: "por_verificar", venceEn: null })
        .where(and(eq(reserva.id, id), eq(reserva.estado, "separada"), gt(reserva.venceEn, sql`now()`)))
        .returning({ id: reserva.id });

      if (!cambiada) return null;

      await tx.insert(pago).values({ reservaId: id, ...datos, estado: "por_verificar" });
      await this.historial(tx, id, "separada", "por_verificar", usuarioId);
      return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
    });
  }

  porVerificar(): Promise<ReservaGuardada[]> {
    return this.en((tx) => this.leer(tx, eq(reserva.estado, "por_verificar"), asc(reserva.creadaEn)));
  }

  decidir(id: string, { estado, usuarioId, motivo }: { estado: "pagada" | "cancelada"; usuarioId: string; motivo: string | null }): Promise<ReservaGuardada | null> {
    return this.en(async (tx) => {
      const [cambiada] = await tx
        .update(reserva)
        .set({ estado, motivo })
        .where(and(eq(reserva.id, id), eq(reserva.estado, "por_verificar")))
        .returning({ id: reserva.id });

      if (!cambiada) return null;

      await tx
        .update(pago)
        .set({ estado: estado === "pagada" ? "confirmado" : "rechazado", verificadoPor: usuarioId, verificadoEn: sql`now()` as unknown as Date })
        .where(and(eq(pago.reservaId, id), eq(pago.estado, "por_verificar")));
      await this.historial(tx, id, "por_verificar", estado, usuarioId, motivo);
      return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
    });
  }

  cancelar(id: string, { usuarioId, motivo, devolucion: monto }: { usuarioId: string; motivo: string; devolucion: number | null }): Promise<ReservaGuardada | null> {
    return this.en(async (tx) => {
      const [antes] = await tx.select({ estado: reserva.estado }).from(reserva).where(eq(reserva.id, id)).limit(1);
      const [cambiada] = await tx
        .update(reserva)
        .set({ estado: "cancelada", motivo, venceEn: null })
        .where(and(eq(reserva.id, id), inArray(reserva.estado, ["separada", "por_verificar", "pagada"])))
        .returning({ id: reserva.id });

      if (!cambiada || !antes) return null;

      if (monto) await tx.insert(devolucion).values({ reservaId: id, monto, estado: "pendiente", motivo });
      await this.historial(tx, id, antes.estado, "cancelada", usuarioId, motivo);
      return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
    });
  }

  async reprogramar(id: string, datos: { canchaId: string; inicio: Date; fin: Date; diferencia: number; usuarioId: string }): Promise<ReservaGuardada | null> {
    try {
      return await this.en(async (tx) => {
        await enFilaPorCancha(tx, datos.canchaId);

        const [cambiada] = await tx
          .update(reserva)
          .set({
            canchaId: datos.canchaId,
            reprogramadaDesde: sql`${reserva.rango}` as unknown as string,
            rango: rango(datos.inicio, datos.fin),
            diferenciaPorCobrar: datos.diferencia,
          })
          .where(and(eq(reserva.id, id), eq(reserva.estado, "pagada"), sql`${reserva.reprogramadaDesde} is null`))
          .returning({ id: reserva.id });

        if (!cambiada) return null;

        await this.historial(tx, id, "pagada", "pagada", datos.usuarioId, "Reprogramada");
        return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
      });
    } catch (error) {
      throw traducirCruce(error);
    }
  }

  vencerSeparaciones(): Promise<{ id: string; inicio: Date }[]> {
    return this.en(async (tx) => {
      const vencidas = (await tx
        .update(reserva)
        .set({ estado: "vencida" })
        .where(and(eq(reserva.estado, "separada"), lte(reserva.venceEn, sql`now()`)))
        .returning({ id: reserva.id, inicio: CAMPOS.inicio })) as { id: string; inicio: number }[];

      for (const { id } of vencidas) await this.historial(tx, id, "separada", "vencida", null);
      return vencidas.map(({ id, inicio }) => ({ id, inicio: segundos(inicio) }));
    });
  }

  delRango(desde: Date, hasta: Date): Promise<ReservaGuardada[]> {
    return this.en((tx) => this.leer(tx, and(ACTIVA, sql`${reserva.rango} && ${rango(desde, hasta)}`)));
  }
}
