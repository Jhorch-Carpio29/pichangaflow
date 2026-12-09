import { describe, expect, it } from "vitest";
import { contarSinLeer, listarAvisos, marcarLeido, marcarTodo } from "../../../apps/api/src/application/casos-de-uso/avisos/avisos";
import { enviarRecordatorios, limpiarAvisos } from "../../../apps/api/src/application/casos-de-uso/avisos/recordar";
import { cancelarReserva } from "../../../apps/api/src/application/casos-de-uso/reservas/mis-reservas";
import { subirCaptura } from "../../../apps/api/src/application/casos-de-uso/reservas/pagar";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { confirmarPago, rechazarPago } from "../../../apps/api/src/application/casos-de-uso/reservas/verificar";
import { contenidoDe, cruzaElMinimo, leToca, rolesQueVe, tocaRecordar } from "../../../apps/api/src/domain/avisos/avisos";
import { AHORA, en, PNG, preparar } from "./escenario-reservas";

const direccionDe = (subdominio: string) => `https://${subdominio}.pichangaflow.online`;
const MINUTO = 60_000;

describe("reglas de la campana", () => {
  it("el admin ve lo de caja y lo suyo; el cajero, solo caja; el cliente, solo lo dirigido a él", () => {
    expect(rolesQueVe("admin_empresa")).toEqual(["caja", "admin"]);
    expect(rolesQueVe("cajero")).toEqual(["caja"]);
    expect(rolesQueVe("cliente")).toEqual([]);
    expect(leToca("caja", "u1", "admin_empresa")).toBe(true);
    expect(leToca("admin", "u1", "cajero")).toBe(false);
    expect(leToca("u1", "u1", "cliente")).toBe(true);
    expect(leToca("u2", "u1", "cliente")).toBe(false);
    expect(leToca(undefined, "u1", "admin_empresa")).toBe(false);
  });

  it("el stock avisa una sola vez al cruzar el mínimo hacia abajo", () => {
    expect(cruzaElMinimo(6, 5, 5)).toBe(true);
    expect(cruzaElMinimo(5, 4, 5)).toBe(false);
    expect(cruzaElMinimo(10, 8, 5)).toBe(false);
  });

  it("recuerda los turnos que empiezan entre 15 min y 2 h", () => {
    expect(tocaRecordar(new Date(AHORA.getTime() + 2 * 60 * MINUTO), AHORA)).toBe(true);
    expect(tocaRecordar(new Date(AHORA.getTime() + 10 * MINUTO), AHORA)).toBe(false);
    expect(tocaRecordar(new Date(AHORA.getTime() + 3 * 60 * MINUTO), AHORA)).toBe(false);
  });

  it("cada tipo tiene texto y enlace, con el motivo si lo hay", () => {
    expect(contenidoDe("pago.rechazado", { cancha: "Uno", motivo: "Monto distinto", reservaId: "r1" })).toEqual({ texto: "No pudimos confirmar tu pago de Uno: Monto distinto", enlace: "/cuenta/reservas/r1" });
    expect(contenidoDe("stock.bajo", { producto: "Agua", stock: 3 })).toEqual({ texto: "Agua llegó a su stock mínimo (quedan 3)", enlace: "/panel/inventario" });
  });
});

/** Ana sube su captura: el aviso va a caja. */
async function conCaptura() {
  const base = await preparar();
  const reserva = await separarTurnos({ canchaId: base.cancha.id, inicio: en("19:00"), turnos: 1 }, base.como(base.ana), base.deps, AHORA);
  await subirCaptura(reserva.id, PNG, { medio: "yape", operacion: "00123" }, base.como(base.ana), base.deps);
  return { ...base, reserva, caja: base.como(base.cajero, "cajero"), jefe: base.como(base.admin.usuario, "admin_empresa"), cliente: base.como(base.ana) };
}

