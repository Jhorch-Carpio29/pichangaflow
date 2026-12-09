import { and, asc, desc, eq, gt, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { CobroEnCaja, DevolucionGuardada, NuevaReservaGuardada, PagoGuardado, RepositorioReservas, ReservaGuardada, ReservaMostradorGuardada } from "../../application/puertos/reservas";
import type { ReservaParaTurnos } from "../../domain/complejo/turnos";
import { SIN_TURNO } from "../../domain/caja/caja";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, devolucion, evento, movimientoCaja, pago, reserva, reservaHistorial, turnoCaja } from "./esquema-empresa";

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
  clienteDni: sql<string | null>`(select c.dni from cliente_mostrador c where c.id = "reserva"."cliente_mostrador_id")`,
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
  usuarioId: string | null;
  clienteNombre: string;
  clienteCorreo: string | null;
  clienteCelular: string | null;
  clienteDni: string | null;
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
    cliente: { usuarioId: fila.usuarioId, nombre: fila.clienteNombre, correo: fila.clienteCorreo, celular: fila.clienteCelular, dni: fila.clienteDni },
    motivo: fila.motivo,
    reprogramada: Boolean(fila.reprogramada),
    diferenciaPorCobrar: fila.diferenciaPorCobrar,
    creadaEn: fila.creadaEn,
    pago: pagoGuardado,
  };
}

/** Separadas vigentes, por verificar y pagadas: las que ocupan el horario. */
const ACTIVA: SQL = sql`(${reserva.estado} in ('por_verificar', 'pagada') or (${reserva.estado} = 'separada' and ${reserva.venceEn} > now()))`;

/** Código de PostgreSQL cuando se repite una clave: aquí, el mismo cobro enviado dos veces a la vez. */
const CLAVE_REPETIDA = "23505";

const codigoDe = (error: unknown) => (((error as { cause?: unknown }).cause ?? error) as { code?: string }).code;

/** Si dos clientes chocan por el mismo horario, Postgres puede cortar a uno con un "deadlock": también perdió la carrera. */
const BLOQUEO_MUTUO = "40P01";

function traducirCruce(error: unknown): unknown {
  const codigo = codigoDe(error);
  return codigo === RESERVA_CRUZADA || codigo === BLOQUEO_MUTUO ? new ErrorDeNegocio("turno_ocupado", OCUPADO) : error;
}

/**
 * Pone en fila los cambios de horario de una misma cancha hasta el fin de la transacción.
 * Así cada intento ve al anterior ya terminado y el choque llega como "turno ocupado",
 * sin que Postgres tenga que cortar transacciones que se esperan entre sí.
 */
/** Bloquea el turno de caja abierto de quien cobra: nadie lo cierra mientras entra este movimiento. */
export async function turnoAbiertoDe(tx: TransaccionEmpresa, usuarioId: string): Promise<string> {
  const [turno] = await tx
    .select({ id: turnoCaja.id })
    .from(turnoCaja)
    .where(and(eq(turnoCaja.usuarioId, usuarioId), eq(turnoCaja.estado, "abierto")))
    .for("update");
  if (!turno) throw new ErrorDeNegocio("sin_turno_caja", SIN_TURNO);
  return turno.id;
}

const CAMPOS_DEVOLUCION = {
  id: devolucion.id,
  reservaId: devolucion.reservaId,
  eventoId: devolucion.eventoId,
  monto: devolucion.monto,
  estado: devolucion.estado,
  motivo: devolucion.motivo,
  creadaEn: devolucion.creadaEn,
  medio: devolucion.medio,
  hechaPor: devolucion.hechaPor,
  hechaEn: devolucion.hechaEn,
  canchaId: reserva.canchaId,
  // Una devolución de evento no tiene reserva: se muestran los días del evento y su cliente.
  inicio: sql<number>`coalesce(extract(epoch from lower(${reserva.rango})), extract(epoch from (${evento.primerDia}::timestamp at time zone 'America/Lima')))::float8`,
  fin: sql<number>`coalesce(extract(epoch from upper(${reserva.rango})), extract(epoch from ((${evento.ultimoDia} + 1)::timestamp at time zone 'America/Lima')))::float8`,
  clienteNombre: sql<string>`coalesce(${reserva.clienteNombre}, ${evento.clienteNombre})`,
  clienteCelular: sql<string | null>`coalesce(${reserva.clienteCelular}, ${evento.contactoCelular})`,
};

