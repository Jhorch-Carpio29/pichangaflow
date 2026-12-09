import type { FiltrosClientes, PaginaClientes } from "@pichangaflow/shared";
import { sql, type SQL } from "drizzle-orm";
import type {
  FiltrosAuditoriaGuardada,
  FiltrosMonto,
  HorasDiarias,
  HorasFranja,
  MontoDiario,
  PendientesDelDia,
  RangoInstantes,
  RegistroGuardado,
  RepositorioReportes,
} from "../../application/puertos/reportes";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";

const LIMA = sql.raw(`'America/Lima'`);

/** Reservas que ocupan la cancha: también las de un evento y las que terminaron en inasistencia. */
const OCUPA = sql.raw(`(r.estado in ('por_verificar', 'pagada', 'no_se_presento') or (r.estado = 'separada' and r.vence_en > now()))`);

const instante = (fecha: Date) => sql`${fecha.toISOString()}::timestamptz`;
const y = (condiciones: (SQL | undefined)[]) => {
  const presentes = condiciones.filter((condicion): condicion is SQL => condicion !== undefined);
  return presentes.length ? sql.join(presentes, sql` and `) : sql`true`;
};

/** Origen de cada tipo de movimiento de caja. Los ingresos y egresos manuales del turno no son ingresos del negocio. */
const ORIGEN_MOVIMIENTO = sql.raw(`case m.tipo
  when 'reserva' then 'reservas' when 'diferencia' then 'reservas'
  when 'venta' then 'tienda' when 'anulacion' then 'tienda'
  when 'evento' then 'eventos' when 'cochera' then 'cochera'
  when 'devolucion' then 'devoluciones' end`);

/**
 * Reportes de la empresa con la RLS activa. Las sumas las hace PostgreSQL con los índices
 * por fecha (migración 7): el Worker solo recibe filas ya resumidas.
 */
export class ReportesPostgres implements RepositorioReportes {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private leer<Fila>(consulta: SQL): Promise<Fila[]> {
    return enEmpresa(this.db, this.empresaId, async (tx: TransaccionEmpresa) => (await tx.execute(consulta)) as unknown as Fila[]);
  }

  montosPorDia({ desde, hasta }: RangoInstantes, { canchaId, medio, usuarioId }: FiltrosMonto): Promise<MontoDiario[]> {
    // Con cancha elegida solo cuenta lo que se cobró por reservas de esa cancha.
    const enCaja = y([
      sql`m.tipo not in ('ingreso', 'egreso')`,
      sql`m.creado_en >= ${instante(desde)} and m.creado_en < ${instante(hasta)}`,
      medio ? sql`m.medio = ${medio}` : undefined,
      usuarioId ? sql`m.creado_por = ${usuarioId}` : undefined,
      canchaId ? sql`m.reserva_id in (select id from reserva where cancha_id = ${canchaId})` : undefined,
    ]);
    // Los pagos en línea van directo a la cuenta del complejo: no pasan por caja. Los de mostrador ya están en caja.
    const enLinea = y([
      sql`p.estado = 'confirmado' and r.origen = 'web'`,
      sql`p.verificado_en >= ${instante(desde)} and p.verificado_en < ${instante(hasta)}`,
      medio ? sql`p.medio = ${medio}` : undefined,
      usuarioId ? sql`p.verificado_por = ${usuarioId}` : undefined,
      canchaId ? sql`r.cancha_id = ${canchaId}` : undefined,
    ]);
    return this.leer(sql`
      select to_char(fecha, 'YYYY-MM-DD') as fecha, origen, medio, sum(monto)::int as monto
      from (
        select (m.creado_en at time zone ${LIMA})::date as fecha, ${ORIGEN_MOVIMIENTO} as origen, m.medio, m.monto
        from movimiento_caja m where ${enCaja}
        union all
        select (p.verificado_en at time zone ${LIMA})::date, 'reservas', p.medio, p.monto
        from pago p join reserva r on r.id = p.reserva_id where ${enLinea}
      ) montos
      group by 1, 2, 3
      order by 1`);
  }

