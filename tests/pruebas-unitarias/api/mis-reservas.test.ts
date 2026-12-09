import { esquemaMisReservas } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { cancelarReserva, misReservas, reprogramarReserva } from "../../../apps/api/src/application/casos-de-uso/reservas/mis-reservas";
import { subirCaptura } from "../../../apps/api/src/application/casos-de-uso/reservas/pagar";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { confirmarPago } from "../../../apps/api/src/application/casos-de-uso/reservas/verificar";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { AHORA, en, PNG, preparar } from "./escenario-reservas";

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;
/** 9 horas antes del turno de las 19:00: ya pasó el plazo de 24 horas de la política. */
const TARDE = new Date("2030-01-07T10:00:00-05:00");

/** Ana con una reserva pagada (19:00, S/ 90) y otra solo separada (08:00, S/ 60). */
async function conReservas() {
  const base = await preparar();
  const ana = base.como(base.ana);
  const pagada = await separarTurnos({ canchaId: base.cancha.id, inicio: en("19:00"), turnos: 1 }, ana, base.deps, AHORA);
  await subirCaptura(pagada.id, PNG, { medio: "yape" }, ana, base.deps);
  await confirmarPago(pagada.id, base.como(base.cajero, "cajero"), direccionDe, base.deps);
  const separada = await separarTurnos({ canchaId: base.cancha.id, inicio: en("08:00"), turnos: 1 }, ana, base.deps, AHORA);
  return { ...base, ana: base.ana, comoAna: ana, pagada, separada };
}

const estadoA = async (base: Awaited<ReturnType<typeof conReservas>>, hora: string) =>
  (await consultarDisponibilidad("2030-01-07", base.empresa, base.deps, AHORA)).turnos.find((turno) => turno.inicio.endsWith(`T${hora}:00-05:00`))?.estado;

describe("mis reservas (RF-RES-05)", () => {
  it("lista las próximas primero, con lo que puede hacer según la política", async () => {
    const { deps, comoAna, pagada, separada } = await conReservas();

    const lista = await misReservas(comoAna, deps, AHORA);

    expect(esquemaMisReservas.safeParse(lista).success).toBe(true);
    expect(lista.map((reserva) => reserva.id)).toEqual([separada.id, pagada.id]);
    expect(lista[1]?.acciones).toEqual({ cancelar: true, devolucion: 9000, reprogramar: true, plazoHasta: "2030-01-07T00:00:00.000Z", inasistencia: false });
    expect(lista[0]?.acciones).toMatchObject({ cancelar: true, devolucion: null, reprogramar: false });
    expect(lista[0]?.cliente).toBeNull();
  });

  it("otro cliente no ve las reservas de Ana", async () => {
    const { deps, como, beto } = await conReservas();
    expect(await misReservas(como(beto), deps, AHORA)).toEqual([]);
  });
});

