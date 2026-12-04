import { esquemaPagosPorVerificar } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { agendaDelDia } from "../../../apps/api/src/application/casos-de-uso/reservas/agenda";
import { subirCaptura } from "../../../apps/api/src/application/casos-de-uso/reservas/pagar";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { confirmarPago, pagosPorVerificar, rechazarPago } from "../../../apps/api/src/application/casos-de-uso/reservas/verificar";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { AHORA, en, PNG, preparar } from "./escenario-reservas";

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;

/** Un complejo con un pago de Ana esperando al cajero. */
async function conPagoPorVerificar() {
  const base = await preparar();
  const reserva = await separarTurnos({ canchaId: base.cancha.id, inicio: en("19:00"), turnos: 1 }, base.como(base.ana), base.deps, AHORA);
  await subirCaptura(reserva.id, PNG, { medio: "yape", operacion: "00123" }, base.como(base.ana), base.deps);
  return { ...base, reserva, caja: base.como(base.cajero, "cajero") };
}

describe("pagos por verificar (RF-CAJ-02, RF-PAG-04)", () => {
  it("lista el pago con su cliente y resalta el que supera el aviso de la política", async () => {
    const { deps, caja } = await conPagoPorVerificar();

    const aTiempo = await pagosPorVerificar(caja, deps, new Date(AHORA.getTime() + 10 * 60_000));
    expect(esquemaPagosPorVerificar.safeParse(aTiempo).success).toBe(true);
    expect(aTiempo).toMatchObject({ avisoMin: 30, pagos: [{ minutos: 10, atrasado: false, reserva: { canchaNombre: "Uno", monto: 9000, cliente: { correo: "ana@ejemplo.pe" } } }] });

    const tarde = await pagosPorVerificar(caja, deps, new Date(AHORA.getTime() + 31 * 60_000));
    expect(tarde.pagos[0]).toMatchObject({ minutos: 31, atrasado: true });
  });
});

describe("confirmar y rechazar (RF-CAJ-03, RF-PAG-06)", () => {
  it("confirmar deja la reserva pagada, pinta el turno de rojo, avisa y escribe al cliente con la marca", async () => {
    const { deps, caja, reserva, sala, correos, empresa } = await conPagoPorVerificar();

    const pagada = await confirmarPago(reserva.id, caja, direccionDe, deps);

    expect(pagada).toMatchObject({ estado: "pagada", pago: { estado: "confirmado" } });
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual(expect.arrayContaining([{ tipo: "pagos" }, { tipo: "reserva", reservaId: reserva.id }]));
    expect(correos.at(-1)).toMatchObject({
      para: "ana@ejemplo.pe",
      asunto: `Reserva confirmada en ${empresa.nombre}`,
      enlace: `https://${empresa.subdominio}.pichangaflow.online/cuenta/reservas/${reserva.id}`,
      marca: { nombre: empresa.nombre },
    });
    expect(correos.at(-1)?.texto).toContain("lunes, 7 de enero de 19:00 a 20:00");

    const dia = await consultarDisponibilidad("2030-01-07", empresa, deps, AHORA);
    expect(dia.turnos.find((turno) => turno.inicio.endsWith("T19:00:00-05:00"))?.estado).toBe("reservado");
  });

  it("rechazar cancela con motivo, libera el turno y explica el motivo al cliente", async () => {
    const { deps, caja, reserva, correos, empresa } = await conPagoPorVerificar();

    const cancelada = await rechazarPago(reserva.id, "El monto no coincide", caja, direccionDe, deps);

    expect(cancelada).toMatchObject({ estado: "cancelada", motivo: "El monto no coincide", pago: { estado: "rechazado" } });
    expect(correos.at(-1)?.texto).toContain("El monto no coincide");
    const dia = await consultarDisponibilidad("2030-01-07", empresa, deps, AHORA);
    expect(dia.turnos.find((turno) => turno.inicio.endsWith("T19:00:00-05:00"))?.estado).toBe("disponible");
  });

  it("si otro cajero ya decidió, no cambia nada y lo explica", async () => {
    const { deps, caja, reserva, correos } = await conPagoPorVerificar();
    await confirmarPago(reserva.id, caja, direccionDe, deps);
    const enviados = correos.length;

    await expect(rechazarPago(reserva.id, "Llegó tarde", caja, direccionDe, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    expect(correos).toHaveLength(enviados);
  });

  it("un correo que falla no deshace la confirmación", async () => {
    const { deps, caja, reserva } = await conPagoPorVerificar();
    const conCorreoCaido = { ...deps, correo: { enviar: async () => Promise.reject(new Error("sin red")) } };
    const silencio = console.error;
    console.error = () => {};

    await expect(confirmarPago(reserva.id, caja, direccionDe, conCorreoCaido)).resolves.toMatchObject({ estado: "pagada" });
    console.error = silencio;
  });
});

describe("agenda del día", () => {
  it("muestra las reservas activas del día en orden, con su cliente", async () => {
    const { deps, caja, cancha, beto, como } = await conPagoPorVerificar();
    await separarTurnos({ canchaId: cancha.id, inicio: en("17:00"), turnos: 1 }, como(beto), deps, AHORA);

    const agenda = await agendaDelDia("2030-01-07", caja, deps);

    expect(agenda.reservas.map((reserva) => [reserva.inicio, reserva.estado, reserva.cliente?.nombre])).toEqual([
      ["2030-01-07T22:00:00.000Z", "separada", "beto"],
      ["2030-01-08T00:00:00.000Z", "por_verificar", "ana"],
    ]);
    expect((await agendaDelDia("2030-01-08", caja, deps)).reservas).toEqual([]);
  });
});

describe("rutas de pagos y agenda", () => {
  it("solo el personal de caja verifica, y el motivo es obligatorio", async () => {
    const base = await conPagoPorVerificar();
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

    const cliente = await ingresar(base.ana.correo);
    const cajero = await ingresar(base.cajero.correo);

    expect((await pedir("/api/pagos/por-verificar", "")).status).toBe(401);
    expect((await pedir("/api/pagos/por-verificar", cliente)).status).toBe(403);
    expect((await pedir("/api/pagos/por-verificar", cajero)).status).toBe(200);
    expect((await pedir(`/api/pagos/${base.reserva.id}/rechazar`, cajero, "POST", JSON.stringify({ motivo: "" }))).status).toBe(422);
    expect((await pedir(`/api/pagos/${base.reserva.id}/confirmar`, cliente, "POST")).status).toBe(403);
    expect((await pedir(`/api/pagos/${base.reserva.id}/confirmar`, cajero, "POST")).status).toBe(200);
    expect((await pedir(`/api/pagos/${base.reserva.id}/confirmar`, cajero, "POST")).status).toBe(409);
    expect((await pedir("/api/agenda?fecha=2030-01-07", cajero)).status).toBe(200);
    expect((await pedir("/api/agenda?fecha=ayer", cajero)).status).toBe(422);
  });
});
