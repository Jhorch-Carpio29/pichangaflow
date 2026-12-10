import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** 012: panel global, auditoría, planes y suscripciones, conocimiento general y robot del Admin Global (T022). */

const puerto = process.env.PUERTO_E2E ?? "3100";
const ADMIN = `http://admin.localhost:${puerto}`;
const EMPRESA_ID = "2b7f1b1e-7a55-4c8e-a4b1-3e6c1b1f0a22";
const PLAN = { id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", nombre: "Básico", precioMensual: 9900, maxCanchas: 3, maxPersonal: 5 };
const hoy = () => new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

const PANEL = () => ({
  hoy: hoy(),
  empresas: { activas: 2, suspendidas: 1, conError: 1, preparando: 0 },
  totalHoy: { reservas: 12, ventas: 4550, mensajes: 30 },
  totalMes: { reservas: 340, ventas: 125000, mensajes: 800 },
  porEmpresa: [
    { id: EMPRESA_ID, nombre: "Canchas Lima", subdominio: "canchaslima", estado: "activa", hoy: { reservas: 12, ventas: 4550, mensajes: 30 }, mes: { reservas: 340, ventas: 125000, mensajes: 800 } },
    { id: "3c8f2c2f-8b66-4d9f-b5c2-4f7d2c2f1b33", nombre: "Gol Sur", subdominio: "golsur", estado: "suspendida", hoy: { reservas: 0, ventas: 0, mensajes: 0 }, mes: { reservas: 0, ventas: 0, mensajes: 0 } },
  ],
  errores: [{ id: 7, empresa: "Rota SAC", creadoEn: "2026-12-08T15:00:00.000Z" }],
});

async function sinErroresDeAccesibilidad(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animacion) => !(animacion instanceof CSSTransition)));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function conSesion(page: Page) {
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Admin Ejemplo", correo: "admin@ejemplo.pe", rol: "admin_global", correoConfirmado: true } }));
  await page.route("**/api/plataforma/panel", (ruta) => ruta.fulfill({ json: PANEL() }));
  await page.route("**/api/plataforma/chatbot/inicio", (ruta) =>
    ruta.fulfill({ json: { nombre: "PichangaFlow", rol: "admin_global", whatsapp: null, telefono: null, ejemplos: ["¿Cuántas empresas están activas?", "¿Qué empresa vendió más este mes?", "¿Qué suscripciones están por vencer?"], restantes: 30 } }),
  );
}

