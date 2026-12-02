import { and, count, eq, gt, or } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { RegistroIntentos, RepositorioSesiones, RepositorioUsuarios } from "../../application/puertos/acceso";
import type { Usuario } from "../../domain/acceso/reglas";
import { intentoIngreso, sesion, usuario } from "./esquema-control";

type BaseDatos = PostgresJsDatabase;

export class UsuariosPostgres implements RepositorioUsuarios {
  constructor(private readonly db: BaseDatos) {}

  async buscarPorCorreo(correo: string): Promise<Usuario | null> {
    const [fila] = await this.db.select().from(usuario).where(eq(usuario.correo, correo)).limit(1);
    return fila ?? null;
  }
}

export class SesionesPostgres implements RepositorioSesiones {
  constructor(private readonly db: BaseDatos) {}

  async crear(datos: { hashToken: string; usuarioId: string; venceEn: Date }): Promise<void> {
    await this.db.insert(sesion).values(datos);
  }

  async buscarUsuarioVigente(hashToken: string, ahora: Date): Promise<Usuario | null> {
    const [fila] = await this.db
      .select({ usuario })
      .from(sesion)
      .innerJoin(usuario, eq(sesion.usuarioId, usuario.id))
      .where(and(eq(sesion.hashToken, hashToken), gt(sesion.venceEn, ahora)))
      .limit(1);

    return fila?.usuario ?? null;
  }

  async eliminar(hashToken: string): Promise<void> {
    await this.db.delete(sesion).where(eq(sesion.hashToken, hashToken));
  }
}

export class IntentosPostgres implements RegistroIntentos {
  constructor(private readonly db: BaseDatos) {}

  async contar({ correo, ip, desde }: { correo: string; ip: string; desde: Date }): Promise<number> {
    const [fila] = await this.db
      .select({ total: count() })
      .from(intentoIngreso)
      .where(and(gt(intentoIngreso.creadoEn, desde), or(eq(intentoIngreso.correo, correo), eq(intentoIngreso.ip, ip))));

    return fila?.total ?? 0;
  }

  async registrar(datos: { correo: string; ip: string }): Promise<void> {
    await this.db.insert(intentoIngreso).values(datos);
  }

  async limpiar(correo: string): Promise<void> {
    await this.db.delete(intentoIngreso).where(eq(intentoIngreso.correo, correo));
  }
}
