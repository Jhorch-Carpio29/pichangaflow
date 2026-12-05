import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaClienteMostrador,
  esquemaComprobante,
  esquemaDni,
  esquemaEnvioComprobante,
  esquemaNuevoClienteMostrador,
  esquemaNuevoComprobante,
  esquemaReserva,
  esquemaReservaMostrador,
} from "@pichangaflow/shared";
import { exigirRol } from "../../../application/casos-de-uso/acceso/sesion";
import { emitirComprobante, enviarComprobante, verComprobante } from "../../../application/casos-de-uso/caja/comprobante";
import { buscarClienteMostrador, registrarClienteMostrador, reservarEnMostrador } from "../../../application/casos-de-uso/caja/mostrador";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { CAJA } from "./caja";
import { contextoDe } from "./reservas";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const cuerpo = <Esquema extends z.ZodType>(schema: Esquema) => ({ body: { content: { "application/json": { schema } } } });
const parametroNumero = z.object({ numero: z.coerce.number().int().positive() });

const rutaBuscarCliente = createRoute({
  method: "get",
  path: "/api/clientes-mostrador",
  summary: "Busca un cliente de mostrador por DNI",
  request: { query: z.object({ dni: esquemaDni }) },
  responses: { 200: json("El cliente o null", esquemaClienteMostrador.nullable()) },
});

const rutaNuevoCliente = createRoute({
  method: "post",
  path: "/api/clientes-mostrador",
  summary: "Registra un cliente sin cuenta en línea",
  request: cuerpo(esquemaNuevoClienteMostrador),
  responses: { 201: json("Cliente registrado", esquemaClienteMostrador) },
});

const rutaReservaMostrador = createRoute({
  method: "post",
  path: "/api/reservas/mostrador",
  summary: "Reserva y cobra en caja; repetir con el mismo id no cobra dos veces",
  request: cuerpo(esquemaReservaMostrador),
  responses: { 201: json("Reserva pagada", esquemaReserva) },
});

const rutaEmitir = createRoute({
  method: "post",
  path: "/api/comprobantes",
  summary: "Emite el comprobante interno de un cobro (o devuelve el que ya tiene)",
  request: cuerpo(esquemaNuevoComprobante),
  responses: { 201: json("Comprobante", esquemaComprobante) },
});

const rutaVer = createRoute({
  method: "get",
  path: "/api/comprobantes/{numero}",
  summary: "Un comprobante con los datos del complejo",
  request: { params: parametroNumero },
  responses: { 200: json("Comprobante", esquemaComprobante) },
});

const rutaEnviar = createRoute({
  method: "post",
  path: "/api/comprobantes/{numero}/enviar",
  summary: "Envía el comprobante por correo",
  request: { params: parametroNumero, ...cuerpo(esquemaEnvioComprobante) },
  responses: { 204: { description: "Enviado" } },
});

/** Reserva en mostrador, clientes sin cuenta y comprobantes internos (FR-006 a FR-010). Solo cajero y admin. */
export function registrarRutasMostrador<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  // `/api/reservas/mostrador` ya pide sesión con las rutas de reservas, que se registran antes.
  for (const ruta of ["/api/clientes-mostrador", "/api/comprobantes", "/api/comprobantes/*"]) app.use(ruta, exigirSesion<Env>());

  const contexto = (sesion: Parameters<typeof contextoDe>[0]) => {
    exigirRol(sesion, CAJA);
    return contextoDe(sesion);
  };

  app.openapi(rutaBuscarCliente, async (c) => c.json(await buscarClienteMostrador(c.req.valid("query").dni, contexto(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaNuevoCliente, async (c) => c.json(await registrarClienteMostrador(c.req.valid("json"), contexto(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaReservaMostrador, async (c) => c.json(await reservarEnMostrador(c.req.valid("json"), contexto(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaEmitir, async (c) => c.json(await emitirComprobante(c.req.valid("json"), contexto(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaVer, async (c) => c.json(await verComprobante(c.req.valid("param").numero, contexto(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaEnviar, async (c) => {
    await enviarComprobante(c.req.valid("param").numero, c.req.valid("json").correo, contexto(c.get("sesion")), c.get("direccionDe"), c.get("deps"));
    return c.body(null, 204);
  });
}