test.describe("Panel global", () => {
  test("muestra empresas, actividad de hoy y del mes y los errores recientes, sin errores de accesibilidad", async ({ page }) => {
    await conSesion(page);
    await page.goto(ADMIN);

    await expect(page.getByText("Empresas activas")).toBeVisible();
    await expect(page.getByText("1 suspendidas · 1 con error")).toBeVisible();
    await expect(page.getByText("S/ 45.50")).toHaveCount(2);
    await expect(page.getByText("340 en el mes")).toBeVisible();
    await expect(page.getByText(/1 alta falló/)).toBeVisible();
    await expect(page.getByText(/Rota SAC/)).toBeVisible();
    const tabla = page.getByRole("region", { name: "Actividad por empresa" });
    await expect(tabla.getByRole("row", { name: /Gol Sur Suspendida/ })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("el robot del panel global saluda al Admin Global y responde con sus cifras", async ({ page }) => {
    await conSesion(page);
    const pedidos: unknown[] = [];
    await page.route("**/api/plataforma/chatbot", (ruta) => {
      pedidos.push(ruta.request().postDataJSON());
      return ruta.fulfill({ contentType: "text/plain; charset=utf-8", body: "Hay 2 empresas activas: Canchas Lima y otra." });
    });
    await page.goto(ADMIN);

    await page.getByRole("button", { name: "Abrir el asistente virtual" }).click();
    const chat = page.getByRole("dialog", { name: "Asistente virtual de PichangaFlow" });
    await expect(chat.getByText(/cifras de la plataforma/)).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await chat.getByRole("button", { name: "¿Cuántas empresas están activas?" }).click();
    await expect(chat.getByText("Hay 2 empresas activas: Canchas Lima y otra.")).toBeVisible();
    expect(pedidos).toEqual([{ mensajes: [{ rol: "usuario", texto: "¿Cuántas empresas están activas?" }] }]);
  });
});

test.describe("Auditoría global", () => {
  test("lista, filtra por tipo de acción y muestra el detalle, sin errores de accesibilidad", async ({ page }) => {
    await conSesion(page);
    const consultas: string[] = [];
    await page.route("**/api/plataforma/auditoria?**", (ruta) => {
      const url = new URL(ruta.request().url());
      consultas.push(url.search);
      const suspension = { id: 9, usuario: "Admin Ejemplo", accion: "empresa.suspension", antes: { estado: "activa" }, despues: { estado: "suspendida" }, ip: "190.1.2.3", creadoEn: "2026-12-09T15:00:00.000Z" };
      const ingreso = { id: 8, usuario: "Admin Ejemplo", accion: "ingreso", antes: null, despues: null, ip: "190.1.2.3", creadoEn: "2026-12-09T14:00:00.000Z" };
      return ruta.fulfill({ json: { registros: url.searchParams.get("grupo") === "suspensiones" ? [suspension] : [suspension, ingreso], siguiente: null } });
    });
    await page.goto(`${ADMIN}/auditoria`);

    const lista = page.getByRole("list", { name: "Registros de auditoría global" });
    await expect(lista.getByText("ingresó al panel global")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("combobox", { name: "Tipo de acción" }).click();
    await page.getByRole("option", { name: "Suspensiones y reactivaciones" }).click();
    await expect(lista.getByText("ingresó al panel global")).toHaveCount(0);
    expect(consultas.at(-1)).toContain("grupo=suspensiones");
    await lista.getByText("Ver detalle").click();
    await expect(lista.getByText("estado: activa → suspendida")).toBeVisible();
  });
});

test.describe("Planes y suscripciones", () => {
  test("crea un plan y registra un pago que corre el vencimiento, sin errores de accesibilidad", async ({ page }) => {
    await conSesion(page);
    const planes = [PLAN];
    let pagadaHasta: string | null = null;
    const enviados: unknown[] = [];
    await page.route("**/api/planes", (ruta) => {
      if (ruta.request().method() === "POST") {
        const plan = { ...(ruta.request().postDataJSON() as object), id: "5a5d0a4f-3e5f-4b2b-8d58-1c9b2a4d3e22" } as typeof PLAN;
        planes.push(plan);
        return ruta.fulfill({ status: 201, json: plan });
      }
      return ruta.fulfill({ json: planes });
    });
    await page.route("**/api/plataforma/suscripciones", (ruta) =>
      ruta.fulfill({ json: [{ empresaId: EMPRESA_ID, nombre: "Canchas Lima", estadoEmpresa: "activa", plan: "Básico", precioMensual: 9900, pagadaHasta, estado: pagadaHasta ? "al_dia" : "sin_pagos" }] }),
    );
    await page.route(`**/api/plataforma/suscripciones/${EMPRESA_ID}/pagos`, (ruta) => {
      if (ruta.request().method() === "POST") {
        enviados.push(ruta.request().postDataJSON());
        pagadaHasta = "2027-02-09";
        return ruta.fulfill({ status: 201, json: { id: "6b6e1b5a-4f6a-4c3c-9e69-2dac3b5e4f33", monto: 19800, meses: 2, medio: "yape", nota: null, desde: "2026-12-09", hasta: "2027-02-09", creadoEn: "2026-12-09T15:00:00.000Z" } });
      }
      return ruta.fulfill({ json: [] });
    });
    await page.goto(`${ADMIN}/planes`);

    await expect(page.getByRole("cell", { name: "Sin pagos" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Nuevo plan" }).click();
    const dialogoPlan = page.getByRole("dialog", { name: "Nuevo plan" });
    await dialogoPlan.getByLabel("Nombre").fill("Inicial");
    await dialogoPlan.getByLabel("Precio mensual (S/)").fill("49.90");
    await dialogoPlan.getByLabel("Máximo de canchas").fill("1");
    await dialogoPlan.getByLabel("Máximo de personal activo").fill("2");
    await dialogoPlan.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("cell", { name: "Inicial", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "S/ 49.90" })).toBeVisible();

    await page.getByRole("button", { name: "Registrar pago de Canchas Lima" }).click();
    const dialogoPago = page.getByRole("dialog", { name: "Pagos de Canchas Lima" });
    await expect(dialogoPago.getByText("Sin pagos registrados.")).toBeVisible();
    await dialogoPago.getByRole("combobox", { name: "Meses" }).click();
    await page.getByRole("option", { name: "2 meses", exact: true }).click();
    await expect(dialogoPago.getByLabel("Monto (S/)")).toHaveValue("198.00");
    await dialogoPago.getByRole("combobox", { name: "Medio" }).click();
    await page.getByRole("option", { name: "Yape" }).click();
    await sinErroresDeAccesibilidad(page);
    await dialogoPago.getByRole("button", { name: "Registrar pago" }).click();

    await expect(page.getByRole("cell", { name: "Al día" })).toBeVisible();
    expect(enviados).toEqual([{ monto: 19800, meses: 2, medio: "yape" }]);
  });
});

test.describe("Base de conocimiento general", () => {
  test("el Admin Global agrega una ficha para el chatbot de todos los complejos", async ({ page }) => {
    await conSesion(page);
    const fichas: object[] = [];
    await page.route("**/api/plataforma/conocimiento", (ruta) => {
      if (ruta.request().method() === "POST") {
        const ficha = { ...(ruta.request().postDataJSON() as object), id: "7c7f2c6b-5a7b-4d4d-8f7a-3ebd4c6f5a44", actualizadoEn: "2026-12-09T15:00:00.000Z" };
        fichas.push(ficha);
        return ruta.fulfill({ status: 201, json: ficha });
      }
      return ruta.fulfill({ json: fichas });
    });
    await page.goto(`${ADMIN}/conocimiento`);

    await expect(page.getByText("Estas fichas las usa el asistente de todos los complejos.")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await page.getByRole("button", { name: "Nueva ficha" }).click();
    const dialogo = page.getByRole("dialog", { name: "Nueva ficha" });
    await dialogo.getByLabel("Título o pregunta").fill("¿Cómo recupero mi contraseña?");
    await dialogo.getByLabel("Respuesta o información").fill("En Ingresar, pulsa ¿Olvidaste tu contraseña?");
    await dialogo.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByRole("list", { name: "Fichas" }).getByText("¿Cómo recupero mi contraseña?")).toBeVisible();
    await expect(page.getByText("1 de 30 fichas")).toBeVisible();
  });
});
