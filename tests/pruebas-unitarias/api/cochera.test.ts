import { esquemaCochera, esquemaSalidaRegistrada } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { abrirTurno, turnoActual } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { configurarCochera, cuentaDeSalida, registrarIngreso, registrarSalida, verCochera } from "../../../apps/api/src/application/casos-de-uso/cochera/cochera";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { usuarioDePrueba } from "./dobles";
import { AHORA, en, preparar } from "./escenario-reservas";

const minutos = (cuantos: number) => new Date(AHORA.getTime() + cuantos * 60_000);

/** 20 espacios a S/ 3 la hora y 2 horas gratis con reserva; el garitero con su turno de caja abierto. */
async function conCochera() {
  const base = await preparar();
  base.reloj.ahora = new Date(AHORA);
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const garitero = usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" });
  base.usuarios.push(garitero);
  await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
  const gariteroCtx = base.como(garitero, "garitero");
  await configurarCochera({ espacios: 20, tarifaHora: 300, horasGratis: 2, activa: true }, admin, base.deps);
  const entrar = (placa: string, extra: { id?: string; reservaId?: string | null; tipo?: "auto" | "moto" | "otro" } = {}) =>
    registrarIngreso({ id: extra.id ?? crypto.randomUUID(), placa, tipo: extra.tipo ?? "auto", reservaId: extra.reservaId }, gariteroCtx, base.deps, AHORA);
  return { ...base, adminCtx: admin, garitero, gariteroCtx, entrar };
}

