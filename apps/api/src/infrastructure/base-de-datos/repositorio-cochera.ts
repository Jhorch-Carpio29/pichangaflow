import type { ConfiguracionCochera } from "@pichangaflow/shared";
import { asc, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { EstadiaGuardada, NuevaEstadia, RepositorioCochera, SalidaDeEstadia } from "../../application/puertos/cochera";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, cochera, estadiaCochera, movimientoCaja, reserva } from "./esquema-empresa";
import { turnoAbiertoDe } from "./repositorio-reservas";

const CLAVE_REPETIDA = "23505";
const PLACA_ADENTRO = "Esa placa ya está adentro.";
const SIN_CONFIGURAR: ConfiguracionCochera = { espacios: 0, tarifaHora: 0, horasGratis: 0, activa: false };

const causaDe = (error: unknown) => ((error as { cause?: unknown }).cause ?? error) as { code?: string; constraint_name?: string };

/** Lo que se lee de cada estadía, con el nombre y la hora de su reserva. */
const CAMPOS = {
  id: estadiaCochera.id,
  placa: estadiaCochera.placa,
  tipo: estadiaCochera.tipo,
  reservaId: estadiaCochera.reservaId,
  reserva: sql<string | null>`(select r.cliente_nombre || ' · ' || to_char(lower(r.rango) at time zone 'America/Lima', 'HH24:MI') from reserva r where r.id = ${estadiaCochera.reservaId})`,
  reservaPagada: sql<boolean>`coalesce((select r.estado = 'pagada' from reserva r where r.id = ${estadiaCochera.reservaId}), false)`,
  ingreso: estadiaCochera.ingreso,
  salida: estadiaCochera.salida,
  minutos: estadiaCochera.minutos,
  monto: estadiaCochera.monto,
  medio: estadiaCochera.medio,
};

/** Cochera de la empresa, con la RLS activa. */
export class CocheraPostgres implements RepositorioCochera {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  private async leer(tx: TransaccionEmpresa, donde: SQL | undefined): Promise<EstadiaGuardada[]> {
    return (await tx.select(CAMPOS).from(estadiaCochera).where(donde).orderBy(asc(estadiaCochera.ingreso))) as EstadiaGuardada[];
  }

  private async config(tx: TransaccionEmpresa, bloquear = false): Promise<ConfiguracionCochera | null> {
    const consulta = tx.select({ espacios: cochera.espacios, tarifaHora: cochera.tarifaHora, horasGratis: cochera.horasGratis, activa: cochera.activa }).from(cochera);
    const [fila] = bloquear ? await consulta.for("update") : await consulta;
    return fila ?? null;
  }

  private async ocupados(tx: TransaccionEmpresa): Promise<number> {
    const [fila] = await tx.select({ total: sql<number>`count(*)::int` }).from(estadiaCochera).where(isNull(estadiaCochera.salida));
    return fila?.total ?? 0;
  }

  configuracion(): Promise<ConfiguracionCochera> {
    return this.en(async (tx) => (await this.config(tx)) ?? SIN_CONFIGURAR);
  }

  configurar(datos: ConfiguracionCochera, usuarioId: string): Promise<void> {
    return this.en(async (tx) => {
      // La fila bloqueada pone en fila a los ingresos: los ocupados no cambian mientras se revisa.
      const antes = await this.config(tx, true);
      const ocupados = await this.ocupados(tx);
      if (datos.espacios < ocupados) throw new ErrorDeNegocio("accion_no_permitida", `Hay ${ocupados} vehículos adentro: no puedes dejar menos espacios.`);
      await tx
        .insert(cochera)
        .values({ empresaId: this.empresaId, ...datos })
        .onConflictDoUpdate({ target: cochera.empresaId, set: datos });
      await tx.insert(auditoria).values({ usuarioId, accion: "cochera.configurar", antes, despues: datos });
    });
  }

  adentro(): Promise<EstadiaGuardada[]> {
    return this.en((tx) => this.leer(tx, isNull(estadiaCochera.salida)));
  }

  buscar(id: string): Promise<EstadiaGuardada | null> {
    return this.en(async (tx) => (await this.leer(tx, eq(estadiaCochera.id, id)))[0] ?? null);
  }