  horasPorDia({ desde, hasta }: RangoInstantes, canchaId?: string): Promise<HorasDiarias[]> {
    return this.leer(sql`
      select r.cancha_id as "canchaId", to_char((h at time zone ${LIMA})::date, 'YYYY-MM-DD') as fecha,
        sum(extract(epoch from least(upper(r.rango), h + interval '1 hour', ${instante(hasta)}) - greatest(lower(r.rango), h, ${instante(desde)})) / 3600)::float8 as horas
      from reserva r
      cross join generate_series(date_trunc('hour', greatest(lower(r.rango), ${instante(desde)})), least(upper(r.rango), ${instante(hasta)}) - interval '1 second', interval '1 hour') h
      where ${OCUPA} and r.rango && tstzrange(${instante(desde)}, ${instante(hasta)}) ${canchaId ? sql`and r.cancha_id = ${canchaId}` : sql``}
      group by 1, 2`);
  }

  horasPorFranja({ desde, hasta }: RangoInstantes, canchaId?: string): Promise<HorasFranja[]> {
    return this.leer(sql`
      select extract(isodow from h at time zone ${LIMA})::int as "diaSemana", extract(hour from h at time zone ${LIMA})::int as hora,
        sum(extract(epoch from least(upper(r.rango), h + interval '1 hour', ${instante(hasta)}) - greatest(lower(r.rango), h, ${instante(desde)})) / 3600)::float8 as horas
      from reserva r
      cross join generate_series(date_trunc('hour', greatest(lower(r.rango), ${instante(desde)})), least(upper(r.rango), ${instante(hasta)}) - interval '1 second', interval '1 hour') h
      where ${OCUPA} and r.rango && tstzrange(${instante(desde)}, ${instante(hasta)}) ${canchaId ? sql`and r.cancha_id = ${canchaId}` : sql``}
      group by 1, 2`);
  }

  rankingCanchas({ desde, hasta }: RangoInstantes, canchaId?: string) {
    return this.leer<{ id: string; nombre: string; horas: number; monto: number }>(sql`
      select c.id, c.nombre,
        coalesce(sum(extract(epoch from upper(r.rango) - lower(r.rango)) / 3600), 0)::float8 as horas,
        coalesce(sum(r.monto) filter (where r.estado in ('pagada', 'no_se_presento') and r.evento_id is null), 0)::int as monto
      from reserva r join cancha c on c.id = r.cancha_id
      where ${OCUPA} and lower(r.rango) >= ${instante(desde)} and lower(r.rango) < ${instante(hasta)} ${canchaId ? sql`and r.cancha_id = ${canchaId}` : sql``}
      group by c.id, c.nombre
      order by horas desc, c.nombre
      limit 10`);
  }

  rankingProductos({ desde, hasta }: RangoInstantes, { medio, usuarioId }: Omit<FiltrosMonto, "canchaId">) {
    // Con Culqi no se vende en la tienda: ese filtro deja la lista vacía.
    return this.leer<{ id: string; nombre: string; unidades: number; monto: number }>(sql`
      select l.producto_id as id, (array_agg(l.nombre order by v.creada_en desc))[1] as nombre,
        sum(l.cantidad)::int as unidades, sum(l.cantidad * l.precio)::int as monto
      from venta_linea l join venta v on v.id = l.venta_id
      where ${y([
        sql`v.estado = 'cobrada'`,
        sql`v.creada_en >= ${instante(desde)} and v.creada_en < ${instante(hasta)}`,
        medio ? sql`v.medio = ${medio}` : undefined,
        usuarioId ? sql`v.creada_por = ${usuarioId}` : undefined,
      ])}
      group by l.producto_id
      order by unidades desc, monto desc
      limit 10`);
  }

  pendientes(hoy: string, enUnaSemana: string): Promise<PendientesDelDia> {
    return enEmpresa(this.db, this.empresaId, async (tx) => {
      const [fila] = (await tx.execute(sql`
        select
          (select count(*)::int from reserva where estado = 'por_verificar') as "pagosPorVerificar",
          coalesce((select json_agg(p order by p.stock, p.nombre) from (
            select id, nombre, stock, stock_minimo as minimo from producto where activo and stock <= stock_minimo order by stock, nombre limit 20
          ) p), '[]') as "stockBajo",
          coalesce((select json_agg(e order by e."primerDia") from (
            select id, tipo, cliente_nombre as cliente, to_char(primer_dia, 'YYYY-MM-DD') as "primerDia", to_char(ultimo_dia, 'YYYY-MM-DD') as "ultimoDia", estado
            from evento where estado in ('solicitado', 'aprobado', 'confirmado') and ultimo_dia >= ${hoy}::date and primer_dia <= ${enUnaSemana}::date
            order by primer_dia limit 10
          ) e), '[]') as "proximosEventos",
          coalesce((select json_agg(t order by t."abiertoEn") from (
            select id, usuario_nombre as "usuarioNombre", abierto_en as "abiertoEn" from turno_caja where estado = 'abierto'
          ) t), '[]') as "turnosAbiertos"`)) as unknown as [Omit<PendientesDelDia, "turnosAbiertos"> & { turnosAbiertos: { id: string; usuarioNombre: string; abiertoEn: string }[] }];
      return { ...fila, turnosAbiertos: fila.turnosAbiertos.map((turno) => ({ ...turno, abiertoEn: new Date(turno.abiertoEn) })) };
    });
  }

