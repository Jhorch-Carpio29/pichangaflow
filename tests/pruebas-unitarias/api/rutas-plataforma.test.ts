import { esquemaPaginaAuditoriaGlobal, esquemaPanelGlobal } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { invitarPersonal, reactivarPersonal } from "../../../apps/api/src/application/casos-de-uso/personal/gestionar-personal";
import { contarActividad } from "../../../apps/api/src/application/casos-de-uso/plataforma/panel";
import { avisarVencimientos } from "../../../apps/api/src/application/casos-de-uso/plataforma/planes-y-suscripciones";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { hoyEnLima, sumarDias } from "../../../apps/api/src/domain/complejo/turnos";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { ADMIN, crearDobles, DATOS_EMPRESA, direccionDe } from "./dobles";
import { crearEntorno as entornoDelComplejo } from "./matriz-rutas";

/** Panel global (RF-AG-06 a 10): solo el Admin Global y solo en su dirección. */

const JSON_ADMIN = { host: "admin.localhost", "content-type": "application/json" };
const NADIE = "00000000-0000-4000-8000-000000000000";
const FICHA = { titulo: "Recuperar contraseña", texto: "Usa ¿Olvidaste tu contraseña? en Ingresar." };
const PLAN = { nombre: "Inicial", precioMensual: 4900, maxCanchas: 1, maxPersonal: 2 };