  async ingresar(datos: NuevaEstadia): Promise<{ estadia: EstadiaGuardada; nueva: boolean }> {
    try {
      return await this.en(async (tx) => {
        // Un reintento del navegador: ya entró y no ocupa otro espacio.
        const [yaHecha] = await this.leer(tx, eq(estadiaCochera.id, datos.id));
        if (yaHecha) return { estadia: yaHecha, nueva: false };

        // Bloqueada: dos ingresos a la vez nunca pasan los espacios.
        const configuracion = await this.config(tx, true);
        if (!configuracion?.activa) throw new ErrorDeNegocio("accion_no_permitida", "La cochera no está activa: el administrador la configura en Cochera.");
        if ((await this.ocupados(tx)) >= configuracion.espacios) throw new ErrorDeNegocio("accion_no_permitida", "La cochera está llena.");
        const [adentro] = await tx.select({ id: estadiaCochera.id }).from(estadiaCochera).where(sql`${estadiaCochera.placa} = ${datos.placa} and ${estadiaCochera.salida} is null`);
        if (adentro) throw new ErrorDeNegocio("accion_no_permitida", PLACA_ADENTRO);
        if (datos.reservaId) {
          const [deHoy] = await tx
            .select({ id: reserva.id })
            .from(reserva)
            .where(
              sql`${reserva.id} = ${datos.reservaId} and (lower(${reserva.rango}) at time zone 'America/Lima')::date = ${datos.hoy}::date and ${reserva.estado} in ('separada', 'por_verificar', 'pagada')`,
            );
          if (!deHoy) throw new ErrorDeNegocio("datos_invalidos", "Esa reserva no es de hoy.");
        }

        await tx.insert(estadiaCochera).values({ id: datos.id, placa: datos.placa, tipo: datos.tipo, reservaId: datos.reservaId, ingresoPor: datos.usuarioId });
        await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "cochera.ingreso", antes: null, despues: { estadiaId: datos.id, placa: datos.placa, tipo: datos.tipo, reservaId: datos.reservaId } });
        return { estadia: (await this.leer(tx, eq(estadiaCochera.id, datos.id)))[0] as EstadiaGuardada, nueva: true };
      });
    } catch (error) {
      const causa = causaDe(error);
      if (causa.code !== CLAVE_REPETIDA) throw error;
      // La misma placa registrada a la vez por dos gariteros: la segunda ya la encuentra adentro.
      if (causa.constraint_name === "estadia_una_abierta") throw new ErrorDeNegocio("accion_no_permitida", PLACA_ADENTRO);
      const estadia = await this.buscar(datos.id);
      if (!estadia) throw error;
      return { estadia, nueva: false };
    }
  }

  salir(id: string, datos: SalidaDeEstadia): Promise<{ estadia: EstadiaGuardada; nueva: boolean } | null> {
    return this.en(async (tx) => {
      await tx.select({ id: estadiaCochera.id }).from(estadiaCochera).where(eq(estadiaCochera.id, id)).for("update");
      const [actual] = await this.leer(tx, eq(estadiaCochera.id, id));
      if (!actual) return null;
      // Repetir la salida (doble toque o dos gariteros) no cobra otra vez.
      if (actual.salida) return { estadia: actual, nueva: false };

      const { minutos, monto } = datos.cobrar(actual, (await this.config(tx)) ?? SIN_CONFIGURAR);
      const turnoId = monto > 0 ? await turnoAbiertoDe(tx, datos.usuarioId) : null;
      const medio = monto > 0 ? datos.medio : null;
      await tx.update(estadiaCochera).set({ salida: datos.ahora, salidaPor: datos.usuarioId, minutos, monto, medio, turnoId }).where(eq(estadiaCochera.id, id));
      if (turnoId && medio) {
        await tx.insert(movimientoCaja).values({ turnoId, tipo: "cochera", medio, monto, estadiaId: id, numeroOperacion: datos.numeroOperacion, creadoPor: datos.usuarioId });
      }
      await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "cochera.salida", antes: { estadiaId: id, placa: actual.placa }, despues: { estadiaId: id, minutos, monto, medio, turnoId } });
      return { estadia: (await this.leer(tx, eq(estadiaCochera.id, id)))[0] as EstadiaGuardada, nueva: true };
    });
  }
}
