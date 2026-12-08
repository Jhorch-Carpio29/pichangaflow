import { esquemaAforo, esquemaEntradas } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { abrirTurno } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { anularEntrada, generarEntradas, listarEntradas, verAforo } from "../../../apps/api/src/application/casos-de-uso/eventos/entradas";
import { cobrarEvento } from "../../../apps/api/src/application/casos-de-uso/eventos/pagos";
import { fijarTarifaCancha, registrarEvento } from "../../../apps/api/src/application/casos-de-uso/eventos/solicitudes";
import { generarCodigoEntrada, normalizarCodigo } from "../../../apps/api/src/domain/eventos/entradas";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { AHORA, preparar } from "./escenario-reservas";
import { usuarioDePrueba } from "./dobles";

const CODIGO = /^[0-9A-HJKMNP-TV-Z]{16}$/;

/** Un concierto de aforo 300 aprobado (S/ 400 un día); `confirmar` cobra el adelanto en caja. */
async function conConcierto() {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const caja = base.como(base.cajero, "cajero");
  const garitero = usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" });
  const duena = usuarioDePrueba("duena@ejemplo.pe", { hashClave: "hash:clave" });
  base.usuarios.push(garitero, duena);
  await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
  await base.deps.membresias.guardar({ usuarioId: duena.id, empresaId: base.empresa.id, rol: "admin_empresa" });
  await fijarTarifaCancha(base.cancha.id, 40_000, admin, base.deps);
  const nuevo = (tipo: "concierto" | "campeonato") =>
    registrarEvento(
      {
        tipo,
        primerDia: tipo === "concierto" ? "2030-02-09" : "2030-02-16",
        ultimoDia: tipo === "concierto" ? "2030-02-09" : "2030-02-16",
        canchas: [base.cancha.id],
        asistentes: 300,
        aforo: tipo === "concierto" ? 300 : null,
        contacto: { nombre: "Ana Torres", celular: "987111222" },
        cliente: { tipo: "cuenta", correo: base.ana.correo },
      },
      admin,
      base.deps,
      AHORA,
    );
  const concierto = await nuevo("concierto");
  await abrirTurno(5_000, caja, base.deps, AHORA);
  const confirmar = (id = concierto.id) => cobrarEvento(id, { id: crypto.randomUUID(), monto: 40_000, medio: "yape", operacion: "000123" }, caja, base.deps);
  const generar = (tipos: { nombre: string; cantidad: number }[], id = crypto.randomUUID()) => generarEntradas(concierto.id, { id, tipos }, admin, base.deps);
  return { ...base, adminCtx: admin, caja, garitero, duena, gariteroCtx: base.como(garitero, "garitero"), concierto, nuevo, confirmar, generar };
}

