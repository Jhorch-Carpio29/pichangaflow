import { esquemaEmpresa } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, DATOS_EMPRESA } from "./dobles";

const ADMIN_HOST = { host: "admin.localhost" };
const JSON_ADMIN = { ...ADMIN_HOST, "content-type": "application/json" };

function crearEntorno(confiaHost = false) {
  const dobles = crearDobles();
  const app = crearApp({
    verificadorPara: () => ({ estaDisponible: async () => true }),
    abrirDependencias: () => dobles.deps,
    confiaHostReenviado: () => confiaHost,
  });

  async function ingresar() {
    const respuesta = await app.request("/api/acceso/ingresar", {
      method: "POST",
      headers: JSON_ADMIN,
      body: JSON.stringify({ correo: ADMIN.correo, clave: "clave-correcta" }),
    });
    return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
  }

  return { app, ingresar, ...dobles };
}

describe("acceso por HTTP", () => {
  it("crea una cookie segura al ingresar", async () => {
    const { app } = crearEntorno();

    const respuesta = await app.request("/api/acceso/ingresar", {
      method: "POST",
      headers: JSON_ADMIN,
      body: JSON.stringify({ correo: ADMIN.correo, clave: "clave-correcta" }),
    });
    const cookie = respuesta.headers.get("set-cookie") ?? "";

    expect(respuesta.status).toBe(200);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("no permite ingresar en un complejo que no existe", async () => {
    const { app } = crearEntorno();

    const respuesta = await app.request("/api/acceso/ingresar", {
      method: "POST",
      headers: { host: "canchas.localhost", "content-type": "application/json" },
      body: JSON.stringify({ correo: ADMIN.correo, clave: "clave-correcta" }),
    });

    expect(respuesta.status).toBe(404);
  });

  it("responde 401 con credenciales erradas y 422 con datos inválidos", async () => {
    const { app } = crearEntorno();
    const pedir = (cuerpo: object) => app.request("/api/acceso/ingresar", { method: "POST", headers: JSON_ADMIN, body: JSON.stringify(cuerpo) });

    expect((await pedir({ correo: ADMIN.correo, clave: "mala" })).status).toBe(401);
    expect((await pedir({ correo: "no-es-correo", clave: "x" })).status).toBe(422);
  });

  it("cierra la sesión", async () => {
    const { app, ingresar } = crearEntorno();
    const cookie = await ingresar();

    const salida = await app.request("/api/acceso/salir", { method: "POST", headers: { ...ADMIN_HOST, cookie } });
    const sesion = await app.request("/api/acceso/sesion", { headers: { ...ADMIN_HOST, cookie } });

    expect(salida.status).toBe(204);
    expect(sesion.status).toBe(401);
  });
});

describe("cada ruta de administración exige sesión (SC-004)", () => {
  const id = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";

  it.each([
    ["GET", "/api/acceso/sesion"],
    ["GET", "/api/empresas"],
    ["GET", "/api/planes"],
    ["POST", "/api/empresas"],
    ["GET", `/api/empresas/${id}`],
    ["PATCH", `/api/empresas/${id}`],
    ["POST", `/api/empresas/${id}/reintentar`],
    ["POST", `/api/empresas/${id}/suspender`],
    ["POST", `/api/empresas/${id}/reactivar`],
  ])("%s %s", async (method, ruta) => {
    const { app } = crearEntorno();

    const respuesta = await app.request(ruta, { method, headers: JSON_ADMIN, body: method === "GET" ? undefined : "{}" });

    expect(respuesta.status).toBe(401);
  });

  it("una sesión válida no sirve desde el subdominio de una empresa", async () => {
    const { app, ingresar } = crearEntorno();
    const cookie = await ingresar();

    const respuesta = await app.request("/api/empresas", { headers: { host: "canchas.localhost", cookie } });

    expect(respuesta.status).toBe(401);
  });
});

describe("empresas por HTTP", () => {
  async function crear(entorno: ReturnType<typeof crearEntorno>, cuerpo: object = DATOS_EMPRESA) {
    const cookie = await entorno.ingresar();
    const respuesta = await entorno.app.request("/api/empresas", {
      method: "POST",
      headers: { ...JSON_ADMIN, cookie },
      body: JSON.stringify(cuerpo),
    });
    return { cookie, respuesta };
  }

  it("crea sin exponer el nombre de la base", async () => {
    const { respuesta } = await crear(crearEntorno());
    const cuerpo = await respuesta.json();

    expect(respuesta.status).toBe(201);
    expect(esquemaEmpresa.parse(cuerpo).estado).toBe("activa");
    expect(cuerpo).not.toHaveProperty("nombreBase");
  });

  it("explica por qué rechaza un subdominio reservado", async () => {
    const { respuesta } = await crear(crearEntorno(), { ...DATOS_EMPRESA, subdominio: "admin" });

    expect(respuesta.status).toBe(422);
    expect(await respuesta.json()).toMatchObject({ codigo: "datos_invalidos", mensaje: "Ese subdominio está reservado. Elige otro." });
  });

  it("responde 409 con un duplicado", async () => {
    const entorno = crearEntorno();
    await crear(entorno);

    const { respuesta } = await crear(entorno);

    expect(respuesta.status).toBe(409);
  });

  it("lista, consulta, edita, suspende y reactiva", async () => {
    const entorno = crearEntorno();
    const { cookie, respuesta } = await crear(entorno);
    const { id } = esquemaEmpresa.parse(await respuesta.json());
    const headers = { ...JSON_ADMIN, cookie };
    const accion = (nombre: string) => entorno.app.request(`/api/empresas/${id}/${nombre}`, { method: "POST", headers });

    expect((await (await entorno.app.request("/api/empresas?buscar=Canchas", { headers })).json()) as unknown[]).toHaveLength(1);
    expect((await entorno.app.request("/api/planes", { headers })).status).toBe(200);
    expect((await entorno.app.request(`/api/empresas/${id}`, { headers })).status).toBe(200);

    const edicion = await entorno.app.request(`/api/empresas/${id}`, { method: "PATCH", headers, body: JSON.stringify({ nombre: "Nuevo" }) });

    expect(await edicion.json()).toMatchObject({ nombre: "Nuevo" });
    expect(await (await accion("suspender")).json()).toMatchObject({ estado: "suspendida" });
    expect(await (await accion("reactivar")).json()).toMatchObject({ estado: "activa" });
    expect((await accion("reintentar")).status).toBe(409);
  });
});

describe("empresa actual por subdominio", () => {
  async function preparar(confiaHost = false) {
    const entorno = crearEntorno(confiaHost);
    await entorno.deps.empresas.crear({ ...DATOS_EMPRESA, nombreBase: "pf_canchas_lima", colorMarca: null });
    const [empresa] = await entorno.deps.empresas.listar();
    await entorno.deps.empresas.cambiarEstado(empresa?.id ?? "", "activa");
    return { ...entorno, id: empresa?.id ?? "" };
  }

  it("responde según el subdominio", async () => {
    const { app } = await preparar();

    const encontrada = await app.request("/api/empresa-actual", { headers: { host: "canchas-lima.localhost" } });
    const ausente = await app.request("/api/empresa-actual", { headers: { host: "otra.localhost" } });

    expect(await encontrada.json()).toEqual({ id: expect.any(String), nombre: "Canchas Lima", subdominio: "canchas-lima", colorMarca: null, logoUrl: null });
    expect(ausente.status).toBe(404);
  });

  it("responde 403 si está suspendida", async () => {
    const { app, deps, id } = await preparar();
    await deps.empresas.cambiarEstado(id, "suspendida");

    const respuesta = await app.request("/api/empresa-actual", { headers: { host: "canchas-lima.localhost" } });

    expect(respuesta.status).toBe(403);
  });

  it("responde 503 ante un fallo temporal, sin detalles", async () => {
    const { app, deps } = await preparar();
    deps.empresas.buscarPorSubdominio = async () => {
      throw new Error("detalle-interno");
    };

    const respuesta = await app.request("/api/empresa-actual", { headers: { host: "canchas-lima.localhost" } });

    expect(respuesta.status).toBe(503);
    expect(await respuesta.text()).not.toContain("detalle-interno");
  });

  it("ignora el host reenviado si no está permitido", async () => {
    const { app } = await preparar(false);

    const respuesta = await app.request("/api/empresa-actual", {
      headers: { host: "otra.localhost", "x-forwarded-host": "canchas-lima.localhost" },
    });

    expect(respuesta.status).toBe(404);
  });

  it("usa el host reenviado solo en local", async () => {
    const { app } = await preparar(true);

    const respuesta = await app.request("/api/empresa-actual", {
      headers: { host: "127.0.0.1:8787", "x-forwarded-host": "canchas-lima.localhost:3000" },
    });

    expect(respuesta.status).toBe(200);
  });

  it("cierra las conexiones al terminar", async () => {
    const { app, estado } = await preparar();

    await app.request("/api/empresa-actual", { headers: { host: "canchas-lima.localhost" } });

    expect(estado.cerrada).toBe(true);
  });
});
