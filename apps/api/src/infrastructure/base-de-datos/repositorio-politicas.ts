import { POLITICAS_POR_DEFECTO, type DatosMedioPago, type Politicas, type TipoMedioPago } from "@pichangaflow/shared";
import type { MedioPagoGuardado, RepositorioPoliticas } from "../../application/puertos/complejo";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { medioPago, politica } from "./esquema-empresa";

const TIPOS: TipoMedioPago[] = ["yape", "plin", "culqi"];

/** Políticas y medios de pago en la base de la empresa. Cada operación corre con la RLS activa. */
export class PoliticasPostgres implements RepositorioPoliticas {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  obtener(): Promise<Politicas> {
    return this.en(async (tx) => {
      const [fila] = await tx
        .select({
          separacionMin: politica.separacionMin,
          avisoPagoMin: politica.avisoPagoMin,
          anticipacionMinHoras: politica.anticipacionMinHoras,
          anticipacionMaxDias: politica.anticipacionMaxDias,
          cancelacionHoras: politica.cancelacionHoras,
          adelantoEventoPct: politica.adelantoEventoPct,
          plazoAdelantoDias: politica.plazoAdelantoDias,
        })
        .from(politica)
        .limit(1);

      return fila ?? { ...POLITICAS_POR_DEFECTO };
    });
  }

  async guardar(politicas: Politicas): Promise<void> {
    await this.en((tx) =>
      tx
        .insert(politica)
        .values({ empresaId: this.empresaId, ...politicas })
        .onConflictDoUpdate({ target: politica.empresaId, set: politicas }),
    );
  }

  mediosDePago(): Promise<MedioPagoGuardado[]> {
    return this.en(async (tx) => {
      const filas = await tx.select().from(medioPago);

      return TIPOS.map((tipo) => {
        const fila = filas.find((actual) => actual.tipo === tipo);
        return { tipo, numero: fila?.numero ?? null, titular: fila?.titular ?? null, qrClave: fila?.qrClave ?? null, activo: fila?.activo ?? false };
      });
    });
  }

  async guardarMedio(tipo: TipoMedioPago, datos: DatosMedioPago): Promise<void> {
    await this.en((tx) =>
      tx
        .insert(medioPago)
        .values({ empresaId: this.empresaId, tipo, ...datos })
        .onConflictDoUpdate({ target: [medioPago.empresaId, medioPago.tipo], set: datos }),
    );
  }

  async guardarQr(tipo: TipoMedioPago, qrClave: string): Promise<void> {
    await this.en((tx) =>
      tx
        .insert(medioPago)
        .values({ empresaId: this.empresaId, tipo, qrClave, activo: false })
        .onConflictDoUpdate({ target: [medioPago.empresaId, medioPago.tipo], set: { qrClave } }),
    );
  }
}
