import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

/** Logo de 1 × 1 píxel, para no depender de archivos. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const PERFIL = {
  nombre: "Canchas Lima",
  descripcion: "Cuatro canchas de grass sintético",
  direccion: "Av. Los Héroes 123",
  latitud: -13.1588,
  longitud: -74.2232,
  telefono: null,
  whatsapp: "987654321",
  horarioAtencion: "Lunes a domingo, 8:00 a 23:00",
  servicios: ["cochera"],
  colorMarca: "#0b5cad",
  logoUrl: "/api/archivos/logo.png",
  fotos: [
    {
      id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11",
      url: "/api/archivos/foto-1.png",
    },
    {
      id: "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12",
      url: "/api/archivos/foto-2.png",
    },
  ],
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Back simulado: un Admin de empresa con su complejo ya configurado. Devuelve los pedidos recibidos. */
async function comoAdmin(page: Page) {
  const pedidos: {
    metodo: string;
    ruta: string;
    tipo: string;
    cuerpo: unknown;
  }[] = [];

  await page.route("https://tile.openstreetmap.org/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route("**/api/archivos/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route("**/api/acceso/sesion", (ruta) =>
    ruta.fulfill({
      json: {
        id: "11111111-1111-4111-8111-111111111111",
        nombre: "Dueña",
        correo: "d@ejemplo.pe",
        rol: "admin_empresa",
        correoConfirmado: true,
      },
    }),
  );
  await page.route("**/api/empresa-actual", (ruta) =>
    ruta.fulfill({
      json: {
        id: "22222222-2222-4222-8222-222222222222",
        nombre: PERFIL.nombre,
        subdominio: "canchas",
        colorMarca: PERFIL.colorMarca,
        logoUrl: PERFIL.logoUrl,
      },
    }),
  );
  await page.route("**/api/complejo/**", async (ruta) => {
    const peticion = ruta.request();
    const camino = new URL(peticion.url()).pathname;
    const tipo = (await peticion.headerValue("content-type")) ?? "";
    pedidos.push({
      metodo: peticion.method(),
      ruta: camino,
      tipo,
      cuerpo: tipo.includes("json") ? peticion.postDataJSON() : null,
    });

    if (camino.endsWith("/marca")) return ruta.fulfill({ json: { colorMarca: "#8a6d00", ajustado: true } });
    if (peticion.method() === "GET") return ruta.fulfill({ json: PERFIL });
    return ruta.fulfill({ status: 204 });
  });

  return pedidos;
}

test.describe("Mi complejo", () => {
  test("muestra marca, datos y fotos sin errores de accesibilidad", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/complejo`);

    await expect(page.getByRole("heading", { name: "Mi complejo" })).toBeVisible();
    await expect(page.getByLabel("Nombre comercial")).toHaveValue("Canchas Lima");
    await expect(page.getByLabel("WhatsApp (opcional)")).toHaveValue("987654321");
    await expect(page.getByRole("checkbox", { name: "Cochera" })).toBeChecked();
    await expect(page.getByText("2 de 8. La primera es la portada de tu página.")).toBeVisible();
    await expect(page.getByText("Punto marcado: -13.1588, -74.2232")).toBeVisible();

    await sinErroresDeAccesibilidad(page);
  });

  test("el menú lleva el nombre y el logo del complejo", async ({ page, isMobile }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/complejo`);
    if (isMobile) await page.getByRole("button", { name: "Abrir menú" }).click();

    const menu = isMobile ? page.getByRole("dialog") : page.locator("aside").first();
    await expect(menu.getByText("Canchas Lima")).toBeVisible();
    await expect(menu.locator('img[src="/api/archivos/logo.png"]')).toBeVisible();
  });

  test("guarda los datos validados", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/complejo`);

    await page.getByLabel("WhatsApp (opcional)").fill("12");
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(page.getByText("El WhatsApp debe ser un celular de 9 dígitos que empiece con 9.")).toBeVisible();

    await page.getByLabel("WhatsApp (opcional)").fill("912345678");
    await page.getByRole("checkbox", { name: "Duchas" }).check();
    await page.getByRole("button", { name: "Guardar datos" }).click();

    await expect(page.getByText("Datos guardados")).toBeVisible();
    expect(pedidos.find((pedido) => pedido.metodo === "PUT" && pedido.ruta === "/api/complejo/perfil")?.cuerpo).toMatchObject({
      nombre: "Canchas Lima",
      whatsapp: "912345678",
      telefono: null,
      servicios: ["cochera", "duchas"],
      latitud: -13.1588,
    });
  });

  test("avisa cuando ajusta un color muy claro", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/complejo`);

    await page.getByRole("button", { name: "Usar el color #b54708" }).click();
    await page.getByRole("button", { name: "Guardar color" }).click();

    await expect(page.getByText("Ajustamos un poco el color")).toBeVisible();
  });

  test("sube un logo como imagen", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/complejo`);

    const selector = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Cambiar logo" }).click();
    await (await selector).setFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });

    // El navegador la reduce y la convierte a WebP antes de enviarla.
    await expect.poll(() => pedidos.find((pedido) => pedido.metodo === "PUT" && pedido.ruta === "/api/complejo/logo")?.tipo).toBe("image/webp");
  });
});

test("el ingreso del complejo muestra su logo", async ({ page }) => {
  await page.route("**/api/archivos/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route("**/api/empresa-actual", (ruta) =>
    ruta.fulfill({
      json: {
        id: "22222222-2222-4222-8222-222222222222",
        nombre: "Canchas Lima",
        subdominio: "canchas",
        colorMarca: null,
        logoUrl: "/api/archivos/logo.png",
      },
    }),
  );
  await page.goto(`${COMPLEJO}/ingresar`);

  await expect(page.locator('img[src="/api/archivos/logo.png"]').first()).toBeAttached();
});
