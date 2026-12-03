import { esquemaErrorApi, esquemaEstadoSistema, type EstadoSistema } from "@pichangaflow/shared";
import type { z } from "zod";

const MENSAJE_SIN_CONEXION = "No pudimos conectarnos. Revisa tu conexión y vuelve a intentarlo.";

/** Error del back, con un mensaje que se puede mostrar al usuario. */
export class ErrorApi extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
    readonly estado: number,
  ) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

type OpcionesPedido<Esquema extends z.ZodType> = {
  metodo?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  cuerpo?: unknown;
  /** Un archivo (por ejemplo, una imagen) que se envía tal cual, sin convertir a JSON. */
  archivo?: Blob;
  esquema?: Esquema;
  cabeceras?: Record<string, string>;
};

/** Hace una petición al back y valida la respuesta. */
export async function pedirApi<Esquema extends z.ZodType>(
  ruta: string,
  { metodo = "GET", cuerpo, archivo, esquema, cabeceras = {} }: OpcionesPedido<Esquema> = {},
): Promise<z.infer<Esquema>> {
  let respuesta: Response;

  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      cache: "no-store",
      headers: archivo ? { "content-type": archivo.type, ...cabeceras } : cuerpo === undefined ? cabeceras : { "content-type": "application/json", ...cabeceras },
      body: archivo ?? (cuerpo === undefined ? undefined : JSON.stringify(cuerpo)),
    });
  } catch {
    throw new ErrorApi("sin_conexion", MENSAJE_SIN_CONEXION, 0);
  }

  const datos: unknown = respuesta.status === 204 ? undefined : await respuesta.json().catch(() => undefined);

  if (!respuesta.ok) {
    const error = esquemaErrorApi.safeParse(datos);
    throw error.success
      ? new ErrorApi(error.data.codigo, error.data.mensaje, respuesta.status)
      : new ErrorApi("error_desconocido", MENSAJE_SIN_CONEXION, respuesta.status);
  }

  return esquema ? esquema.parse(datos) : (datos as z.infer<Esquema>);
}

/** Pide el chequeo de salud al back. Devuelve `null` si el back no responde. */
export async function pedirEstadoSistema(): Promise<EstadoSistema | null> {
  try {
    const respuesta = await fetch("/api/salud", { cache: "no-store" });
    const resultado = esquemaEstadoSistema.safeParse(await respuesta.json());

    return resultado.success ? resultado.data : null;
  } catch {
    return null;
  }
}
