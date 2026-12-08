import { esquemaCobroEvento, esquemaDetalleEvento, type NuevoEvento } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { emitirComprobante } from "../../../apps/api/src/application/casos-de-uso/caja/comprobante";
import { listarDevoluciones, marcarDevolucionHecha } from "../../../apps/api/src/application/casos-de-uso/caja/devoluciones";
import { abrirTurno, movimientosDelTurno } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { cancelarEvento, cobrarEvento, misEventos, vencerEventos } from "../../../apps/api/src/application/casos-de-uso/eventos/pagos";
import { detalleEvento, fijarTarifaCancha, registrarEvento } from "../../../apps/api/src/application/casos-de-uso/eventos/solicitudes";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { AHORA, preparar } from "./escenario-reservas";

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;

/** Un campeonato aprobado de S/ 800 (2 días de la cancha Uno a S/ 400) con adelanto de S/ 400, y la caja abierta. */
async function conEventoAprobado(extra: Partial<NuevoEvento> = {}) {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const caja = base.como(base.cajero, "cajero");
  await fijarTarifaCancha(base.cancha.id, 40_000, admin, base.deps);
  const evento = await registrarEvento(
    {
      tipo: "campeonato",
      primerDia: "2030-01-12",
      ultimoDia: "2030-01-13",
      canchas: [base.cancha.id],
      asistentes: 80,
      contacto: { nombre: "Ana Torres", celular: "987111222" },
      cliente: { tipo: "cuenta", correo: base.ana.correo },
      ...extra,
    },
    admin,
    base.deps,
    AHORA,
  );
  await abrirTurno(5_000, caja, base.deps, AHORA);
  const cobrar = (monto: number, medio: "efectivo" | "yape" | "plin" = "yape", otros: { id?: string; recibido?: number } = {}) =>
    cobrarEvento(evento.id, { id: otros.id ?? crypto.randomUUID(), monto, medio, recibido: otros.recibido, operacion: medio === "efectivo" ? undefined : "000123" }, caja, base.deps);
  return { ...base, adminCtx: admin, caja, evento, cobrar };
}