describe("campana (US1)", () => {
  it("la captura avisa a caja y al admin, no a otros clientes; cada uno lee por su cuenta (prueba independiente de la US1)", async () => {
    const { deps, caja, jefe, cliente, como, beto, sala } = await conCaptura();

    const pagina = await listarAvisos({}, caja, deps);
    expect(pagina).toMatchObject({ hayMas: false, avisos: [{ tipo: "pago.por_verificar", leido: false, enlace: "/panel/pagos" }] });
    expect(pagina.avisos[0]?.texto).toContain("Nuevo pago por verificar: Uno");
    expect(await contarSinLeer(jefe, deps)).toEqual({ total: 1 });
    expect(await contarSinLeer(cliente, deps)).toEqual({ total: 0 });
    expect(await contarSinLeer(como(beto), deps)).toEqual({ total: 0 });
    expect(sala.avisos.at(-1)?.aviso).toEqual({ tipo: "avisos", para: "caja" });

    await marcarLeido(pagina.avisos[0]?.id as number, caja, deps);
    expect(await contarSinLeer(caja, deps)).toEqual({ total: 0 });
    expect(await contarSinLeer(jefe, deps)).toEqual({ total: 1 });
    expect(sala.avisos.at(-1)?.aviso).toEqual({ tipo: "avisos", para: caja.usuario.id });

    await marcarTodo(jefe, deps, AHORA);
    expect(await contarSinLeer(jefe, deps)).toEqual({ total: 0 });
  });

  it("confirmar o rechazar el pago avisa solo al cliente de la reserva", async () => {
    const { deps, caja, cliente, reserva, como, beto } = await conCaptura();
    await confirmarPago(reserva.id, caja, direccionDe, deps);

    const { avisos } = await listarAvisos({}, cliente, deps);
    expect(avisos).toMatchObject([{ tipo: "pago.confirmado", enlace: `/cuenta/reservas/${reserva.id}` }]);
    expect((await listarAvisos({}, como(beto), deps)).avisos).toEqual([]);

    const otra = await conCaptura();
    await rechazarPago(otra.reserva.id, "El monto no coincide", otra.caja, direccionDe, otra.deps);
    expect((await listarAvisos({}, otra.cliente, otra.deps)).avisos[0]).toMatchObject({ tipo: "pago.rechazado", texto: expect.stringContaining("El monto no coincide") });
  });

  it("si la campana falla, el pago igual queda subido", async () => {
    const base = await preparar();
    const reserva = await separarTurnos({ canchaId: base.cancha.id, inicio: en("19:00"), turnos: 1 }, base.como(base.ana), base.deps, AHORA);
    base.avisosDe(base.empresa).repositorio.crear = async () => {
      throw new Error("La base no responde");
    };
    const conCapturaSubida = await subirCaptura(reserva.id, PNG, { medio: "yape" }, base.como(base.ana), base.deps);
    expect(conCapturaSubida.estado).toBe("por_verificar");
  });

  it("pagina de 20 en 20 y el contador se detiene en 100", async () => {
    const { deps, caja, avisosDe, empresa } = await conCaptura();
    for (let i = 0; i < 120; i++) await avisosDe(empresa).repositorio.crear({ destino: { rol: "caja" }, tipo: "stock.bajo", texto: `Aviso ${i}`, enlace: "/panel/inventario" });

    const primera = await listarAvisos({}, caja, deps);
    expect(primera.avisos).toHaveLength(20);
    expect(primera.hayMas).toBe(true);
    const segunda = await listarAvisos({ antesDe: primera.avisos.at(-1)?.id }, caja, deps);
    expect(segunda.avisos[0]?.id).toBeLessThan(primera.avisos.at(-1)?.id as number);
    expect(await contarSinLeer(caja, deps)).toEqual({ total: 100 });
  });
});

describe("recordatorio y limpieza (US4)", () => {
  it("manda un solo recordatorio 2 h antes del turno pagado, con la dirección del complejo", async () => {
    const { deps, caja, reserva, correos, cliente, reloj } = await conCaptura();
    await confirmarPago(reserva.id, caja, direccionDe, deps);
    const antes = new Date(new Date(en("19:00")).getTime() - 90 * MINUTO);
    reloj.ahora = antes;

    expect(await enviarRecordatorios(direccionDe, deps, antes)).toBe(1);
    expect(correos.at(-1)).toMatchObject({ para: "ana@ejemplo.pe", asunto: expect.stringContaining("19:00"), enlace: `https://canchas.pichangaflow.online/cuenta/reservas/${reserva.id}` });
    expect((await listarAvisos({}, cliente, deps)).avisos[0]).toMatchObject({ tipo: "reserva.recordatorio" });

    expect(await enviarRecordatorios(direccionDe, deps, new Date(antes.getTime() + MINUTO))).toBe(0);
  });

  it("si el complejo cancela una reserva pagada, el cliente recibe el correo con la devolución y el aviso; si cancela él, avisa a caja", async () => {
    const { deps, caja, reserva, correos, cliente } = await conCaptura();
    await confirmarPago(reserva.id, caja, direccionDe, deps);

    const { devolucion } = await cancelarReserva(reserva.id, caja, direccionDe, deps, AHORA);
    expect(devolucion).toBe(9000);
    expect(correos.at(-1)).toMatchObject({ para: "ana@ejemplo.pe", asunto: expect.stringContaining("fue cancelada"), texto: expect.stringContaining("S/ 90.00") });
    expect((await listarAvisos({}, cliente, deps)).avisos[0]).toMatchObject({ tipo: "reserva.cancelada" });

    const otra = await conCaptura();
    await cancelarReserva(otra.reserva.id, otra.cliente, direccionDe, otra.deps, AHORA);
    expect((await listarAvisos({}, otra.jefe, otra.deps)).avisos[0]).toMatchObject({ tipo: "reserva.cancelada_por_cliente", texto: expect.stringContaining("canceló su reserva") });
  });

  it("borra los avisos de más de 90 días", async () => {
    const { deps, caja, avisosDe, empresa } = await conCaptura();
    expect(await limpiarAvisos(deps, new Date(AHORA.getTime() + 89 * 24 * 60 * MINUTO))).toBe(0);
    expect(await limpiarAvisos(deps, new Date(AHORA.getTime() + 91 * 24 * 60 * MINUTO))).toBe(1);
    expect(avisosDe(empresa).avisos).toEqual([]);
    expect(await contarSinLeer(caja, deps)).toEqual({ total: 0 });
  });
});
