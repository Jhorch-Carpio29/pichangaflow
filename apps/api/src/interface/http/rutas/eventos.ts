import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaAjusteTotal,
  esquemaCancelacionEvento,
  esquemaChoque,
  esquemaConsultaChoques,
  esquemaCobroEvento,
  esquemaDetalleEvento,
  esquemaEstadoEvento,
  esquemaEvento,
  esquemaEventoCancelado,
  esquemaEventos,
  esquemaNuevoEvento,
  esquemaPagoEventoNuevo,
  esquemaRechazoEvento,
  esquemaSolicitudEvento,
  esquemaTarifaDia,
  esquemaTarifasEventos,
} from "@pichangaflow/shared";
import { exigirRol } from "../../../application/casos-de-uso/acceso/sesion";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { aprobarEvento, rechazarEvento } from "../../../application/casos-de-uso/eventos/aprobacion";
import { cancelarEvento, cobrarEvento, misEventos } from "../../../application/casos-de-uso/eventos/pagos";
import {
  ajustarTotal,
  detalleEvento,
  fijarTarifaCancha,
  fijarTarifaComplejo,
  listarEventos,
  registrarEvento,
  solicitarEvento,
  tarifasEventos,
  verChoques,
} from "../../../application/casos-de-uso/eventos/solicitudes";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { contextoDe } from "./reservas";

/** Quienes ven los eventos del complejo: el admin los gestiona y el cajero cobra sus pagos. */
const VEN_EVENTOS = ["admin_empresa", "cajero"] as const;

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const cuerpo = <Esquema extends z.ZodType>(schema: Esquema) => ({ body: { content: { "application/json": { schema } } } });
const parametroId = z.object({ id: z.uuid() });

const rutaTarifas = createRoute({
  method: "get",
  path: "/api/publico/eventos/tarifas",
  summary: "Tarifas por día de las canchas y del complejo completo, sin cuenta",
  responses: { 200: json("Tarifas", esquemaTarifasEventos) },
});

const rutaTarifaCancha = createRoute({
  method: "put",
  path: "/api/canchas/{id}/tarifa-dia",
  summary: "Fija la tarifa por día de una cancha (null: no se alquila por días)",
  request: { params: parametroId, ...cuerpo(esquemaTarifaDia) },
  responses: { 204: { description: "Guardada" } },
});

const rutaTarifaComplejo = createRoute({
  method: "put",
  path: "/api/eventos/tarifa-complejo",
  summary: "Fija la tarifa por día del complejo completo (null: no se alquila entero)",
  request: cuerpo(esquemaTarifaDia),
  responses: { 204: { description: "Guardada" } },
});

const rutaSolicitar = createRoute({
  method: "post",
  path: "/api/eventos/solicitudes",
  summary: "El cliente solicita el alquiler de canchas o del complejo por días",
  request: cuerpo(esquemaSolicitudEvento),
  responses: { 201: json("Evento solicitado", esquemaEvento) },
});

const rutaChoques = createRoute({
  method: "post",
  path: "/api/eventos/choques",
  summary: "Lo que ya ocupa esos días y espacios, para avisar antes de pedir o registrar",
  request: cuerpo(esquemaConsultaChoques),
  responses: { 200: json("Choques", z.array(esquemaChoque)) },
});

const rutaRegistrar = createRoute({
  method: "post",
  path: "/api/eventos",
  summary: "El admin registra un evento acordado: nace aprobado y aparta sus días",
  request: cuerpo(esquemaNuevoEvento),
  responses: { 201: json("Evento aprobado", esquemaEvento) },
});

