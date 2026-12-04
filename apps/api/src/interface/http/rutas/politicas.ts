import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaDatosMedioPago, esquemaMedioPago, esquemaPoliticas, esquemaTipoMedioPago } from "@pichangaflow/shared";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import {
  cambiarQrMedioPago,
  guardarMedioPago,
  guardarPoliticas,
  listarMediosPago,
  obtenerPoliticas,
} from "../../../application/casos-de-uso/complejo/politicas";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

/** El middleware garantiza que el Admin de empresa siempre llega con su empresa. */
const empresaDe = (sesion: SesionActual) => sesion.empresa as Empresa;
const contextoDe = (sesion: SesionActual) => ({ empresa: empresaDe(sesion), usuario: sesion.usuario });

const parametroTipo = z.object({ tipo: esquemaTipoMedioPago });

// `/api/complejo/*` ya exige ser Admin de empresa.
const rutaPoliticas = createRoute({
  method: "get",
  path: "/api/complejo/politicas",
  summary: "Tiempos y plazos de reservas, cancelaciones y eventos",
  responses: { 200: { description: "Políticas", content: { "application/json": { schema: esquemaPoliticas } } } },
});

const rutaGuardarPoliticas = createRoute({
  method: "put",
  path: "/api/complejo/politicas",
  summary: "Guarda las políticas",
  request: { body: { content: { "application/json": { schema: esquemaPoliticas } } } },
  responses: { 204: { description: "Guardadas" } },
});

const rutaMedios = createRoute({
  method: "get",
  path: "/api/medios-pago",
  summary: "Yape, Plin y tarjeta, con su QR, número, titular y si están activos",
  responses: { 200: { description: "Medios de pago", content: { "application/json": { schema: z.array(esquemaMedioPago) } } } },
});

const rutaGuardarMedio = createRoute({
  method: "put",
  path: "/api/medios-pago/{tipo}",
  summary: "Guarda el número, el titular y si el medio está activo",
  request: { params: parametroTipo, body: { content: { "application/json": { schema: esquemaDatosMedioPago } } } },
  responses: { 204: { description: "Guardado" } },
});

export function registrarRutasPoliticas<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/medios-pago", "/api/medios-pago/*"]) app.use(ruta, exigirSesion<Env>(["admin_empresa"]));

  app.openapi(rutaPoliticas, async (c) => c.json(await obtenerPoliticas(empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaGuardarPoliticas, async (c) => {
    await guardarPoliticas(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaMedios, async (c) => c.json(await listarMediosPago(empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaGuardarMedio, async (c) => {
    await guardarMedioPago(c.req.valid("param").tipo, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  // El QR llega como bytes de imagen en el cuerpo.
  app.put("/api/medios-pago/:tipo/qr", async (c) => {
    const tipo = esquemaTipoMedioPago.safeParse(c.req.param("tipo"));
    if (!tipo.success) throw new ErrorDeNegocio("datos_invalidos", "Ese medio de pago no existe.");

    return c.json(await cambiarQrMedioPago(tipo.data, new Uint8Array(await c.req.arrayBuffer()), contextoDe(c.get("sesion")), c.get("deps")), 200);
  });
}
