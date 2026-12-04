import type { DatosCancha, Deporte, EstadoCancha, Posicion, Superficie } from "@pichangaflow/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import type { CanchaGuardada, FotoGuardada, RepositorioCanchas } from "../../application/puertos/complejo";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { cancha, fotoCancha } from "./esquema-empresa";

const VALOR_DUPLICADO = "23505";

/** Un nombre repetido llega como error de PostgreSQL; aquí se vuelve un mensaje claro. */
function traducirDuplicado(error: unknown): unknown {
  const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
  return causa.code === VALOR_DUPLICADO ? new ErrorDeNegocio("cancha_duplicada", "Ya tienes una cancha con ese nombre. Usa otro.") : error;
}

type FilaCancha = typeof cancha.$inferSelect;

function aCancha(fila: FilaCancha, fotos: FotoGuardada[]): CanchaGuardada {
  return {
    id: fila.id,
    nombre: fila.nombre,
    deporte: fila.deporte as Deporte,
    superficie: fila.superficie as Superficie,
    techada: fila.techada,
    capacidad: fila.capacidad,
    estado: fila.estado,
    plano: { x: fila.planoX, y: fila.planoY, giro: fila.planoGiro as Posicion["giro"] },
    fotos,
  };
}

/** Canchas de un complejo en la base de su empresa. Cada operación corre con la RLS activa. */
export class CanchasPostgres implements RepositorioCanchas {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  listar(): Promise<CanchaGuardada[]> {
    return this.en(async (tx) => {
      const [filas, fotos] = await Promise.all([
        tx.select().from(cancha).orderBy(asc(cancha.creadoEn)),
        tx.select().from(fotoCancha).orderBy(asc(fotoCancha.orden)),
      ]);

      return filas.map((fila) => aCancha(fila, fotos.filter((foto) => foto.canchaId === fila.id)));
    });
  }

  buscar(id: string): Promise<CanchaGuardada | null> {
    return this.en(async (tx) => {
      const [fila] = await tx.select().from(cancha).where(eq(cancha.id, id)).limit(1);
      if (!fila) return null;

      const fotos = await tx.select().from(fotoCancha).where(eq(fotoCancha.canchaId, id)).orderBy(asc(fotoCancha.orden));
      return aCancha(fila, fotos);
    });
  }

  async crear(datos: DatosCancha, plano: Posicion): Promise<CanchaGuardada> {
    try {
      return await this.en(async (tx) => {
        const [fila] = await tx
          .insert(cancha)
          .values({ ...datos, estado: "activa", planoX: plano.x, planoY: plano.y, planoGiro: plano.giro })
          .returning();

        if (!fila) throw new Error("No se pudo crear la cancha");
        return aCancha(fila, []);
      });
    } catch (error) {
      throw traducirDuplicado(error);
    }
  }

  async editar(id: string, datos: DatosCancha): Promise<void> {
    try {
      await this.en((tx) => tx.update(cancha).set(datos).where(eq(cancha.id, id)));
    } catch (error) {
      throw traducirDuplicado(error);
    }
  }

  async cambiarEstado(id: string, estado: EstadoCancha): Promise<void> {
    await this.en((tx) => tx.update(cancha).set({ estado }).where(eq(cancha.id, id)));
  }

  async guardarPlano(posiciones: readonly (Posicion & { id: string })[]): Promise<void> {
    await this.en(async (tx) => {
      for (const { id, x, y, giro } of posiciones) {
        await tx.update(cancha).set({ planoX: x, planoY: y, planoGiro: giro }).where(eq(cancha.id, id));
      }
    });
  }

  agregarFoto(canchaId: string, clave: string): Promise<FotoGuardada> {
    return this.en(async (tx) => {
      const [creada] = await tx
        .insert(fotoCancha)
        .values({ canchaId, clave, orden: sql`(select coalesce(max(orden), 0) + 1 from foto_cancha where cancha_id = ${canchaId})` })
        .returning();

      if (!creada) throw new Error("No se pudo guardar la foto");
      return creada;
    });
  }

  quitarFoto(canchaId: string, fotoId: string): Promise<string | null> {
    return this.en(async (tx) => {
      const [quitada] = await tx
        .delete(fotoCancha)
        .where(and(eq(fotoCancha.id, fotoId), eq(fotoCancha.canchaId, canchaId)))
        .returning({ clave: fotoCancha.clave });
      return quitada?.clave ?? null;
    });
  }
}
