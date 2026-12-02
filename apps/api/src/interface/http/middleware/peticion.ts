import { extraerSubdominio, SUBDOMINIO_ADMIN } from "@pichangaflow/shared";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { exigirAdminGlobal } from "../../../application/casos-de-uso/acceso/sesion";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp, OpcionesApp } from "../contexto";

export const COOKIE_SESION = "pf_sesion";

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

export function exigirSesionAdmin<Env extends object>() {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    c.set("usuario", await exigirAdminGlobal(getCookie(c, COOKIE_SESION), c.get("deps")));
    await next();
  });
}