function crearEntorno() {
  const dobles = crearDobles();
  const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => dobles.deps, confiaHostReenviado: () => false });
  const ingresar = async () =>
    (await app.request("/api/acceso/ingresar", { method: "POST", headers: JSON_ADMIN, body: JSON.stringify({ correo: ADMIN.correo, clave: "clave-correcta" }) })).headers.get("set-cookie")?.split(";")[0] ?? "";
  const pedir = async (metodo: string, ruta: string, cuerpo?: object, cookie?: string) =>
    app.request(ruta, { method: metodo, headers: { ...JSON_ADMIN, cookie: cookie ?? (await ingresar()) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  return { app, ingresar, pedir, ...dobles };
}

const RUTAS: [string, string, object?][] = [
  ["GET", "/api/plataforma/panel"],
  ["GET", "/api/plataforma/auditoria"],
  ["GET", "/api/plataforma/suscripciones"],
  ["GET", `/api/plataforma/suscripciones/${NADIE}/pagos`],
  ["POST", `/api/plataforma/suscripciones/${NADIE}/pagos`, { monto: 0, meses: 1, medio: "yape" }],
  ["GET", "/api/plataforma/conocimiento"],
  ["POST", "/api/plataforma/conocimiento", FICHA],
  ["PUT", `/api/plataforma/conocimiento/${NADIE}`, FICHA],
  ["DELETE", `/api/plataforma/conocimiento/${NADIE}`],
  ["GET", "/api/plataforma/chatbot/inicio"],
  ["POST", "/api/plataforma/chatbot", { mensajes: [{ rol: "usuario", texto: "hola" }] }],
  ["POST", "/api/planes", PLAN],
  ["PUT", `/api/planes/${NADIE}`, PLAN],
];

describe("cada rol del complejo contra cada ruta del panel global (SC-006)", () => {
  it.each(RUTAS)("%s %s", async (metodo, ruta, cuerpo) => {
    const { cookies, pedir } = await entornoDelComplejo();
    for (const rol of Object.keys(cookies) as (keyof typeof cookies)[]) {
      const respuesta = await pedir({ metodo, ruta, cuerpo, permitidos: [] }, cookies[rol]);
      expect(`${rol}: ${respuesta.status}`).toBe(`${rol}: 401`);
    }
  });

  it.each(RUTAS)("sin sesión en el panel global: %s %s", async (metodo, ruta, cuerpo) => {
    const { app } = crearEntorno();
    const respuesta = await app.request(ruta, { method: metodo, headers: JSON_ADMIN, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    expect(respuesta.status).toBe(401);
  });
});

describe("panel global (RF-AG-06)", () => {
  it("cuenta reservas, ventas y mensajes por empresa, hoy y en el mes", async () => {
    const base = await entornoDelComplejo();
    const manana = sumarDias(hoyEnLima(new Date()), 1);
    await separarTurnos({ canchaId: base.cancha.id, inicio: `${manana}T19:00:00-05:00`, turnos: 1 }, base.como(base.ana), base.deps);
    await base.pedir({ metodo: "POST", ruta: "/api/chatbot", cuerpo: { mensajes: [{ rol: "usuario", texto: "hola" }] }, permitidos: [] }, base.cookies.visitante);
    await contarActividad(base.empresa, { ventas: 750 }, base.deps);

    const { verPanelGlobal } = await import("../../../apps/api/src/application/casos-de-uso/plataforma/panel");
    const panel = esquemaPanelGlobal.parse(await verPanelGlobal(base.deps));
    const fila = panel.porEmpresa.find(({ id }) => id === base.empresa.id);
    expect(fila?.hoy).toEqual({ reservas: 1, ventas: 750, mensajes: 1 });
    expect(fila?.mes).toEqual({ reservas: 1, ventas: 750, mensajes: 1 });
    expect(panel.totalHoy).toEqual({ reservas: 1, ventas: 750, mensajes: 1 });
    expect(panel.empresas.activas).toBeGreaterThanOrEqual(1);
  });

  it("si la cuenta falla, la reserva igual se hace", async () => {
    const base = await entornoDelComplejo();
    base.plataforma.estado.falla = true;
    const manana = sumarDias(hoyEnLima(new Date()), 1);
    const reserva = await separarTurnos({ canchaId: base.cancha.id, inicio: `${manana}T20:00:00-05:00`, turnos: 1 }, base.como(base.ana), base.deps);
    expect(reserva.estado).toBe("separada");
  });

  it("muestra las altas fallidas de los últimos 7 días", async () => {
    const entorno = crearEntorno();
    entorno.estado.falloBase = true;
    await entorno.pedir("POST", "/api/empresas", DATOS_EMPRESA);
    const panel = esquemaPanelGlobal.parse(await (await entorno.pedir("GET", "/api/plataforma/panel")).json());
    expect(panel.empresas.conError).toBe(1);
    expect(panel.errores[0]?.empresa).toBe(DATOS_EMPRESA.nombre);
  });
});

describe("auditoría global (RF-AG-07)", () => {
  it("lista de la más nueva a la más antigua, filtra por grupo y pagina de 50 en 50", async () => {
    const entorno = crearEntorno();
    const cookie = await entorno.ingresar();
    const empresa = await (await entorno.pedir("POST", "/api/empresas", DATOS_EMPRESA, cookie)).json();
    await entorno.pedir("POST", `/api/empresas/${empresa.id}/suspender`, {}, cookie);
    for (let vez = 0; vez < 55; vez += 1) await entorno.pedir("POST", "/api/plataforma/conocimiento", FICHA, cookie).then(async (r) => entorno.pedir("DELETE", `/api/plataforma/conocimiento/${(await r.json()).id}`, undefined, cookie));

    const suspensiones = esquemaPaginaAuditoriaGlobal.parse(await (await entorno.pedir("GET", "/api/plataforma/auditoria?grupo=suspensiones", undefined, cookie)).json());
    expect(suspensiones.registros.map(({ accion }) => accion)).toEqual(["empresa.suspension"]);
    expect(suspensiones.registros[0]?.usuario).toBe(ADMIN.nombre);
    expect(suspensiones.siguiente).toBeNull();

    const primera = esquemaPaginaAuditoriaGlobal.parse(await (await entorno.pedir("GET", "/api/plataforma/auditoria", undefined, cookie)).json());
    expect(primera.registros).toHaveLength(50);
    expect(primera.registros[0]?.accion).toBe("conocimiento_global.borrar");
    expect(primera.siguiente).not.toBeNull();
    const segunda = esquemaPaginaAuditoriaGlobal.parse(await (await entorno.pedir("GET", `/api/plataforma/auditoria?antesDe=${primera.siguiente}`, undefined, cookie)).json());
    expect(segunda.registros[0]?.id).toBeLessThan(primera.siguiente as number);

    const manana = sumarDias(hoyEnLima(new Date()), 1);
    const vacia = esquemaPaginaAuditoriaGlobal.parse(await (await entorno.pedir("GET", `/api/plataforma/auditoria?desde=${manana}&hasta=${manana}`, undefined, cookie)).json());
    expect(vacia.registros).toEqual([]);
  });
});

describe("planes (RF-AG-08)", () => {
  it("crea y edita con auditoría; rechaza nombres repetidos y límites inválidos", async () => {
    const entorno = crearEntorno();
    const cookie = await entorno.ingresar();
    const creado = await entorno.pedir("POST", "/api/planes", PLAN, cookie);
    expect(creado.status).toBe(201);
    const plan = await creado.json();

    expect((await entorno.pedir("POST", "/api/planes", PLAN, cookie)).status).toBe(409);
    expect((await entorno.pedir("POST", "/api/planes", { ...PLAN, nombre: "Otro", maxCanchas: 0 }, cookie)).status).toBe(422);
    const editado = await entorno.pedir("PUT", `/api/planes/${plan.id}`, { ...PLAN, precioMensual: 5900 }, cookie);
    expect(await editado.json()).toMatchObject({ precioMensual: 5900 });
    expect((await entorno.pedir("PUT", `/api/planes/${NADIE}`, PLAN, cookie)).status).toBe(404);

    const lista = await (await entorno.pedir("GET", "/api/planes", undefined, cookie)).json();
    expect(lista).toContainEqual(expect.objectContaining({ nombre: "Inicial", maxPersonal: 2 }));
    expect(entorno.auditoria.map(({ accion }) => accion)).toEqual(expect.arrayContaining(["plan.crear", "plan.editar"]));
  });

  it("no deja invitar ni reactivar personal por encima del máximo del plan", async () => {
    const base = await entornoDelComplejo();
    const activos = (await base.deps.membresias.listarPersonal(base.empresa.id)).filter(({ activa }) => activa).length;
    const empresa = { ...base.empresa, maxPersonal: activos };

    await expect(invitarPersonal({ nombre: "Nueva", correo: "nueva@ejemplo.pe", rol: "cajero" }, empresa, direccionDe, base.deps)).rejects.toMatchObject({ codigo: "limite_alcanzado" });

    const persona = (await base.deps.membresias.listarPersonal(base.empresa.id)).find(({ rol }) => rol === "garitero");
    await base.deps.membresias.cambiarActiva(persona?.id as string, base.empresa.id, false);
    await invitarPersonal({ nombre: "Nueva", correo: "nueva@ejemplo.pe", rol: "cajero" }, empresa, direccionDe, base.deps);
    await expect(reactivarPersonal(persona?.id as string, empresa, base.deps)).rejects.toMatchObject({ codigo: "limite_alcanzado" });
  });
});

describe("suscripciones (RF-AG-09)", () => {
  it("registra pagos que corren el vencimiento y quedan en la auditoría", async () => {
    const entorno = crearEntorno();
    const cookie = await entorno.ingresar();
    const empresa = await (await entorno.pedir("POST", "/api/empresas", DATOS_EMPRESA, cookie)).json();
    const hoy = hoyEnLima(new Date());

    const primero = await (await entorno.pedir("POST", `/api/plataforma/suscripciones/${empresa.id}/pagos`, { monto: 9900, meses: 1, medio: "yape" }, cookie)).json();
    expect(primero.desde).toBe(hoy);
    const segundo = await (await entorno.pedir("POST", `/api/plataforma/suscripciones/${empresa.id}/pagos`, { monto: 19800, meses: 2, medio: "transferencia", nota: "Factura 12" }, cookie)).json();
    expect(segundo.desde).toBe(primero.hasta);

    const [suscripcion] = await (await entorno.pedir("GET", "/api/plataforma/suscripciones", undefined, cookie)).json();
    expect(suscripcion).toMatchObject({ pagadaHasta: segundo.hasta, estado: "al_dia", precioMensual: 9900 });
    expect(await (await entorno.pedir("GET", `/api/plataforma/suscripciones/${empresa.id}/pagos`, undefined, cookie)).json()).toHaveLength(2);
    expect((await entorno.pedir("POST", `/api/plataforma/suscripciones/${NADIE}/pagos`, { monto: 0, meses: 1, medio: "yape" }, cookie)).status).toBe(404);
    expect((await entorno.pedir("POST", `/api/plataforma/suscripciones/${empresa.id}/pagos`, { monto: 0, meses: 13, medio: "yape" }, cookie)).status).toBe(422);
    expect(entorno.auditoria.filter(({ accion }) => accion === "suscripcion.pago")).toHaveLength(2);
  });

  it("avisa una sola vez a los admins activos 7 días antes del vencimiento", async () => {
    const base = await entornoDelComplejo();
    const ahora = new Date();
    const vence = sumarDias(hoyEnLima(ahora), 7);
    base.plataforma.pagadaHasta.set(base.empresa.id, vence);
    const antes = base.correos.length;

    expect(await avisarVencimientos(direccionDe, base.deps, ahora)).toBe(1);
    const enviados = base.correos.slice(antes);
    expect(enviados.length).toBeGreaterThan(0);
    expect(enviados[0]?.asunto).toContain("vence en 7 días");
    expect(enviados[0]?.texto).toContain(vence);
    expect(await avisarVencimientos(direccionDe, base.deps, ahora)).toBe(0);
  });
});

describe("base de conocimiento general y robot global (RF-AG-10)", () => {
  it("el Admin Global gestiona fichas (máximo 30) y el chatbot de los complejos las usa", async () => {
    const base = await entornoDelComplejo();
    const actor = { usuarioId: ADMIN.id, ip: "local" };
    const { crearFichaGlobal, editarFichaGlobal, borrarFichaGlobal } = await import("../../../apps/api/src/application/casos-de-uso/plataforma/conocimiento-y-chat");
    const ficha = await crearFichaGlobal(FICHA, actor, base.deps);
    await editarFichaGlobal(ficha.id, { ...FICHA, texto: "En Ingresar, pulsa ¿Olvidaste tu contraseña?" }, actor, base.deps);

    await base.pedir({ metodo: "POST", ruta: "/api/chatbot", cuerpo: { mensajes: [{ rol: "usuario", texto: "olvidé mi clave" }] }, permitidos: [] }, base.cookies.visitante);
    expect(base.ia.estado.recibidos.at(-1)?.[0]?.contenido).toContain("Recuperar contraseña: En Ingresar, pulsa");

    await borrarFichaGlobal(ficha.id, actor, base.deps);
    await expect(borrarFichaGlobal(ficha.id, actor, base.deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    await expect(editarFichaGlobal(ficha.id, FICHA, actor, base.deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    for (let vez = 0; vez < 30; vez += 1) await crearFichaGlobal(FICHA, actor, base.deps);
    await expect(crearFichaGlobal(FICHA, actor, base.deps)).rejects.toMatchObject({ codigo: "limite_alcanzado" });
  });

  it("el robot global saluda con su rol, responde por partes con las cifras y tiene límite", async () => {
    const entorno = crearEntorno();
    const cookie = await entorno.ingresar();
    await entorno.pedir("POST", "/api/empresas", DATOS_EMPRESA, cookie);

    const inicio = await (await entorno.pedir("GET", "/api/plataforma/chatbot/inicio", undefined, cookie)).json();
    expect(inicio).toMatchObject({ nombre: "PichangaFlow", rol: "admin_global", restantes: 30 });

    const preguntar = () => entorno.pedir("POST", "/api/plataforma/chatbot", { mensajes: [{ rol: "usuario", texto: "¿cuántas empresas hay?" }] }, cookie);
    const respuesta = await preguntar();
    expect(await respuesta.text()).toBe("Hola, soy el asistente.");
    const sistema = entorno.ia.estado.recibidos.at(-1)?.[0]?.contenido ?? "";
    expect(sistema).toContain("Empresas: 1 activas");
    expect(sistema).not.toContain(ADMIN.correo);

    expect((await entorno.pedir("POST", "/api/plataforma/chatbot", { mensajes: [] }, cookie)).status).toBe(422);
    entorno.ia.estado.falla = true;
    expect((await preguntar()).status).toBe(503);
    entorno.ia.estado.falla = false;
    for (let vez = 0; vez < 28; vez += 1) await preguntar();
    const limite = await preguntar();
    expect(limite.status).toBe(429);
    expect(await limite.json()).toMatchObject({ codigo: "limite_chatbot", whatsapp: null });
  });
});
