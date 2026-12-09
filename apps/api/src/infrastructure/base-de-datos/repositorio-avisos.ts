import type { TipoAviso } from "@pichangaflow/shared";
import { sql, type SQL } from "drizzle-orm";
import type { AvisoGuardado, Lector, NuevoAviso, PorRecordar, RepositorioAvisos } from "../../application/puertos/avisos";
import { aviso } from "./esquema-empresa";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";

const instante = (fecha: Date) => sql`${fecha.toISOString()}::timestamptz`;

/** Los avisos que la persona puede ver: los suyos y los de sus roles. */
function visibles({ usuarioId, roles }: Lector): SQL {
  const deRol = roles.length ? sql` or a.para_rol in (${sql.join(roles.map((rol) => sql`${rol}`), sql`, `)})` : sql``;
  return sql`(a.para_usuario = ${usuarioId}${deRol})`;
}

/** Sin leer: después de "marcar todo" y sin lectura suelta. */
function sinLeer({ usuarioId }: Lector): SQL {
  return sql`a.creado_en > coalesce((select leido_hasta from aviso_marca where usuario_id = ${usuarioId}), '-infinity')
    and not exists (select 1 from aviso_lectura l where l.aviso_id = a.id and l.usuario_id = ${usuarioId})`;
}

type FilaAviso = { id: string | number; tipo: TipoAviso; texto: string; enlace: string; creado_en: string | Date; sin_leer: boolean };
type FilaRecordatorio = { id: string; usuario_id: string | null; correo: string; nombre: string; cancha: string; inicio: string | Date; fin: string | Date };

/** Campana de la empresa (RF-NOT-03) con la RLS activa. */
export class AvisosPostgres implements RepositorioAvisos {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>): Promise<Resultado> {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  private async filas<Fila>(consulta: SQL): Promise<Fila[]> {
    return this.en(async (tx) => (await tx.execute(consulta)) as unknown as Fila[]);
  }

  async crear({ destino, tipo, texto, enlace }: NuevoAviso): Promise<void> {
    await this.en((tx) =>
      tx.insert(aviso).values({
        paraUsuario: "usuarioId" in destino ? destino.usuarioId : null,
        paraRol: "rol" in destino ? destino.rol : null,
        tipo,
        texto,
        enlace,
      }),
    );
  }

  async listar(lector: Lector, { antesDe, limite }: { antesDe?: number; limite: number }): Promise<AvisoGuardado[]> {
    const filas = await this.filas<FilaAviso>(sql`
      select a.id, a.tipo, a.texto, a.enlace, a.creado_en, (${sinLeer(lector)}) as sin_leer
      from aviso a
      where ${visibles(lector)} ${antesDe ? sql`and a.id < ${antesDe}` : sql``}
      order by a.id desc
      limit ${limite}
    `);
    return filas.map(({ id, tipo, texto, enlace, creado_en, sin_leer }) => ({ id: Number(id), tipo, texto, enlace, creadoEn: new Date(creado_en), leido: !sin_leer }));
  }

  async contarSinLeer(lector: Lector, maximo: number): Promise<number> {
    const [fila] = await this.filas<{ total: number }>(sql`
      select count(*)::int as total from (select 1 from aviso a where ${visibles(lector)} and ${sinLeer(lector)} limit ${maximo}) t
    `);
    return fila?.total ?? 0;
  }

  async marcarLeido(lector: Lector, id: number): Promise<void> {
    await this.filas(sql`
      insert into aviso_lectura (aviso_id, usuario_id)
      select a.id, ${lector.usuarioId}::uuid from aviso a where a.id = ${id} and ${visibles(lector)}
      on conflict do nothing
    `);
  }

  async marcarTodo({ usuarioId }: Lector, hasta: Date): Promise<void> {
    await this.filas(sql`
      insert into aviso_marca (usuario_id, leido_hasta) values (${usuarioId}, ${instante(hasta)})
      on conflict (usuario_id) do update set leido_hasta = greatest(aviso_marca.leido_hasta, excluded.leido_hasta)
    `);
  }

  async tomarPorRecordar(desde: Date, hasta: Date): Promise<PorRecordar[]> {
    // Marcar y elegir en la misma sentencia: si dos tareas corren a la vez, la segunda espera la fila y ya no la ve.
    const filas = await this.filas<FilaRecordatorio>(sql`
      update reserva r set recordatorio_para = lower(r.rango)
      from cancha c
      where c.id = r.cancha_id
        and r.estado = 'pagada'
        and r.cliente_correo is not null
        and lower(r.rango) between ${instante(desde)} and ${instante(hasta)}
        and r.recordatorio_para is distinct from lower(r.rango)
      returning r.id, r.usuario_id, r.cliente_correo as correo, r.cliente_nombre as nombre, c.nombre as cancha, lower(r.rango) as inicio, upper(r.rango) as fin
    `);
    return filas.map((fila) => ({
      reservaId: fila.id,
      usuarioId: fila.usuario_id,
      correo: fila.correo,
      nombre: fila.nombre,
      cancha: fila.cancha,
      inicio: new Date(fila.inicio),
      fin: new Date(fila.fin),
    }));
  }

  async borrarAntesDe(fecha: Date): Promise<number> {
    const filas = await this.filas<{ id: number }>(sql`delete from aviso where creado_en < ${instante(fecha)} returning id`);
    return filas.length;
  }
}
