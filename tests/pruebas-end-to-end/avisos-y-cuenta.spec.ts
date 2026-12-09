import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

/** 010: campana en vivo, Mi perfil, Historial con favoritos y Privacidad (T029). */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const ANA = "11111111-1111-4111-8111-111111111111";
const CANCHAS = "22222222-2222-4222-8222-222222222222";
const NORTE = "44444444-4444-4444-8444-444444444444";

const perfil = { nombre: "Ana Torres", correo: "ana@ejemplo.pe", dni: null, celular: null, correoPendiente: null };
const aviso = (id: number, texto: string, leido = false) => ({ id, tipo: "pago.confirmado", texto, enlace: "/cuenta/reservas", creadoEn: new Date(Date.now() - id * 60_000).toISOString(), leido });
const fila = (i: number, empresa = { id: CANCHAS, nombre: "Canchas Lima", subdominio: "canchas", disponible: true }) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  empresa,
  cancha: "Uno",
  inicio: new Date(Date.UTC(2026, 10, 30 - i, 23)).toISOString(),
  fin: new Date(Date.UTC(2026, 10, 30 - i, 24)).toISOString(),
  monto: 9000,
  estado: "pagada",
  medio: "yape",
});

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function comoAna(page: Page, sinLeer = { total: 0 }) {
  const conexiones: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
    conexiones.push(conexion);
    conexion.onClose(() => conexiones.splice(conexiones.indexOf(conexion), 1));
  });
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: ANA, nombre: "Ana Torres", correo: "ana@ejemplo.pe", rol: "cliente", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: CANCHAS, nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/cuenta/perfil", (ruta) => (ruta.request().method() === "GET" ? ruta.fulfill({ json: perfil }) : ruta.fallback()));
  let pedidosContador = 0;
  await page.route("**/api/avisos/sin-leer", (ruta) => {
    pedidosContador += 1;
    return ruta.fulfill({ json: sinLeer });
  });
  return { conexiones, pedidosContador: () => pedidosContador };
}

