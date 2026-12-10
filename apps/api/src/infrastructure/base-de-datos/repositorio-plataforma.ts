import type { FichaGuardada, Ficha, PagoSuscripcion } from "@pichangaflow/shared";
import { and, asc, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { RepositorioConocimiento } from "../../application/puertos/chatbot";
import type {
  ActividadEmpresa,
  FiltroAuditoriaGlobal,
  PagoNuevo,
  RegistroGlobalGuardado,
  RepositorioPlataforma,
  SuscripcionGuardada,
  VencimientoPorAvisar,
} from "../../application/puertos/plataforma";
import { auditoriaGlobal, avisoSuscripcion, conocimientoGlobal, empresa, pagoSuscripcion, plan, usuario } from "./esquema-control";

type FilaActividad = {
  id: string;
  nombre: string;
  subdominio: string;
  estado: string;
  reservas_hoy: number;
  ventas_hoy: number;
  mensajes_hoy: number;
  reservas_mes: number;
  ventas_mes: number;
  mensajes_mes: number;
};

const COLUMNAS_PAGO = {
  id: pagoSuscripcion.id,
  monto: pagoSuscripcion.monto,
  meses: pagoSuscripcion.meses,
  medio: pagoSuscripcion.medio,
  nota: pagoSuscripcion.nota,
  desde: pagoSuscripcion.desde,
  hasta: pagoSuscripcion.hasta,
  creadoEn: pagoSuscripcion.creadoEn,
};

type FilaPago = { id: string; monto: number; meses: number; medio: string; nota: string | null; desde: string; hasta: string; creadoEn: Date };

const aPago = ({ creadoEn, medio, ...pago }: FilaPago): PagoSuscripcion => ({ ...pago, medio: medio as PagoSuscripcion["medio"], creadoEn: creadoEn.toISOString() });

/** Actividad, auditoría y suscripciones de la plataforma. Todo en la base de control: nunca abre la base de una empresa. */
export class PlataformaPostgres implements RepositorioPlataforma {
  constructor(private readonly db: PostgresJsDatabase) {}

  async sumarActividad(empresaId: string, fecha: string, { reservas = 0, ventas = 0 }: { reservas?: number; ventas?: number }): Promise<void> {
    await this.db.execute(sql`
      insert into actividad_diaria (empresa_id, fecha, reservas, ventas) values (${empresaId}, ${fecha}, ${reservas}, ${ventas})
      on conflict (empresa_id, fecha) do update
      set reservas = actividad_diaria.reservas + excluded.reservas, ventas = actividad_diaria.ventas + excluded.ventas
    `);
  }

  async actividad(hoy: string, inicioMes: string): Promise<ActividadEmpresa[]> {
    const filas = (await this.db.execute(sql`
      select e.id, e.nombre, e.subdominio, e.estado,
        coalesce(a.reservas_hoy, 0)::int as reservas_hoy, coalesce(a.ventas_hoy, 0)::int as ventas_hoy, coalesce(u.mensajes_hoy, 0)::int as mensajes_hoy,
        coalesce(a.reservas_mes, 0)::int as reservas_mes, coalesce(a.ventas_mes, 0)::int as ventas_mes, coalesce(u.mensajes_mes, 0)::int as mensajes_mes
      from empresa e
      left join (
        select empresa_id,
          sum(reservas) filter (where fecha = ${hoy}) as reservas_hoy, sum(ventas) filter (where fecha = ${hoy}) as ventas_hoy,
          sum(reservas) as reservas_mes, sum(ventas) as ventas_mes
        from actividad_diaria where fecha between ${inicioMes} and ${hoy} group by empresa_id
      ) a on a.empresa_id = e.id
      left join (
        select empresa_id, sum(mensajes) filter (where fecha = ${hoy}) as mensajes_hoy, sum(mensajes) as mensajes_mes
        from uso_chatbot where quien = '*' and fecha between ${inicioMes} and ${hoy} group by empresa_id
      ) u on u.empresa_id = e.id
      order by e.nombre
    `)) as unknown as FilaActividad[];

    return filas.map((fila) => ({
      id: fila.id,
      nombre: fila.nombre,
      subdominio: fila.subdominio,
      estado: fila.estado,
      hoy: { reservas: fila.reservas_hoy, ventas: fila.ventas_hoy, mensajes: fila.mensajes_hoy },
      mes: { reservas: fila.reservas_mes, ventas: fila.ventas_mes, mensajes: fila.mensajes_mes },
    }));
  }

  async altasFallidas(desde: Date): Promise<{ id: number; empresa: string | null; creadoEn: Date }[]> {
    return this.db
      .select({ id: auditoriaGlobal.id, empresa: sql<string | null>`${auditoriaGlobal.despues} ->> 'nombre'`, creadoEn: auditoriaGlobal.creadoEn })
      .from(auditoriaGlobal)
      .where(and(eq(auditoriaGlobal.accion, "empresa.alta_fallida"), gte(auditoriaGlobal.creadoEn, desde)))
      .orderBy(desc(auditoriaGlobal.id))
      .limit(20);
  }

  async auditoria({ acciones, desde, hasta, antesDe, tamano }: FiltroAuditoriaGlobal): Promise<RegistroGlobalGuardado[]> {
    const condiciones = [
      acciones ? inArray(auditoriaGlobal.accion, [...acciones]) : undefined,
      desde ? gte(auditoriaGlobal.creadoEn, desde) : undefined,
      hasta ? lt(auditoriaGlobal.creadoEn, hasta) : undefined,
      antesDe ? lt(auditoriaGlobal.id, antesDe) : undefined,
    ];
    return this.db
      .select({
        id: auditoriaGlobal.id,
        usuario: usuario.nombre,
        accion: auditoriaGlobal.accion,
        antes: auditoriaGlobal.antes,
        despues: auditoriaGlobal.despues,
        ip: auditoriaGlobal.ip,
        creadoEn: auditoriaGlobal.creadoEn,
      })
      .from(auditoriaGlobal)
      .leftJoin(usuario, eq(usuario.id, auditoriaGlobal.usuarioId))
      .where(and(...condiciones))
      .orderBy(desc(auditoriaGlobal.id))
      .limit(tamano);
  }

  suscripciones(): Promise<SuscripcionGuardada[]> {
    return this.db
      .select({
        empresaId: empresa.id,
        nombre: empresa.nombre,
        estadoEmpresa: empresa.estado,
        plan: plan.nombre,
        precioMensual: plan.precioMensual,
        pagadaHasta: empresa.pagadaHasta,
      })
      .from(empresa)
      .innerJoin(plan, eq(plan.id, empresa.planId))
      .orderBy(asc(empresa.nombre));
  }

  async pagos(empresaId: string): Promise<PagoSuscripcion[]> {
    const filas = await this.db.select(COLUMNAS_PAGO).from(pagoSuscripcion).where(eq(pagoSuscripcion.empresaId, empresaId)).orderBy(desc(pagoSuscripcion.creadoEn)).limit(50);
    return filas.map(aPago);
  }

  async registrarPago(pago: PagoNuevo, periodo: (pagadaHasta: string | null) => { desde: string; hasta: string }): Promise<PagoSuscripcion | null> {
    return this.db.transaction(async (tx) => {
      const [actual] = await tx.select({ pagadaHasta: empresa.pagadaHasta }).from(empresa).where(eq(empresa.id, pago.empresaId)).for("update");
      if (!actual) return null;

      const { desde, hasta } = periodo(actual.pagadaHasta);
      const [fila] = await tx
        .insert(pagoSuscripcion)
        .values({ empresaId: pago.empresaId, monto: pago.monto, meses: pago.meses, medio: pago.medio, nota: pago.nota || null, desde, hasta, registradoPor: pago.registradoPor })
        .returning(COLUMNAS_PAGO);
      await tx.update(empresa).set({ pagadaHasta: hasta }).where(eq(empresa.id, pago.empresaId));
      return aPago(fila as FilaPago);
    });
  }

  vencenEl(fecha: string): Promise<VencimientoPorAvisar[]> {
    return this.db
      .select({ empresaId: empresa.id, nombre: empresa.nombre, subdominio: empresa.subdominio, precioMensual: plan.precioMensual })
      .from(empresa)
      .innerJoin(plan, eq(plan.id, empresa.planId))
      .where(
        and(
          eq(empresa.pagadaHasta, fecha),
          eq(empresa.estado, "activa"),
          sql`not exists (select 1 from aviso_suscripcion a where a.empresa_id = ${empresa.id} and a.vence = ${fecha})`,
        ),
      );
  }

  async marcarAvisada(empresaId: string, vence: string): Promise<boolean> {
    const filas = await this.db.insert(avisoSuscripcion).values({ empresaId, vence }).onConflictDoNothing().returning({ empresaId: avisoSuscripcion.empresaId });
    return filas.length > 0;
  }
}

const columnas = { id: conocimientoGlobal.id, titulo: conocimientoGlobal.titulo, texto: conocimientoGlobal.texto, actualizadoEn: conocimientoGlobal.actualizadoEn };
const aFicha = ({ actualizadoEn, ...ficha }: { id: string; titulo: string; texto: string; actualizadoEn: Date }): FichaGuardada => ({ ...ficha, actualizadoEn: actualizadoEn.toISOString() });

/** Preguntas frecuentes de la plataforma (RF-AG-10), en la base de control. */
export class ConocimientoGlobalPostgres implements RepositorioConocimiento {
  constructor(private readonly db: PostgresJsDatabase) {}

  async listar(): Promise<FichaGuardada[]> {
    const filas = await this.db.select(columnas).from(conocimientoGlobal).orderBy(asc(conocimientoGlobal.creadoEn), asc(conocimientoGlobal.id));
    return filas.map(aFicha);
  }

  async contar(): Promise<number> {
    const [fila] = await this.db.select({ total: count() }).from(conocimientoGlobal);
    return fila?.total ?? 0;
  }

  async crear({ titulo, texto }: Ficha): Promise<FichaGuardada> {
    const [fila] = await this.db.insert(conocimientoGlobal).values({ titulo, texto }).returning(columnas);
    return aFicha(fila as Parameters<typeof aFicha>[0]);
  }

  async actualizar(id: string, { titulo, texto }: Ficha): Promise<FichaGuardada | null> {
    const [fila] = await this.db.update(conocimientoGlobal).set({ titulo, texto, actualizadoEn: new Date() }).where(eq(conocimientoGlobal.id, id)).returning(columnas);
    return fila ? aFicha(fila) : null;
  }

  async borrar(id: string): Promise<boolean> {
    const filas = await this.db.delete(conocimientoGlobal).where(eq(conocimientoGlobal.id, id)).returning({ id: conocimientoGlobal.id });
    return filas.length > 0;
  }
}
