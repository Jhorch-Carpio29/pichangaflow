import type { Choque } from "@pichangaflow/shared";
import { and, asc, desc, eq, gte, inArray, lte, ne, sql, type SQL } from "drizzle-orm";
import type { Aprobacion, CanchaConTarifaDia, EventoGuardado, NuevoPagoEvento, PagoEventoGuardado, FiltroEventos, NuevoEventoGuardado, RepositorioEventos } from "../../application/puertos/eventos";
import { ErrorDeNegocio } from "../../domain/errores";
import { validarPago, validarTransicionEvento } from "../../domain/eventos/eventos";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, bloqueo, cancha, devolucion, diaEspecial, evento, eventoCancha, movimientoCaja, pagoEvento, politica, reserva } from "./esquema-empresa";
import { turnoAbiertoDe } from "./repositorio-reservas";

/** Código de PostgreSQL cuando la restricción EXCLUDE impide una reserva cruzada, o cuando dos se esperan entre sí. */
const RESERVA_CRUZADA = "23P01";
const BLOQUEO_MUTUO = "40P01";
const OCUPADO = "Alguien acaba de tomar esos días. Revisa los choques.";
const CLAVE_REPETIDA = "23505";
const SIN_ADELANTO = "No se pagó el adelanto a tiempo.";

const codigoDe = (error: unknown) => (((error as { cause?: unknown }).cause ?? error) as { code?: string }).code;

const rango = (inicio: Date, fin: Date) => sql`tstzrange(${inicio.toISOString()}::timestamptz, ${fin.toISOString()}::timestamptz)`;
const segundos = (valor: number) => new Date(Number(valor) * 1000).toISOString();

/** Separadas vigentes, por verificar y pagadas: las que ocupan el horario. */
const ACTIVA: SQL = sql`(${reserva.estado} in ('por_verificar', 'pagada') or (${reserva.estado} = 'separada' and ${reserva.venceEn} > now()))`;

type FilaEvento = typeof evento.$inferSelect;

