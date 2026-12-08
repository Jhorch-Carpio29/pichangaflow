import { eq } from "drizzle-orm";
import type { ClienteMostradorGuardado, ComprobanteGuardado, NuevoComprobanteGuardado, RepositorioMostrador } from "../../application/puertos/caja";
import { ErrorDeNegocio } from "../../domain/errores";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { clienteMostrador, comprobante } from "./esquema-empresa";

/** Código de PostgreSQL cuando se repite una clave única: aquí, un DNI ya registrado. */
const UNICO = "23505";

const CAMPOS_CLIENTE = {
  id: clienteMostrador.id,
  dni: clienteMostrador.dni,
  nombre: clienteMostrador.nombre,
  celular: clienteMostrador.celular,
  correo: clienteMostrador.correo,
};

type FilaComprobante = typeof comprobante.$inferSelect;

function aComprobante(fila: FilaComprobante): ComprobanteGuardado {
  return {
    numero: Number(fila.numero),
    ventaId: fila.ventaId,
    reservaId: fila.reservaId,
    pagoEventoId: fila.pagoEventoId,
    documento: fila.documentoTipo && fila.documentoNumero ? { tipo: fila.documentoTipo, numero: fila.documentoNumero } : null,
    clienteNombre: fila.clienteNombre,
    detalle: fila.detalle,
    total: fila.total,
    medio: fila.medio,
    emitidoPor: fila.emitidoPor,
    emitidoEn: fila.emitidoEn,
  };
}

/** Clientes de mostrador y comprobantes, con la RLS activa. */
export class MostradorPostgres implements RepositorioMostrador {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  clientePorDni(dni: string): Promise<ClienteMostradorGuardado | null> {
    return this.en(async (tx) => (await tx.select(CAMPOS_CLIENTE).from(clienteMostrador).where(eq(clienteMostrador.dni, dni)).limit(1))[0] ?? null);
  }

  clientePorId(id: string): Promise<ClienteMostradorGuardado | null> {
    return this.en(async (tx) => (await tx.select(CAMPOS_CLIENTE).from(clienteMostrador).where(eq(clienteMostrador.id, id)).limit(1))[0] ?? null);
  }

  async crearCliente(datos: Omit<ClienteMostradorGuardado, "id">): Promise<ClienteMostradorGuardado> {
    try {
      return await this.en(async (tx) => (await tx.insert(clienteMostrador).values(datos).returning(CAMPOS_CLIENTE))[0] as ClienteMostradorGuardado);
    } catch (error) {
      const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
      if (causa.code === UNICO) throw new ErrorDeNegocio("codigo_duplicado", "Ese DNI ya está registrado. Búscalo para usarlo.");
      throw error;
    }
  }

  emitirComprobante({ documento, ...datos }: NuevoComprobanteGuardado): Promise<ComprobanteGuardado> {
    return this.en(async (tx) => {
      // Uno por cobro: si ya existe, el índice único lo impide y se devuelve el que había.
      const [creado] = await tx
        .insert(comprobante)
        .values({ ...datos, documentoTipo: documento?.tipo ?? null, documentoNumero: documento?.numero ?? null })
        .onConflictDoNothing()
        .returning();
      if (creado) return aComprobante(creado);

      const condicion = datos.reservaId
        ? eq(comprobante.reservaId, datos.reservaId)
        : datos.pagoEventoId
          ? eq(comprobante.pagoEventoId, datos.pagoEventoId)
          : eq(comprobante.ventaId, datos.ventaId as string);
      const [existente] = await tx.select().from(comprobante).where(condicion).limit(1);
      return aComprobante(existente as FilaComprobante);
    });
  }

  comprobante(numero: number): Promise<ComprobanteGuardado | null> {
    return this.en(async (tx) => {
      const [fila] = await tx.select().from(comprobante).where(eq(comprobante.numero, numero)).limit(1);
      return fila ? aComprobante(fila) : null;
    });
  }
}