describe("cancelar (RF-PAG-07)", () => {
  it("una pagada a tiempo se cancela, libera el turno y deja la devolución pendiente", async () => {
    const base = await conReservas();

    const { reserva, devolucion } = await cancelarReserva(base.pagada.id, base.comoAna, direccionDe, base.deps, AHORA);

    expect(reserva).toMatchObject({ estado: "cancelada", motivo: "Cancelada por el cliente" });
    expect(devolucion).toBe(9000);
    expect(base.reservasDe(base.empresa).devoluciones).toMatchObject([{ reservaId: base.pagada.id, monto: 9000, estado: "pendiente" }]);
    expect(await estadoA(base, "19:00")).toBe("disponible");
  });

  it("fuera de plazo se cancela sin devolución, y una separada suelta su candado", async () => {
    const base = await conReservas();

    expect((await cancelarReserva(base.pagada.id, base.comoAna, direccionDe, base.deps, TARDE)).devolucion).toBeNull();
    expect(base.reservasDe(base.empresa).devoluciones).toEqual([]);

    expect([...base.candados.keys()].filter((llave) => !llave.startsWith("cliente-empresa:")).length).toBe(1);
    expect((await cancelarReserva(base.separada.id, base.comoAna, direccionDe, base.deps, AHORA)).devolucion).toBeNull();
    expect([...base.candados.keys()].filter((llave) => !llave.startsWith("cliente-empresa:")).length).toBe(0);
  });

  it("no cancela dos veces, ni una que ya empezó, ni la de otro cliente", async () => {
    const base = await conReservas();
    await cancelarReserva(base.separada.id, base.comoAna, direccionDe, base.deps, AHORA);

    await expect(cancelarReserva(base.separada.id, base.comoAna, direccionDe, base.deps, AHORA)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    await expect(cancelarReserva(base.pagada.id, base.comoAna, direccionDe, base.deps, new Date("2030-01-07T19:30:00-05:00"))).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    await expect(cancelarReserva(base.pagada.id, base.como(base.beto), direccionDe, base.deps, AHORA)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("reprogramar (RF-RES-06)", () => {
  it("mueve la reserva sin volver a pagar y libera el horario anterior", async () => {
    const base = await conReservas();

    const movida = await reprogramarReserva(base.pagada.id, { canchaId: base.cancha.id, inicio: en("21:00") }, base.comoAna, base.deps, AHORA);

    expect(movida).toMatchObject({ estado: "pagada", reprogramada: true, inicio: "2030-01-08T02:00:00.000Z", monto: 9000, diferenciaPorCobrar: 0, acciones: { reprogramar: false } });
    expect(await estadoA(base, "19:00")).toBe("disponible");
    expect(await estadoA(base, "21:00")).toBe("reservado");
  });

  it("si el nuevo horario cuesta más, la diferencia queda por cobrar en caja", async () => {
    const base = await preparar();
    const ana = base.como(base.ana);
    const barata = await separarTurnos({ canchaId: base.cancha.id, inicio: en("10:00"), turnos: 1 }, ana, base.deps, AHORA);
    await subirCaptura(barata.id, PNG, { medio: "yape" }, ana, base.deps);
    await confirmarPago(barata.id, base.como(base.cajero, "cajero"), direccionDe, base.deps);

    const movida = await reprogramarReserva(barata.id, { canchaId: base.cancha.id, inicio: en("20:00") }, ana, base.deps, AHORA);
    expect(movida).toMatchObject({ monto: 6000, diferenciaPorCobrar: 3000 });
  });

  it("solo una vez, solo pagadas, dentro del plazo y a un turno libre", async () => {
    const base = await conReservas();

    await expect(reprogramarReserva(base.separada.id, { canchaId: base.cancha.id, inicio: en("21:00") }, base.comoAna, base.deps, AHORA)).rejects.toThrow("Solo se reprograman reservas pagadas");
    await expect(reprogramarReserva(base.pagada.id, { canchaId: base.cancha.id, inicio: en("21:00") }, base.comoAna, base.deps, TARDE)).rejects.toThrow("24 horas antes");
    await expect(reprogramarReserva(base.pagada.id, { canchaId: base.cancha.id, inicio: en("08:00") }, base.comoAna, base.deps, AHORA)).rejects.toMatchObject({ codigo: "turno_ocupado" });

    await reprogramarReserva(base.pagada.id, { canchaId: base.cancha.id, inicio: en("21:00") }, base.comoAna, base.deps, AHORA);
    await expect(reprogramarReserva(base.pagada.id, { canchaId: base.cancha.id, inicio: en("22:00") }, base.comoAna, base.deps, AHORA)).rejects.toThrow("ya se reprogramó");
  });
});

describe("rutas de mis reservas", () => {
  it("el cliente lista, cancela y reprograma; el personal no", async () => {
    const base = await preparar();
    base.reloj.ahora = new Date();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const ingresar = async (correo: string) =>
      (
        await app.request("/api/acceso/ingresar", {
          method: "POST",
          headers: { host: "canchas.localhost", "content-type": "application/json" },
          body: JSON.stringify({ correo, clave: "clave" }),
        })
      ).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";
    const pedir = (ruta: string, cookie: string, method = "GET", body?: string) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body });
    const manana = new Date(Date.now() + 19 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const cliente = await ingresar(base.ana.correo);
    const cajero = await ingresar(base.cajero.correo);
    const creada = (await (await pedir("/api/reservas", cliente, "POST", JSON.stringify({ canchaId: base.cancha.id, inicio: `${manana}T19:00:00-05:00`, turnos: 1 }))).json()) as { id: string };

    const lista = await pedir("/api/reservas/mias", cliente);
    expect(lista.status).toBe(200);
    expect(((await lista.json()) as { id: string }[]).map(({ id }) => id)).toEqual([creada.id]);
    expect((await pedir("/api/reservas/mias", cajero)).status).toBe(403);
    expect((await pedir(`/api/reservas/${creada.id}/reprogramar`, cliente, "POST", JSON.stringify({ canchaId: base.cancha.id, inicio: "mañana" }))).status).toBe(422);
    expect((await pedir(`/api/reservas/${creada.id}/reprogramar`, cliente, "POST", JSON.stringify({ canchaId: base.cancha.id, inicio: `${manana}T20:00:00-05:00` }))).status).toBe(409);
    expect((await pedir(`/api/reservas/${creada.id}/cancelar`, cliente, "POST")).status).toBe(200);
    expect((await pedir(`/api/reservas/${creada.id}/cancelar`, cliente, "POST")).status).toBe(409);
  });
});