/** Bloquea los cambios de horario de cada cancha, siempre en el mismo orden (sin esperas cruzadas). */
async function enFilaPorCanchas(tx: TransaccionEmpresa, canchaIds: readonly string[]) {
  for (const id of [...canchaIds].sort()) await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`);
}

/** Eventos de la empresa, con la RLS activa. */
export class EventosPostgres implements RepositorioEventos {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  private async leer(tx: TransaccionEmpresa, condicion: SQL | undefined, orden: SQL[] = [asc(evento.primerDia), asc(evento.creadoEn)]): Promise<EventoGuardado[]> {
    const filas = await tx.select().from(evento).where(condicion).orderBy(...orden);
    if (filas.length === 0) return [];
    const canchas = await tx
      .select({ eventoId: eventoCancha.eventoId, id: cancha.id, nombre: cancha.nombre, tarifaDia: eventoCancha.tarifaDia })
      .from(eventoCancha)
      .innerJoin(cancha, eq(cancha.id, eventoCancha.canchaId))
      .where(inArray(eventoCancha.eventoId, filas.map(({ id }) => id)))
      .orderBy(asc(cancha.nombre));
    return filas.map((fila) => aEvento(fila, canchas.filter((actual) => actual.eventoId === fila.id).map(({ id, nombre, tarifaDia }) => ({ id, nombre, tarifaDia }))));
  }

  canchasConTarifa(): Promise<CanchaConTarifaDia[]> {
    return this.en((tx) => tx.select({ id: cancha.id, nombre: cancha.nombre, estado: cancha.estado, tarifaDia: cancha.tarifaDia }).from(cancha).orderBy(asc(cancha.nombre)));
  }

  tarifaComplejo(): Promise<number | null> {
    return this.en(async (tx) => (await tx.select({ tarifa: politica.tarifaComplejoDia }).from(politica))[0]?.tarifa ?? null);
  }

  fijarTarifaCancha(id: string, tarifaDia: number | null, usuarioId: string): Promise<boolean> {
    return this.en(async (tx) => {
      const [antes] = await tx.select({ tarifaDia: cancha.tarifaDia }).from(cancha).where(eq(cancha.id, id)).for("update");
      if (!antes) return false;
      await tx.update(cancha).set({ tarifaDia }).where(eq(cancha.id, id));
      await tx.insert(auditoria).values({ usuarioId, accion: "cancha.tarifa_dia", antes: { canchaId: id, ...antes }, despues: { canchaId: id, tarifaDia } });
      return true;
    });
  }

  fijarTarifaComplejo(tarifaDia: number | null, usuarioId: string): Promise<void> {
    return this.en(async (tx) => {
      const [antes] = await tx.select({ tarifaDia: politica.tarifaComplejoDia }).from(politica);
      // La política nace con sus valores por defecto la primera vez que se guarda algo.
      await tx
        .insert(politica)
        .values({ empresaId: this.empresaId, tarifaComplejoDia: tarifaDia } as typeof politica.$inferInsert)
        .onConflictDoUpdate({ target: politica.empresaId, set: { tarifaComplejoDia: tarifaDia } });
      await tx.insert(auditoria).values({ usuarioId, accion: "politica.tarifa_complejo_dia", antes: antes ?? null, despues: { tarifaDia } });
    });
  }

  async crear(nuevo: NuevoEventoGuardado): Promise<EventoGuardado> {
    try {
      return await this.en(async (tx) => {
        const { aprobacion } = nuevo;
        if (aprobacion) await enFilaPorCanchas(tx, aprobacion.canchaIds);

        const [creado] = await tx
          .insert(evento)
          .values({
            tipo: nuevo.tipo,
            usuarioId: nuevo.cliente.usuarioId,
            clienteMostradorId: nuevo.cliente.clienteMostradorId,
            clienteNombre: nuevo.cliente.nombre,
            clienteCorreo: nuevo.cliente.correo,
            contactoNombre: nuevo.contacto.nombre,
            contactoCelular: nuevo.contacto.celular,
            primerDia: nuevo.primerDia,
            ultimoDia: nuevo.ultimoDia,
            complejoCompleto: nuevo.complejoCompleto,
            asistentes: nuevo.asistentes,
            aforo: nuevo.aforo,
            comentario: nuevo.comentario,
            totalCalculado: nuevo.totalCalculado,
            total: nuevo.total,
            motivoAjuste: nuevo.motivoAjuste,
            estado: aprobacion ? "aprobado" : "solicitado",
            adelanto: aprobacion?.adelanto ?? null,
            venceEn: aprobacion?.venceEn ?? null,
            aprobadoPor: aprobacion?.usuarioId ?? null,
            aprobadoEn: aprobacion ? (sql`now()` as unknown as Date) : null,
            creadoPor: nuevo.creadoPor,
          })
          .returning({ id: evento.id });
        if (!creado) throw new Error("No se pudo guardar el evento");

        if (nuevo.canchas.length > 0) {
          await tx.insert(eventoCancha).values(nuevo.canchas.map(({ id, tarifaDia }) => ({ eventoId: creado.id, canchaId: id, tarifaDia })));
        }
        if (aprobacion) await this.apartarDias(tx, creado.id, nuevo.cliente.nombre, aprobacion);

        await tx.insert(auditoria).values({
          usuarioId: nuevo.creadoPor,
          accion: aprobacion ? "evento.registrar" : "evento.solicitar",
          despues: { eventoId: creado.id, tipo: nuevo.tipo, primerDia: nuevo.primerDia, ultimoDia: nuevo.ultimoDia, total: nuevo.total, motivoAjuste: nuevo.motivoAjuste },
        });
        return (await this.leer(tx, eq(evento.id, creado.id)))[0] as EventoGuardado;
      });
    } catch (error) {
      const codigo = codigoDe(error);
      throw codigo === RESERVA_CRUZADA || codigo === BLOQUEO_MUTUO ? new ErrorDeNegocio("turno_ocupado", OCUPADO) : error;
    }
  }

  async aprobar(id: string, aprobacion: Aprobacion): Promise<EventoGuardado | null> {
    try {
      return await this.en(async (tx) => {
        await enFilaPorCanchas(tx, aprobacion.canchaIds);
        const [actual] = await tx.select({ estado: evento.estado, clienteNombre: evento.clienteNombre }).from(evento).where(eq(evento.id, id)).for("update");
        if (!actual) return null;
        validarTransicionEvento(actual.estado, "aprobado");

        await tx
          .update(evento)
          .set({ estado: "aprobado", adelanto: aprobacion.adelanto, venceEn: aprobacion.venceEn, aprobadoPor: aprobacion.usuarioId, aprobadoEn: sql`now()` })
          .where(eq(evento.id, id));
        await this.apartarDias(tx, id, actual.clienteNombre, aprobacion);
        await tx.insert(auditoria).values({ usuarioId: aprobacion.usuarioId, accion: "evento.aprobar", antes: { eventoId: id, estado: actual.estado }, despues: { eventoId: id, estado: "aprobado", adelanto: aprobacion.adelanto } });
        return (await this.leer(tx, eq(evento.id, id)))[0] ?? null;
      });
    } catch (error) {
      const codigo = codigoDe(error);
      throw codigo === RESERVA_CRUZADA || codigo === BLOQUEO_MUTUO ? new ErrorDeNegocio("turno_ocupado", OCUPADO) : error;
    }
  }

  rechazar(id: string, datos: { motivo: string; usuarioId: string }): Promise<EventoGuardado | null> {
    return this.en(async (tx) => {
      const [actual] = await tx.select({ estado: evento.estado }).from(evento).where(eq(evento.id, id)).for("update");
      if (!actual) return null;
      validarTransicionEvento(actual.estado, "rechazado");
      await tx.update(evento).set({ estado: "rechazado", motivo: datos.motivo }).where(eq(evento.id, id));
      await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "evento.rechazar", antes: { eventoId: id, estado: actual.estado }, despues: { eventoId: id, estado: "rechazado", motivo: datos.motivo } });
      return (await this.leer(tx, eq(evento.id, id)))[0] ?? null;
    });
  }

  async pagar(id: string, nuevo: NuevoPagoEvento): Promise<{ evento: EventoGuardado; pago: PagoEventoGuardado; nuevo: boolean } | null> {
    try {
      return await this.en(async (tx) => {
        // Un reintento del navegador: el pago ya existe y no se cobra otra vez.
        const [yaHecho] = await tx.select().from(pagoEvento).where(eq(pagoEvento.id, nuevo.id));
        if (yaHecho) return { evento: (await this.leer(tx, eq(evento.id, yaHecho.eventoId)))[0] as EventoGuardado, pago: yaHecho, nuevo: false };

        const turnoId = await turnoAbiertoDe(tx, nuevo.creadoPor);
        // Bloqueado: dos cobros a la vez nunca pasan el saldo.
        const [actual] = await tx.select({ estado: evento.estado, total: evento.total, pagado: evento.pagado, adelanto: evento.adelanto }).from(evento).where(eq(evento.id, id)).for("update");
        if (!actual) return null;
        validarPago(actual.estado, actual.total, actual.pagado, nuevo.monto);

        const pagado = actual.pagado + nuevo.monto;
        const confirma = actual.estado === "aprobado" && pagado >= (actual.adelanto ?? 0);
        const [pago] = await tx.insert(pagoEvento).values({ ...nuevo, eventoId: id, turnoId }).returning();
        await tx.insert(movimientoCaja).values({ turnoId, tipo: "evento", medio: nuevo.medio, monto: nuevo.monto, eventoId: id, numeroOperacion: nuevo.numeroOperacion, creadoPor: nuevo.creadoPor });
        await tx
          .update(evento)
          .set({ pagado, ...(confirma ? { estado: "confirmado" as const, venceEn: null } : {}) })
          .where(eq(evento.id, id));
        await tx.insert(auditoria).values({
          usuarioId: nuevo.creadoPor,
          accion: "evento.pagar",
          antes: { eventoId: id, estado: actual.estado, pagado: actual.pagado },
          despues: { eventoId: id, estado: confirma ? "confirmado" : actual.estado, pagado, pagoId: nuevo.id, turnoId, medio: nuevo.medio, monto: nuevo.monto },
        });
        return { evento: (await this.leer(tx, eq(evento.id, id)))[0] as EventoGuardado, pago: pago as PagoEventoGuardado, nuevo: true };
      });
    } catch (error) {
      // El mismo cobro enviado dos veces a la vez: el segundo encuentra el del primero.
      if (codigoDe(error) !== CLAVE_REPETIDA) throw error;
      const pago = await this.pago(nuevo.id);
      if (!pago) throw error;
      return { evento: (await this.buscar(pago.eventoId)) as EventoGuardado, pago, nuevo: false };
    }
  }

  pagos(eventoId: string): Promise<PagoEventoGuardado[]> {
    return this.en((tx) => tx.select(CAMPOS_PAGO).from(pagoEvento).where(eq(pagoEvento.eventoId, eventoId)).orderBy(asc(pagoEvento.creadoEn)));
  }

  pago(id: string): Promise<PagoEventoGuardado | null> {
    return this.en(async (tx) => (await tx.select(CAMPOS_PAGO).from(pagoEvento).where(eq(pagoEvento.id, id)))[0] ?? null);
  }

  cancelar(id: string, datos: { motivo: string; usuarioId: string; devolucion: (evento: EventoGuardado) => number }): Promise<{ evento: EventoGuardado; devolucion: number } | null> {
    return this.en(async (tx) => {
      await tx.select({ id: evento.id }).from(evento).where(eq(evento.id, id)).for("update");
      const [actual] = await this.leer(tx, eq(evento.id, id));
      if (!actual) return null;
      validarTransicionEvento(actual.estado, "cancelado");
      const monto = datos.devolucion(actual);
      await this.anular(tx, actual, datos.motivo, monto);
      await tx.insert(auditoria).values({
        usuarioId: datos.usuarioId,
        accion: "evento.cancelar",
        antes: { eventoId: id, estado: actual.estado, pagado: actual.pagado },
        despues: { eventoId: id, estado: "cancelado", motivo: datos.motivo, devolucion: monto },
      });
      return { evento: (await this.leer(tx, eq(evento.id, id)))[0] as EventoGuardado, devolucion: monto };
    });
  }

  vencer(): Promise<EventoGuardado[]> {
    return this.en(async (tx) => {
      const vencidos = await this.leer(tx, and(eq(evento.estado, "aprobado"), lte(evento.venceEn, sql`now()`)));
      for (const vencido of vencidos) {
        // Bloqueado y releído: si justo pagó el adelanto, ya está confirmado y no se toca.
        const [fila] = await tx.select({ estado: evento.estado }).from(evento).where(eq(evento.id, vencido.id)).for("update");
        if (fila?.estado !== "aprobado") continue;
        await this.anular(tx, vencido, SIN_ADELANTO, vencido.pagado);
      }
      const ids = vencidos.map(({ id }) => id);
      return ids.length === 0 ? [] : this.leer(tx, and(inArray(evento.id, ids), eq(evento.estado, "cancelado")));
    });
  }

  finalizar(hoy: string): Promise<EventoGuardado[]> {
    return this.en(async (tx) => {
      const filas = await tx.update(evento).set({ estado: "finalizado" }).where(and(eq(evento.estado, "confirmado"), sql`${evento.ultimoDia} < ${hoy}::date`)).returning({ id: evento.id });
      return filas.length === 0 ? [] : this.leer(tx, inArray(evento.id, filas.map(({ id }) => id)));
    });
  }

  /** Cancela, libera los días apartados y deja pendiente lo que haya que devolver. */
  private async anular(tx: TransaccionEmpresa, actual: EventoGuardado, motivo: string, devolver: number) {
    await tx.update(evento).set({ estado: "cancelado", motivo, venceEn: null }).where(eq(evento.id, actual.id));
    await tx.update(reserva).set({ estado: "cancelada", motivo }).where(and(eq(reserva.eventoId, actual.id), eq(reserva.estado, "pagada")));
    if (devolver > 0) await tx.insert(devolucion).values({ eventoId: actual.id, monto: devolver, estado: "pendiente", motivo });
  }

  /** Una reserva de origen "evento" por cancha: el EXCLUDE de las reservas impide cualquier cruce. */
  private async apartarDias(tx: TransaccionEmpresa, eventoId: string, clienteNombre: string, aprobacion: Aprobacion) {
    // Las separaciones vencidas no deben chocar: se liberan antes.
    await tx
      .update(reserva)
      .set({ estado: "vencida" })
      .where(and(inArray(reserva.canchaId, aprobacion.canchaIds), eq(reserva.estado, "separada"), lte(reserva.venceEn, sql`now()`)));
    await tx.insert(reserva).values(
      aprobacion.canchaIds.map((canchaId) => ({
        canchaId,
        rango: rango(aprobacion.inicio, aprobacion.fin) as unknown as string,
        turnos: 1,
        monto: 0,
        estado: "pagada" as const,
        usuarioId: null,
        clienteNombre,
        diferenciaPorCobrar: 0,
        origen: "evento" as const,
        eventoId,
      })),
    );
  }

  buscar(id: string): Promise<EventoGuardado | null> {
    return this.en(async (tx) => (await this.leer(tx, eq(evento.id, id)))[0] ?? null);
  }

  listar(filtro: FiltroEventos): Promise<EventoGuardado[]> {
    return this.en((tx) =>
      this.leer(
        tx,
        and(
          filtro.estado ? eq(evento.estado, filtro.estado) : undefined,
          filtro.usuarioId ? eq(evento.usuarioId, filtro.usuarioId) : undefined,
          filtro.hasta ? lte(evento.primerDia, filtro.hasta) : undefined,
          filtro.desde ? gte(evento.ultimoDia, filtro.desde) : undefined,
        ),
        filtro.usuarioId ? [desc(evento.primerDia)] : undefined,
      ),
    );
  }

  choques(datos: { canchaIds: string[]; inicio: Date; fin: Date; primerDia: string; ultimoDia: string; sinEvento?: string }): Promise<Choque[]> {
    return this.en(async (tx) => {
      const enRango = sql`${reserva.rango} && ${rango(datos.inicio, datos.fin)}`;
      const reservas =
        datos.canchaIds.length === 0
          ? []
          : ((await tx
              .select({
                id: reserva.id,
                eventoId: reserva.eventoId,
                canchaNombre: cancha.nombre,
                inicio: sql<number>`extract(epoch from lower(${reserva.rango}))::float8`,
                fin: sql<number>`extract(epoch from upper(${reserva.rango}))::float8`,
                estado: reserva.estado,
                clienteNombre: reserva.clienteNombre,
              })
              .from(reserva)
              .innerJoin(cancha, eq(cancha.id, reserva.canchaId))
              .where(and(ACTIVA, enRango, inArray(reserva.canchaId, datos.canchaIds), datos.sinEvento ? sql`${reserva.eventoId} is distinct from ${datos.sinEvento}` : undefined))
              .orderBy(sql`lower(${reserva.rango})`, asc(cancha.nombre))) as { id: string; eventoId: string | null; canchaNombre: string; inicio: number; fin: number; estado: string; clienteNombre: string }[]);

      const cierres = await tx
        .select({ fecha: diaEspecial.fecha, motivo: diaEspecial.motivo })
        .from(diaEspecial)
        .where(and(gte(diaEspecial.fecha, datos.primerDia), lte(diaEspecial.fecha, datos.ultimoDia)))
        .orderBy(asc(diaEspecial.fecha));

      const bloqueos = (await tx
        .select({
          id: bloqueo.id,
          canchaNombre: cancha.nombre,
          inicio: sql<number>`extract(epoch from lower(${bloqueo.rango}))::float8`,
          fin: sql<number>`extract(epoch from upper(${bloqueo.rango}))::float8`,
          motivo: bloqueo.motivo,
        })
        .from(bloqueo)
        .leftJoin(cancha, eq(cancha.id, bloqueo.canchaId))
        .where(
          and(
            sql`${bloqueo.rango} && ${rango(datos.inicio, datos.fin)}`,
            datos.canchaIds.length === 0 ? undefined : sql`(${bloqueo.canchaId} is null or ${inArray(bloqueo.canchaId, datos.canchaIds)})`,
          ),
        )
        .orderBy(sql`lower(${bloqueo.rango})`)) as { id: string; canchaNombre: string | null; inicio: number; fin: number; motivo: string }[];

      return [
        ...reservas.map((fila) => ({
          tipo: fila.eventoId ? ("evento" as const) : ("reserva" as const),
          id: fila.eventoId ?? fila.id,
          canchaNombre: fila.canchaNombre,
          inicio: segundos(fila.inicio),
          fin: segundos(fila.fin),
          detalle: fila.eventoId ? `Evento de ${fila.clienteNombre}` : `${fila.clienteNombre} · ${ESTADO_RESERVA[fila.estado] ?? fila.estado}`,
        })),
        ...cierres.map((fila) => ({
          tipo: "cierre" as const,
          id: fila.fecha,
          canchaNombre: null,
          inicio: new Date(`${fila.fecha}T00:00:00-05:00`).toISOString(),
          fin: new Date(`${fila.fecha}T23:59:59-05:00`).toISOString(),
          detalle: fila.motivo ?? "Día cerrado",
        })),
        ...bloqueos.map((fila) => ({ tipo: "bloqueo" as const, id: fila.id, canchaNombre: fila.canchaNombre, inicio: segundos(fila.inicio), fin: segundos(fila.fin), detalle: fila.motivo })),
      ];
    });
  }

  ajustarTotal(id: string, datos: { total: number; motivo: string; usuarioId: string }): Promise<EventoGuardado | null> {
    return this.en(async (tx) => {
      const [actual] = await tx.select({ total: evento.total, pagado: evento.pagado, estado: evento.estado }).from(evento).where(eq(evento.id, id)).for("update");
      if (!actual) return null;
      if (!["solicitado", "aprobado", "confirmado"].includes(actual.estado)) throw new ErrorDeNegocio("transicion_invalida", "Este evento ya no se puede cambiar.");
      if (datos.total < actual.pagado) throw new ErrorDeNegocio("accion_no_permitida", "El total no puede ser menor a lo ya pagado.");
      await tx.update(evento).set({ total: datos.total, motivoAjuste: datos.motivo }).where(and(eq(evento.id, id), ne(evento.estado, "cancelado")));
      await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "evento.ajustar_total", antes: { eventoId: id, total: actual.total }, despues: { eventoId: id, total: datos.total, motivo: datos.motivo } });
      return (await this.leer(tx, eq(evento.id, id)))[0] ?? null;
    });
  }
}

const CAMPOS_PAGO = {
  id: pagoEvento.id,
  eventoId: pagoEvento.eventoId,
  monto: pagoEvento.monto,
  medio: pagoEvento.medio,
  recibido: pagoEvento.recibido,
  numeroOperacion: pagoEvento.numeroOperacion,
  creadoPor: pagoEvento.creadoPor,
  creadoEn: pagoEvento.creadoEn,
};

const ESTADO_RESERVA: Record<string, string> = { separada: "Separada", por_verificar: "Pago por verificar", pagada: "Pagada" };

function aEvento(fila: FilaEvento, canchas: EventoGuardado["canchas"]): EventoGuardado {
  return {
    id: fila.id,
    tipo: fila.tipo,
    estado: fila.estado,
    cliente: { usuarioId: fila.usuarioId, clienteMostradorId: fila.clienteMostradorId, nombre: fila.clienteNombre, correo: fila.clienteCorreo },
    contacto: { nombre: fila.contactoNombre, celular: fila.contactoCelular },
    primerDia: fila.primerDia,
    ultimoDia: fila.ultimoDia,
    complejoCompleto: fila.complejoCompleto,
    canchas,
    asistentes: fila.asistentes,
    aforo: fila.aforo,
    comentario: fila.comentario,
    totalCalculado: fila.totalCalculado,
    total: fila.total,
    motivoAjuste: fila.motivoAjuste,
    adelanto: fila.adelanto,
    pagado: fila.pagado,
    motivo: fila.motivo,
    venceEn: fila.venceEn,
    aprobadoEn: fila.aprobadoEn,
    creadoEn: fila.creadoEn,
  };
}
