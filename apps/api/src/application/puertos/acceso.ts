import type { Usuario } from "../../domain/acceso/reglas";

export interface RepositorioUsuarios {
  buscarPorCorreo(correo: string): Promise<Usuario | null>;
}

export interface RepositorioSesiones {
  crear(sesion: { hashToken: string; usuarioId: string; venceEn: Date }): Promise<void>;
  buscarUsuarioVigente(hashToken: string, ahora: Date): Promise<Usuario | null>;
  eliminar(hashToken: string): Promise<void>;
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