describe("códigos de entrada", () => {
  it("son de 16 caracteres de base32 Crockford y no se repiten", () => {
    const codigos = Array.from({ length: 2000 }, generarCodigoEntrada);
    expect(codigos.every((codigo) => CODIGO.test(codigo))).toBe(true);
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it("lo digitado se normaliza: minúsculas, espacios, guiones y letras que se confunden", () => {
    expect(normalizarCodigo(" abcd-efgh ijkl mnop ")).toBe("ABCDEFGH1JK1MN0P");
  });
});

describe("generar entradas (FR-015)", () => {
  it("200 General y 50 VIP en un concierto de aforo 300, anular una y ver 249 válidas (prueba independiente de la US4)", async () => {
    const { confirmar, generar, adminCtx, gariteroCtx, deps, concierto, sala } = await conConcierto();
    await confirmar();
    sala.avisos.length = 0;

    const aforo = esquemaAforo.parse(await generar([{ nombre: "General", cantidad: 200 }, { nombre: "VIP", cantidad: 50 }]));
    expect(aforo).toMatchObject({ aforo: 300, porGenerar: 50, total: { generadas: 250, usadas: 0, anuladas: 0, disponibles: 250 } });
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual([{ tipo: "aforo", eventoId: concierto.id }]);

    const entradas = esquemaEntradas.parse(await listarEntradas(concierto.id, adminCtx, deps));
    expect(entradas).toHaveLength(250);
    expect(new Set(entradas.map(({ codigo }) => codigo)).size).toBe(250);
    expect(entradas.every(({ codigo, estado }) => CODIGO.test(codigo) && estado === "valida")).toBe(true);
    expect(entradas.filter(({ tipo }) => tipo === "VIP")).toHaveLength(50);

    const anulada = await anularEntrada((entradas[0] as { id: string }).id, { motivo: "Se perdió" }, adminCtx, deps);
    expect(anulada).toMatchObject({ estado: "anulada", motivoAnulacion: "Se perdió" });
    const despues = await verAforo(concierto.id, gariteroCtx, deps);
    expect(despues.total).toEqual({ generadas: 250, usadas: 0, anuladas: 1, disponibles: 249 });
    expect(despues.tipos.map(({ nombre, disponibles }) => ({ nombre, disponibles }))).toEqual([
      { nombre: "General", disponibles: 199 },
      { nombre: "VIP", disponibles: 50 },
    ]);
  });

  it("se suman al mismo tipo y nunca pasan el aforo", async () => {
    const { confirmar, generar } = await conConcierto();
    await confirmar();

    await generar([{ nombre: "General", cantidad: 250 }]);
    const aforo = await generar([{ nombre: "general", cantidad: 40 }]);
    expect(aforo.tipos).toEqual([{ nombre: "General", generadas: 290, usadas: 0, anuladas: 0, disponibles: 290 }]);
    await expect(generar([{ nombre: "VIP", cantidad: 11 }])).rejects.toMatchObject({ codigo: "accion_no_permitida", message: "Pasa el aforo: solo puedes generar 10 entradas más." });
    expect((await generar([{ nombre: "VIP", cantidad: 10 }])).porGenerar).toBe(0);
  });

  it("repetir la misma solicitud no genera dos veces", async () => {
    const { confirmar, generar, sala } = await conConcierto();
    await confirmar();
    const id = crypto.randomUUID();

    await generar([{ nombre: "General", cantidad: 100 }], id);
    sala.avisos.length = 0;
    const repetida = await generar([{ nombre: "General", cantidad: 100 }], id);
    expect(repetida.total.generadas).toBe(100);
    expect(sala.avisos).toEqual([]);
  });

  it("solo conciertos confirmados; solo el admin genera", async () => {
    const { generar, confirmar, nuevo, adminCtx, caja, deps, como, ana, concierto } = await conConcierto();

    await expect(generar([{ nombre: "General", cantidad: 1 }])).rejects.toMatchObject({ codigo: "accion_no_permitida", message: "Las entradas se generan cuando el concierto está confirmado." });
    const campeonato = await nuevo("campeonato");
    await confirmar(campeonato.id);
    const pedido = { id: crypto.randomUUID(), tipos: [{ nombre: "General", cantidad: 1 }] };
    await expect(generarEntradas(campeonato.id, pedido, adminCtx, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida", message: "Solo los conciertos tienen entradas." });
    await expect(listarEntradas(campeonato.id, adminCtx, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida" });
    await expect(generarEntradas(crypto.randomUUID(), pedido, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });

    await confirmar();
    await expect(generarEntradas(concierto.id, pedido, caja, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(verAforo(campeonato.id, como(ana), deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
});

describe("anular entradas (FR-017)", () => {
  it("una anulada no se anula de nuevo; una que no existe da 404; el garitero no anula", async () => {
    const { confirmar, generar, adminCtx, gariteroCtx, deps, concierto } = await conConcierto();
    await confirmar();
    await generar([{ nombre: "General", cantidad: 2 }]);
    const [primera] = await listarEntradas(concierto.id, adminCtx, deps);
    const id = (primera as { id: string }).id;

    await expect(anularEntrada(id, { motivo: "Duplicada" }, gariteroCtx, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await anularEntrada(id, { motivo: "Duplicada" }, adminCtx, deps);
    await expect(anularEntrada(id, { motivo: "Otra vez" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "transicion_invalida", message: "Esta entrada ya está anulada." });
    await expect(anularEntrada(crypto.randomUUID(), { motivo: "No existe" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("rutas de entradas", () => {
  it("cada rol contra cada ruta: el admin genera, lista y anula; el garitero solo ve el aforo", async () => {
    const base = await conConcierto();
    await base.confirmar();
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const pedir = (ruta: string, cookie = "", method = "GET", body?: unknown) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ingresar = async (correo: string, clave = "clave") =>
      (await app.request("/api/acceso/ingresar", { method: "POST", headers: { host: "canchas.localhost", "content-type": "application/json" }, body: JSON.stringify({ correo, clave }) })).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";
    const id = base.concierto.id;
    const pedido = { id: crypto.randomUUID(), tipos: [{ nombre: "General", cantidad: 3 }] };

    expect((await pedir(`/api/eventos/${id}/aforo`)).status).toBe(401);
    const admin = await ingresar(base.duena.correo);
    const garitero = await ingresar(base.garitero.correo);
    const cajero = await ingresar(base.cajero.correo);

    expect((await pedir(`/api/eventos/${id}/entradas`, garitero, "POST", pedido)).status).toBe(403);
    expect((await pedir(`/api/eventos/${id}/entradas`, admin, "POST", { id: crypto.randomUUID(), tipos: [] })).status).toBe(422);
    expect((await pedir(`/api/eventos/${id}/entradas`, admin, "POST", pedido)).status).toBe(201);
    expect((await pedir(`/api/eventos/${id}/entradas`, admin, "POST", { id: crypto.randomUUID(), tipos: [{ nombre: "VIP", cantidad: 298 }] })).status).toBe(409);

    const lista = await pedir(`/api/eventos/${id}/entradas`, admin);
    expect(lista.status).toBe(200);
    const [entrada] = (await lista.json()) as { id: string }[];
    expect((await pedir(`/api/eventos/${id}/entradas`, garitero)).status).toBe(403);

    expect((await pedir(`/api/entradas/${entrada?.id}/anular`, cajero, "POST", { motivo: "Se perdió" })).status).toBe(403);
    expect((await pedir(`/api/entradas/${entrada?.id}/anular`, admin, "POST", { motivo: "" })).status).toBe(422);
    expect((await pedir(`/api/entradas/${entrada?.id}/anular`, admin, "POST", { motivo: "Se perdió" })).status).toBe(200);
    expect((await pedir(`/api/entradas/${entrada?.id}/anular`, admin, "POST", { motivo: "Se perdió" })).status).toBe(409);

    const aforo = await pedir(`/api/eventos/${id}/aforo`, garitero);
    expect(aforo.status).toBe(200);
    expect(((await aforo.json()) as { total: unknown }).total).toEqual({ generadas: 3, usadas: 0, anuladas: 1, disponibles: 2 });
    expect((await pedir(`/api/eventos/${id}/aforo`, cajero)).status).toBe(403);
    expect((await pedir(`/api/eventos/${crypto.randomUUID()}/aforo`, admin)).status).toBe(404);
  });
});