const rutaListar = createRoute({
  method: "get",
  path: "/api/eventos",
  summary: "Eventos del complejo por estado y mes",
  request: { query: z.object({ estado: esquemaEstadoEvento.optional(), mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Indica el mes como AAAA-MM.").optional() }) },
  responses: { 200: json("Eventos", esquemaEventos) },
});

const rutaDetalle = createRoute({
  method: "get",
  path: "/api/eventos/{id}",
  summary: "Un evento con sus choques y pagos",
  request: { params: parametroId },
  responses: { 200: json("Evento", esquemaDetalleEvento) },
});

const rutaAjustar = createRoute({
  method: "put",
  path: "/api/eventos/{id}/total",
  summary: "Cambia el total del evento con motivo",
  request: { params: parametroId, ...cuerpo(esquemaAjusteTotal) },
  responses: { 200: json("Evento", esquemaEvento) },
});

const rutaAprobar = createRoute({
  method: "post",
  path: "/api/eventos/{id}/aprobar",
  summary: "Aprueba una solicitud sin choques: aparta sus días y fija el adelanto",
  request: { params: parametroId },
  responses: { 200: json("Evento aprobado", esquemaEvento) },
});

const rutaRechazar = createRoute({
  method: "post",
  path: "/api/eventos/{id}/rechazar",
  summary: "Rechaza una solicitud con motivo",
  request: { params: parametroId, ...cuerpo(esquemaRechazoEvento) },
  responses: { 200: json("Evento rechazado", esquemaEvento) },
});

const rutaPagar = createRoute({
  method: "post",
  path: "/api/eventos/{id}/pagos",
  summary: "Cobra el adelanto o el saldo en el turno de caja (repetir el mismo id no cobra dos veces)",
  request: { params: parametroId, ...cuerpo(esquemaPagoEventoNuevo) },
  responses: { 201: json("Pago y evento al día", esquemaCobroEvento) },
});

const rutaCancelar = createRoute({
  method: "post",
  path: "/api/eventos/{id}/cancelar",
  summary: "Cancela el evento, libera sus días y deja la devolución pendiente",
  request: { params: parametroId, ...cuerpo(esquemaCancelacionEvento) },
  responses: { 200: json("Evento cancelado y monto a devolver", esquemaEventoCancelado) },
});

const rutaMisEventos = createRoute({
  method: "get",
  path: "/api/mis-eventos",
  summary: "Los eventos del cliente con su estado, lo pagado y el saldo",
  responses: { 200: json("Eventos", esquemaEventos) },
});

/** Alquiler de canchas o del complejo por días (RF-EVE-01 a RF-EVE-11). */
export function registrarRutasEventos<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/eventos", "/api/eventos/*", "/api/mis-eventos"]) app.use(ruta, exigirSesion<Env>());

  app.openapi(rutaTarifas, async (c) => {
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    c.header("cache-control", "no-store");
    return c.json(await tarifasEventos(empresa, c.get("deps")), 200);
  });

  app.openapi(rutaTarifaCancha, async (c) => {
    await fijarTarifaCancha(c.req.valid("param").id, c.req.valid("json").tarifaDia, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaTarifaComplejo, async (c) => {
    await fijarTarifaComplejo(c.req.valid("json").tarifaDia, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaSolicitar, async (c) => c.json(await solicitarEvento(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaChoques, async (c) => c.json(await verChoques(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaRegistrar, async (c) => c.json(await registrarEvento(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaListar, async (c) => {
    const sesion = c.get("sesion");
    exigirRol(sesion, VEN_EVENTOS);
    return c.json(await listarEventos(c.req.valid("query"), contextoDe(sesion), c.get("deps")), 200);
  });

  app.openapi(rutaDetalle, async (c) => {
    const sesion = c.get("sesion");
    exigirRol(sesion, VEN_EVENTOS);
    return c.json(await detalleEvento(c.req.valid("param").id, contextoDe(sesion), c.get("deps")), 200);
  });

  app.openapi(rutaAprobar, async (c) => c.json(await aprobarEvento(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200));

  app.openapi(rutaRechazar, async (c) =>
    c.json(await rechazarEvento(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200),
  );

  app.openapi(rutaPagar, async (c) => c.json(await cobrarEvento(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaCancelar, async (c) =>
    c.json(await cancelarEvento(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200),
  );

  app.openapi(rutaMisEventos, async (c) => c.json(await misEventos(contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaAjustar, async (c) => c.json(await ajustarTotal(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));
}
