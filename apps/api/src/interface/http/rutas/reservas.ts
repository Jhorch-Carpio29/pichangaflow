import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaCancelacion, esquemaDatosCaptura, esquemaMisReservas, esquemaNuevaReserva, esquemaReprogramacion, esquemaReserva } from "@pichangaflow/shared";
import type { Context } from "hono";
import { exigirRol, type SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import type { ContextoReserva } from "../../../application/casos-de-uso/reservas/comun";
import { marcarInasistencia } from "../../../application/casos-de-uso/caja/devoluciones";
import { cancelarReserva, misReservas, reprogramarReserva } from "../../../application/casos-de-uso/reservas/mis-reservas";
import { obtenerReserva, subirCaptura, verCaptura } from "../../../application/casos-de-uso/reservas/pagar";
import { separarTurnos } from "../../../application/casos-de-uso/reservas/separar";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

/** Una reserva siempre se pide en la dirección de un complejo, así que la sesión trae su empresa. */
export function contextoDe(sesion: SesionActual): ContextoReserva {
  if (!sesion.empresa) throw new ErrorDeNegocio("sin_permiso", "Las reservas se hacen en la página de un complejo.");
  return { empresa: sesion.empresa as Empresa, usuario: sesion.usuario, rol: sesion.rol };
}

const parametroId = z.object({ id: z.uuid() });

function idDe<Env extends object>(c: Context<EntornoApp<Env>>): string {
  const parametro = parametroId.safeParse({ id: c.req.param("id") });
  if (!parametro.success) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa reserva.");
  return parametro.data.id;
}

const rutaSeparar = createRoute({
  method: "post",
  path: "/api/reservas",
  summary: "Separa uno o varios turnos seguidos de una cancha",
  request: { body: { content: { "application/json": { schema: esquemaNuevaReserva } } } },
  responses: { 201: { description: "Reserva separada", content: { "application/json": { schema: esquemaReserva } } } },
});

const rutaReserva = createRoute({
  method: "get",
  path: "/api/reservas/{id}",
  summary: "Una reserva: su dueño, el cajero y el admin",
  request: { params: parametroId },
  responses: { 200: { description: "Reserva", content: { "application/json": { schema: esquemaReserva } } } },
});

const rutaMias = createRoute({
  method: "get",
  path: "/api/reservas/mias",
  summary: "Las reservas del cliente en este complejo: próximas primero",
  responses: { 200: { description: "Mis reservas", content: { "application/json": { schema: esquemaMisReservas } } } },
});

const rutaCancelar = createRoute({
  method: "post",
  path: "/api/reservas/{id}/cancelar",
  summary: "El cliente, el cajero o el admin cancela la reserva; si corresponde, queda una devolución pendiente",
  request: { params: parametroId },
  responses: { 200: { description: "Reserva cancelada", content: { "application/json": { schema: esquemaCancelacion } } } },
});

const rutaReprogramar = createRoute({
  method: "post",
  path: "/api/reservas/{id}/reprogramar",
  summary: "Mueve una reserva pagada a otros turnos libres, una sola vez; el personal cobra la diferencia en su turno",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaReprogramacion } } } },
  responses: { 200: { description: "Reserva reprogramada", content: { "application/json": { schema: esquemaReserva } } } },
});

const rutaInasistencia = createRoute({
  method: "post",
  path: "/api/reservas/{id}/inasistencia",
  summary: "El cajero o el admin marca que el cliente no llegó (15 minutos después del inicio)",
  request: { params: parametroId },
  responses: { 200: { description: "Reserva marcada como no se presentó", content: { "application/json": { schema: esquemaReserva } } } },
});

/** Quienes cambian una reserva: su cliente, o el cajero y el admin del complejo (FR-011). */
const CAMBIAN_RESERVAS = ["cliente", "admin_empresa", "cajero"] as const;

export function registrarRutasReservas<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/reservas", "/api/reservas/*"]) app.use(ruta, exigirSesion<Env>());

  app.openapi(rutaSeparar, async (c) => {
    const sesion = c.get("sesion");
    exigirRol(sesion, ["cliente"]);
    return c.json(await separarTurnos(c.req.valid("json"), contextoDe(sesion), c.get("deps")), 201);
  });

  // Antes que `/api/reservas/{id}`: "mias" no es un id.
  app.openapi(rutaMias, async (c) => {
    exigirRol(c.get("sesion"), ["cliente"]);
    return c.json(await misReservas(contextoDe(c.get("sesion")), c.get("deps")), 200);
  });

  app.openapi(rutaCancelar, async (c) => {
    exigirRol(c.get("sesion"), CAMBIAN_RESERVAS);
    return c.json(await cancelarReserva(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200);
  });

  app.openapi(rutaReprogramar, async (c) => {
    exigirRol(c.get("sesion"), CAMBIAN_RESERVAS);
    return c.json(await reprogramarReserva(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200);
  });

  app.openapi(rutaInasistencia, async (c) => {
    exigirRol(c.get("sesion"), ["admin_empresa", "cajero"]);
    return c.json(await marcarInasistencia(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps")), 200);
  });

  app.openapi(rutaReserva, async (c) => c.json(await obtenerReserva(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps")), 200));

  // La captura llega como bytes de imagen; el medio y el número de operación, en la dirección.
  app.put("/api/reservas/:id/captura", async (c) => {
    const datos = esquemaDatosCaptura.safeParse({ medio: c.req.query("medio"), operacion: c.req.query("operacion") ?? null });
    if (!datos.success) throw new ErrorDeNegocio("datos_invalidos", datos.error.issues[0]?.message ?? "Revisa los datos del pago.");

    const reserva = await subirCaptura(idDe(c), new Uint8Array(await c.req.arrayBuffer()), datos.data, contextoDe(c.get("sesion")), c.get("deps"));
    return c.json(reserva, 200);
  });

  app.get("/api/reservas/:id/captura", async (c) => {
    const archivo = await verCaptura(idDe(c), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(archivo.cuerpo as ReadableStream, 200, {
      "content-type": archivo.tipo,
      // Dato sensible: nunca en cachés compartidas ni en el disco del navegador.
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
  });
}
