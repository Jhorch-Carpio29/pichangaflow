import { extraerSubdominio, SUBDOMINIO_ADMIN, type Rol } from "@pichangaflow/shared";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { exigirRol, obtenerSesion } from "../../../application/casos-de-uso/acceso/sesion";
import { exigirHumano } from "../../../application/casos-de-uso/acceso/verificar-humano";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp, OpcionesApp } from "../contexto";

export const COOKIE_SESION = "pf_sesion";

/** Cabecera con el token del widget de Turnstile. */
const CABECERA_TURNSTILE = "cf-turnstile-response";

/** Arma la dirección de cualquier subdominio a partir del host de la petición. */
function crearDireccionDe(host: string, seguro: boolean) {
  const dominioBase = extraerSubdominio(host) ? host.slice(host.indexOf(".") + 1) : host;
  return (subdominio: string) => `${seguro ? "https" : "http"}://${subdominio}.${dominioBase}`;
}

/** Abre las dependencias, reconoce el subdominio y las cierra al terminar. */
export function prepararPeticion<Env extends object>({ abrirDependencias, confiaHostReenviado }: OpcionesApp<Env>) {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    const confiaHost = confiaHostReenviado(c.env);
    const host = (confiaHost && c.req.header("x-forwarded-host")) || c.req.header("host") || new URL(c.req.url).host;
    const deps = abrirDependencias(c.env);

    c.set("deps", deps);
    c.set("subdominio", extraerSubdominio(host));
    c.set("ip", c.req.header("cf-connecting-ip") ?? "local");
    c.set("cookieSegura", !confiaHost);
    c.set("direccionDe", crearDireccionDe(host, !confiaHost));

    try {
      await next();
    } finally {
      await deps.cerrar().catch((error: unknown) => console.error("No se pudo cerrar la conexión", error));
    }
  });
}

/** Solo deja pasar peticiones hechas desde la dirección del Admin Global. */
export function soloDireccionAdmin<Env extends object>() {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    if (c.get("subdominio") !== SUBDOMINIO_ADMIN) {
      throw new ErrorDeNegocio("no_autenticado", "Esta acción solo está disponible en el panel global.");
    }

    await next();
  });
}

/** Exige una sesión válida en esta dirección y, si se indican, uno de los roles permitidos. */
export function exigirSesion<Env extends object>(roles?: readonly Rol[]) {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    const sesion = await obtenerSesion(getCookie(c, COOKIE_SESION), c.get("subdominio"), c.get("deps"));

    if (roles) exigirRol(sesion, roles);

    c.set("sesion", sesion);
    await next();
  });
}

/** Los roles del personal de un complejo. */
export const PERSONAL: readonly Rol[] = ["admin_empresa", "cajero", "garitero"];

/** Todo el personal puede consultar; solo el Admin de empresa cambia la configuración (FR-017). */
export function soloAdminParaCambiar<Env extends object>() {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    if (c.req.method !== "GET") exigirRol(c.get("sesion"), ["admin_empresa"]);
    await next();
  });
}

/** Exige pasar la verificación anti-bots antes de un formulario público. */
export function exigirVerificacionHumana<Env extends object>() {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    await exigirHumano(c.req.header(CABECERA_TURNSTILE), c.get("ip"), c.get("deps"));
    await next();
  });
}
