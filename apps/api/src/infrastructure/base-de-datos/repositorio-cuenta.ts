import type { CambioPerfil } from "@pichangaflow/shared";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ComplejoGuardado, PerfilGuardado, RepositorioCuenta } from "../../application/puertos/cuenta";
import { NOMBRE_ELIMINADO } from "../../domain/cuenta/cuenta";
import { clienteEmpresa, membresia, sesion, tokenAcceso, usuario } from "./esquema-control";

/** La cuenta del cliente en la base de control. */
export class CuentaPostgres implements RepositorioCuenta {
  constructor(private readonly db: PostgresJsDatabase) {}

  async perfil(usuarioId: string): Promise<PerfilGuardado | null> {
    const [fila] = await this.db
      .select({ nombre: usuario.nombre, correo: usuario.correo, dni: usuario.dni, celular: usuario.celular })
      .from(usuario)
      .where(and(eq(usuario.id, usuarioId), isNull(usuario.eliminadoEn)))
      .limit(1);
    return fila ?? null;
  }

  async guardarPerfil(usuarioId: string, { nombre, dni, celular }: CambioPerfil): Promise<void> {
    await this.db.update(usuario).set({ nombre, dni, celular }).where(eq(usuario.id, usuarioId));
  }

  async correoPendiente(usuarioId: string, ahora: Date): Promise<string | null> {
    const [fila] = await this.db
      .select({ dato: tokenAcceso.dato })
      .from(tokenAcceso)
      .where(and(eq(tokenAcceso.usuarioId, usuarioId), eq(tokenAcceso.tipo, "cambio_correo"), isNull(tokenAcceso.usadoEn), gt(tokenAcceso.venceEn, ahora)))
      .limit(1);
    return fila?.dato ?? null;
  }

  async registrarComplejo(usuarioId: string, empresaId: string, ahora: Date): Promise<void> {
    await this.db
      .insert(clienteEmpresa)
      .values({ usuarioId, empresaId, reservoEn: ahora })
      .onConflictDoUpdate({ target: [clienteEmpresa.usuarioId, clienteEmpresa.empresaId], set: { reservoEn: sql`coalesce(${clienteEmpresa.reservoEn}, excluded.reservo_en)` } });
  }

  complejos(usuarioId: string): Promise<ComplejoGuardado[]> {
    return this.db
      .select({ empresaId: clienteEmpresa.empresaId, favorito: clienteEmpresa.favorito, reservoEn: clienteEmpresa.reservoEn })
      .from(clienteEmpresa)
      .where(eq(clienteEmpresa.usuarioId, usuarioId));
  }

  async marcarFavorito(usuarioId: string, empresaId: string, favorito: boolean, ahora: Date): Promise<void> {
    await this.db
      .insert(clienteEmpresa)
      .values({ usuarioId, empresaId, favorito, favoritoEn: favorito ? ahora : null })
      .onConflictDoUpdate({ target: [clienteEmpresa.usuarioId, clienteEmpresa.empresaId], set: { favorito, favoritoEn: favorito ? ahora : null } });
  }

  async tieneMembresiaActiva(usuarioId: string): Promise<boolean> {
    const [fila] = await this.db
      .select({ uno: sql`1` })
      .from(membresia)
      .where(and(eq(membresia.usuarioId, usuarioId), eq(membresia.activa, true)))
      .limit(1);
    return Boolean(fila);
  }

  async eliminar(usuarioId: string, correoAnonimo: string, ahora: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(usuario)
        .set({ correo: correoAnonimo, nombre: NOMBRE_ELIMINADO, dni: null, celular: null, hashClave: null, correoConfirmado: false, eliminadoEn: ahora })
        .where(eq(usuario.id, usuarioId));
      await tx.delete(sesion).where(eq(sesion.usuarioId, usuarioId));
      await tx.delete(tokenAcceso).where(eq(tokenAcceso.usuarioId, usuarioId));
      await tx.delete(clienteEmpresa).where(eq(clienteEmpresa.usuarioId, usuarioId));
    });
  }
}
