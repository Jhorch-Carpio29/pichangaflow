import { and, asc, between, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { BloqueoGuardado, DiaEspecial, FeriadoNacional, RepositorioCalendario, RepositorioFeriados } from "../../application/puertos/complejo";
import { enEmpresa, type BaseEmpresa } from "./conexion-empresa";
import { feriadoNacional } from "./esquema-control";
import { bloqueo, diaEspecial } from "./esquema-empresa";

/** Días especiales y bloqueos en la base de la empresa. Cada operación corre con la RLS activa. */
export class CalendarioPostgres implements RepositorioCalendario {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  diasEspecialesEntre(desde: string, hasta: string): Promise<DiaEspecial[]> {
    return enEmpresa(this.db, this.empresaId, (tx) =>
      tx
        .select({ fecha: diaEspecial.fecha, tipo: diaEspecial.tipo, motivo: diaEspecial.motivo })
        .from(diaEspecial)
        .where(between(diaEspecial.fecha, desde, hasta))
        .orderBy(asc(diaEspecial.fecha)),
    );
  }

  bloqueosEntre(desde: Date, hasta: Date): Promise<BloqueoGuardado[]> {
    return enEmpresa(this.db, this.empresaId, async (tx) => {
      // Los extremos del rango se leen en segundos: así no dependen del formato de fecha del driver.
      const filas = await tx
        .select({
          id: bloqueo.id,
          canchaId: bloqueo.canchaId,
          inicio: sql<number>`extract(epoch from lower(${bloqueo.rango}))::float8`,
          fin: sql<number>`extract(epoch from upper(${bloqueo.rango}))::float8`,
          motivo: bloqueo.motivo,
        })
        .from(bloqueo)
        .where(and(sql`${bloqueo.rango} && tstzrange(${desde.toISOString()}::timestamptz, ${hasta.toISOString()}::timestamptz)`));

      return filas.map((fila) => ({ ...fila, inicio: new Date(Number(fila.inicio) * 1000), fin: new Date(Number(fila.fin) * 1000) }));
    });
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
}
