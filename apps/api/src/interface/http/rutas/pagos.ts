import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaAgenda, esquemaPagosPorVerificar, esquemaRechazoPago, esquemaReserva } from "@pichangaflow/shared";
import { exigirRol } from "../../../application/casos-de-uso/acceso/sesion";
import { agendaDelDia } from "../../../application/casos-de-uso/reservas/agenda";
import { confirmarPago, pagosPorVerificar, rechazarPago } from "../../../application/casos-de-uso/reservas/verificar";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { contextoDe } from "./reservas";

const CAJA = ["admin_empresa", "cajero"] as const;
const PERSONAL = ["admin_empresa", "cajero", "garitero"] as const;

const parametroId = z.object({ id: z.uuid() });
const respuestaReserva = { 200: { description: "Reserva decidida", content: { "application/json": { schema: esquemaReserva } } } };

const rutaPorVerificar = createRoute({
  method: "get",
  path: "/api/pagos/por-verificar",
  summary: "Pagos que esperan al cajero, del más antiguo al más reciente",
  responses: { 200: { description: "Pagos por verificar", content: { "application/json": { schema: esquemaPagosPorVerificar } } } },
});

const rutaConfirmar = createRoute({
  method: "post",
  path: "/api/pagos/{id}/confirmar",
  summary: "Confirma el pago: la reserva queda pagada",
  request: { params: parametroId },
  responses: respuestaReserva,
});

const rutaRechazar = createRoute({
  method: "post",
  path: "/api/pagos/{id}/rechazar",
  summary: "Rechaza el pago con un motivo: la reserva se cancela y el turno se libera",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaRechazoPago } } } },
  responses: respuestaReserva,
});

const rutaAgenda = createRoute({
  method: "get",
  path: "/api/agenda",
  summary: "Reservas activas de un día con su cliente; `buscar` filtra por DNI o nombre",
  request: { query: z.object({ fecha: z.iso.date("Elige una fecha válida."), buscar: z.string().max(60).optional() }) },
  responses: { 200: { description: "Agenda del día", content: { "application/json": { schema: esquemaAgenda } } } },
});

/** Verificación de pagos (cajero y admin) y agenda del día (todo el personal). */
export function registrarRutasPagos<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/pagos/*", "/api/agenda"]) app.use(ruta, exigirSesion<Env>());

  app.openapi(rutaPorVerificar, async (c) => {
    exigirRol(c.get("sesion"), CAJA);
    return c.json(await pagosPorVerificar(contextoDe(c.get("sesion")), c.get("deps")), 200);
  });

  app.openapi(rutaConfirmar, async (c) => {
    exigirRol(c.get("sesion"), CAJA);
    return c.json(await confirmarPago(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200);
  });

  app.openapi(rutaRechazar, async (c) => {
    exigirRol(c.get("sesion"), CAJA);
    const { motivo } = c.req.valid("json");
    return c.json(await rechazarPago(c.req.valid("param").id, motivo, contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200);
  });

  app.openapi(rutaAgenda, async (c) => {
    exigirRol(c.get("sesion"), PERSONAL);
    const { fecha, buscar } = c.req.valid("query");
    return c.json(await agendaDelDia(fecha, contextoDe(c.get("sesion")), c.get("deps"), new Date(), buscar), 200);
  });
}