  async clientes({ buscar, orden, pagina }: FiltrosClientes, tamano: number): Promise<PaginaClientes> {
    const columna = { reservas: "reservas", gasto: "gasto", ultimaVisita: `"ultimaVisita"`, inasistencias: "inasistencias" }[orden];
    const patron = buscar ? `%${buscar.replace(/[\\%_]/g, (letra) => `\\${letra}`)}%` : null;
    const filas = await this.leer<PaginaClientes["filas"][number] & { total: number; ultimaVisita: string | null }>(sql`
      select *, count(*) over ()::int as total from (
        select coalesce(r.usuario_id, r.cliente_mostrador_id) as clave,
          (array_agg(r.cliente_nombre order by r.creada_en desc))[1] as nombre,
          max(cm.dni) as dni,
          (array_agg(coalesce(r.cliente_correo, cm.correo) order by r.creada_en desc) filter (where coalesce(r.cliente_correo, cm.correo) is not null))[1] as correo,
          (array_agg(coalesce(r.cliente_celular, cm.celular) order by r.creada_en desc) filter (where coalesce(r.cliente_celular, cm.celular) is not null))[1] as celular,
          count(*) filter (where r.estado in ('pagada', 'no_se_presento'))::int as reservas,
          coalesce(sum(r.monto) filter (where r.estado in ('pagada', 'no_se_presento')), 0)::int as gasto,
          max(lower(r.rango)) filter (where r.estado = 'pagada' and lower(r.rango) < now()) as "ultimaVisita",
          count(*) filter (where r.estado = 'no_se_presento')::int as inasistencias
        from reserva r left join cliente_mostrador cm on cm.id = r.cliente_mostrador_id
        where r.evento_id is null and coalesce(r.usuario_id, r.cliente_mostrador_id) is not null
        group by 1
        having count(*) filter (where r.estado in ('pagada', 'no_se_presento')) > 0
          ${patron ? sql`and bool_or(r.cliente_nombre ilike ${patron} or r.cliente_correo ilike ${patron} or cm.dni like ${patron} or cm.correo ilike ${patron})` : sql``}
      ) clientes
      order by ${sql.raw(columna)} desc nulls last, nombre
      limit ${tamano} offset ${(pagina - 1) * tamano}`);
    return {
      filas: filas.map((fila) => ({
        clave: fila.clave,
        nombre: fila.nombre,
        dni: fila.dni,
        correo: fila.correo,
        celular: fila.celular,
        reservas: fila.reservas,
        gasto: fila.gasto,
        ultimaVisita: fila.ultimaVisita ? new Date(fila.ultimaVisita).toISOString() : null,
        inasistencias: fila.inasistencias,
      })),
      total: filas[0]?.total ?? 0,
      pagina,
    };
  }

  async auditoria({ desde, hasta, usuarioId, prefijos, antesDe, limite }: FiltrosAuditoriaGuardada): Promise<RegistroGuardado[]> {
    const filas = await this.leer<Omit<RegistroGuardado, "creadoEn"> & { creadoEn: string }>(sql`
      select id::int as id, creado_en as "creadoEn", usuario_id as "usuarioId", accion, antes, despues
      from auditoria
      where ${y([
        desde ? sql`creado_en >= ${instante(desde)}` : undefined,
        hasta ? sql`creado_en < ${instante(hasta)}` : undefined,
        usuarioId ? sql`usuario_id = ${usuarioId}` : undefined,
        prefijos?.length ? sql`(${sql.join(prefijos.map((prefijo) => sql`accion like ${`${prefijo}%`}`), sql` or `)})` : undefined,
        antesDe ? sql`id < ${antesDe}` : undefined,
      ])}
      order by creado_en desc, id desc
      limit ${limite}`);
    return filas.map((fila) => ({ ...fila, creadoEn: new Date(fila.creadoEn) }));
  }
}
