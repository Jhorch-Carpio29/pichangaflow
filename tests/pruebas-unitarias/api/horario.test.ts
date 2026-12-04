import { esquemaDiaTurnos, type DatosCancha, type Horario, type Tarifa } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import {
  consultarTurnos,
  copiarTarifas,
  guardarHorario,
  guardarTarifas,
  obtenerHorario,
  obtenerTarifas,
} from "../../../apps/api/src/application/casos-de-uso/complejo/horario";
import { hoyEnLima } from "../../../apps/api/src/domain/complejo/turnos";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

const LUNES = "2026-12-07";
const MARTES = "2026-12-08";

const CANCHA: DatosCancha = { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 };

const TARIFAS: Tarifa[] = [
  { dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "18:00", precio: 6000 },
  { dias: [1, 2, 3, 4, 5, 6, 7], desde: "18:00", hasta: "24:00", precio: 9000 },
];

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = { empresa, usuario: ADMIN };
  const uno = await crearCancha(CANCHA, contexto, dobles.deps);
  const dos = await crearCancha({ ...CANCHA, nombre: "Dos" }, contexto, dobles.deps);
  return { ...dobles, empresa, contexto, uno, dos };
}

describe("horario y tarifas", () => {
  it("sin guardar, el horario es de 08:00 a 23:00 todos los días; al guardar se audita", async () => {
    const { deps, empresa, contexto, complejoDe } = await preparar();
    const horario = await obtenerHorario(empresa, deps);
    expect(horario.dias.every((dia) => dia.abre && dia.apertura === "08:00" && dia.cierre === "23:00")).toBe(true);

    const nuevo: Horario = { duracionTurno: 90, dias: horario.dias.map((dia) => (dia.dia === 7 ? { ...dia, abre: false } : dia)) };
    await guardarHorario(nuevo, contexto, deps);

    expect(await obtenerHorario(empresa, deps)).toEqual(nuevo);
    expect(complejoDe(empresa).datos.auditoria.at(-1)?.accion).toBe("horario.editar");
  });

  it("cambiar el horario o las tarifas avisa en vivo a todos los días (US5)", async () => {
    const { deps, empresa, contexto, uno, sala, disponibilidades } = await preparar();
    disponibilidades.set(`${empresa.id}:${hoyEnLima(new Date())}`, { viejo: true });
    sala.avisos.length = 0;

    await guardarHorario(await obtenerHorario(empresa, deps), contexto, deps);
    await guardarTarifas(uno.id, { tarifas: TARIFAS, precioFeriado: 12000 }, contexto, deps);

    expect(disponibilidades.size).toBe(0);
    expect(sala.avisos).toEqual([
      { empresaId: empresa.id, aviso: { tipo: "disponibilidad" } },
      { empresaId: empresa.id, aviso: { tipo: "disponibilidad" } },
    ]);
  });

  it("guarda tarifas sin cruces y rechaza las que se cruzan", async () => {
    const { deps, empresa, contexto, uno } = await preparar();

    await guardarTarifas(uno.id, { tarifas: TARIFAS, precioFeriado: 12000 }, contexto, deps);
    expect(await obtenerTarifas(uno.id, empresa, deps)).toEqual({ tarifas: TARIFAS, precioFeriado: 12000 });

    const cruzadas = [...TARIFAS, { dias: [1], desde: "17:00", hasta: "19:00", precio: 7000 }] as Tarifa[];
    await expect(guardarTarifas(uno.id, { tarifas: cruzadas, precioFeriado: null }, contexto, deps)).rejects.toThrow(/Lunes/);
    await expect(obtenerTarifas(crypto.randomUUID(), empresa, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("copia las tarifas a otras canchas", async () => {
    const { deps, empresa, contexto, uno, dos } = await preparar();
    await guardarTarifas(uno.id, { tarifas: TARIFAS, precioFeriado: 12000 }, contexto, deps);

    await copiarTarifas(uno.id, [dos.id, uno.id], contexto, deps);

    expect(await obtenerTarifas(dos.id, empresa, deps)).toEqual({ tarifas: TARIFAS, precioFeriado: 12000 });
    await expect(copiarTarifas(uno.id, [crypto.randomUUID()], contexto, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("consultar turnos", () => {
  it("reúne horario, tarifas, feriados, cierres y bloqueos", async () => {
    const { deps, empresa, contexto, uno, dos, feriadosNacionales, calendario } = await preparar();
    await guardarTarifas(uno.id, { tarifas: TARIFAS, precioFeriado: 12000 }, contexto, deps);
    feriadosNacionales.push({ fecha: MARTES, nombre: "Inmaculada Concepción" });
    calendario.bloqueos.push({ id: "b1", canchaId: dos.id, inicio: new Date(`${LUNES}T10:00:00-05:00`), fin: new Date(`${LUNES}T11:00:00-05:00`), motivo: "Riego" });

    const lunes = await consultarTurnos(LUNES, undefined, empresa, deps);
    expect(esquemaDiaTurnos.safeParse(lunes).success).toBe(true);
    expect(lunes.turnos).toHaveLength(30);
    expect(lunes.turnos.find((turno) => turno.canchaId === uno.id && turno.inicio.includes("T19:00"))?.precio).toBe(9000);
    expect(lunes.turnos.find((turno) => turno.canchaId === dos.id && turno.inicio.includes("T10:00"))).toMatchObject({ estado: "bloqueado", motivo: "Riego" });
    expect(lunes.turnos.filter((turno) => turno.canchaId === dos.id && turno.estado === "sin_precio")).toHaveLength(14);

    const martes = await consultarTurnos(MARTES, uno.id, empresa, deps);
    expect(martes).toMatchObject({ feriado: "Inmaculada Concepción", cerrado: false });
    expect(martes.turnos.every((turno) => turno.precio === 12000)).toBe(true);
  });

  it("un feriado cerrado y un cierre propio dejan el día sin turnos", async () => {
    const { deps, empresa, feriadosNacionales, calendario } = await preparar();
    feriadosNacionales.push({ fecha: MARTES, nombre: "Inmaculada Concepción" });
    calendario.especiales.push({ fecha: MARTES, tipo: "feriado_cerrado", motivo: null }, { fecha: LUNES, tipo: "cierre_propio", motivo: "Inventario" });

    expect(await consultarTurnos(MARTES, undefined, empresa, deps)).toMatchObject({ cerrado: true, motivo: "Cerrado por feriado: Inmaculada Concepción", feriado: null, turnos: [] });
    expect(await consultarTurnos(LUNES, undefined, empresa, deps)).toMatchObject({ cerrado: true, motivo: "Inventario" });
  });

  it("avisa si la cancha pedida no existe", async () => {
    const { deps, empresa } = await preparar();
    await expect(consultarTurnos(LUNES, crypto.randomUUID(), empresa, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("rutas de horario, tarifas y turnos", () => {
  async function crearEntorno() {
    const admin = usuarioDePrueba("dueno@ejemplo.pe", { hashClave: "hash:clave" });
    const cajero = usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave" });
    const cliente = usuarioDePrueba("jugador@ejemplo.pe", { hashClave: "hash:clave" });
    const dobles = crearDobles({ usuarios: [ADMIN, admin, cajero, cliente] });
    const empresa = await dobles.empresaActiva("canchas");
    await dobles.deps.membresias.guardar({ usuarioId: admin.id, empresaId: empresa.id, rol: "admin_empresa" });
    await dobles.deps.membresias.guardar({ usuarioId: cajero.id, empresaId: empresa.id, rol: "cajero" });
    const cancha = await crearCancha(CANCHA, { empresa, usuario: admin }, dobles.deps);

    const app = crearApp({
      verificadorPara: () => ({ estaDisponible: async () => true }),
      abrirDependencias: () => dobles.deps,
      confiaHostReenviado: () => false,
    });

    const ingresar = async (correo: string) => {
      const respuesta = await app.request("/api/acceso/ingresar", {
        method: "POST",
        headers: { host: "canchas.localhost", "content-type": "application/json" },
        body: JSON.stringify({ correo, clave: "clave" }),
      });
      return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
    };

    const pedir = (ruta: string, cookie: string, method = "GET", cuerpo?: object) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });

    return { admin, cajero, cliente, cancha, ingresar, pedir };
  }

  it("el cajero consulta horario, tarifas y turnos, pero no los cambia", async () => {
    const { cajero, cancha, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cajero.correo);

    expect((await pedir("/api/horario", cookie)).status).toBe(200);
    expect((await pedir(`/api/canchas/${cancha.id}/tarifas`, cookie)).status).toBe(200);
    expect((await pedir(`/api/turnos?fecha=${LUNES}`, cookie)).status).toBe(200);
    expect((await pedir("/api/horario", cookie, "PUT", {})).status).toBe(403);
    expect((await pedir(`/api/canchas/${cancha.id}/tarifas`, cookie, "PUT", { tarifas: [], precioFeriado: null })).status).toBe(403);
    expect((await pedir(`/api/canchas/${cancha.id}/tarifas/copiar`, cookie, "POST", { destinos: [cancha.id] })).status).toBe(403);
  });

  it("un cliente no entra", async () => {
    const { cliente, ingresar, pedir } = await crearEntorno();
    expect((await pedir("/api/horario", await ingresar(cliente.correo))).status).toBe(403);
  });

  it("el admin guarda horario y tarifas, y ve los turnos con su precio", async () => {
    const { admin, cancha, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);
    const horario = (await (await pedir("/api/horario", cookie)).json()) as Horario;

    expect((await pedir("/api/horario", cookie, "PUT", { ...horario, duracionTurno: 90 })).status).toBe(204);
    expect((await pedir(`/api/canchas/${cancha.id}/tarifas`, cookie, "PUT", { tarifas: TARIFAS, precioFeriado: null })).status).toBe(204);

    const turnos = (await (await pedir(`/api/turnos?fecha=${LUNES}&cancha=${cancha.id}`, cookie)).json()) as { turnos: { precio: number }[] };
    expect(turnos.turnos).toHaveLength(10);
    expect(turnos.turnos[0]?.precio).toBe(6000);
  });

  it("responde 422 con franjas cruzadas o una fecha inválida", async () => {
    const { admin, cancha, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);
    const cruzadas = [...TARIFAS, { dias: [1], desde: "17:00", hasta: "19:00", precio: 7000 }];

    const respuesta = await pedir(`/api/canchas/${cancha.id}/tarifas`, cookie, "PUT", { tarifas: cruzadas, precioFeriado: null });
    expect(respuesta.status).toBe(422);
    expect(((await respuesta.json()) as { mensaje: string }).mensaje).toContain("Lunes: 08:00–18:00 y 17:00–19:00");
    expect((await pedir("/api/turnos?fecha=07-12-2026", cookie)).status).toBe(422);
  });
});
