import { esquemaCalendario, esquemaNuevoBloqueo, type DatosCancha } from "@pichangaflow/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  agregarCierre,
  cambiarFeriado,
  cargarFeriados,
  crearBloqueo,
  listarBloqueos,
  obtenerCalendario,
  quitarBloqueo,
  quitarCierre,
} from "../../../apps/api/src/application/casos-de-uso/complejo/calendario";
import { crearCancha } from "../../../apps/api/src/application/casos-de-uso/complejo/canchas";
import { consultarTurnos } from "../../../apps/api/src/application/casos-de-uso/complejo/horario";
import { hoyEnLima } from "../../../apps/api/src/domain/complejo/turnos";
import { FeriadosNagerDate } from "../../../apps/api/src/infrastructure/feriados/nager-date";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { crearTareasProgramadas } from "../../../apps/api/src/interface/programadas";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

/** "Ahora" fijo: 3 de diciembre de 2026, 10:00 en Lima. */
const AHORA = new Date("2026-12-03T10:00:00-05:00");

const CANCHA: DatosCancha = { nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14 };

async function preparar() {
  const dobles = crearDobles();
  const empresa = await dobles.empresaActiva("canchas");
  const contexto = { empresa, usuario: ADMIN };
  return { ...dobles, empresa, contexto };
}

afterEach(() => vi.restoreAllMocks());

describe("carga de feriados (RF-EXT-03)", () => {
  it("la fecha de hoy es la de Lima, no la del servidor", () => {
    expect(hoyEnLima(new Date("2026-12-04T03:00:00Z"))).toBe("2026-12-03");
  });

  it("carga el año actual y el siguiente, y no los repite", async () => {
    const { deps, fuente, feriadosNacionales } = await preparar();

    expect(await cargarFeriados(deps, AHORA)).toEqual([
      { anio: 2026, nuevos: 2, error: null },
      { anio: 2027, nuevos: 2, error: null },
    ]);
    expect(await cargarFeriados(deps, AHORA)).toEqual([
      { anio: 2026, nuevos: 0, error: null },
      { anio: 2027, nuevos: 0, error: null },
    ]);
    expect(fuente.pedidos).toEqual([2026, 2027]);
    expect(feriadosNacionales).toHaveLength(4);
  });

  it("si el servicio falla no rompe nada y lo intenta otra vez después", async () => {
    const { deps, fuente } = await preparar();
    fuente.falla = true;

    expect(await cargarFeriados(deps, AHORA)).toEqual([
      { anio: 2026, nuevos: 0, error: "Nager.Date no responde" },
      { anio: 2027, nuevos: 0, error: "Nager.Date no responde" },
    ]);

    fuente.falla = false;
    expect((await cargarFeriados(deps, AHORA)).map(({ nuevos }) => nuevos)).toEqual([2, 2]);
  });

  it("el adaptador de Nager.Date pide el año del Perú y descarta los feriados regionales", async () => {
    const pedidos: string[] = [];
    const pedir = (async (url: string) => {
      pedidos.push(url);
      return Response.json([
        { date: "2026-07-28", localName: "Fiestas Patrias", global: true },
        { date: "2026-06-24", localName: "Día del Campesino", global: false },
      ]);
    }) as typeof fetch;

    expect(await new FeriadosNagerDate(pedir).delAnio(2026)).toEqual([{ fecha: "2026-07-28", nombre: "Fiestas Patrias" }]);
    expect(pedidos).toEqual(["https://date.nager.at/api/v3/PublicHolidays/2026/PE"]);

    const caido = (async () => new Response("no", { status: 503 })) as typeof fetch;
    await expect(new FeriadosNagerDate(caido).delAnio(2026)).rejects.toThrow("503");
  });

  it("la tarea diaria carga los feriados, avisa si falla y siempre cierra las conexiones", async () => {
    const { deps, fuente, estado } = await preparar();
    const errores = vi.spyOn(console, "error").mockImplementation(() => {});
    const avisos = vi.spyOn(console, "log").mockImplementation(() => {});
    const tarea = crearTareasProgramadas(() => deps, () => (subdominio: string) => `https://${subdominio}.pichangaflow.online`);

    await tarea({}, {});
    expect(avisos).toHaveBeenCalled();
    expect(estado.cerrada).toBe(true);

    estado.cerrada = false;
    fuente.falla = true;
    deps.feriados.entre = async () => [];
    await tarea({}, {});
    expect(errores).toHaveBeenCalledWith(expect.stringContaining("Se intentará mañana"));
    expect(estado.cerrada).toBe(true);
  });
});

