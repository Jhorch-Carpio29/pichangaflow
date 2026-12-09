import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaCochera, esquemaConfiguracionCochera, esquemaCuentaCochera, esquemaEstadia, esquemaNuevoIngreso, esquemaSalidaCochera, esquemaSalidaRegistrada } from "@pichangaflow/shared";
import { configurarCochera, cuentaDeSalida, registrarIngreso, registrarSalida, verCochera } from "../../../application/casos-de-uso/cochera/cochera";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { contextoDe } from "./reservas";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const cuerpo = <Esquema extends z.ZodType>(schema: Esquema) => ({ body: { content: { "application/json": { schema } } } });
const parametroId = z.object({ id: z.uuid() });

const rutaVer = createRoute({ method: "get", path: "/api/cochera", summary: "Configuración, libres y vehículos adentro", responses: { 200: json("Cochera", esquemaCochera) } });

const rutaConfigurar = createRoute({
  method: "put",
  path: "/api/cochera",
  summary: "El admin configura espacios, tarifa por hora y horas gratis con reserva",
  request: cuerpo(esquemaConfiguracionCochera),
  responses: { 200: json("Cochera", esquemaCochera) },
});

const rutaIngreso = createRoute({
  method: "post",
  path: "/api/cochera/ingresos",
  summary: "Registra el ingreso de un vehículo; repetir el mismo id no ocupa otro espacio",
  request: cuerpo(esquemaNuevoIngreso),
  responses: { 201: json("Estadía", esquemaEstadia) },
});

const rutaCuenta = createRoute({
  method: "get",
  path: "/api/cochera/estadias/{id}/salida",
  summary: "Tiempo y monto si sale ahora",
  request: { params: parametroId },
  responses: { 200: json("Cuenta", esquemaCuentaCochera) },
});

const rutaSalida = createRoute({
  method: "post",
  path: "/api/cochera/estadias/{id}/salida",
  summary: "Registra la salida y cobra en el turno de caja de quien la registra",
  request: { params: parametroId, ...cuerpo(esquemaSalidaCochera) },
  responses: { 200: json("Salida", esquemaSalidaRegistrada) },
});

/** Cochera (RF-CFG-11, RF-GAR-05, RF-GAR-06). */
export function registrarRutasCochera<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/cochera", "/api/cochera/*"]) app.use(ruta, exigirSesion<Env>());

  app.openapi(rutaVer, async (c) => {
    c.header("cache-control", "no-store");
    return c.json(await verCochera(contextoDe(c.get("sesion")), c.get("deps")), 200);
  });
  app.openapi(rutaConfigurar, async (c) => c.json(await configurarCochera(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaIngreso, async (c) => c.json(await registrarIngreso(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));
  app.openapi(rutaCuenta, async (c) => {
    c.header("cache-control", "no-store");
    return c.json(await cuentaDeSalida(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps")), 200);
  });
  app.openapi(rutaSalida, async (c) => c.json(await registrarSalida(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));
}
