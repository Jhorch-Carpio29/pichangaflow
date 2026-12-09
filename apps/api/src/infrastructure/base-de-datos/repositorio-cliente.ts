import { sql, type SQL } from "drizzle-orm";
import type { DatosDeCliente, ExportacionEmpresa, FilaHistorialGuardada } from "../../application/puertos/cuenta";
import { EVENTOS_ACTIVOS, RESERVAS_ACTIVAS } from "../../domain/cuenta/cuenta";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";

const LIMA = sql.raw(`'America/Lima'`);
const lista = (valores: readonly string[]) => sql.join(valores.map((valor) => sql`${valor}`), sql`, `);
/** Celular válido para la regla de la tabla de eventos, que ya no apunta a nadie. */
const CELULAR_ANONIMO = "900000000";

type FilaHistorial = Omit<FilaHistorialGuardada, "inicio" | "fin"> & { inicio: string | Date; fin: string | Date };

/** Lo del cliente en la base de una empresa (historial, datos y anonimización), con la RLS activa. */
export class ClientePostgres implements DatosDeCliente {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>): Promise<Resultado> {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  private async filas<Fila>(consulta: SQL, tx?: TransaccionEmpresa): Promise<Fila[]> {
    if (tx) return (await tx.execute(consulta)) as unknown as Fila[];
    return this.en(async (nueva) => (await nueva.execute(consulta)) as unknown as Fila[]);
  }

  async historial(usuarioId: string, { anio, antesDe, limite }: { anio?: number; antesDe?: { inicio: Date; id: string }; limite: number }): Promise<FilaHistorialGuardada[]> {
    const filas = await this.filas<FilaHistorial>(sql`
      select r.id, c.nombre as cancha, lower(r.rango) as inicio, upper(r.rango) as fin, r.monto, r.estado,
        (select p.medio from pago p where p.reserva_id = r.id order by p.creado_en desc limit 1) as medio
      from reserva r
      join cancha c on c.id = r.cancha_id
      where r.usuario_id = ${usuarioId}
        ${anio ? sql`and extract(year from lower(r.rango) at time zone ${LIMA}) = ${anio}` : sql``}
        ${antesDe ? sql`and (lower(r.rango), r.id) < (${antesDe.inicio.toISOString()}::timestamptz, ${antesDe.id}::uuid)` : sql``}
      order by lower(r.rango) desc, r.id desc
      limit ${limite}
    `);
    return filas.map((fila) => ({ ...fila, inicio: new Date(fila.inicio), fin: new Date(fila.fin) }));
  }

  async pendientes(usuarioId: string, ahora: Date) {
    const filas = await this.filas<{ detalle: string; inicio: string | Date }>(sql`
      select 'Reserva en ' || c.nombre as detalle, lower(r.rango) as inicio
      from reserva r join cancha c on c.id = r.cancha_id
      where r.usuario_id = ${usuarioId} and r.estado in (${lista(RESERVAS_ACTIVAS)}) and lower(r.rango) > ${ahora.toISOString()}::timestamptz
      union all
      select 'Evento (' || e.tipo || ')', (e.primer_dia::timestamp at time zone ${LIMA})
      from evento e
      where e.usuario_id = ${usuarioId} and e.estado in (${lista(EVENTOS_ACTIVOS)}) and e.ultimo_dia >= (${ahora.toISOString()}::timestamptz at time zone ${LIMA})::date
      order by inicio
    `);
    return filas.map(({ detalle, inicio }) => ({ detalle, inicio: new Date(inicio).toISOString() }));
  }

  async exportar(usuarioId: string): Promise<ExportacionEmpresa> {
    return this.en(async (tx) => {
      const reservas = await this.filas(
        sql`
          select r.id, c.nombre as cancha, lower(r.rango) as inicio, upper(r.rango) as fin, r.monto, r.estado, r.motivo, r.cliente_nombre as nombre,
            r.cliente_correo as correo, r.cliente_celular as celular, r.creada_en,
            coalesce((select json_agg(json_build_object('medio', p.medio, 'monto', p.monto, 'estado', p.estado, 'numeroOperacion', p.numero_operacion, 'fecha', p.creado_en))
              from pago p where p.reserva_id = r.id), '[]') as pagos
          from reserva r join cancha c on c.id = r.cancha_id
          where r.usuario_id = ${usuarioId}
          order by lower(r.rango) desc
        `,
        tx,
      );
      const eventos = await this.filas(
        sql`
          select id, tipo, primer_dia, ultimo_dia, asistentes, total, pagado, estado, motivo, cliente_nombre as nombre, cliente_correo as correo,
            contacto_nombre, contacto_celular, comentario, creado_en
          from evento where usuario_id = ${usuarioId} order by primer_dia desc
        `,
        tx,
      );
      const avisos = await this.filas(sql`select tipo, texto, creado_en from aviso where para_usuario = ${usuarioId} order by id desc`, tx);
      return { reservas, eventos, avisos };
    });
  }

  async anonimizar(usuarioId: string, nombre: string): Promise<void> {
    await this.en(async (tx) => {
      await tx.execute(sql`
        update comprobante set cliente_nombre = ${nombre}, documento_tipo = null, documento_numero = null
        where reserva_id in (select id from reserva where usuario_id = ${usuarioId})
          or pago_evento_id in (select p.id from pago_evento p join evento e on e.id = p.evento_id where e.usuario_id = ${usuarioId})
      `);
      await tx.execute(sql`update reserva set cliente_nombre = ${nombre}, cliente_correo = null, cliente_celular = null where usuario_id = ${usuarioId}`);
      await tx.execute(sql`
        update evento set cliente_nombre = ${nombre}, cliente_correo = null, contacto_nombre = ${nombre}, contacto_celular = ${CELULAR_ANONIMO}, comentario = null
        where usuario_id = ${usuarioId}
      `);
      await tx.execute(sql`delete from aviso where para_usuario = ${usuarioId}`);
      await tx.execute(sql`delete from aviso_lectura where usuario_id = ${usuarioId}`);
      await tx.execute(sql`delete from aviso_marca where usuario_id = ${usuarioId}`);
    });
  }
}
