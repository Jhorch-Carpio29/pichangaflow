import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaAperturaTurno,
  esquemaCierreTurno,
  esquemaDetalleTurno,
  esquemaDevolucion,
  esquemaDevoluciones,
  esquemaDevolucionHecha,
  esquemaMovimientoCaja,
  esquemaMovimientosCaja,
  esquemaNuevoMovimiento,
  esquemaTurnoActual,
  esquemaTurnoCaja,
  esquemaTurnosCaja,
} from "@pichangaflow/shared";
import { exigirRol } from "../../../application/casos-de-uso/acceso/sesion";
import { listarDevoluciones, marcarDevolucionHecha } from "../../../application/casos-de-uso/caja/devoluciones";
import { abrirTurno, cerrarTurno, detalleTurno, listarTurnos, movimientosDelTurno, registrarMovimiento, turnoActual } from "../../../application/casos-de-uso/caja/turno";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { contextoDe } from "./reservas";

/** La caja es del cajero y del admin; el garitero y el cliente no entran (FR-023). */
export const CAJA = ["admin_empresa", "cajero"] as const;
/** Su propio turno: también el garitero, que solo cobra la cochera (FR-028). */
const TURNO_PROPIO = ["admin_empresa", "cajero", "garitero"] as const;

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });

const rutaTurnoActual = createRoute({
  method: "get",
  path: "/api/caja/turno",
  summary: "Mi turno de caja abierto con lo esperado por medio, o null",
  responses: { 200: json("Turno abierto o null", esquemaTurnoActual) },
});

const rutaAbrir = createRoute({
  method: "post",
  path: "/api/caja/turno",
  summary: "Abre mi turno de caja con el efectivo inicial",
  request: { body: { content: { "application/json": { schema: esquemaAperturaTurno } } } },
  responses: { 201: json("Turno abierto", esquemaTurnoCaja) },
});

const rutaNuevoMovimiento = createRoute({
  method: "post",
  path: "/api/caja/turno/movimientos",
  summary: "Anota un ingreso o egreso de efectivo con motivo",
  request: { body: { content: { "application/json": { schema: esquemaNuevoMovimiento } } } },
  responses: { 201: json("Movimiento anotado", esquemaMovimientoCaja) },
});

const rutaMovimientos = createRoute({
  method: "get",
  path: "/api/caja/turno/movimientos",
  summary: "Movimientos de mi turno abierto",
  responses: { 200: json("Movimientos", esquemaMovimientosCaja) },
});

const rutaCerrar = createRoute({
  method: "post",
  path: "/api/caja/turno/cerrar",
  summary: "Cierra mi turno con lo contado por medio; guarda la diferencia",
  request: { body: { content: { "application/json": { schema: esquemaCierreTurno } } } },
  responses: { 200: json("Turno cerrado", esquemaTurnoCaja) },
});

const rutaTurnos = createRoute({
  method: "get",
  path: "/api/caja/turnos",
  summary: "Turnos de caja: el admin ve todos; el cajero, los suyos",
  request: {
    query: z.object({
      desde: z.iso.datetime({ offset: true }).optional(),
      hasta: z.iso.datetime({ offset: true }).optional(),
    }),
  },
  responses: { 200: json("Turnos", esquemaTurnosCaja) },
});

const rutaTurno = createRoute({
  method: "get",
  path: "/api/caja/turnos/{id}",
  summary: "Un turno con sus movimientos",
  request: { params: z.object({ id: z.uuid() }) },
  responses: { 200: json("Turno y movimientos", esquemaDetalleTurno) },
});

const rutaDevoluciones = createRoute({
  method: "get",
  path: "/api/devoluciones",
  summary: "Devoluciones del complejo, las más antiguas primero",
  request: { query: z.object({ estado: z.enum(["pendiente", "hecha"]).optional() }) },
  responses: { 200: json("Devoluciones", esquemaDevoluciones) },
});

const rutaDevolucionHecha = createRoute({
  method: "post",
  path: "/api/devoluciones/{id}/hecha",
  summary: "Marca una devolución como hecha; en efectivo sale de mi turno de caja",
  request: { params: z.object({ id: z.uuid() }), body: { content: { "application/json": { schema: esquemaDevolucionHecha } } } },
  responses: { 200: json("Devolución hecha", esquemaDevolucion) },
});

/** Turno de caja: abrir, anotar, cerrar y revisar (RF-CAJ-01, RF-CAJ-07, RF-CAJ-08); y devoluciones (FR-012). */
export function registrarRutasCaja<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/caja/*", "/api/devoluciones", "/api/devoluciones/*"]) app.use(ruta, exigirSesion<Env>());

  const contexto = (sesion: Parameters<typeof contextoDe>[0]) => {
    exigirRol(sesion, CAJA);
    return contextoDe(sesion);
  };
  const turnoPropio = (sesion: Parameters<typeof contextoDe>[0]) => {
    exigirRol(sesion, TURNO_PROPIO);
    return contextoDe(sesion);
  };

  app.openapi(rutaTurnoActual, async (c) => c.json(await turnoActual(turnoPropio(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaAbrir, async (c) => c.json(await abrirTurno(c.req.valid("json").inicial, turnoPropio(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaNuevoMovimiento, async (c) => c.json(await registrarMovimiento(c.req.valid("json"), turnoPropio(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaMovimientos, async (c) => c.json(await movimientosDelTurno(turnoPropio(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaCerrar, async (c) => c.json(await cerrarTurno(c.req.valid("json"), turnoPropio(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaTurnos, async (c) => {
    const { desde, hasta } = c.req.valid("query");
    const rango = { desde: desde ? new Date(desde) : undefined, hasta: hasta ? new Date(hasta) : undefined };
    return c.json(await listarTurnos(rango, contexto(c.get("sesion")), c.get("deps")), 200);
  });

  app.openapi(rutaTurno, async (c) => c.json(await detalleTurno(c.req.valid("param").id, contexto(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaDevoluciones, async (c) => c.json(await listarDevoluciones(c.req.valid("query").estado, contexto(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaDevolucionHecha, async (c) =>
    c.json(await marcarDevolucionHecha(c.req.valid("param").id, c.req.valid("json"), contexto(c.get("sesion")), c.get("deps")), 200),
  );
}
