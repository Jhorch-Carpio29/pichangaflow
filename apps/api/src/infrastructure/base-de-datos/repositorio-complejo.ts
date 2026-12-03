import type { PerfilComplejo, Servicio } from "@pichangaflow/shared";
import { asc, eq, sql } from "drizzle-orm";
import type { CambioAuditado, FotoGuardada, RepositorioComplejo } from "../../application/puertos/complejo";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, complejo, fotoComplejo } from "./esquema-empresa";

/** Configuración del complejo en la base de su empresa. Cada operación corre con la RLS activa. */
export class ComplejoPostgres implements RepositorioComplejo {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  obtenerPerfil(): Promise<PerfilComplejo> {
    return this.en(async (tx) => {
      const [fila] = await tx.select().from(complejo).limit(1);
      if (!fila) throw new Error("La base de la empresa no tiene su complejo");

      return {
        nombre: fila.nombre,
        descripcion: fila.descripcion,
        direccion: fila.direccion,
        latitud: fila.latitud,
        longitud: fila.longitud,
        telefono: fila.telefono,
        whatsapp: fila.whatsapp,
        horarioAtencion: fila.horarioAtencion,
        servicios: fila.servicios as Servicio[],
      };
    });
  }

  async guardarPerfil(perfil: PerfilComplejo): Promise<void> {
    await this.en((tx) => tx.update(complejo).set(perfil));
  }

  listarFotos(): Promise<FotoGuardada[]> {
    return this.en((tx) => tx.select().from(fotoComplejo).orderBy(asc(fotoComplejo.orden)));
  }

  agregarFoto(clave: string): Promise<FotoGuardada> {
    return this.en(async (tx) => {
      const [creada] = await tx
        .insert(fotoComplejo)
        .values({
          clave,
          orden: sql`(select coalesce(max(orden), 0) + 1 from foto_complejo)`,
        })
        .returning();

      if (!creada) throw new Error("No se pudo guardar la foto");
      return creada;
    });
  }

  quitarFoto(id: string): Promise<string | null> {
    return this.en(async (tx) => {
      const [quitada] = await tx.delete(fotoComplejo).where(eq(fotoComplejo.id, id)).returning({ clave: fotoComplejo.clave });
      return quitada?.clave ?? null;
    });
  }

  async ordenarFotos(ids: readonly string[]): Promise<void> {
    await this.en(async (tx) => {
      for (const [indice, id] of ids.entries()) {
        await tx
          .update(fotoComplejo)
          .set({ orden: indice + 1 })
          .where(eq(fotoComplejo.id, id));
      }
    });
  }

  async auditar(cambio: CambioAuditado): Promise<void> {
    await this.en((tx) => tx.insert(auditoria).values(cambio));
  }
}
