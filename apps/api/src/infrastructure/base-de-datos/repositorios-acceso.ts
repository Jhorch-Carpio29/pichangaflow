import type { FichaPersonal, Persona } from "@pichangaflow/shared";
import { and, asc, count, eq, gt, isNull, ne, or } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type {
  EnlaceGuardado,
  NuevoUsuario,
  RegistroIntentos,
  RepositorioEnlaces,
  RepositorioMembresias,
  RepositorioSesiones,
  RepositorioUsuarios,
  SesionGuardada,
} from "../../application/puertos/acceso";
import type { Membresia, Usuario } from "../../domain/acceso/reglas";
import { intentoIngreso, membresia, sesion, tokenAcceso, usuario } from "./esquema-control";

type BaseDatos = PostgresJsDatabase;

const CAMPOS_USUARIO = {
  id: usuario.id,
  correo: usuario.correo,
  nombre: usuario.nombre,
  hashClave: usuario.hashClave,
  esAdminGlobal: usuario.esAdminGlobal,
  correoConfirmado: usuario.correoConfirmado,
  dni: usuario.dni,
  celular: usuario.celular,
};

export class UsuariosPostgres implements RepositorioUsuarios {
  constructor(private readonly db: BaseDatos) {}

  private async uno(filtro: ReturnType<typeof eq>): Promise<Usuario | null> {
    const [fila] = await this.db.select(CAMPOS_USUARIO).from(usuario).where(filtro).limit(1);
    return fila ?? null;
  }

  buscarPorCorreo(correo: string) {
    return this.uno(eq(usuario.correo, correo));
  }

  buscarPorId(id: string) {
    return this.uno(eq(usuario.id, id));
  }

  async crear(datos: NuevoUsuario): Promise<Usuario> {
    const [creado] = await this.db.insert(usuario).values(datos).returning(CAMPOS_USUARIO);
    if (!creado) throw new Error("No se pudo crear el usuario");
    return creado;
  }

  async cambiarClave(id: string, hashClave: string): Promise<void> {
    await this.db.update(usuario).set({ hashClave }).where(eq(usuario.id, id));
  }

  async confirmarCorreo(id: string): Promise<void> {
    await this.db.update(usuario).set({ correoConfirmado: true }).where(eq(usuario.id, id));
  }

  async cambiarCorreo(id: string, correo: string): Promise<void> {
    await this.db.update(usuario).set({ correo, correoConfirmado: true }).where(eq(usuario.id, id));
  }
}

export class SesionesPostgres implements RepositorioSesiones {
  constructor(private readonly db: BaseDatos) {}

  async crear(datos: { hashToken: string; usuarioId: string; venceEn: Date; ambito: string }): Promise<void> {
    await this.db.insert(sesion).values(datos);
  }

  async buscarVigente(hashToken: string, ahora: Date): Promise<SesionGuardada | null> {
    const [fila] = await this.db
      .select({ usuario: CAMPOS_USUARIO, ambito: sesion.ambito })
      .from(sesion)
      .innerJoin(usuario, eq(sesion.usuarioId, usuario.id))
      .where(and(eq(sesion.hashToken, hashToken), gt(sesion.venceEn, ahora)))
      .limit(1);

    return fila ?? null;
  }

  async eliminar(hashToken: string): Promise<void> {
    await this.db.delete(sesion).where(eq(sesion.hashToken, hashToken));
  }

  async eliminarDeUsuario(usuarioId: string, ambito?: string, excepto?: string): Promise<void> {
    await this.db
      .delete(sesion)
      .where(and(eq(sesion.usuarioId, usuarioId), ambito ? eq(sesion.ambito, ambito) : undefined, excepto ? ne(sesion.hashToken, excepto) : undefined));
  }
}

export class MembresiasPostgres implements RepositorioMembresias {
  constructor(private readonly db: BaseDatos) {}

  async buscar(usuarioId: string, empresaId: string): Promise<Membresia | null> {
    const [fila] = await this.db
      .select({ rol: membresia.rol, activa: membresia.activa })
      .from(membresia)
      .where(and(eq(membresia.usuarioId, usuarioId), eq(membresia.empresaId, empresaId)))
      .limit(1);

    return fila ?? null;
  }

  async listarPersonal(empresaId: string): Promise<Persona[]> {
    const filas = await this.db
      .select({ ...CAMPOS_USUARIO, rol: membresia.rol, activa: membresia.activa, ficha: membresia.ficha })
      .from(membresia)
      .innerJoin(usuario, eq(membresia.usuarioId, usuario.id))
      .where(eq(membresia.empresaId, empresaId))
      .orderBy(asc(membresia.rol), asc(usuario.nombre));

    return filas.map(({ id, nombre, correo, dni, rol, activa, hashClave, ficha }) => ({ id, nombre, correo, dni, rol, activa, cuentaActivada: hashClave !== null, ficha: ficha ?? null }));
  }

  async guardar(datos: { usuarioId: string; empresaId: string; rol: Membresia["rol"]; ficha?: FichaPersonal }): Promise<void> {
    await this.db
      .insert(membresia)
      .values({ ...datos, activa: true })
      .onConflictDoUpdate({ target: [membresia.usuarioId, membresia.empresaId], set: { rol: datos.rol, activa: true, ...(datos.ficha ? { ficha: datos.ficha } : {}) } });
  }

  async cambiarActiva(usuarioId: string, empresaId: string, activa: boolean): Promise<void> {
    await this.db
      .update(membresia)
      .set({ activa })
      .where(and(eq(membresia.usuarioId, usuarioId), eq(membresia.empresaId, empresaId)));
  }
}

export class EnlacesPostgres implements RepositorioEnlaces {
  constructor(private readonly db: BaseDatos) {}

  async crear(datos: { hashToken: string; usuarioId: string; tipo: EnlaceGuardado["tipo"]; empresaId: string | null; venceEn: Date; dato?: string | null }): Promise<void> {
    await this.db.transaction(async (transaccion) => {
      await transaccion
        .delete(tokenAcceso)
        .where(and(eq(tokenAcceso.usuarioId, datos.usuarioId), eq(tokenAcceso.tipo, datos.tipo), isNull(tokenAcceso.usadoEn)));
      await transaccion.insert(tokenAcceso).values(datos);
    });
  }

  async buscar(hashToken: string): Promise<EnlaceGuardado | null> {
    const [fila] = await this.db
      .select({
        usuarioId: tokenAcceso.usuarioId,
        tipo: tokenAcceso.tipo,
        empresaId: tokenAcceso.empresaId,
        venceEn: tokenAcceso.venceEn,
        usadoEn: tokenAcceso.usadoEn,
        dato: tokenAcceso.dato,
      })
      .from(tokenAcceso)
      .where(eq(tokenAcceso.hashToken, hashToken))
      .limit(1);

    return fila ?? null;
  }

  async marcarUsado(hashToken: string, ahora: Date): Promise<boolean> {
    const filas = await this.db
      .update(tokenAcceso)
      .set({ usadoEn: ahora })
      .where(and(eq(tokenAcceso.hashToken, hashToken), isNull(tokenAcceso.usadoEn)))
      .returning({ hashToken: tokenAcceso.hashToken });

    return filas.length === 1;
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
