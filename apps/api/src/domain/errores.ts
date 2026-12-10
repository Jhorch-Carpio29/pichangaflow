export type CodigoError =
  | "acceso_bloqueado"
  | "accion_no_permitida"
  | "cancha_duplicada"
  | "clave_incorrecta"
  | "caja_abierta"
  | "codigo_duplicado"
  | "archivo_muy_pesado"
  | "asistente_no_disponible"
  | "correo_en_uso"
  | "correo_no_enviado"
  | "credenciales_invalidas"
  | "datos_invalidos"
  | "documento_no_encontrado"
  | "empresa_no_encontrada"
  | "empresa_suspendida"
  | "enlace_invalido"
  | "es_personal"
  | "limite_alcanzado"
  | "limite_chatbot"
  | "limite_consultas"
  | "no_autenticado"
  | "personal_duplicado"
  | "persona_no_encontrada"
  | "plan_no_encontrado"
  | "recurso_no_encontrado"
  | "ruc_duplicado"
  | "plan_duplicado"
  | "sin_permiso"
  | "sin_stock"
  | "sin_turno_caja"
  | "subdominio_duplicado"
  | "tiene_pendientes"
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
