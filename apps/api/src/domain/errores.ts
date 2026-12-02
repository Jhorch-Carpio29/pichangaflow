export type CodigoError =
  | "acceso_bloqueado"
  | "credenciales_invalidas"
  | "datos_invalidos"
  | "empresa_no_encontrada"
  | "empresa_suspendida"
  | "no_autenticado"
  | "plan_no_encontrado"
  | "ruc_duplicado"
  | "subdominio_duplicado"
  | "transicion_invalida";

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