describe("cobrar un evento (FR-010)", () => {
  it("con el adelanto de S/ 400 en Yape queda confirmado con saldo S/ 400, en el turno y en vivo (prueba independiente de la US3)", async () => {
    const { cobrar, caja, deps, sala, como, ana } = await conEventoAprobado();
    sala.avisos.length = 0;

    const cobro = esquemaCobroEvento.parse(await cobrar(40_000));

    expect(cobro.evento).toMatchObject({ estado: "confirmado", pagado: 40_000, saldo: 40_000, venceEn: null });
    expect(cobro.pago).toMatchObject({ monto: 40_000, medio: "yape", cobradoPor: "caja" });
    expect((await movimientosDelTurno(caja, deps)).map(({ tipo, medio, monto }) => ({ tipo, medio, monto }))).toEqual([{ tipo: "evento", medio: "yape", monto: 40_000 }]);
    expect(sala.avisos.map(({ aviso }) => aviso.tipo)).toEqual(["eventos", "caja"]);
    expect((await misEventos(como(ana), deps)).map(({ estado, pagado, saldo }) => ({ estado, pagado, saldo }))).toEqual([{ estado: "confirmado", pagado: 40_000, saldo: 40_000 }]);
  });

  it("un pago menor al adelanto no confirma; el saldo en efectivo da vuelto y nunca se cobra de más", async () => {
    const { cobrar } = await conEventoAprobado();

    expect((await cobrar(10_000)).evento).toMatchObject({ estado: "aprobado", pagado: 10_000 });
    expect((await cobrar(30_000)).evento.estado).toBe("confirmado");
    await expect(cobrar(40_001)).rejects.toMatchObject({ codigo: "accion_no_permitida", message: "El monto pasa el saldo del evento." });
    await expect(cobrar(40_000, "efectivo", { recibido: 30_000 })).rejects.toMatchObject({ codigo: "datos_invalidos" });

    const final = await cobrar(40_000, "efectivo", { recibido: 50_000 });
    expect(final).toMatchObject({ vuelto: 10_000, evento: { pagado: 80_000, saldo: 0 } });
    await expect(cobrar(1)).rejects.toThrow("saldo");
  });

  it("repetir el mismo cobro no cobra dos veces; sin turno abierto no se cobra; el cliente no cobra", async () => {
    const { cobrar, caja, deps, evento, adminCtx, como, ana } = await conEventoAprobado();
    const id = crypto.randomUUID();

    await cobrar(40_000, "yape", { id });
    const repetido = await cobrar(40_000, "yape", { id });
    expect(repetido).toMatchObject({ evento: { pagado: 40_000 }, vuelto: null });
    expect(await movimientosDelTurno(caja, deps)).toHaveLength(1);
    expect((await detalleEvento(evento.id, adminCtx, deps)).pagos).toHaveLength(1);

    const pedido = { id: crypto.randomUUID(), monto: 100, medio: "yape" as const };
    await expect(cobrarEvento(evento.id, pedido, adminCtx, deps)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    await expect(cobrarEvento(evento.id, pedido, como(ana), deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(cobrarEvento(crypto.randomUUID(), pedido, caja, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("cada pago tiene su comprobante, uno por cobro", async () => {
    const { cobrar, caja, deps } = await conEventoAprobado();
    const { pago } = await cobrar(40_000);

    const comprobante = await emitirComprobante({ pagoEventoId: pago.id }, caja, deps);
    expect(comprobante).toMatchObject({ clienteNombre: "ana", total: 40_000, medio: "yape", detalle: [{ descripcion: "Pago del evento (Campeonato), 2030-01-12 al 2030-01-13", precio: 40_000 }] });
    expect((await emitirComprobante({ pagoEventoId: pago.id }, caja, deps)).numero).toBe(comprobante.numero);
  });
});

describe("vencer y finalizar (FR-011, FR-013)", () => {
  it("sin adelanto pasado el plazo se cancela solo y libera sus días en vivo", async () => {
    const { deps, reloj, empresa, cancha, evento, sala, adminCtx } = await conEventoAprobado();
    sala.avisos.length = 0;

    expect(await vencerEventos(deps, AHORA)).toBe(0);
    reloj.ahora = new Date("2030-01-09T15:00:01.000Z");
    expect(await vencerEventos(deps, reloj.ahora)).toBe(1);

    expect((await detalleEvento(evento.id, adminCtx, deps)).evento).toMatchObject({ estado: "cancelado", motivo: "No se pagó el adelanto a tiempo." });
    expect(sala.avisos.map(({ aviso }) => aviso.fecha ?? aviso.tipo)).toEqual(["eventos", "2030-01-12", "2030-01-13"]);
    const dia = await consultarDisponibilidad("2030-01-12", empresa, deps, reloj.ahora);
    expect(dia.turnos.filter((turno) => turno.canchaId === cancha.id).some(({ estado }) => estado === "evento")).toBe(false);
  });

  it("confirmado no vence y pasa a finalizado después de su último día", async () => {
    const { deps, reloj, evento, adminCtx, cobrar } = await conEventoAprobado();
    await cobrar(40_000);

    reloj.ahora = new Date("2030-01-13T23:00:00.000Z");
    expect(await vencerEventos(deps, reloj.ahora)).toBe(0);
    reloj.ahora = new Date("2030-01-14T06:00:00.000Z");
    expect(await vencerEventos(deps, reloj.ahora)).toBe(1);
    expect((await detalleEvento(evento.id, adminCtx, deps)).evento.estado).toBe("finalizado");
  });
});

describe("cancelar (FR-012)", () => {
  it("con tiempo se devuelve todo lo pagado: la devolución queda pendiente en caja y sale del turno al hacerla", async () => {
    const { cobrar, evento, adminCtx, caja, deps, correos } = await conEventoAprobado();
    await cobrar(40_000);

    const { evento: cancelado, devolucion } = await cancelarEvento(evento.id, { motivo: "Lluvias", devolverTodo: false }, adminCtx, direccionDe, deps, AHORA);
    expect(cancelado).toMatchObject({ estado: "cancelado", motivo: "Lluvias" });
    expect(devolucion).toBe(40_000);
    expect(correos.at(-1)).toMatchObject({ para: "ana@ejemplo.pe", texto: expect.stringContaining("Lluvias") });

    const [pendiente] = await listarDevoluciones("pendiente", caja, deps);
    expect(pendiente).toMatchObject({ monto: 40_000, reserva: { id: evento.id, canchaNombre: "Evento", clienteNombre: "ana" } });
    await marcarDevolucionHecha(pendiente!.id, { medio: "efectivo" }, caja, deps);
    expect((await movimientosDelTurno(caja, deps)).map(({ tipo, monto }) => [tipo, monto])).toEqual([
      ["evento", 40_000],
      ["devolucion", -40_000],
    ]);
    await expect(cancelarEvento(evento.id, { motivo: "Otra vez", devolverTodo: false }, adminCtx, direccionDe, deps, AHORA)).rejects.toMatchObject({ codigo: "transicion_invalida" });
  });

  it("a destiempo solo se devuelve lo pagado sobre el adelanto, salvo que el admin decida devolver todo", async () => {
    const tarde = new Date("2030-01-11T15:00:00.000Z");
    const uno = await conEventoAprobado();
    await uno.cobrar(80_000);
    expect((await cancelarEvento(uno.evento.id, { motivo: "Se suspendió", devolverTodo: false }, uno.adminCtx, direccionDe, uno.deps, tarde)).devolucion).toBe(40_000);

    const dos = await conEventoAprobado();
    await dos.cobrar(80_000);
    expect((await cancelarEvento(dos.evento.id, { motivo: "Se suspendió", devolverTodo: true }, dos.adminCtx, direccionDe, dos.deps, tarde)).devolucion).toBe(80_000);

    const tres = await conEventoAprobado();
    expect((await cancelarEvento(tres.evento.id, { motivo: "Sin pago", devolverTodo: false }, tres.adminCtx, direccionDe, tres.deps, tarde)).devolucion).toBe(0);
    expect(await listarDevoluciones(undefined, tres.caja, tres.deps)).toEqual([]);
    await expect(cancelarEvento(tres.evento.id, { motivo: "x", devolverTodo: false }, tres.caja, direccionDe, tres.deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
});

describe("mis eventos (FR-014) y rutas", () => {
  it("cada cliente ve solo los suyos; el cajero cobra pero no cancela", async () => {
    const base = await conEventoAprobado();
    expect(await misEventos(base.como(base.beto), base.deps)).toEqual([]);
    await expect(misEventos(base.caja, base.deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    expect(esquemaDetalleEvento.parse(await detalleEvento(base.evento.id, base.adminCtx, base.deps)).pagos).toEqual([]);

    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const pedir = (ruta: string, cookie = "", method = "GET", body?: unknown) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ingresar = async (correo: string) =>
      (await app.request("/api/acceso/ingresar", { method: "POST", headers: { host: "canchas.localhost", "content-type": "application/json" }, body: JSON.stringify({ correo, clave: "clave" }) })).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";

    expect((await pedir("/api/mis-eventos")).status).toBe(401);
    const ana = await ingresar(base.ana.correo);
    const mios = await pedir("/api/mis-eventos", ana);
    expect(mios.status).toBe(200);
    expect(await mios.json()).toHaveLength(1);

    const cajero = await ingresar(base.cajero.correo);
    const pago = await pedir(`/api/eventos/${base.evento.id}/pagos`, cajero, "POST", { id: crypto.randomUUID(), monto: 40_000, medio: "plin", operacion: "000777" });
    expect(pago.status).toBe(201);
    expect((await pedir(`/api/eventos/${base.evento.id}/cancelar`, cajero, "POST", { motivo: "No se hará" })).status).toBe(403);
    expect((await pedir(`/api/eventos/${base.evento.id}/pagos`, cajero, "POST", { id: crypto.randomUUID(), monto: 0, medio: "plin" })).status).toBe(422);
  });
});
