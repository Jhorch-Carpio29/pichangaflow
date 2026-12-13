import { esquemaDisponibilidad, type DatosCancha } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { cambiarEstadoCancha, crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { guardarTarifas } from "../../../apps/api/src/application/casos-de-uso/complejo/horario";
import { guardarPerfil } from "../../../apps/api/src/application/casos-de-uso/complejo/perfil";
import { cambiarQrMedioPago, guardarMedioPago, guardarPoliticas } from "../../../apps/api/src/application/casos-de-uso/complejo/politicas";
import { consultarDisponibilidad } from "../../../apps/api/src/application/casos-de-uso/reservas/disponibilidad";
import { vencerSeparaciones } from "../../../apps/api/src/application/casos-de-uso/reservas/vencer";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { crearTareasProgramadas, CADA_MINUTO } from "../../../apps/api/src/interface/programadas";
import { ADMIN, crearDobles } from "./dobles";

// 2030-01-07 es lunes.
const FECHA = "2030-01-07";
const AHORA = new Date("2030-01-06T10:00:00-05:00");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const CANCHA: DatosCancha = { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 };
const CLIENTE = { usuarioId: crypto.randomUUID(), nombre: "Ana", correo: "ana@ejemplo.pe", celular: null };

const en = (hora: string) => new Date(`${FECHA}T${hora}:00-05:00`);

async function preparar() {
  const dobles = crearDobles();
  dobles.reloj.ahora = AHORA;
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = { empresa, usuario: ADMIN };
  const uno = await crearCancha(CANCHA, contexto, dobles.deps);
  const dos = await crearCancha({ ...CANCHA, nombre: "Dos" }, contexto, dobles.deps);
  for (const cancha of [uno, dos]) {
    await guardarTarifas(cancha.id, { tarifas: [{ dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "24:00", precio: 6000 }], precioFeriado: null }, contexto, dobles.deps);
  }
  const reservas = dobles.deps.reservasDe(empresa);
  return { ...dobles, empresa, contexto, uno, dos, reservas };
}

describe("disponibilidad pública (RF-RES-02, RF-RES-03)", () => {
  it("marca en proceso y reservado según las reservas activas", async () => {
    const { deps, empresa, uno, dos, reservas } = await preparar();
    const separada = await reservas.separar({ canchaId: uno.id, inicio: en("19:00"), fin: en("21:00"), turnos: 2, monto: 12000, venceEn: new Date(AHORA.getTime() + 300_000), cliente: CLIENTE });
    const pagada = await reservas.separar({ canchaId: dos.id, inicio: en("10:00"), fin: en("11:00"), turnos: 1, monto: 6000, venceEn: new Date(AHORA.getTime() + 300_000), cliente: CLIENTE });
    await reservas.registrarCaptura(pagada.id, { medio: "yape", monto: 6000, capturaClave: "c", numeroOperacion: null }, CLIENTE.usuarioId);
    await reservas.decidir(pagada.id, { estado: "pagada", usuarioId: ADMIN.id, motivo: null });

    const dia = await consultarDisponibilidad(FECHA, empresa, deps, AHORA);
    const estado = (canchaId: string, hora: string) => dia.turnos.find((turno) => turno.canchaId === canchaId && turno.inicio.includes(`T${hora}`))?.estado;

    expect(esquemaDisponibilidad.safeParse(dia).success).toBe(true);
    expect([estado(uno.id, "19:00"), estado(uno.id, "20:00"), estado(uno.id, "21:00"), estado(dos.id, "10:00")]).toEqual(["en_proceso", "en_proceso", "disponible", "reservado"]);
    expect(separada.estado).toBe("separada");
  });

  it("dice si se vende en línea, el WhatsApp y desde y hasta cuándo se puede separar", async () => {
    const { deps, empresa, contexto } = await preparar();
    await guardarPoliticas({ separacionMin: 5, avisoPagoMin: 30, anticipacionMinHoras: 2, anticipacionMaxDias: 7, cancelacionHoras: 24, adelantoEventoPct: 50, plazoAdelantoDias: 3 }, contexto, deps);
    await guardarPerfil({ nombre: "Canchas Lima", descripcion: null, direccion: null, latitud: null, longitud: null, telefono: null, whatsapp: "987654321", horarioAtencion: null, servicios: [] }, contexto, deps);

    const sinMedios = await consultarDisponibilidad(FECHA, empresa, deps, AHORA);
    expect(sinMedios).toMatchObject({ seVendeEnLinea: false, whatsapp: "987654321", separableDesde: "2030-01-06T17:00:00.000Z", separableHasta: "2030-01-13T15:00:00.000Z" });

    await cambiarQrMedioPago("yape", PNG, contexto, deps);
    await guardarMedioPago("yape", { numero: "987654321", titular: "Canchas Lima", activo: true }, contexto, deps);
    await deps.cacheDisponibilidad.olvidar(empresa.id, [FECHA]);
    expect((await consultarDisponibilidad(FECHA, empresa, deps, AHORA)).seVendeEnLinea).toBe(true);
  });

  it("guarda la respuesta un momento y una cancha desactivada no aparece", async () => {
    const { deps, empresa, contexto, dos, disponibilidades } = await preparar();

    await consultarDisponibilidad(FECHA, empresa, deps, AHORA);
    expect(disponibilidades.has(`${empresa.id}:${FECHA}`)).toBe(true);

    await cambiarEstadoCancha(dos.id, "inactiva", contexto, deps);
    await deps.cacheDisponibilidad.olvidar(empresa.id, [FECHA]);
    const dia = await consultarDisponibilidad(FECHA, empresa, deps, AHORA);
    expect(dia.turnos.some((turno) => turno.canchaId === dos.id)).toBe(false);
  });
});

describe("vencer separaciones (RF-PAG-03)", () => {
  it("vence las separaciones pasadas, borra la caché y avisa en vivo sin datos personales", async () => {
    const { deps, empresa, uno, reservas, reloj, sala, disponibilidades } = await preparar();
    const separada = await reservas.separar({ canchaId: uno.id, inicio: en("19:00"), fin: en("20:00"), turnos: 1, monto: 6000, venceEn: new Date(AHORA.getTime() + 300_000), cliente: CLIENTE });
    await consultarDisponibilidad(FECHA, empresa, deps, AHORA);
    sala.avisos.length = 0;

    expect(await vencerSeparaciones(deps)).toBe(0);

    reloj.ahora = new Date(AHORA.getTime() + 301_000);
    expect(await vencerSeparaciones(deps)).toBe(1);
    expect((await reservas.buscar(separada.id))?.estado).toBe("vencida");
    expect(disponibilidades.has(`${empresa.id}:${FECHA}`)).toBe(false);
    expect(sala.avisos).toEqual([
      { empresaId: empresa.id, aviso: { tipo: "disponibilidad", fecha: FECHA } },
      { empresaId: empresa.id, aviso: { tipo: "reserva", reservaId: separada.id } },
    ]);
    expect(JSON.stringify(sala.avisos)).not.toContain("ana@ejemplo.pe");
  });

  it("un problema en una empresa no detiene a las demás, y la tarea de cada minuto vence", async () => {
    const { deps, empresaActiva, reloj, estado } = await preparar();
    const otra = await empresaActiva("otra");
    const original = deps.reservasDe;
    deps.reservasDe = (empresa) => (empresa.id === otra.id ? { ...original(empresa), vencerSeparaciones: async () => Promise.reject(new Error("caída")) } : original(empresa));
    const errores: unknown[] = [];
    const consola = console.error;
    console.error = (...datos: unknown[]) => void errores.push(datos);

    try {
      reloj.ahora = new Date(AHORA.getTime() + 999_000);
      await crearTareasProgramadas(() => deps, () => (subdominio: string) => `https://${subdominio}.pichangaflow.online`)({ cron: CADA_MINUTO }, {});
      expect(errores).toHaveLength(1);
      expect(estado.cerrada).toBe(true);
    } finally {
      console.error = consola;
    }
  });
});

describe("ruta de disponibilidad", () => {
  it("responde sin sesión y sin guardar en el navegador; 422 con una fecha inválida", async () => {
    const { deps } = await preparar();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => deps, confiaHostReenviado: () => false });

    const respuesta = await app.request(`/api/publico/disponibilidad?fecha=${FECHA}`, { headers: { host: "canchas.localhost" } });
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("cache-control")).toBe("no-store");
    // 018: la primera sale de la base y la segunda de Redis; se ve en la respuesta.
    expect(respuesta.headers.get("x-cache-redis")).toBe("MISS");
    expect(respuesta.headers.get("server-timing")).toMatch(/^back;dur=\d+$/);
    const segunda = await app.request(`/api/publico/disponibilidad?fecha=${FECHA}`, { headers: { host: "canchas.localhost" } });
    expect(segunda.headers.get("x-cache-redis")).toBe("HIT");
    expect((await app.request("/api/publico/disponibilidad?fecha=7-1-2030", { headers: { host: "canchas.localhost" } })).status).toBe(422);
  });

  it("la conexión en vivo exige WebSocket y un complejo existente", async () => {
    const { deps } = await preparar();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => deps, confiaHostReenviado: () => false });

    expect((await app.request("/api/en-vivo", { headers: { host: "canchas.localhost" } })).status).toBe(426);
    expect((await app.request("/api/en-vivo", { headers: { host: "otro.localhost", upgrade: "websocket" } })).status).toBe(404);
    expect((await app.request("/api/en-vivo", { headers: { host: "canchas.localhost", upgrade: "websocket" } })).status).toBe(503);
  });
});
