import { esquemaPuerta, esquemaResultadoIngreso } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { abrirTurno } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { registrarClienteMostrador, reservarEnMostrador } from "../../../apps/api/src/application/casos-de-uso/caja/mostrador";
import { anularEntrada, listarEntradas } from "../../../apps/api/src/application/casos-de-uso/eventos/entradas";
import { validarEntrada, verPuerta } from "../../../apps/api/src/application/casos-de-uso/eventos/puerta";
import { agendaDelDia } from "../../../apps/api/src/application/casos-de-uso/reservas/agenda";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { conConcierto } from "./escenario-entradas";
import { AHORA, en } from "./escenario-reservas";

/** El día del concierto (2030-02-09) a las 8 p. m. de Lima, y el día antes. */
const NOCHE = new Date("2030-02-09T20:00:00-05:00");
const VISPERA = new Date("2030-02-08T20:00:00-05:00");

/** Un concierto confirmado con 2 General y 1 VIP. */
async function enLaPuerta() {
  const base = await conConcierto();
  await base.confirmar();
  await base.generar([{ nombre: "General", cantidad: 2 }, { nombre: "VIP", cantidad: 1 }]);
  const entradas = await listarEntradas(base.concierto.id, base.adminCtx, base.deps);
  // El reloj de los dobles marca la hora de uso: la noche del concierto.
  base.reloj.ahora = NOCHE;
  const codigo = (tipo: string, indice = 0) => (entradas.filter((entrada) => entrada.tipo === tipo)[indice] as { codigo: string; id: string });
  const validar = (texto: string, ahora = NOCHE, contexto = base.gariteroCtx, eventoId: string | undefined = base.concierto.id) =>
    validarEntrada({ codigo: texto, eventoId }, contexto, base.deps, ahora);
  return { ...base, entradas, codigo, validar };
}

