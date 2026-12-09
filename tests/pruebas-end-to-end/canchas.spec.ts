import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const cancha = (id: string, nombre: string, extra: object = {}) => ({
  id,
  nombre,
  deporte: "futbol",
  superficie: "grass_sintetico",
  techada: false,
  capacidad: 14,
  estado: "activa",
  plano: { x: 20, y: 30, giro: 0 },
  fotos: [],
  ...extra,
});

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const DOS = "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12";

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Back simulado con dos canchas. Devuelve los pedidos que cambian algo. */
async function comoAdmin(page: Page, maximo = 3) {
  const pedidos: { metodo: string; ruta: string; cuerpo: unknown }[] = [];
  const lista = { maximo, canchas: [cancha(UNO, "Cancha 1"), cancha(DOS, "Cancha 2", { estado: "mantenimiento", plano: { x: 70, y: 60, giro: 90 }, techada: true })] };

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "d@ejemplo.pe", rol: "admin_empresa", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/canchas**", async (ruta) => {
    const peticion = ruta.request();
    if (peticion.method() === "GET") return ruta.fulfill({ json: lista });

    pedidos.push({ metodo: peticion.method(), ruta: new URL(peticion.url()).pathname, cuerpo: peticion.postDataJSON() });
    if (peticion.method() === "POST" && new URL(peticion.url()).pathname === "/api/canchas") {
      return ruta.fulfill({ status: 201, json: cancha("6f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d13", "Nueva") });
    }
    return ruta.fulfill({ status: 204 });
  });

  return pedidos;
}

test.describe("Canchas y plano", () => {
  test("muestra el plano y las canchas sin errores de accesibilidad", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/canchas`);

    await expect(page.getByRole("heading", { name: "Canchas y plano" })).toBeVisible();
    await expect(page.getByText("de 3 canchas de tu plan")).toBeVisible();
    await expect(page.getByRole("group", { name: "Plano del complejo" }).getByRole("button")).toHaveCount(2);
    await expect(page.getByText("Fútbol · Grass sintético · Techada · 14 jugadores")).toBeVisible();
    await expect(page.getByText("En mantenimiento")).toBeVisible();

    await sinErroresDeAccesibilidad(page);
  });

  test("con el teclado se mueve y se gira una cancha, y se guarda el plano", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/canchas`);

    const guardar = page.getByRole("button", { name: "Guardar plano" });
    await expect(guardar).toBeDisabled();

    await page.getByRole("button", { name: /^Cancha 1, activa/ }).focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("r");
    await guardar.click();

    await expect(page.getByText("Plano guardado")).toBeVisible();
    expect(pedidos.at(-1)).toEqual({ metodo: "PUT", ruta: "/api/canchas/plano", cuerpo: { canchas: [{ id: UNO, x: 21, y: 35, giro: 90 }] } });
  });

  test("se arrastra una cancha con el ratón", async ({ page, isMobile }) => {
    test.skip(isMobile, "En celular se usa el toque; el arrastre con ratón se prueba en computadora.");
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/canchas`);

    const caja = await page.getByRole("button", { name: /^Cancha 1, activa/ }).boundingBox();
    if (!caja) throw new Error("No se ve la cancha");

    await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
    await page.mouse.down();
    await page.mouse.move(caja.x + caja.width / 2 + 120, caja.y + caja.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Guardar plano" }).click();

    await expect.poll(() => pedidos.length).toBe(1);
    const [movida] = (pedidos[0]?.cuerpo as { canchas: { x: number; y: number }[] }).canchas;
    expect(movida?.x).toBeGreaterThan(20);
    expect(movida?.y).toBeGreaterThan(30);
  });

  test("crea una cancha validando sus datos", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/canchas`);

    await page.getByRole("button", { name: "Nueva cancha" }).click();
    const dialogo = page.getByRole("dialog", { name: "Nueva cancha" });
    await dialogo.getByLabel("Nombre").fill("C");
    await dialogo.getByRole("button", { name: "Crear cancha" }).click();
    await expect(dialogo.getByText("Escribe al menos 2 caracteres.")).toBeVisible();

    await dialogo.getByLabel("Nombre").fill("Cancha techada");
    await dialogo.getByRole("checkbox", { name: "Es techada" }).check();
    await dialogo.getByRole("button", { name: "Crear cancha" }).click();

    await expect(dialogo).toBeHidden();
    expect(pedidos.at(-1)?.cuerpo).toEqual({ nombre: "Cancha techada", deporte: "futbol", superficie: "grass_sintetico", techada: true, capacidad: 14 });
  });

  test("con el cupo del plan lleno no deja crear otra", async ({ page }) => {
    await comoAdmin(page, 2);
    await page.goto(`${COMPLEJO}/panel/canchas`);

    await expect(page.getByRole("button", { name: "Nueva cancha" })).toBeDisabled();
    await expect(page.getByText("Para agregar otra, desactiva una o mejora tu plan.")).toBeVisible();
  });

  test("desactivar pide confirmación", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/canchas`);

    await page.getByRole("button", { name: "Desactivar" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Desactivar" }).click();

    await expect.poll(() => pedidos.at(-1)).toEqual({ metodo: "POST", ruta: `/api/canchas/${UNO}/estado`, cuerpo: { estado: "inactiva" } });
  });
});