describe("feriados y cierres del complejo", () => {
  it("el calendario carga los feriados si faltan y marca cuáles abren", async () => {
    const { deps, empresa, contexto } = await preparar();

    const calendario = await obtenerCalendario(2026, empresa, deps, AHORA);
    expect(esquemaCalendario.safeParse(calendario).success).toBe(true);
    expect(calendario.feriados).toEqual([
      { fecha: "2026-07-28", nombre: "Fiestas Patrias", abre: true },
      { fecha: "2026-12-08", nombre: "Inmaculada Concepción", abre: true },
    ]);

    await cambiarFeriado("2026-12-08", false, contexto, deps);
    expect((await obtenerCalendario(2026, empresa, deps, AHORA)).feriados[1]?.abre).toBe(false);

    await cambiarFeriado("2026-12-08", true, contexto, deps);
    expect((await obtenerCalendario(2026, empresa, deps, AHORA)).feriados[1]?.abre).toBe(true);
  });

  it("no carga años lejanos ni acepta cambiar un día que no es feriado", async () => {
    const { deps, empresa, contexto, fuente } = await preparar();

    expect((await obtenerCalendario(2030, empresa, deps, AHORA)).feriados).toEqual([]);
    expect(fuente.pedidos).toEqual([]);
    await expect(cambiarFeriado("2026-12-09", false, contexto, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("un feriado cerrado deja el día sin turnos", async () => {
    const { deps, empresa, contexto } = await preparar();
    await crearCancha(CANCHA, contexto, deps);
    await obtenerCalendario(2026, empresa, deps, AHORA);

    await cambiarFeriado("2026-12-08", false, contexto, deps);

    expect(await consultarTurnos("2026-12-08", undefined, empresa, deps)).toMatchObject({ cerrado: true, turnos: [] });
  });

  it("agrega y quita cierres propios, pero no en el pasado ni dos veces", async () => {
    const { deps, empresa, contexto, complejoDe } = await preparar();

    await agregarCierre("2026-12-24", "Noche Buena", contexto, deps, AHORA);
    expect((await obtenerCalendario(2026, empresa, deps, AHORA)).cierres).toEqual([{ fecha: "2026-12-24", motivo: "Noche Buena" }]);

    await expect(agregarCierre("2026-12-24", "Otra vez", contexto, deps, AHORA)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    await expect(agregarCierre("2026-12-01", "Pasado", contexto, deps, AHORA)).rejects.toMatchObject({ codigo: "datos_invalidos" });

    await quitarCierre("2026-12-24", contexto, deps);
    await expect(quitarCierre("2026-12-24", contexto, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    expect(complejoDe(empresa).datos.auditoria.map((cambio) => cambio.accion)).toEqual(["cierre.agregar", "cierre.quitar"]);
  });
});

describe("bloqueos (RF-CFG-07)", () => {
  const BLOQUEO = { canchaId: null, inicio: "2026-12-07T14:00:00-05:00", fin: "2026-12-07T16:00:00-05:00", motivo: "Cambio de redes" };

  it("valida el rango y el motivo", () => {
    expect(esquemaNuevoBloqueo.safeParse(BLOQUEO).success).toBe(true);
    expect(esquemaNuevoBloqueo.safeParse({ ...BLOQUEO, fin: BLOQUEO.inicio }).success).toBe(false);
    expect(esquemaNuevoBloqueo.safeParse({ ...BLOQUEO, motivo: "x" }).success).toBe(false);
    expect(esquemaNuevoBloqueo.safeParse({ ...BLOQUEO, inicio: "2026-12-07T14:00" }).success).toBe(false);
  });

  it("bloquea una cancha o todo el complejo y marca esos turnos", async () => {
    const { deps, empresa, contexto } = await preparar();
    const cancha = await crearCancha(CANCHA, contexto, deps);

    const creado = await crearBloqueo({ ...BLOQUEO, canchaId: cancha.id }, contexto, deps, AHORA);
    expect(creado).toMatchObject({ canchaId: cancha.id, inicio: "2026-12-07T19:00:00.000Z", motivo: "Cambio de redes" });

    const turnos = await consultarTurnos("2026-12-07", undefined, empresa, deps);
    expect(turnos.turnos.filter((turno) => turno.estado === "bloqueado").map((turno) => turno.inicio.slice(11, 16))).toEqual(["14:00", "15:00"]);

    const lista = await listarBloqueos(new Date("2026-12-07T00:00:00-05:00"), new Date("2026-12-08T00:00:00-05:00"), empresa, deps);
    expect(lista.map(({ id }) => id)).toEqual([creado.id]);

    await quitarBloqueo(creado.id, contexto, deps);
    await expect(quitarBloqueo(creado.id, contexto, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("bloquear, cerrar o abrir un día avisa en vivo al mapa y borra su caché (US5)", async () => {
    const { deps, empresa, contexto, sala, disponibilidades } = await preparar();
    disponibilidades.set(`${empresa.id}:2026-12-07`, { viejo: true });
    sala.avisos.length = 0;

    const creado = await crearBloqueo(BLOQUEO, contexto, deps, AHORA);
    expect(disponibilidades.has(`${empresa.id}:2026-12-07`)).toBe(false);
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual([
      { tipo: "disponibilidad", fecha: "2026-12-06" },
      { tipo: "disponibilidad", fecha: "2026-12-07" },
    ]);

    sala.avisos.length = 0;
    await quitarBloqueo(creado.id, contexto, deps);
    await agregarCierre("2026-12-24", "Noche Buena", contexto, deps, AHORA);
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual([{ tipo: "disponibilidad" }, { tipo: "disponibilidad", fecha: "2026-12-24" }]);
    expect(sala.avisos.every(({ empresaId }) => empresaId === empresa.id)).toBe(true);
  });

  it("rechaza bloqueos que ya pasaron, al revés o de una cancha inexistente", async () => {
    const { deps, contexto } = await preparar();

    await expect(crearBloqueo({ ...BLOQUEO, inicio: "2026-12-01T08:00:00-05:00", fin: "2026-12-01T09:00:00-05:00" }, contexto, deps, AHORA)).rejects.toMatchObject({
      codigo: "datos_invalidos",
    });
    await expect(crearBloqueo({ ...BLOQUEO, fin: "2026-12-07T13:00:00-05:00" }, contexto, deps, AHORA)).rejects.toMatchObject({ codigo: "datos_invalidos" });
    await expect(crearBloqueo({ ...BLOQUEO, canchaId: crypto.randomUUID() }, contexto, deps, AHORA)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("rutas del calendario (cada rol contra cada ruta)", () => {
  async function crearEntorno() {
    const admin = usuarioDePrueba("dueno@ejemplo.pe", { hashClave: "hash:clave" });
    const cajero = usuarioDePrueba("caja@ejemplo.pe", { hashClave: "hash:clave" });
    const cliente = usuarioDePrueba("jugador@ejemplo.pe", { hashClave: "hash:clave" });
    const dobles = crearDobles({ usuarios: [ADMIN, admin, cajero, cliente] });
    const empresa = await dobles.empresaActiva("canchas");
    await dobles.deps.membresias.guardar({ usuarioId: admin.id, empresaId: empresa.id, rol: "admin_empresa" });
    await dobles.deps.membresias.guardar({ usuarioId: cajero.id, empresaId: empresa.id, rol: "cajero" });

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

    return { ...dobles, admin, cajero, cliente, ingresar, pedir };
  }

  const anio = Number(hoyEnLima(new Date()).slice(0, 4));
  const rango = `desde=${encodeURIComponent(`${anio}-01-01T00:00:00-05:00`)}&hasta=${encodeURIComponent(`${anio + 1}-12-31T00:00:00-05:00`)}`;
  const futuro = { canchaId: null, inicio: `${anio + 1}-03-02T14:00:00-05:00`, fin: `${anio + 1}-03-02T16:00:00-05:00`, motivo: "Mantenimiento" };

  it("el cajero ve el calendario y los bloqueos, pero no los cambia", async () => {
    const { cajero, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cajero.correo);

    expect((await pedir(`/api/calendario?anio=${anio}`, cookie)).status).toBe(200);
    expect((await pedir(`/api/bloqueos?${rango}`, cookie)).status).toBe(200);
    expect((await pedir(`/api/feriados/${anio}-07-28`, cookie, "PUT", { abre: false })).status).toBe(403);
    expect((await pedir("/api/cierres", cookie, "POST", { fecha: `${anio + 1}-01-02`, motivo: "Inventario" })).status).toBe(403);
    expect((await pedir(`/api/cierres/${anio + 1}-01-02`, cookie, "DELETE")).status).toBe(403);
    expect((await pedir("/api/bloqueos", cookie, "POST", futuro)).status).toBe(403);
    expect((await pedir(`/api/bloqueos/${crypto.randomUUID()}`, cookie, "DELETE")).status).toBe(403);
  });

  it("un cliente no entra", async () => {
    const { cliente, ingresar, pedir } = await crearEntorno();
    expect((await pedir(`/api/calendario?anio=${anio}`, await ingresar(cliente.correo))).status).toBe(403);
  });

  it("el admin cierra un feriado, agrega un cierre y crea y quita un bloqueo", async () => {
    const { admin, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);

    const calendario = (await (await pedir(`/api/calendario?anio=${anio}`, cookie)).json()) as { feriados: { fecha: string }[] };
    expect(calendario.feriados.length).toBeGreaterThan(0);

    expect((await pedir(`/api/feriados/${anio}-07-28`, cookie, "PUT", { abre: false })).status).toBe(204);
    expect((await pedir("/api/cierres", cookie, "POST", { fecha: `${anio + 1}-01-02`, motivo: "Inventario" })).status).toBe(201);
    expect((await pedir(`/api/cierres/${anio + 1}-01-02`, cookie, "DELETE")).status).toBe(204);

    const creado = await pedir("/api/bloqueos", cookie, "POST", futuro);
    expect(creado.status).toBe(201);
    const { id } = (await creado.json()) as { id: string };
    expect((await (await pedir(`/api/bloqueos?${rango}`, cookie)).json()) as unknown[]).toHaveLength(1);
    expect((await pedir(`/api/bloqueos/${id}`, cookie, "DELETE")).status).toBe(204);
  });

  it("responde 422 con datos inválidos", async () => {
    const { admin, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(admin.correo);

    expect((await pedir("/api/calendario?anio=hola", cookie)).status).toBe(422);
    expect((await pedir("/api/cierres", cookie, "POST", { fecha: "02/01/2027", motivo: "Inventario" })).status).toBe(422);
    expect((await pedir("/api/bloqueos", cookie, "POST", { ...futuro, fin: futuro.inicio })).status).toBe(422);
  });
});
