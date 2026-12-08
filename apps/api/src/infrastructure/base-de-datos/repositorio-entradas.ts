import { and, asc, eq, sql } from "drizzle-orm";
import type { EntradaGuardada, IngresoGuardado, RepositorioEntradas, TipoConConteo } from "../../application/puertos/entradas";
import { FORMA_CODIGO, generarCodigoEntrada, resultadoDeIngreso, validarEntradas } from "../../domain/eventos/entradas";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, entrada, evento, registroIngreso, tipoEntrada } from "./esquema-empresa";

/** Filas por cada insert: un concierto grande no arma una sola consulta enorme. */
const LOTE = 1000;

const CAMPOS = {
  id: entrada.id,
  eventoId: entrada.eventoId,
  tipo: tipoEntrada.nombre,
  codigo: entrada.codigo,
  estado: entrada.estado,
  usadaEn: entrada.usadaEn,
  motivoAnulacion: entrada.motivoAnulacion,
};

/** Entradas de los conciertos de la empresa, con la RLS activa. */
export class EntradasPostgres implements RepositorioEntradas {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  generar(eventoId: string, datos: { id: string; tipos: { nombre: string; cantidad: number }[]; usuarioId: string }): Promise<{ nuevo: boolean } | null> {
    return this.en(async (tx) => {
      // Bloquear el concierto ordena las generaciones simultáneas: la suma nunca pasa el aforo.
      const [actual] = await tx.select({ tipo: evento.tipo, estado: evento.estado, aforo: evento.aforo }).from(evento).where(eq(evento.id, eventoId)).for("update");
      if (!actual) return null;
      const [repetida] = await tx
        .select({ id: auditoria.id })
        .from(auditoria)
        .where(and(eq(auditoria.accion, "entradas.generar"), sql`${auditoria.despues}->>'solicitud' = ${datos.id}`));
      if (repetida) return { nuevo: false };

      const tipos = await tx.select({ id: tipoEntrada.id, nombre: tipoEntrada.nombre, cantidad: tipoEntrada.cantidad }).from(tipoEntrada).where(eq(tipoEntrada.eventoId, eventoId));
      const yaGeneradas = tipos.reduce((suma, tipo) => suma + tipo.cantidad, 0);
      validarEntradas(actual, yaGeneradas, datos.tipos.reduce((suma, tipo) => suma + tipo.cantidad, 0));

      for (const { nombre, cantidad } of datos.tipos) {
        const existente = tipos.find((tipo) => tipo.nombre.toLowerCase() === nombre.toLowerCase());
        let tipoId = existente?.id;
        if (existente) await tx.update(tipoEntrada).set({ cantidad: existente.cantidad + cantidad }).where(eq(tipoEntrada.id, existente.id));
        else [{ id: tipoId }] = (await tx.insert(tipoEntrada).values({ eventoId, nombre, cantidad }).returning({ id: tipoEntrada.id })) as [{ id: string }];
        for (let hechas = 0; hechas < cantidad; hechas += LOTE) {
          const lote = Array.from({ length: Math.min(LOTE, cantidad - hechas) }, () => ({ tipoEntradaId: tipoId as string, eventoId, codigo: generarCodigoEntrada() }));
          await tx.insert(entrada).values(lote);
        }
      }
      await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "entradas.generar", antes: { eventoId, generadas: yaGeneradas }, despues: { eventoId, solicitud: datos.id, tipos: datos.tipos } });
      return { nuevo: true };
    });
  }

  listar(eventoId: string): Promise<EntradaGuardada[]> {
    return this.en((tx) =>
      tx.select(CAMPOS).from(entrada).innerJoin(tipoEntrada, eq(tipoEntrada.id, entrada.tipoEntradaId)).where(eq(entrada.eventoId, eventoId)).orderBy(asc(tipoEntrada.nombre), asc(entrada.codigo)),
    );
  }

  anular(id: string, datos: { motivo: string; usuarioId: string }): Promise<EntradaGuardada | null> {
    return this.en(async (tx) => {
      const [actual] = await tx.select({ estado: entrada.estado, eventoId: entrada.eventoId }).from(entrada).where(eq(entrada.id, id)).for("update");
      if (!actual) return null;
      if (actual.estado === "usada") throw new ErrorDeNegocio("transicion_invalida", "Esta entrada ya se usó en la puerta.");
      if (actual.estado === "anulada") throw new ErrorDeNegocio("transicion_invalida", "Esta entrada ya está anulada.");
      await tx.update(entrada).set({ estado: "anulada", motivoAnulacion: datos.motivo, anuladaPor: datos.usuarioId, anuladaEn: new Date() }).where(eq(entrada.id, id));
      await tx.insert(auditoria).values({ usuarioId: datos.usuarioId, accion: "entrada.anular", antes: { entradaId: id, estado: actual.estado }, despues: { entradaId: id, eventoId: actual.eventoId, estado: "anulada", motivo: datos.motivo } });
      const [anulada] = await tx.select(CAMPOS).from(entrada).innerJoin(tipoEntrada, eq(tipoEntrada.id, entrada.tipoEntradaId)).where(eq(entrada.id, id));
      return anulada ?? null;
    });
  }

  conteo(eventoId: string): Promise<TipoConConteo[]> {
    return this.en((tx) =>
      tx
        .select({
          nombre: tipoEntrada.nombre,
          cantidad: sql<number>`count(${entrada.id})::int`,
          usadas: sql<number>`(count(*) filter (where ${entrada.estado} = 'usada'))::int`,
          anuladas: sql<number>`(count(*) filter (where ${entrada.estado} = 'anulada'))::int`,
        })
        .from(tipoEntrada)
        .leftJoin(entrada, eq(entrada.tipoEntradaId, tipoEntrada.id))
        .where(eq(tipoEntrada.eventoId, eventoId))
        .groupBy(tipoEntrada.id, tipoEntrada.nombre)
        .orderBy(asc(tipoEntrada.nombre)),
    );
  }

  validar(codigo: string, datos: { gariteroId: string; hoy: string; eventoEnPuerta: string | null }): Promise<IngresoGuardado> {
    return this.en(async (tx) => {
      const leer = async () =>
        FORMA_CODIGO.test(codigo)
          ? (
              await tx
                .select({ ...CAMPOS, eventoEstado: evento.estado, primerDia: evento.primerDia, ultimoDia: evento.ultimoDia, clienteNombre: evento.clienteNombre })
                .from(entrada)
                .innerJoin(tipoEntrada, eq(tipoEntrada.id, entrada.tipoEntradaId))
                .innerJoin(evento, eq(evento.id, entrada.eventoId))
                .where(eq(entrada.codigo, codigo))
            )[0]
          : undefined;
      let fila = await leer();
      let resultado = fila ? resultadoDeIngreso(fila, { estado: fila.eventoEstado, primerDia: fila.primerDia, ultimoDia: fila.ultimoDia }, datos.hoy, datos.eventoEnPuerta) : "no_existe";

      if (fila && resultado === "valida") {
        // Solo cambia si sigue válida: si otro garitero la marcó antes, no actualiza y es "ya usada".
        const marcadas = await tx
          .update(entrada)
          .set({ estado: "usada", usadaPor: datos.gariteroId, usadaEn: new Date() })
          .where(and(eq(entrada.id, fila.id), eq(entrada.estado, "valida")))
          .returning({ id: entrada.id });
        if (marcadas.length === 0) resultado = "usada";
        fila = await leer();
      }
      await tx.insert(registroIngreso).values({ entradaId: fila?.id ?? null, codigo: codigo.slice(0, 40), resultado, gariteroId: datos.gariteroId });
      if (fila && resultado === "valida") {
        await tx.insert(auditoria).values({ usuarioId: datos.gariteroId, accion: "entrada.usar", antes: { entradaId: fila.id, estado: "valida" }, despues: { entradaId: fila.id, eventoId: fila.eventoId, estado: "usada" } });
      }
      if (!fila) return { resultado, entrada: null };
      const { id, eventoId, tipo, estado, usadaEn, motivoAnulacion, clienteNombre, primerDia } = fila;
      return { resultado, entrada: { id, eventoId, tipo, codigo, estado, usadaEn, motivoAnulacion, concierto: { clienteNombre, primerDia } } };
    });
  }
}
