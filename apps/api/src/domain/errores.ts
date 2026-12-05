export type CodigoError =
  | "acceso_bloqueado"
  | "accion_no_permitida"
  | "cancha_duplicada"
  | "caja_abierta"
  | "codigo_duplicado"
  | "archivo_muy_pesado"
  | "correo_no_enviado"
  | "credenciales_invalidas"
  | "datos_invalidos"
  | "empresa_no_encontrada"
  | "empresa_suspendida"
  | "enlace_invalido"
  | "limite_alcanzado"
  | "no_autenticado"
  | "personal_duplicado"
  | "persona_no_encontrada"
  | "plan_no_encontrado"
  | "recurso_no_encontrado"
  | "ruc_duplicado"
  | "sin_permiso"
  | "sin_stock"
  | "sin_turno_caja"
  | "subdominio_duplicado"
  | "tipo_no_permitido"
  | "transicion_invalida"
  | "turno_ocupado"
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
