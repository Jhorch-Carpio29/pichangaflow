import { describe, expect, it } from "vitest";
import { separarTurnos } from "../../../apps/api/src/application/casos-de-uso/reservas/separar";
import { crearEntorno, NADIE, probarMatriz, type Caso } from "./matriz-rutas";

/** Chatbot (RF-IA-01 a 04) y base de conocimiento (RF-CFG-12). */

const FICHA = { titulo: "Duchas", texto: "Sí, con agua caliente." };

probarMatriz("cada rol contra cada ruta de la base de conocimiento", [
  { metodo: "GET", ruta: "/api/conocimiento", permitidos: ["admin"] },
  { metodo: "POST", ruta: "/api/conocimiento", cuerpo: FICHA, permitidos: ["admin"] },
  { metodo: "PUT", ruta: `/api/conocimiento/${NADIE}`, cuerpo: FICHA, permitidos: ["admin"] },
  { metodo: "DELETE", ruta: `/api/conocimiento/${NADIE}`, permitidos: ["admin"] },
]);

const preguntar = (texto: string, historia: { rol: "usuario" | "asistente"; texto: string }[] = []): Caso => ({
  metodo: "POST",
  ruta: "/api/chatbot",
  cuerpo: { mensajes: [...historia, { rol: "usuario", texto }] },
  permitidos: [],
});

async function conWhatsapp() {
  const base = await crearEntorno();
  const complejo = base.deps.complejoDe(base.empresa);
  await complejo.guardarPerfil({ ...(await complejo.obtenerPerfil()), whatsapp: "987654321" });
  await base.cachePublica.olvidar(base.empresa.id);
  return base;
}

