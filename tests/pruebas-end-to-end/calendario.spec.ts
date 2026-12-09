import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const ANIO = Number(new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 4));
const SIGUIENTE = ANIO + 1;
const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";

const cancha = { id: UNO, nombre: "Cancha 1", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 20, y: 30, giro: 0 }, fotos: [] };

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Back simulado. Devuelve los pedidos que cambian algo. */
async function comoAdmin(page: Page) {
  const pedidos: { metodo: string; ruta: string; cuerpo: unknown }[] = [];

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "d@ejemplo.pe", rol: "admin_empresa", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/canchas", (ruta) => ruta.fulfill({ json: { maximo: 3, canchas: [cancha] } }));
  await page.route("**/api/calendario?**", (ruta) => {
    const anio = Number(new URL(ruta.request().url()).searchParams.get("anio"));
    return ruta.fulfill({
      json: {
        anio,
        feriados: [
          { fecha: `${anio}-07-28`, nombre: "Fiestas Patrias", abre: true },
          { fecha: `${anio}-12-25`, nombre: "Navidad", abre: false },
        ],
        cierres: anio === SIGUIENTE ? [{ fecha: `${SIGUIENTE}-01-02`, motivo: "Inventario anual" }] : [],
      },
    });
  });
  await page.route(/\/api\/(feriados|cierres|bloqueos)/, async (ruta) => {
    const peticion = ruta.request();
    if (peticion.method() === "GET") {
      return ruta.fulfill({
        json: [{ id: "6f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d13", canchaId: UNO, inicio: `${SIGUIENTE}-03-02T19:00:00.000Z`, fin: `${SIGUIENTE}-03-02T21:00:00.000Z`, motivo: "Cambio de redes" }],
      });
    }
    pedidos.push({ metodo: peticion.method(), ruta: new URL(peticion.url()).pathname, cuerpo: peticion.method() === "DELETE" ? null : peticion.postDataJSON() });
    return ruta.fulfill({ status: peticion.method() === "POST" ? 201 : 204, json: peticion.method() === "POST" ? {} : undefined });
  });

  return pedidos;
}

test.describe("Feriados y bloqueos", () => {
  test("muestra feriados, días cerrados y bloqueos sin errores de accesibilidad", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/bloqueos`);

    await expect(page.getByRole("heading", { name: "Feriados y bloqueos" })).toBeVisible();
    await expect(page.getByRole("heading", { name: `Feriados del Perú ${ANIO}` })).toBeVisible();
    await expect(page.getByRole("switch", { name: /Fiestas Patrias/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("switch", { name: /Navidad/ })).toHaveAttribute("aria-checked", "false");
    await expect(page.getByText("Cancha 1 · Cambio de redes")).toBeVisible();
    await expect(page.getByText("14:00 – 16:00")).toBeVisible();

    await sinErroresDeAccesibilidad(page);
  });

  test("cierra un feriado con el interruptor y cambia de año", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/bloqueos`);

    await page.getByRole("radio", { name: String(SIGUIENTE) }).click();
    await expect(page.getByText("Inventario anual")).toBeVisible();

    await page.getByRole("switch", { name: /Fiestas Patrias/ }).click();
    await expect.poll(() => pedidos.at(-1)).toEqual({ metodo: "PUT", ruta: `/api/feriados/${SIGUIENTE}-07-28`, cuerpo: { abre: false } });
  });

  test("agrega un día cerrado con su motivo", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/bloqueos`);

    await page.getByRole("button", { name: "Cerrar ese día" }).click();
    await expect(page.getByText("Escribe el motivo (al menos 3 caracteres).")).toBeVisible();

    await page.getByLabel("Fecha").first().fill(`${SIGUIENTE}-01-02`);
    await page.getByLabel("Motivo").first().fill("Inventario anual");
    await page.getByRole("button", { name: "Cerrar ese día" }).click();

    await expect.poll(() => pedidos.at(-1)).toEqual({ metodo: "POST", ruta: "/api/cierres", cuerpo: { fecha: `${SIGUIENTE}-01-02`, motivo: "Inventario anual" } });
  });

  test("bloquea una cancha hasta la medianoche, en hora de Lima", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/bloqueos`);

    const bloqueos = page.getByRole("region").filter({ has: page.getByRole("heading", { name: "Bloqueos de horario" }) });
    const formulario = page.locator("form").filter({ has: page.getByRole("button", { name: "Bloquear" }) });

    await formulario.getByRole("combobox", { name: "¿Qué se bloquea?" }).click();
    await page.getByRole("option", { name: "Cancha 1" }).click();
    await formulario.getByLabel("Fecha").fill(`${SIGUIENTE}-03-02`);
    await formulario.getByLabel("Desde").selectOption("20:00");
    await formulario.getByLabel("Hasta").selectOption("24:00");
    await formulario.getByLabel("Motivo").fill("Cambio de luces");
    await formulario.getByRole("button", { name: "Bloquear" }).click();

    await expect.poll(() => pedidos.at(-1)).toEqual({
      metodo: "POST",
      ruta: "/api/bloqueos",
      cuerpo: { canchaId: UNO, inicio: `${SIGUIENTE}-03-02T20:00:00-05:00`, fin: `${SIGUIENTE}-03-03T00:00:00-05:00`, motivo: "Cambio de luces" },
    });
    await expect(bloqueos).toHaveCount(0);
  });

  test("quita un bloqueo", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/bloqueos`);

    await page.getByRole("button", { name: /Quitar el bloqueo de Cancha 1/ }).click();
    await expect.poll(() => pedidos.at(-1)).toEqual({ metodo: "DELETE", ruta: "/api/bloqueos/6f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d13", cuerpo: null });
  });
});