describe("cochera (US6)", () => {
  it("20 espacios a S/ 3: ABC-123 entra, quedan 19, sale a las 2 h 10 min y paga S/ 9 en efectivo (prueba independiente de la US6)", async () => {
    const { deps, gariteroCtx, entrar, sala } = await conCochera();
    await abrirTurno(2_000, gariteroCtx, deps, AHORA);
    sala.avisos.length = 0;

    const estadia = await entrar("abc-123");
    expect(estadia).toMatchObject({ placa: "ABC123", tipo: "auto", salida: null, reserva: null });
    expect(esquemaCochera.parse(await verCochera(gariteroCtx, deps))).toMatchObject({ ocupados: 1, libres: 19, adentro: [{ placa: "ABC123" }] });
    expect(sala.avisos.map(({ aviso }) => aviso.tipo)).toEqual(["cochera"]);

    expect(await cuentaDeSalida(estadia.id, gariteroCtx, deps, minutos(130))).toEqual({ minutos: 130, horas: 3, horasGratis: 0, monto: 900 });
    const salida = esquemaSalidaRegistrada.parse(await registrarSalida(estadia.id, { medio: "efectivo", recibido: 1_000 }, gariteroCtx, deps, minutos(130)));
    expect(salida).toMatchObject({ estadia: { minutos: 130, monto: 900, medio: "efectivo" }, vuelto: 100 });
    expect((await turnoActual(gariteroCtx, deps, minutos(131)))?.esperado.efectivo).toBe(2_900);
    expect(await verCochera(gariteroCtx, deps)).toMatchObject({ ocupados: 0, libres: 20 });
    expect(sala.avisos.map(({ aviso }) => aviso.tipo)).toEqual(["cochera", "cochera", "caja"]);

    // Repetir la salida (doble toque) no cobra otra vez.
    expect(await registrarSalida(estadia.id, { medio: "efectivo", recibido: 1_000 }, gariteroCtx, deps, minutos(140))).toMatchObject({ estadia: { monto: 900 }, vuelto: null });
    expect((await turnoActual(gariteroCtx, deps, minutos(141)))?.esperado.efectivo).toBe(2_900);
    await expect(cuentaDeSalida(estadia.id, gariteroCtx, deps, minutos(150))).rejects.toMatchObject({ codigo: "transicion_invalida" });
  });

  it("no entra con la cochera llena, con la placa adentro ni inactiva; repetir el ingreso no ocupa otro espacio", async () => {
    const { deps, adminCtx, entrar } = await conCochera();
    await configurarCochera({ espacios: 2, tarifaHora: 300, horasGratis: 2, activa: true }, adminCtx, deps);
    const id = crypto.randomUUID();
    await entrar("ABC123", { id });
    expect(await entrar("ABC123", { id })).toMatchObject({ placa: "ABC123" });
    await expect(entrar("abc 123")).rejects.toThrow("ya está adentro");
    await entrar("XYZ789", { tipo: "moto" });
    await expect(entrar("QWE456")).rejects.toThrow("llena");
    expect((await verCochera(adminCtx, deps)).ocupados).toBe(2);

    await expect(configurarCochera({ espacios: 1, tarifaHora: 300, horasGratis: 2, activa: true }, adminCtx, deps)).rejects.toThrow("no puedes dejar menos espacios");
    await configurarCochera({ espacios: 5, tarifaHora: 300, horasGratis: 2, activa: false }, adminCtx, deps);
    await expect(entrar("QWE456")).rejects.toThrow("no está activa");
  });

  it("con una reserva pagada de hoy descuenta las horas gratis; dentro de ellas sale sin cobro y sin turno", async () => {
    const { deps, anaCtx, cancha, entrar, gariteroCtx, reservasDe, empresa } = await conCocheraConCliente();
    const reserva = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-01-06"), turnos: 1 }, anaCtx, deps, AHORA);
    const pagada = reservasDe(empresa).reservas.find(({ id }) => id === reserva.id);
    if (pagada) pagada.estado = "pagada";

    const corta = await entrar("ABC123", { reservaId: reserva.id });
    expect(corta.reserva).toMatch(/^ana · 19:00$/);
    // 1 h 30 min con 2 horas gratis: no paga y sale aunque no tenga turno de caja.
    expect(await registrarSalida(corta.id, {}, gariteroCtx, deps, minutos(90))).toMatchObject({ estadia: { monto: 0, medio: null } });

    const larga = await entrar("ABC123", { reservaId: reserva.id });
    expect(await cuentaDeSalida(larga.id, gariteroCtx, deps, minutos(190))).toEqual({ minutos: 190, horas: 4, horasGratis: 2, monto: 600 });
    // Con monto y sin turno: no sale hasta abrir su turno.
    await expect(registrarSalida(larga.id, { medio: "yape", operacion: "123456" }, gariteroCtx, deps, minutos(190))).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    expect((await verCochera(gariteroCtx, deps)).ocupados).toBe(1);
    await abrirTurno(0, gariteroCtx, deps, AHORA);
    await expect(registrarSalida(larga.id, {}, gariteroCtx, deps, minutos(190))).rejects.toThrow("medio de pago");
    expect(await registrarSalida(larga.id, { medio: "yape", operacion: "123456" }, gariteroCtx, deps, minutos(190))).toMatchObject({ estadia: { monto: 600, medio: "yape" }, vuelto: null });
    expect((await turnoActual(gariteroCtx, deps, minutos(191)))?.esperado.yape).toBe(600);

    // Una reserva de otro día no da horas gratis.
    const manana = await separarTurnos({ canchaId: cancha.id, inicio: en("19:00", "2030-01-07"), turnos: 1 }, anaCtx, deps, AHORA);
    await expect(entrar("XYZ789", { reservaId: manana.id })).rejects.toThrow("no es de hoy");
  });

  it("permisos: el admin configura; garitero y admin atienden; cajero y cliente no entran", async () => {
    const { deps, adminCtx, gariteroCtx, como, cajero, ana } = await conCochera();
    await expect(configurarCochera({ espacios: 5, tarifaHora: 0, horasGratis: 0, activa: true }, gariteroCtx, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    for (const contexto of [como(cajero, "cajero"), como(ana)]) {
      await expect(verCochera(contexto, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
      await expect(registrarIngreso({ id: crypto.randomUUID(), placa: "ABC123", tipo: "auto" }, contexto, deps, AHORA)).rejects.toMatchObject({ codigo: "sin_permiso" });
    }
    expect(await registrarIngreso({ id: crypto.randomUUID(), placa: "ABC123", tipo: "auto" }, adminCtx, deps, AHORA)).toMatchObject({ placa: "ABC123" });
  });
});

async function conCocheraConCliente() {
  const base = await conCochera();
  return { ...base, anaCtx: base.como(base.ana) };
}
