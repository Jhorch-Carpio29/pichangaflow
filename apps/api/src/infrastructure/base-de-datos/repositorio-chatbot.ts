import type { Ficha, FichaGuardada } from "@pichangaflow/shared";
import { and, asc, count, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { RepositorioConocimiento, ResultadoUso, UsoChatbot } from "../../application/puertos/chatbot";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { usoChatbot, usoChatbotGlobal } from "./esquema-control";
import { conocimiento } from "./esquema-empresa";

const TOTAL_EMPRESA = "*";

/** Corta la transacción para deshacer el mensaje contado de la persona. */
class LimiteDeEmpresa extends Error {}

/** Uso diario del chatbot en la base de control. Cada conteo bloquea solo su fila: atómico con pedidos a la vez. */
export class UsoChatbotPostgres implements UsoChatbot {
  constructor(private readonly db: PostgresJsDatabase) {}

  async contar(empresaId: string, quien: string, fecha: string, { porPersona, porEmpresa }: { porPersona: number; porEmpresa: number }): Promise<ResultadoUso> {
    const sumar = async (tx: Pick<PostgresJsDatabase, "execute">, fila: string, limite: number) =>
      ((await tx.execute(sql`
        insert into uso_chatbot (empresa_id, quien, fecha, mensajes) values (${empresaId}, ${fila}, ${fecha}, 1)
        on conflict (empresa_id, quien, fecha) do update set mensajes = uso_chatbot.mensajes + 1
        where uso_chatbot.mensajes < ${limite}
        returning mensajes
      `)) as unknown as unknown[]).length > 0;

    try {
      return await this.db.transaction(async (tx) => {
        if (!(await sumar(tx, quien, porPersona))) return "persona";
        if (!(await sumar(tx, TOTAL_EMPRESA, porEmpresa))) throw new LimiteDeEmpresa();
        return "ok";
      });
    } catch (error) {
      if (error instanceof LimiteDeEmpresa) return "empresa";
      throw error;
    }
  }

  async usados(empresaId: string, quien: string, fecha: string): Promise<number> {
    const [fila] = await this.db
      .select({ mensajes: usoChatbot.mensajes })
      .from(usoChatbot)
      .where(and(eq(usoChatbot.empresaId, empresaId), eq(usoChatbot.quien, quien), eq(usoChatbot.fecha, fecha)))
      .limit(1);
    return fila?.mensajes ?? 0;
  }

  async contarGlobal(quien: string, fecha: string, limite: number): Promise<boolean> {
    const filas = (await this.db.execute(sql`
      insert into uso_chatbot_global (quien, fecha, mensajes) values (${quien}, ${fecha}, 1)
      on conflict (quien, fecha) do update set mensajes = uso_chatbot_global.mensajes + 1
      where uso_chatbot_global.mensajes < ${limite}
      returning mensajes
    `)) as unknown as unknown[];
    return filas.length > 0;
  }

  async usadosGlobal(quien: string, fecha: string): Promise<number> {
    const [fila] = await this.db
      .select({ mensajes: usoChatbotGlobal.mensajes })
      .from(usoChatbotGlobal)
      .where(and(eq(usoChatbotGlobal.quien, quien), eq(usoChatbotGlobal.fecha, fecha)))
      .limit(1);
    return fila?.mensajes ?? 0;
  }
}

const columnas = { id: conocimiento.id, titulo: conocimiento.titulo, texto: conocimiento.texto, actualizadoEn: conocimiento.actualizadoEn };
const aFicha = ({ actualizadoEn, ...ficha }: { id: string; titulo: string; texto: string; actualizadoEn: Date }): FichaGuardada => ({ ...ficha, actualizadoEn: actualizadoEn.toISOString() });

/** Base de conocimiento de la empresa, con la RLS activa. */
export class ConocimientoPostgres implements RepositorioConocimiento {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>): Promise<Resultado> {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  async listar(): Promise<FichaGuardada[]> {
    const filas = await this.en((tx) => tx.select(columnas).from(conocimiento).orderBy(asc(conocimiento.creadoEn), asc(conocimiento.id)));
    return filas.map(aFicha);
  }

  async contar(): Promise<number> {
    const [fila] = await this.en((tx) => tx.select({ total: count() }).from(conocimiento));
    return fila?.total ?? 0;
  }

  async crear({ titulo, texto }: Ficha): Promise<FichaGuardada> {
    const [fila] = await this.en((tx) => tx.insert(conocimiento).values({ titulo, texto }).returning(columnas));
    return aFicha(fila as Parameters<typeof aFicha>[0]);
  }

  async actualizar(id: string, { titulo, texto }: Ficha): Promise<FichaGuardada | null> {
    const [fila] = await this.en((tx) => tx.update(conocimiento).set({ titulo, texto, actualizadoEn: new Date() }).where(eq(conocimiento.id, id)).returning(columnas));
    return fila ? aFicha(fila) : null;
  }

  async borrar(id: string): Promise<boolean> {
    const filas = await this.en((tx) => tx.delete(conocimiento).where(eq(conocimiento.id, id)).returning({ id: conocimiento.id }));
    return filas.length > 0;
  }
}