describe("chatbot del complejo", () => {
  it("cualquiera pregunta, con o sin cuenta, y la respuesta llega por partes", async () => {
    const { pedir, cookies, ia } = await crearEntorno();
    for (const cookie of [cookies.visitante, cookies.cliente]) {
      const respuesta = await pedir(preguntar("¿Cuánto cuesta?"), cookie);
      expect(respuesta.status).toBe(200);
      expect(respuesta.headers.get("content-type")).toContain("text/plain");
      expect(respuesta.headers.get("cache-control")).toContain("no-store");
      expect(await respuesta.text()).toBe("Hola, soy el asistente.");
    }
    expect(ia.estado.recibidos).toHaveLength(2);
  });

  it("el saludo trae el nombre, los ejemplos y los mensajes que quedan", async () => {
    const { pedir, cookies } = await crearEntorno();
    await pedir(preguntar("hola"), cookies.cliente);
    const respuesta = await pedir({ metodo: "GET", ruta: "/api/chatbot/inicio", permitidos: [] }, cookies.cliente);
    expect(await respuesta.json()).toMatchObject({ nombre: expect.any(String), ejemplos: expect.arrayContaining([expect.any(String)]), restantes: 29 });
  });

  it("el contexto lleva tarifas, fichas y disponibilidad, pero ningún dato de clientes", async () => {
    const base = await crearEntorno();
    await base.pedir({ metodo: "POST", ruta: "/api/conocimiento", cuerpo: FICHA, permitidos: [] }, base.cookies.admin);
    const manana = new Date(Date.now() + 24 * 60 * 60 * 1000 - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await separarTurnos({ canchaId: base.cancha.id, inicio: `${manana}T19:00:00-05:00`, turnos: 1 }, base.como(base.ana), base.deps);

    await base.pedir(preguntar("¿hay cancha mañana a las 7 de la noche?"), base.cookies.visitante);
    const sistema = base.ia.estado.recibidos.at(-1)?.[0]?.contenido ?? "";

    expect(sistema).toContain("S/ 90.00");
    expect(sistema).toContain("Duchas: Sí, con agua caliente.");
    expect(sistema).toContain(`/?fecha=${manana}`);
    expect(sistema).not.toContain("19:00-20:00");
    expect(sistema).toContain("20:00-21:00");
    for (const dato of [base.ana.correo, base.ana.nombre, base.cajero.correo]) expect(sistema).not.toContain(dato);
  });

  it("responde según el rol: el cajero recibe su menú y los pagos por verificar, el visitante no", async () => {
    const base = await crearEntorno();
    await base.pedir(preguntar("¿cuántos pagos hay?"), base.cookies.cajero);
    const cajero = base.ia.estado.recibidos.at(-1)?.[0]?.contenido ?? "";
    expect(cajero).toContain("Hablas con un cajero");
    expect(cajero).toContain("Pagos por verificar: ");
    expect(cajero).not.toContain("Ingresos de hoy");

    await base.pedir(preguntar("¿cuánto se vendió hoy?"), base.cookies.admin);
    expect(base.ia.estado.recibidos.at(-1)?.[0]?.contenido).toContain("Ingresos de hoy");

    await base.pedir(preguntar("hola"), base.cookies.visitante);
    expect(base.ia.estado.recibidos.at(-1)?.[0]?.contenido).not.toContain("<datos_del_panel>");
  });

  it.each([
    ["visitante", "publico", "¿Cuánto cuesta una hora de cancha?"],
    ["cliente", "cliente", "¿Dónde veo mis reservas?"],
    ["cajero", "cajero", "¿Cuántos pagos hay por verificar?"],
    ["garitero", "garitero", "¿Cómo registro un auto en la cochera?"],
    ["admin", "admin_empresa", "¿Dónde cambio las tarifas?"],
  ] as const)("el saludo de %s trae su rol y sus ejemplos", async (quien, rol, ejemplo) => {
    const { pedir, cookies } = await crearEntorno();
    const respuesta = await pedir({ metodo: "GET", ruta: "/api/chatbot/inicio", permitidos: [] }, cookies[quien]);
    expect(await respuesta.json()).toMatchObject({ rol, ejemplos: expect.arrayContaining([ejemplo]) });
  });

  it("solo usa datos de su complejo", async () => {
    const base = await crearEntorno();
    const otra = await base.empresaActiva("otra-cancha");
    await base.deps.conocimientoDe(otra).crear({ titulo: "Secreto", texto: "Promoción solo de la otra empresa" });

    await base.pedir(preguntar("¿tienen promociones?"), base.cookies.visitante);
    expect(base.ia.estado.recibidos.at(-1)?.[0]?.contenido).not.toContain("Promoción solo de la otra empresa");
  });

  it("el mensaje 31 del día no llega a la IA y ofrece el WhatsApp", async () => {
    const { pedir, cookies, ia } = await conWhatsapp();
    for (let vez = 0; vez < 30; vez += 1) expect((await pedir(preguntar("hola"), cookies.cliente)).status).toBe(200);

    const respuesta = await pedir(preguntar("hola"), cookies.cliente);
    expect(respuesta.status).toBe(429);
    expect(await respuesta.json()).toMatchObject({ codigo: "limite_chatbot", whatsapp: "987654321", mensaje: expect.stringContaining("30 mensajes") });
    expect(ia.estado.recibidos).toHaveLength(30);

    // Otra persona (sin cuenta) todavía puede preguntar.
    expect((await pedir(preguntar("hola"), cookies.visitante)).status).toBe(200);
  });

  it("el tope diario del complejo corta a todos", async () => {
    const base = await conWhatsapp();
    const hoy = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    base.uso.filas.set(`${base.empresa.id}|*|${hoy}`, 300);

    const respuesta = await base.pedir(preguntar("hola"), base.cookies.visitante);
    expect(respuesta.status).toBe(429);
    expect(await respuesta.json()).toMatchObject({ mensaje: expect.stringContaining("WhatsApp") });
  });

  it("si la IA falla responde 503 con un mensaje amable", async () => {
    const { pedir, cookies, ia } = await crearEntorno();
    ia.estado.falla = true;
    const respuesta = await pedir(preguntar("hola"), cookies.visitante);
    expect(respuesta.status).toBe(503);
    expect(await respuesta.json()).toMatchObject({ codigo: "asistente_no_disponible" });
  });

  it.each([
    ["vacío", { mensajes: [] }],
    ["muy largo", { mensajes: [{ rol: "usuario", texto: "x".repeat(501) }] }],
    ["sin pregunta al final", { mensajes: [{ rol: "asistente", texto: "hola" }] }],
    ["más de 10 mensajes", { mensajes: Array.from({ length: 11 }, () => ({ rol: "usuario", texto: "hola" })) }],
  ])("rechaza un pedido %s", async (_caso, cuerpo) => {
    const { pedir, cookies, ia } = await crearEntorno();
    const respuesta = await pedir({ metodo: "POST", ruta: "/api/chatbot", cuerpo, permitidos: [] }, cookies.visitante);
    expect(respuesta.status).toBe(422);
    expect(ia.estado.recibidos).toHaveLength(0);
  });
});

describe("base de conocimiento", () => {
  it("el admin crea, edita y borra fichas", async () => {
    const { pedir, cookies } = await crearEntorno();
    const creada = await (await pedir({ metodo: "POST", ruta: "/api/conocimiento", cuerpo: FICHA, permitidos: [] }, cookies.admin)).json();
    expect(creada).toMatchObject(FICHA);

    const editada = await pedir({ metodo: "PUT", ruta: `/api/conocimiento/${creada.id}`, cuerpo: { titulo: "Duchas", texto: "Solo agua fría." }, permitidos: [] }, cookies.admin);
    expect(await editada.json()).toMatchObject({ texto: "Solo agua fría." });

    expect((await pedir({ metodo: "DELETE", ruta: `/api/conocimiento/${creada.id}`, permitidos: [] }, cookies.admin)).status).toBe(204);
    expect(await (await pedir({ metodo: "GET", ruta: "/api/conocimiento", permitidos: [] }, cookies.admin)).json()).toEqual([]);
    expect((await pedir({ metodo: "DELETE", ruta: `/api/conocimiento/${creada.id}`, permitidos: [] }, cookies.admin)).status).toBe(404);
  });

  it("no pasa de 30 fichas", async () => {
    const { pedir, cookies } = await crearEntorno();
    for (let vez = 0; vez < 30; vez += 1) await pedir({ metodo: "POST", ruta: "/api/conocimiento", cuerpo: FICHA, permitidos: [] }, cookies.admin);
    const respuesta = await pedir({ metodo: "POST", ruta: "/api/conocimiento", cuerpo: FICHA, permitidos: [] }, cookies.admin);
    expect(respuesta.status).toBe(409);
    expect(await respuesta.json()).toMatchObject({ codigo: "limite_alcanzado" });
  });
});