type FilaDevolucion = Omit<DevolucionGuardada, "reserva"> & { canchaId: string | null; inicio: number; fin: number; clienteNombre: string; clienteCelular: string | null };

function aDevolucion({ canchaId, inicio, fin, clienteNombre, clienteCelular, ...fila }: FilaDevolucion): DevolucionGuardada {
  return { ...fila, reserva: { canchaId, inicio: segundos(inicio), fin: segundos(fin), clienteNombre, clienteCelular } };
}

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
        .select({ canchaId: CAMPOS.canchaId, inicio: CAMPOS.inicio, fin: CAMPOS.fin, estado: CAMPOS.estado, eventoId: reserva.eventoId })
        .from(reserva)
        .where(and(ACTIVA, sql`${reserva.rango} && ${rango(desde, hasta)}`))) as (Pick<Fila, "canchaId" | "inicio" | "fin" | "estado"> & { eventoId: string | null })[];

      // Los días apartados por un evento se ven como "evento" (morados), no como una reserva más.
      return filas.map((fila) => ({ canchaId: fila.canchaId, inicio: segundos(fila.inicio), fin: segundos(fila.fin), estado: fila.eventoId ? "evento" : (fila.estado as ReservaParaTurnos["estado"]) }));
    });
  }

  /** Las separaciones vencidas de la cancha se liberan antes de guardar: así el turno se puede volver a tomar al instante. */
  private async liberarVencidas(tx: TransaccionEmpresa, canchaId: string) {
    const vencidas = await tx
      .update(reserva)
      .set({ estado: "vencida" })
      .where(and(eq(reserva.canchaId, canchaId), eq(reserva.estado, "separada"), lte(reserva.venceEn, sql`now()`)))
      .returning({ id: reserva.id });
    for (const { id } of vencidas) await this.historial(tx, id, "separada", "vencida", null);
  }

  async separar(nueva: NuevaReservaGuardada): Promise<ReservaGuardada> {
    try {
      return await this.en(async (tx) => {
        await enFilaPorCancha(tx, nueva.canchaId);
        await this.liberarVencidas(tx, nueva.canchaId);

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

  async reservarEnMostrador(nueva: ReservaMostradorGuardada): Promise<{ reserva: ReservaGuardada; nueva: boolean }> {
    try {
      return await this.en(async (tx) => {
        // Si este cobro ya se hizo (el navegador lo reintentó), se devuelve tal cual: no se cobra dos veces.
        const [yaHecha] = await this.leer(tx, eq(reserva.id, nueva.id));
        if (yaHecha) return { reserva: yaHecha, nueva: false };

        const turno = { id: await turnoAbiertoDe(tx, nueva.cobro.usuarioId) };

        await enFilaPorCancha(tx, nueva.canchaId);
        await this.liberarVencidas(tx, nueva.canchaId);

        const { cliente, cobro } = nueva;
        await tx.insert(reserva).values({
          id: nueva.id,
          canchaId: nueva.canchaId,
          rango: rango(nueva.inicio, nueva.fin),
          turnos: nueva.turnos,
          monto: nueva.monto,
          estado: "pagada",
          venceEn: null,
          usuarioId: null,
          clienteMostradorId: cliente.clienteMostradorId,
          clienteNombre: cliente.nombre,
          clienteCorreo: cliente.correo,
          clienteCelular: cliente.celular,
          diferenciaPorCobrar: 0,
          origen: "mostrador",
          cobradaPor: cobro.usuarioId,
        });
        await tx.insert(pago).values({
          reservaId: nueva.id,
          medio: cobro.medio,
          monto: nueva.monto,
          numeroOperacion: cobro.numeroOperacion,
          estado: "confirmado",
          verificadoPor: cobro.usuarioId,
          verificadoEn: sql`now()` as unknown as Date,
        });
        await tx.insert(movimientoCaja).values({
          turnoId: turno.id,
          tipo: "reserva",
          medio: cobro.medio,
          monto: nueva.monto,
          reservaId: nueva.id,
          numeroOperacion: cobro.numeroOperacion,
          creadoPor: cobro.usuarioId,
        });
        await this.historial(tx, nueva.id, null, "pagada", cobro.usuarioId, "Cobrada en mostrador");
        await tx.insert(auditoria).values({
          usuarioId: cobro.usuarioId,
          accion: "reserva.mostrador",
          despues: { reservaId: nueva.id, turnoId: turno.id, monto: nueva.monto, medio: cobro.medio },
        });

        const [guardada] = await this.leer(tx, eq(reserva.id, nueva.id));
        return { reserva: guardada as ReservaGuardada, nueva: true };
      });
    } catch (error) {
      // El mismo cobro enviado dos veces a la vez: el segundo encuentra la reserva del primero.
      if (codigoDe(error) === CLAVE_REPETIDA) {
        const existente = await this.buscar(nueva.id);
        if (existente) return { reserva: existente, nueva: false };
      }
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
      await tx.insert(auditoria).values({ usuarioId, accion: estado === "pagada" ? "pago.confirmar" : "pago.rechazar", despues: { reservaId: id, motivo } });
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
      await tx.insert(auditoria).values({ usuarioId, accion: "reserva.cancelar", antes: { estado: antes.estado }, despues: { reservaId: id, motivo, devolucion: monto } });
      return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
    });
  }

  async reprogramar(id: string, datos: { canchaId: string; inicio: Date; fin: Date; diferencia: number; usuarioId: string; cobro?: CobroEnCaja }): Promise<ReservaGuardada | null> {
    const { cobro } = datos;
    try {
      return await this.en(async (tx) => {
        // Primero el turno de caja y luego la cancha, en el mismo orden que el mostrador.
        const turnoId = cobro && datos.diferencia > 0 ? await turnoAbiertoDe(tx, cobro.usuarioId) : null;
        await enFilaPorCancha(tx, datos.canchaId);

        const [cambiada] = await tx
          .update(reserva)
          .set({
            canchaId: datos.canchaId,
            reprogramadaDesde: sql`${reserva.rango}` as unknown as string,
            rango: rango(datos.inicio, datos.fin),
            // El personal cobra la diferencia al momento: no queda nada pendiente.
            diferenciaPorCobrar: turnoId ? 0 : datos.diferencia,
          })
          .where(and(eq(reserva.id, id), eq(reserva.estado, "pagada"), sql`${reserva.reprogramadaDesde} is null`))
          .returning({ id: reserva.id });

        if (!cambiada) return null;

        await this.historial(tx, id, "pagada", "pagada", datos.usuarioId, "Reprogramada");
        await tx.insert(auditoria).values({
          usuarioId: datos.usuarioId,
          accion: "reserva.reprogramar",
          despues: { reservaId: id, canchaId: datos.canchaId, inicio: datos.inicio.toISOString(), fin: datos.fin.toISOString(), diferencia: datos.diferencia },
        });
        if (turnoId && cobro) {
          await tx.insert(movimientoCaja).values({
            turnoId,
            tipo: "diferencia",
            medio: cobro.medio,
            monto: datos.diferencia,
            reservaId: id,
            numeroOperacion: cobro.numeroOperacion,
            creadoPor: cobro.usuarioId,
          });
          await tx.insert(auditoria).values({
            usuarioId: cobro.usuarioId,
            accion: "reserva.diferencia",
            despues: { reservaId: id, turnoId, monto: datos.diferencia, medio: cobro.medio },
          });
        }
        return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
      });
    } catch (error) {
      throw traducirCruce(error);
    }
  }

  marcarInasistencia(id: string, usuarioId: string): Promise<ReservaGuardada | null> {
    return this.en(async (tx) => {
      const motivo = "No se presentó";
      const [cambiada] = await tx
        .update(reserva)
        .set({ estado: "no_se_presento", motivo })
        .where(and(eq(reserva.id, id), eq(reserva.estado, "pagada")))
        .returning({ id: reserva.id });
      if (!cambiada) return null;

      await this.historial(tx, id, "pagada", "no_se_presento", usuarioId, motivo);
      await tx.insert(auditoria).values({ usuarioId, accion: "reserva.inasistencia", despues: { reservaId: id } });
      return (await this.leer(tx, eq(reserva.id, id)))[0] ?? null;
    });
  }

  devoluciones(estado?: DevolucionGuardada["estado"]): Promise<DevolucionGuardada[]> {
    return this.en(async (tx) => {
      const filas = await tx
        .select(CAMPOS_DEVOLUCION)
        .from(devolucion)
        .leftJoin(reserva, eq(reserva.id, devolucion.reservaId))
        .leftJoin(evento, eq(evento.id, devolucion.eventoId))
        .where(estado ? eq(devolucion.estado, estado) : undefined)
        .orderBy(asc(devolucion.creadaEn));
      return (filas as FilaDevolucion[]).map(aDevolucion);
    });
  }

  marcarDevolucionHecha(id: string, cobro: CobroEnCaja): Promise<DevolucionGuardada | null> {
    return this.en(async (tx) => {
      // Bloqueada: un doble clic o dos cajeros a la vez no la devuelven dos veces.
      const [actual] = await tx.select({ monto: devolucion.monto, estado: devolucion.estado, reservaId: devolucion.reservaId, eventoId: devolucion.eventoId }).from(devolucion).where(eq(devolucion.id, id)).for("update");
      if (!actual) return null;
      if (actual.estado === "hecha") throw new ErrorDeNegocio("accion_no_permitida", "Esta devolución ya se marcó como hecha.");

      const turnoId = cobro.medio === "efectivo" ? await turnoAbiertoDe(tx, cobro.usuarioId) : null;
      await tx
        .update(devolucion)
        .set({ estado: "hecha", medio: cobro.medio, hechaPor: cobro.usuarioId, hechaEn: sql`now()` as unknown as Date, turnoId })
        .where(eq(devolucion.id, id));

      if (turnoId) {
        await tx.insert(movimientoCaja).values({
          turnoId,
          tipo: "devolucion",
          medio: "efectivo",
          monto: -actual.monto,
          reservaId: actual.reservaId,
          eventoId: actual.eventoId,
          devolucionId: id,
          creadoPor: cobro.usuarioId,
        });
      }
      await tx.insert(auditoria).values({
        usuarioId: cobro.usuarioId,
        accion: "devolucion.hecha",
        despues: { devolucionId: id, reservaId: actual.reservaId, monto: actual.monto, medio: cobro.medio, numeroOperacion: cobro.numeroOperacion, turnoId },
      });

      const [hecha] = await tx.select(CAMPOS_DEVOLUCION).from(devolucion).leftJoin(reserva, eq(reserva.id, devolucion.reservaId)).leftJoin(evento, eq(evento.id, devolucion.eventoId)).where(eq(devolucion.id, id));
      return aDevolucion(hecha as FilaDevolucion);
    });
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
    const activaOInasistencia = sql`(${ACTIVA} or ${reserva.estado} = 'no_se_presento')`;
    return this.en((tx) => this.leer(tx, and(activaOInasistencia, sql`${reserva.rango} && ${rango(desde, hasta)}`)));
  }
}
