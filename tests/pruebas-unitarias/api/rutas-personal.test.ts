import { esquemaPersona, esquemaUsuarioSesion, type Rol } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, usuarioDePrueba } from "./dobles";

const CLAVE = "clave-segura";

/** Un complejo con una persona de cada rol de personal y un cliente. */
async function crearEntorno() {
  const cuentas = {
    admin_empresa: usuarioDePrueba("dueno@ejemplo.pe", { hashClave: `hash:${CLAVE}` }),
    cajero: usuarioDePrueba("caja@ejemplo.pe", { hashClave: `hash:${CLAVE}` }),
    garitero: usuarioDePrueba("puerta@ejemplo.pe", { hashClave: `hash:${CLAVE}` }),
    cliente: usuarioDePrueba("jugador@ejemplo.pe", { hashClave: `hash:${CLAVE}` }),
  };
  const dobles = crearDobles({ usuarios: [ADMIN, ...Object.values(cuentas)] });
  const empresa = await dobles.empresaActiva("canchas");

  for (const rol of ["admin_empresa", "cajero", "garitero"] as const) {
    await dobles.deps.membresias.guardar({ usuarioId: cuentas[rol].id, empresaId: empresa.id, rol });
  }

  const app = crearApp({
    verificadorPara: () => ({ estaDisponible: async () => true }),
    abrirDependencias: () => dobles.deps,
    confiaHostReenviado: () => false,
  });

  async function ingresar(correo: string, host = "canchas.localhost", clave = CLAVE) {
    const respuesta = await app.request("/api/acceso/ingresar", {
      method: "POST",
      headers: { host, "content-type": "application/json" },
      body: JSON.stringify({ correo, clave }),
    });
    return respuesta.headers.get("set-cookie")?.split(";")[0] ?? "";
  }

  const pedir = (ruta: string, cookie: string, method = "GET", cuerpo?: object, host = "canchas.localhost") =>
    app.request(ruta, { method, headers: { host, cookie, "content-type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });

  return { ...dobles, app, empresa, cuentas, ingresar, pedir };
}

describe("cada rol contra cada ruta (SC-001)", () => {
  const RUTAS_ADMIN_EMPRESA = [
    ["GET", "/api/personal"],
    ["POST", "/api/personal"],
    ["POST", `/api/personal/${crypto.randomUUID()}/desactivar`],
  ] as const;

  it.each(["cajero", "garitero", "cliente"] as const)("%s no gestiona personal", async (rol) => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas[rol].correo);

    for (const [method, ruta] of RUTAS_ADMIN_EMPRESA) {
      expect((await pedir(ruta, cookie, method, method === "GET" ? undefined : {})).status).toBe(403);
    }
  });

  it.each(["admin_empresa", "cajero", "garitero", "cliente"] as const)("%s no usa rutas del Admin Global", async (rol) => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas[rol].correo);

    expect((await pedir("/api/empresas", cookie)).status).toBe(401);
    expect((await pedir("/api/empresas", cookie, "GET", undefined, "admin.localhost")).status).toBe(401);
  });

  it.each(["admin_empresa", "cajero", "garitero", "cliente"] as const)("%s recibe su rol en la sesión", async (rol) => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas[rol].correo);

    const sesion = esquemaUsuarioSesion.parse(await (await pedir("/api/acceso/sesion", cookie)).json());

    expect(sesion.rol).toBe<Rol>(rol);
  });

  it("sin sesión, todo pide ingresar", async () => {
    const { pedir } = await crearEntorno();

    expect((await pedir("/api/personal", "")).status).toBe(401);
    expect((await pedir("/api/acceso/sesion", "")).status).toBe(401);
  });

  it("la cookie de un complejo no sirve en otro", async () => {
    const { cuentas, ingresar, pedir, empresaActiva } = await crearEntorno();
    await empresaActiva("otra");
    const cookie = await ingresar(cuentas.admin_empresa.correo);

    expect((await pedir("/api/personal", cookie, "GET", undefined, "otra.localhost")).status).toBe(401);
  });
});

