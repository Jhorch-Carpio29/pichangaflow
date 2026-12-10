import type { FichaPersonal, Persona, RolPersonal, TipoEnlace } from "@pichangaflow/shared";
import type { Membresia, Usuario } from "../../domain/acceso/reglas";

export type NuevoUsuario = {
  correo: string;
  nombre: string;
  hashClave: string | null;
  dni?: string;
  correoConfirmado: boolean;
  aceptoDatosEn?: Date;
};

export interface RepositorioUsuarios {
  buscarPorCorreo(correo: string): Promise<Usuario | null>;
  buscarPorId(id: string): Promise<Usuario | null>;
  crear(usuario: NuevoUsuario): Promise<Usuario>;
  cambiarClave(id: string, hashClave: string): Promise<void>;
  confirmarCorreo(id: string): Promise<void>;
  /** Cambia el correo y lo deja confirmado (se confirmó con el enlace). */
  cambiarCorreo(id: string, correo: string): Promise<void>;
}

export type SesionGuardada = { usuario: Usuario; ambito: string };

export interface RepositorioSesiones {
  crear(sesion: { hashToken: string; usuarioId: string; venceEn: Date; ambito: string }): Promise<void>;
  buscarVigente(hashToken: string, ahora: Date): Promise<SesionGuardada | null>;
  eliminar(hashToken: string): Promise<void>;
  /** Cierra todas las sesiones del usuario, o solo las de una dirección; `excepto` deja viva la sesión actual. */
  eliminarDeUsuario(usuarioId: string, ambito?: string, excepto?: string): Promise<void>;
}

export interface RepositorioMembresias {
  buscar(usuarioId: string, empresaId: string): Promise<Membresia | null>;
  listarPersonal(empresaId: string): Promise<Persona[]>;
  /** Crea la membresía o la reemplaza con el rol indicado y activa. */
  guardar(datos: { usuarioId: string; empresaId: string; rol: RolPersonal; ficha?: FichaPersonal }): Promise<void>;
  cambiarActiva(usuarioId: string, empresaId: string, activa: boolean): Promise<void>;
}

export type EnlaceGuardado = {
  usuarioId: string;
  tipo: TipoEnlace;
  empresaId: string | null;
  venceEn: Date;
  usadoEn: Date | null;
  dato: string | null;
};

export interface RepositorioEnlaces {
  /** Guarda el enlace nuevo e invalida los pendientes del mismo usuario y tipo. */
  crear(enlace: { hashToken: string; usuarioId: string; tipo: TipoEnlace; empresaId: string | null; venceEn: Date; dato?: string | null }): Promise<void>;
  buscar(hashToken: string): Promise<EnlaceGuardado | null>;
  /** Marca el enlace como usado solo si nadie lo usó antes. */
  marcarUsado(hashToken: string, ahora: Date): Promise<boolean>;
}

export interface RegistroIntentos {
  /** Devuelve el mayor conteo entre el correo y la IP desde la fecha indicada. */
  contar(datos: { correo: string; ip: string; desde: Date }): Promise<number>;
  registrar(datos: { correo: string; ip: string }): Promise<void>;
  limpiar(correo: string): Promise<void>;
}

export interface HashContrasenas {
  generar(clave: string): Promise<string>;
  verificar(clave: string, hash: string): Promise<boolean>;
}

export interface GeneradorTokens {
  nuevo(): string;
  huella(token: string): Promise<string>;
}

export type Correo = {
  para: string;
  asunto: string;
  texto: string;
  enlace?: string;
  /** Lo que dice el botón del enlace, por ejemplo "Crear mi contraseña". */
  textoBoton?: string;
  /** Si llega, el correo lleva el nombre, el color y el logo del complejo. */
  marca?: MarcaCorreo;
};

export type MarcaCorreo = {
  nombre: string;
  color: string | null;
  logoUrl: string | null;
};

export interface EnviadorCorreos {
  enviar(correo: Correo): Promise<void>;
}

/** Verificación anti-bots de los formularios públicos (Turnstile). */
export interface VerificadorHumano {
  esHumano(token: string | undefined, ip: string): Promise<boolean>;
}