test.describe("Campana de avisos", () => {
  test("muestra cuántos faltan, los lista, marca todo y se actualiza solo con lo que es para Ana", async ({ page }) => {
    const contador = { total: 2 };
    const { conexiones, pedidosContador } = await comoAna(page, contador);
    await page.route("**/api/avisos", (ruta) => ruta.fulfill({ json: { avisos: [aviso(1, "Confirmamos tu pago: Uno, mañana 19:00"), aviso(2, "Tu reserva pasó a Dos", true)], hayMas: false } }));
    await page.route("**/api/avisos/leidos", (ruta) => {
      contador.total = 0;
      return ruta.fulfill({ status: 204 });
    });

    await page.goto(`${COMPLEJO}/cuenta/perfil`);
    const campana = page.getByRole("button", { name: "Avisos: 2 sin leer" });
    await expect(campana).toBeVisible();

    await campana.click();
    await expect(page.getByRole("link", { name: /Confirmamos tu pago: Uno/ })).toHaveAttribute("href", "/cuenta/reservas");
    await sinErroresDeAccesibilidad(page);
    await page.getByRole("button", { name: "Marcar todo como leído" }).click();
    await expect(page.getByRole("button", { name: "Avisos", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    // Un aviso para caja no le toca: no recarga. Uno para Ana, sí.
    await expect.poll(() => conexiones.length).toBeGreaterThan(0);
    const antes = pedidosContador();
    for (const conexion of conexiones) conexion.send(JSON.stringify({ tipo: "avisos", para: "caja" }));
    await page.waitForTimeout(300);
    expect(pedidosContador()).toBe(antes);
    contador.total = 120;
    for (const conexion of conexiones) conexion.send(JSON.stringify({ tipo: "avisos", para: ANA }));
    await expect(page.getByRole("button", { name: "Avisos: 99+ sin leer" })).toBeVisible();
  });
});

test.describe("Cuenta del cliente", () => {
  test("Mi perfil valida y guarda; el cambio de correo queda pendiente hasta confirmar", async ({ page }) => {
    await comoAna(page);
    let guardado: unknown;
    await page.route("**/api/cuenta/perfil", (ruta) => {
      if (ruta.request().method() !== "PUT") return ruta.fallback();
      guardado = ruta.request().postDataJSON();
      return ruta.fulfill({ json: { ...perfil, celular: "987654321" } });
    });
    await page.route("**/api/cuenta/correo", (ruta) => ruta.fulfill({ status: 202, json: {} }));

    await page.goto(`${COMPLEJO}/cuenta/perfil`);
    await expect(page.getByRole("heading", { name: "Mis datos" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Celular (opcional)").fill("123");
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(page.getByText("El celular tiene 9 dígitos y empieza en 9.")).toBeVisible();

    await page.getByLabel("Celular (opcional)").fill("987654321");
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(page.getByText("Datos guardados")).toBeVisible();
    expect(guardado).toEqual({ nombre: "Ana Torres", dni: null, celular: "987654321" });

    await page.unroute("**/api/cuenta/perfil");
    await page.route("**/api/cuenta/perfil", (ruta) => ruta.fulfill({ json: { ...perfil, correoPendiente: "ana.nueva@ejemplo.pe" } }));
    await page.getByLabel("Correo nuevo").fill("ana.nueva@ejemplo.pe");
    await page.getByRole("button", { name: "Enviar enlace de confirmación" }).click();
    await expect(page.getByText("Abre el enlace que enviamos a ana.nueva@ejemplo.pe.", { exact: false })).toBeVisible();
  });

  test("Historial: favoritos arriba, reservas de dos complejos y Ver más", async ({ page }) => {
    await comoAna(page);
    await page.route("**/api/cuenta/complejos", (ruta) =>
      ruta.fulfill({
        json: [
          { id: NORTE, nombre: "Pichanga Norte", subdominio: "norte", logoUrl: null, favorito: true, disponible: true },
          { id: CANCHAS, nombre: "Canchas Lima", subdominio: "canchas", logoUrl: null, favorito: false, disponible: true },
        ],
      }),
    );
    let favorito: string | undefined;
    await page.route(`**/api/cuenta/favoritos/${CANCHAS}`, (ruta) => {
      favorito = ruta.request().method();
      return ruta.fulfill({ status: 204 });
    });
    const norte = { id: NORTE, nombre: "Pichanga Norte", subdominio: "norte", disponible: true };
    await page.route("**/api/cuenta/historial?**", (ruta) => {
      const despues = new URL(ruta.request().url()).searchParams.get("antesDe");
      return ruta.fulfill({
        json: despues
          ? { filas: [fila(20, norte)], siguiente: null, faltan: [] }
          : { filas: Array.from({ length: 20 }, (_, i) => fila(i, i % 2 ? norte : undefined)), siguiente: `${fila(19).inicio}|${fila(19).id}`, faltan: [] },
      });
    });

    await page.goto(`${COMPLEJO}/cuenta/historial`);
    const complejos = page.getByRole("heading", { name: "Mis complejos" }).locator("xpath=ancestor::section");
    await expect(complejos.getByRole("listitem").first()).toContainText("Pichanga Norte");
    await expect(page.getByRole("region", { name: "Historial de reservas" }).getByRole("row")).toHaveCount(21);
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Ver más" }).click();
    await expect(page.getByRole("region", { name: "Historial de reservas" }).getByRole("row")).toHaveCount(22);

    await page.getByRole("button", { name: "Marcar Canchas Lima como favorito" }).click();
    await expect.poll(() => favorito).toBe("PUT");
  });

  test("Privacidad: con reservas pendientes explica qué cancelar; sin ellas elimina la cuenta", async ({ page }) => {
    await comoAna(page);
    let intentos = 0;
    await page.route("**/api/cuenta/eliminar", (ruta) => {
      intentos += 1;
      return intentos === 1
        ? ruta.fulfill({ status: 409, json: { codigo: "tiene_pendientes", mensaje: "Antes de eliminar tu cuenta, cancela tus reservas y eventos pendientes.", pendientes: [{ complejo: "Canchas Lima", detalle: "Reserva en Uno", inicio: "2030-01-07T19:00:00-05:00" }] } })
        : ruta.fulfill({ status: 204 });
    });
    await page.route("**/ingresar**", (ruta) => ruta.fulfill({ body: "<html lang='es'><title>Ingresar</title><h1>Ingresar</h1></html>", contentType: "text/html" }));

    await page.goto(`${COMPLEJO}/cuenta/privacidad`);
    await expect(page.getByRole("link", { name: "Descargar (JSON)" })).toHaveAttribute("href", "/api/cuenta/mis-datos");
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Eliminar mi cuenta" }).click();
    const dialogo = page.getByRole("dialog", { name: "Eliminar mi cuenta" });
    await dialogo.getByLabel("Escribe tu contraseña para confirmar").fill("clave");
    await dialogo.getByRole("button", { name: "Eliminar definitivamente" }).click();
    await expect(dialogo.getByText("Reserva en Uno · Canchas Lima", { exact: false })).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await dialogo.getByRole("button", { name: "Eliminar definitivamente" }).click();
    await expect(page).toHaveURL(/\/ingresar\?cuenta=eliminada/);
  });
});