describe("validar en la puerta (FR-019, FR-020)", () => {
  it("una VIP válida entra y queda usada; escanearla otra vez dice a qué hora se usó (prueba independiente de la US5)", async () => {
    const { validar, codigo, sala, concierto, empresa } = await enLaPuerta();
    sala.avisos.length = 0;

    const primera = esquemaResultadoIngreso.parse(await validar(codigo("VIP").codigo));
    expect(primera).toEqual({ resultado: "valida", tipo: "VIP", evento: `Concierto de ana · 2030-02-09`, usadaEn: null });
    expect(sala.avisos).toEqual([{ empresaId: empresa.id, aviso: { tipo: "aforo", eventoId: concierto.id } }]);

    const otra = await validar(codigo("VIP").codigo, new Date(NOCHE.getTime() + 60_000));
    expect(otra).toMatchObject({ resultado: "usada", tipo: "VIP", usadaEn: NOCHE.toISOString() });
  });

  it("lo digitado con minúsculas y guiones da el mismo resultado; un código que no existe se rechaza", async () => {
    const { validar, codigo, eventosDe, empresa } = await enLaPuerta();
    const general = codigo("General").codigo;
    const digitado = `${general.slice(0, 4)}-${general.slice(4, 8)} ${general.slice(8)}`.toLowerCase();

    expect((await validar(digitado)).resultado).toBe("valida");
    expect(await validar("NO-EXISTE")).toEqual({ resultado: "no_existe", tipo: null, evento: null, usadaEn: null });
    expect(await validar("0000000000000000")).toMatchObject({ resultado: "no_existe" });
    expect(eventosDe(empresa).ingresos.map(({ resultado }) => resultado)).toEqual(["valida", "no_existe", "no_existe"]);
  });

  it("rechaza las anuladas, las de otra fecha y las de otro evento", async () => {
    const { validar, codigo, adminCtx, deps } = await enLaPuerta();
    await anularEntrada(codigo("General", 1).id, { motivo: "Duplicada" }, adminCtx, deps);

    expect((await validar(codigo("General", 1).codigo)).resultado).toBe("anulada");
    expect((await validar(codigo("General").codigo, VISPERA)).resultado).toBe("otra_fecha");
    expect((await validar(codigo("General").codigo, NOCHE, undefined, crypto.randomUUID())).resultado).toBe("otro_evento");
    // Ninguno de esos intentos la gastó: sigue sirviendo en su puerta y en su día.
    expect((await validar(codigo("General").codigo)).resultado).toBe("valida");
  });

  it("solo la puerta y el admin validan", async () => {
    const { validar, codigo, caja, como, ana } = await enLaPuerta();
    await expect(validar(codigo("VIP").codigo, NOCHE, caja)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(validar(codigo("VIP").codigo, NOCHE, como(ana))).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
});

describe("el concierto de hoy (FR-021)", () => {
  it("el día del concierto la puerta lo ve con su aforo; otro día no hay escáner", async () => {
    const { gariteroCtx, deps, concierto, validar, codigo } = await enLaPuerta();
    await validar(codigo("VIP").codigo);

    const hoy = esquemaPuerta.parse(await verPuerta(gariteroCtx, deps, NOCHE));
    expect(hoy.concierto).toEqual({ id: concierto.id, nombre: "Concierto de ana · 2030-02-09", primerDia: "2030-02-09", ultimoDia: "2030-02-09" });
    expect(hoy.aforo?.total).toEqual({ generadas: 3, usadas: 1, anuladas: 0, disponibles: 2 });
    expect(await verPuerta(gariteroCtx, deps, VISPERA)).toEqual({ concierto: null, aforo: null, proximo: hoy.concierto });
    expect(await verPuerta(gariteroCtx, deps, new Date("2030-02-10T20:00:00-05:00"))).toEqual({ concierto: null, aforo: null, proximo: null });
  });
});

describe("reservas de hoy para el garitero (RF-GAR-04)", () => {
  it("busca por DNI o nombre y no ve montos, contactos ni acciones", async () => {
    const base = await conConcierto();
    const { deps, caja, gariteroCtx, como, ana, cancha } = base;
    await abrirTurno(5_000, caja, deps, AHORA).catch(() => undefined);
    const luis = await registrarClienteMostrador({ dni: "45678912", nombre: "Luis Quispe", celular: "987111222", correo: null }, caja, deps);
    await reservarEnMostrador({ id: crypto.randomUUID(), canchaId: cancha.id, inicio: en("19:00"), turnos: 1, clienteId: luis.id, medio: "efectivo", recibido: 10_000 }, caja, deps, AHORA);
    await separarTurnos({ canchaId: cancha.id, inicio: en("20:00"), turnos: 1 }, como(ana), deps, AHORA);

    const nombres = async (buscar: string, contexto = gariteroCtx) => (await agendaDelDia("2030-01-07", contexto, deps, AHORA, buscar)).reservas.map((reserva) => reserva.cliente?.nombre);
    expect(await nombres("")).toEqual(["Luis Quispe", ana.nombre]);
    expect(await nombres("4567")).toEqual(["Luis Quispe"]);
    expect(await nombres("quispe")).toEqual(["Luis Quispe"]);
    expect(await nombres(ana.nombre.slice(0, 3).toUpperCase())).toEqual([ana.nombre]);
    expect(await nombres("99999999")).toEqual([]);

    const [vista] = (await agendaDelDia("2030-01-07", gariteroCtx, deps, AHORA, "45678912")).reservas;
    expect(vista).toMatchObject({ monto: 0, pago: null, acciones: null, cliente: { nombre: "Luis Quispe", correo: null, celular: null } });
    const [paraCaja] = (await agendaDelDia("2030-01-07", caja, deps, AHORA, "45678912")).reservas;
    expect(paraCaja).toMatchObject({ monto: 9_000, cliente: { celular: "987111222" } });
  });
});

describe("rutas de la puerta", () => {
  it("cada rol contra cada ruta: el garitero ve la puerta y valida; caja y clientes no", async () => {
    const base = await enLaPuerta();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const pedir = (ruta: string, cookie = "", method = "GET", body?: unknown) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ingresar = async (correo: string) =>
      (await app.request("/api/acceso/ingresar", { method: "POST", headers: { host: "canchas.localhost", "content-type": "application/json" }, body: JSON.stringify({ correo, clave: "clave" }) })).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";

    expect((await pedir("/api/puerta")).status).toBe(401);
    const garitero = await ingresar(base.garitero.correo);
    const cajero = await ingresar(base.cajero.correo);
    const ana = await ingresar(base.ana.correo);

    expect((await pedir("/api/puerta", garitero)).status).toBe(200);
    expect((await pedir("/api/puerta", cajero)).status).toBe(403);
    expect((await pedir("/api/puerta/validar", ana, "POST", { codigo: "ABC" })).status).toBe(403);
    expect((await pedir("/api/puerta/validar", cajero, "POST", { codigo: "ABC" })).status).toBe(403);
    expect((await pedir("/api/puerta/validar", garitero, "POST", { codigo: "" })).status).toBe(422);
    const respuesta = await pedir("/api/puerta/validar", garitero, "POST", { codigo: base.codigo("VIP").codigo });
    expect(respuesta.status).toBe(200);
    expect(((await respuesta.json()) as { resultado: string }).resultado).toMatch(/valida|otra_fecha/);
    expect((await pedir("/api/agenda?fecha=2030-01-07&buscar=4567", garitero)).status).toBe(200);
  });
});
