import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaClimaDelDia, esquemaContribuyente, esquemaErrorApi, esquemaNumeroDni, esquemaNumeroRuc, esquemaPersonaConsultada } from "@pichangaflow/shared";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { climaDelDia, consultarDni, consultarRuc } from "../../../application/casos-de-uso/externos/consultas";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const errores = {
  404: json("Nadie lo conoce o no respondieron a tiempo: se escribe a mano", esquemaErrorApi),
  429: json("Límite de consultas del día", esquemaErrorApi),
};

const rutaDni = createRoute({
  method: "get",
  path: "/api/consultas/dni/{numero}",
  summary: "Nombre completo desde el DNI, con 3 APIs en cadena",
  request: { params: z.object({ numero: esquemaNumeroDni }), query: z.object({ completo: z.enum(["si"]).optional() }) },
  responses: { 200: json("Persona", esquemaPersonaConsultada), ...errores },
});

const rutaRuc = createRoute({
  method: "get",
  path: "/api/consultas/ruc/{numero}",
  summary: "Razón social, dirección, estado y condición desde el RUC",
  request: { params: z.object({ numero: esquemaNumeroRuc }) },
  responses: { 200: json("Contribuyente", esquemaContribuyente), ...errores },
});

const rutaClima = createRoute({
  method: "get",
  path: "/api/publico/clima",
  summary: "Pronóstico por hora del día en la ubicación del complejo, sin cuenta",
  request: { query: z.object({ fecha: z.iso.date("Indica la fecha como AAAA-MM-DD.") }) },
  responses: { 200: json("Clima", esquemaClimaDelDia) },
});

/** Consultas a servicios externos (RF-EXT-01, 02 y 04). */
export function registrarRutasExternos<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.use("/api/consultas/dni/*", exigirSesion<Env>());
  app.use("/api/consultas/ruc/*", exigirSesion<Env>(["admin_global", "admin_empresa", "cajero"]));

  app.openapi(rutaDni, async (c) => {
    const { usuario, rol } = c.get("sesion");
    c.header("cache-control", "private, no-store");
    return c.json(await consultarDni(c.req.valid("param").numero, { usuarioId: usuario.id, rol }, c.get("deps"), c.req.valid("query").completo === "si"), 200);
  });

  app.openapi(rutaRuc, async (c) => {
    const { usuario, rol } = c.get("sesion");
    c.header("cache-control", "private, no-store");
    return c.json(await consultarRuc(c.req.valid("param").numero, { usuarioId: usuario.id, rol }, c.get("deps")), 200);
  });

  // Un cuarto de hora en el navegador: el pronóstico cambia poco y la caché del back dura 1 hora.
  app.openapi(rutaClima, async (c) => {
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    c.header("cache-control", "public, max-age=900");
    return c.json(await climaDelDia(c.req.valid("query").fecha, empresa, c.get("deps")), 200);
  });
}
