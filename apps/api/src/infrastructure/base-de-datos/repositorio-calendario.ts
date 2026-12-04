import { and, asc, between, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { BloqueoGuardado, DiaEspecial, FeriadoNacional, RepositorioCalendario, RepositorioFeriados } from "../../application/puertos/complejo";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { feriadoNacional } from "./esquema-control";
import { bloqueo, diaEspecial } from "./esquema-empresa";

const VALOR_DUPLICADO = "23505";

/** Los extremos del rango se leen en segundos: así no dependen del formato de fecha del driver. */
const CAMPOS_BLOQUEO = {
  id: bloqueo.id,
  canchaId: bloqueo.canchaId,
  inicio: sql<number>`extract(epoch from lower(${bloqueo.rango}))::float8`,
  fin: sql<number>`extract(epoch from upper(${bloqueo.rango}))::float8`,
  motivo: bloqueo.motivo,
};

type FilaBloqueo = { id: string; canchaId: string | null; inicio: number; fin: number; motivo: string };

const aBloqueo = (fila: FilaBloqueo): BloqueoGuardado => ({ ...fila, inicio: new Date(Number(fila.inicio) * 1000), fin: new Date(Number(fila.fin) * 1000) });

/** Días especiales y bloqueos en la base de la empresa. Cada operación corre con la RLS activa. */
export class CalendarioPostgres implements RepositorioCalendario {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  diasEspecialesEntre(desde: string, hasta: string): Promise<DiaEspecial[]> {
    return this.en((tx) =>
      tx
        .select({ fecha: diaEspecial.fecha, tipo: diaEspecial.tipo, motivo: diaEspecial.motivo })
        .from(diaEspecial)
        .where(between(diaEspecial.fecha, desde, hasta))
        .orderBy(asc(diaEspecial.fecha)),
    );
  }

  bloqueosEntre(desde: Date, hasta: Date): Promise<BloqueoGuardado[]> {
    return this.en(async (tx) => {
      const filas = await tx
        .select(CAMPOS_BLOQUEO)
        .from(bloqueo)
        .where(sql`${bloqueo.rango} && tstzrange(${desde.toISOString()}::timestamptz, ${hasta.toISOString()}::timestamptz)`)
        .orderBy(sql`lower(${bloqueo.rango})`);

      return filas.map(aBloqueo);
    });
  }

  async marcarFeriado(fecha: string, abre: boolean): Promise<void> {
    await this.en(async (tx) => {
      if (abre) {
        await tx.delete(diaEspecial).where(and(eq(diaEspecial.fecha, fecha), eq(diaEspecial.tipo, "feriado_cerrado")));
        return;
      }

      await tx.insert(diaEspecial).values({ empresaId: this.empresaId, fecha, tipo: "feriado_cerrado" }).onConflictDoNothing();
    });
  }

  async agregarCierre(fecha: string, motivo: string): Promise<void> {
    try {
      await this.en((tx) => tx.insert(diaEspecial).values({ empresaId: this.empresaId, fecha, tipo: "cierre_propio", motivo }));
    } catch (error) {
      const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
      if (causa.code === VALOR_DUPLICADO) throw new ErrorDeNegocio("accion_no_permitida", "Ese día ya está cerrado.");
      throw error;
    }
  }

  quitarCierre(fecha: string): Promise<boolean> {
    return this.en(async (tx) => {
      const quitados = await tx
        .delete(diaEspecial)
        .where(and(eq(diaEspecial.fecha, fecha), eq(diaEspecial.tipo, "cierre_propio")))
        .returning({ fecha: diaEspecial.fecha });
      return quitados.length > 0;
    });
  }

  crearBloqueo({ canchaId, inicio, fin, motivo, creadoPor }: Omit<BloqueoGuardado, "id"> & { creadoPor: string }): Promise<BloqueoGuardado> {
    return this.en(async (tx) => {
      const [creado] = await tx
        .insert(bloqueo)
        .values({ canchaId, motivo, creadoPor, rango: sql`tstzrange(${inicio.toISOString()}::timestamptz, ${fin.toISOString()}::timestamptz)` as unknown as string })
        .returning(CAMPOS_BLOQUEO);

      if (!creado) throw new Error("No se pudo crear el bloqueo");
      return aBloqueo(creado);
    });
  }

  quitarBloqueo(id: string): Promise<boolean> {
    return this.en(async (tx) => (await tx.delete(bloqueo).where(eq(bloqueo.id, id)).returning({ id: bloqueo.id })).length > 0);
  }
}

/** Feriados del Perú en la base de control. */
export class FeriadosPostgres implements RepositorioFeriados {
  constructor(private readonly db: PostgresJsDatabase) {}

  entre(desde: string, hasta: string): Promise<FeriadoNacional[]> {
    return this.db
      .select({ fecha: feriadoNacional.fecha, nombre: feriadoNacional.nombre })
      .from(feriadoNacional)
      .where(between(feriadoNacional.fecha, desde, hasta))
      .orderBy(asc(feriadoNacional.fecha));
  }

  async guardar(feriados: readonly FeriadoNacional[]): Promise<number> {
    if (feriados.length === 0) return 0;

    const nuevos = await this.db.insert(feriadoNacional).values([...feriados]).onConflictDoNothing().returning({ fecha: feriadoNacional.fecha });
    return nuevos.length;
  }
}
