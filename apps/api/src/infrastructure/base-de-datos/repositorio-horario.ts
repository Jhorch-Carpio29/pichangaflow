import type { DiaHorario, DiaSemana, Horario, Tarifa, TarifasCancha } from "@pichangaflow/shared";
import { asc, eq } from "drizzle-orm";
import type { RepositorioHorario } from "../../application/puertos/complejo";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { cancha, complejo, horarioOperacion, tarifa } from "./esquema-empresa";

const DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 7];

/** PostgreSQL devuelve "HH:MM:SS"; la aplicación usa "HH:MM". */
const hora = (valor: string) => valor.slice(0, 5);

function aTarifa(fila: typeof tarifa.$inferSelect): Tarifa {
  return { dias: fila.dias as DiaSemana[], desde: hora(fila.desde), hasta: hora(fila.hasta), precio: fila.precio };
}

/** Horario de operación y tarifas en la base de la empresa. Cada operación corre con la RLS activa. */
export class HorarioPostgres implements RepositorioHorario {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  obtenerHorario(): Promise<Horario> {
    return this.en(async (tx) => {
      const [[datos], filas] = await Promise.all([
        tx.select({ duracionTurno: complejo.duracionTurno }).from(complejo).limit(1),
        tx.select().from(horarioOperacion).orderBy(asc(horarioOperacion.diaSemana)),
      ]);

      const dias = DIAS.map((dia): DiaHorario => {
        const fila = filas.find((actual) => actual.diaSemana === dia);
        return fila ? { dia, abre: fila.abre, apertura: hora(fila.apertura), cierre: hora(fila.cierre) } : { dia, abre: true, apertura: "08:00", cierre: "23:00" };
      });

      return { duracionTurno: datos?.duracionTurno === 90 ? 90 : 60, dias };
    });
  }

  async guardarHorario({ duracionTurno, dias }: Horario): Promise<void> {
    await this.en(async (tx) => {
      await tx.update(complejo).set({ duracionTurno });

      for (const { dia, abre, apertura, cierre } of dias) {
        await tx
          .insert(horarioOperacion)
          .values({ empresaId: this.empresaId, diaSemana: dia, abre, apertura, cierre })
          .onConflictDoUpdate({ target: [horarioOperacion.empresaId, horarioOperacion.diaSemana], set: { abre, apertura, cierre } });
      }
    });
  }

  tarifasDe(canchaId: string): Promise<TarifasCancha> {
    return this.en(async (tx) => {
      const [filas, [datos]] = await Promise.all([
        tx.select().from(tarifa).where(eq(tarifa.canchaId, canchaId)).orderBy(asc(tarifa.desde)),
        tx.select({ precioFeriado: cancha.precioFeriado }).from(cancha).where(eq(cancha.id, canchaId)).limit(1),
      ]);

      return { tarifas: filas.map(aTarifa), precioFeriado: datos?.precioFeriado ?? null };
    });
  }

  async guardarTarifas(canchaId: string, { tarifas, precioFeriado }: TarifasCancha): Promise<void> {
    await this.en(async (tx) => {
      await tx.delete(tarifa).where(eq(tarifa.canchaId, canchaId));
      if (tarifas.length > 0) await tx.insert(tarifa).values(tarifas.map((actual) => ({ ...actual, canchaId })));
      await tx.update(cancha).set({ precioFeriado }).where(eq(cancha.id, canchaId));
    });
  }

  todasLasTarifas(): Promise<Map<string, TarifasCancha>> {
    return this.en(async (tx) => {
      const [canchas, filas] = await Promise.all([
        tx.select({ id: cancha.id, precioFeriado: cancha.precioFeriado }).from(cancha),
        tx.select().from(tarifa).orderBy(asc(tarifa.desde)),
      ]);

      return new Map(
        canchas.map(({ id, precioFeriado }) => [id, { precioFeriado, tarifas: filas.filter((fila) => fila.canchaId === id).map(aTarifa) }]),
      );
    });
  }
}