describe("personal por HTTP", () => {
  it("el admin lista, invita, desactiva y reactiva", async () => {
    const { cuentas, ingresar, pedir, correos } = await crearEntorno();
    const cookie = await ingresar(cuentas.admin_empresa.correo);

    const invitacion = await pedir("/api/personal", cookie, "POST", { nombre: "Nueva Persona", correo: "nueva@ejemplo.pe", rol: "garitero" });
    const lista = esquemaPersona.array().parse(await (await pedir("/api/personal", cookie)).json());
    const nueva = lista.find((persona) => persona.correo === "nueva@ejemplo.pe");

    expect(invitacion.status).toBe(201);
    expect(correos.at(-1)?.enlace).toContain("https://canchas.localhost/enlace?token=");
    expect(nueva).toMatchObject({ rol: "garitero", cuentaActivada: false });
    expect((await pedir(`/api/personal/${nueva?.id}/reenviar`, cookie, "POST")).status).toBe(204);
    expect((await pedir(`/api/personal/${nueva?.id}/desactivar`, cookie, "POST")).status).toBe(204);
    expect((await pedir(`/api/personal/${nueva?.id}/reactivar`, cookie, "POST")).status).toBe(204);
  });

  it("explica los datos inválidos y los duplicados", async () => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas.admin_empresa.correo);

    const dniMalo = await pedir("/api/personal", cookie, "POST", { nombre: "Ana", correo: "ana@ejemplo.pe", dni: "123", rol: "cajero" });
    const repetido = await pedir("/api/personal", cookie, "POST", { nombre: "Caja", correo: cuentas.cajero.correo, rol: "cajero" });

    expect(await dniMalo.json()).toMatchObject({ mensaje: "El DNI debe tener 8 dígitos." });
    expect(repetido.status).toBe(409);
  });

  it("el admin no puede desactivarse a sí mismo", async () => {
    const { cuentas, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(cuentas.admin_empresa.correo);

    expect((await pedir(`/api/personal/${cuentas.admin_empresa.id}/desactivar`, cookie, "POST")).status).toBe(409);
  });

  it("el Admin Global invita al admin de una empresa", async () => {
    const { empresa, ingresar, pedir, correos } = await crearEntorno();
    const cookie = await ingresar(ADMIN.correo, "admin.localhost", "clave-correcta");

    const respuesta = await pedir(`/api/empresas/${empresa.id}/invitar-admin`, cookie, "POST", { nombre: "Otro Admin", correo: "otro@ejemplo.pe" }, "admin.localhost");

    expect(respuesta.status).toBe(204);
    expect(correos.at(-1)?.enlace).toContain("https://canchas.localhost/enlace?token=");
  });
});

describe("cuentas y enlaces por HTTP", () => {
  it("registra a un cliente, confirma su correo y cierra todas sus sesiones", async () => {
    const { app, pedir, ingresar, ultimoToken } = await crearEntorno();

    const registro = await pedir("/api/cuentas", "", "POST", { nombre: "Pedro Jugador", correo: "pedro@ejemplo.pe", clave: CLAVE, aceptaDatos: true });
    const token = ultimoToken();
    const enlace = await app.request(`/api/acceso/enlace?token=${token}`, { headers: { host: "canchas.localhost" } });
    const uso = await pedir("/api/acceso/enlace", "", "POST", { token });
    const cookie = await ingresar("pedro@ejemplo.pe");
    const salida = await pedir("/api/acceso/salir-de-todo", cookie, "POST");

    expect(registro.status).toBe(202);
    expect(await enlace.json()).toEqual({ tipo: "confirmacion", correo: "pedro@ejemplo.pe" });
    expect(await uso.json()).toEqual({ tipo: "confirmacion" });
    expect(salida.status).toBe(204);
    expect((await pedir("/api/acceso/sesion", cookie)).status).toBe(401);
  });

  it("exige aceptar el tratamiento de datos", async () => {
    const { pedir } = await crearEntorno();

    const respuesta = await pedir("/api/cuentas", "", "POST", { nombre: "Pedro", correo: "p@ejemplo.pe", clave: CLAVE, aceptaDatos: false });

    expect(respuesta.status).toBe(422);
  });

  it("no registra clientes en el panel global ni recupera en la dirección principal", async () => {
    const { pedir } = await crearEntorno();

    const registro = await pedir("/api/cuentas", "", "POST", { nombre: "Pedro", correo: "p@ejemplo.pe", clave: CLAVE, aceptaDatos: true }, "admin.localhost");
    const recuperar = await pedir("/api/acceso/recuperar", "", "POST", { correo: "p@ejemplo.pe" }, "localhost");

    expect(registro.status).toBe(401);
    expect(recuperar.status).toBe(401);
  });

  it("la recuperación responde igual exista o no la cuenta", async () => {
    const { pedir } = await crearEntorno();

    expect((await pedir("/api/acceso/recuperar", "", "POST", { correo: "nadie@ejemplo.pe" })).status).toBe(202);
    expect((await pedir("/api/acceso/recuperar", "", "POST", { correo: "caja@ejemplo.pe" })).status).toBe(202);
  });

  it("un enlace inválido responde 410", async () => {
    const { app } = await crearEntorno();

    expect((await app.request("/api/acceso/enlace?token=falso", { headers: { host: "canchas.localhost" } })).status).toBe(410);
  });
});
