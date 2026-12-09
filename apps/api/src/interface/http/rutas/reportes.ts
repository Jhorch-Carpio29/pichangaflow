import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaFiltrosAuditoria,
  esquemaFiltrosClientes,
  esquemaFiltrosReporte,
  esquemaPaginaAuditoria,
  esquemaPaginaClientes,
  esquemaRankings,
  esquemaReporteIngresos,
  esquemaReporteOcupacion,
  esquemaResumenDia,
} from "@pichangaflow/shared";
import type { z } from "zod";
import { listarAuditoria } from "../../../application/casos-de-uso/reportes/auditoria";
import { listarClientes, verHoy, verIngresos, verOcupacion, verRankings } from "../../../application/casos-de-uso/reportes/reportes";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { contextoDe } from "./reservas";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });

const rutaHoy = createRoute({ method: "get", path: "/api/reportes/hoy", summary: "Dashboard del día", responses: { 200: json("Resumen del día", esquemaResumenDia) } });
const rutaIngresos = createRoute({
  method: "get",
  path: "/api/reportes/ingresos",
  summary: "Ingresos por día, semana o mes",
  request: { query: esquemaFiltrosReporte },
  responses: { 200: json("Ingresos", esquemaReporteIngresos) },
});
const rutaOcupacion = createRoute({
  method: "get",
  path: "/api/reportes/ocupacion",
  summary: "Ocupación por día de la semana y hora",
  request: { query: esquemaFiltrosReporte },
  responses: { 200: json("Ocupación", esquemaReporteOcupacion) },
});
const rutaRankings = createRoute({
  method: "get",
  path: "/api/reportes/rankings",
  summary: "Canchas más reservadas y productos más vendidos",
  request: { query: esquemaFiltrosReporte },
  responses: { 200: json("Rankings", esquemaRankings) },
});
const rutaClientes = createRoute({
  method: "get",
  path: "/api/reportes/clientes",
  summary: "Clientes frecuentes",
  request: { query: esquemaFiltrosClientes },
  responses: { 200: json("Clientes", esquemaPaginaClientes) },
});
const rutaAuditoria = createRoute({
  method: "get",
  path: "/api/auditoria",
  summary: "Auditoría de la empresa",
  request: { query: esquemaFiltrosAuditoria },
  responses: { 200: json("Auditoría", esquemaPaginaAuditoria) },
});

/** Dashboard, reportes, clientes y auditoría: solo lectura y solo del admin (RF-REP). */
export function registrarRutasReportes<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/reportes/*", "/api/auditoria"]) {
    app.use(ruta, exigirSesion<Env>());
    // Son datos del negocio: ningún intermediario los guarda.
    app.use(ruta, async (c, siguiente) => {
      await siguiente();
      c.header("cache-control", "no-store");
    });
  }

  app.openapi(rutaHoy, async (c) => c.json(await verHoy(contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaIngresos, async (c) => c.json(await verIngresos(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaOcupacion, async (c) => c.json(await verOcupacion(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaRankings, async (c) => c.json(await verRankings(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaClientes, async (c) => c.json(await listarClientes(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaAuditoria, async (c) => c.json(await listarAuditoria(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
}
