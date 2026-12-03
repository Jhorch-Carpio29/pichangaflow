export type CodigoError =
  | "acceso_bloqueado"
  | "accion_no_permitida"
  | "correo_no_enviado"
  | "credenciales_invalidas"
  | "datos_invalidos"
  | "empresa_no_encontrada"
  | "empresa_suspendida"
  | "enlace_invalido"
  | "no_autenticado"
  | "personal_duplicado"
  | "persona_no_encontrada"
  | "plan_no_encontrado"
  | "ruc_duplicado"
  | "sin_permiso"
  | "subdominio_duplicado"
  | "transicion_invalida"
  | "verificacion_fallida";

/** Error previsto por las reglas del negocio. Su mensaje se puede mostrar al usuario. */
export class ErrorDeNegocio extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorDeNegocio";
  }
}
