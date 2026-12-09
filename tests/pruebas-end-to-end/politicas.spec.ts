import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

/** QR de 1 × 1 píxel, para no depender de archivos. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const POLITICAS = { separacionMin: 5, avisoPagoMin: 30, anticipacionMinHoras: 0, anticipacionMaxDias: 30, cancelacionHoras: 24, adelantoEventoPct: 50, plazoAdelantoDias: 3 };

const MEDIOS = [
  { tipo: "yape", numero: "987654321", titular: "Canchas Lima SAC", qrUrl: "/api/archivos/qr-yape.png", activo: true },
  { tipo: "plin", numero: null, titular: null, qrUrl: null, activo: false },
  { tipo: "culqi", numero: null, titular: null, qrUrl: null, activo: false },
];

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Back simulado. Devuelve los pedidos que cambian algo. */
async function comoAdmin(page: Page) {
  const pedidos: { metodo: string; ruta: string; tipo: string; cuerpo: unknown }[] = [];

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "d@ejemplo.pe", rol: "admin_empresa", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/archivos/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route(/\/api\/(complejo\/politicas|medios-pago)/, async (ruta) => {
    const peticion = ruta.request();
    const camino = new URL(peticion.url()).pathname;

    if (peticion.method() === "GET") return ruta.fulfill({ json: camino.includes("politicas") ? POLITICAS : MEDIOS });

    const tipo = (await peticion.headerValue("content-type")) ?? "";
    pedidos.push({ metodo: peticion.method(), ruta: camino, tipo, cuerpo: tipo.includes("json") ? peticion.postDataJSON() : null });
    return ruta.fulfill(camino.endsWith("/qr") ? { json: { qrUrl: "/api/archivos/qr-nuevo.png" } } : { status: 204 });
  });

  return pedidos;
}

test.describe("Políticas", () => {
  test("explica cada política y valida los límites", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/politicas`);

    await expect(page.getByLabel("Tiempo para pagar (minutos)")).toHaveValue("5");
    await expect(page.getByText("El turno queda separado mientras el cliente paga. Si no paga, se libera.")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Tiempo para pagar (minutos)").fill("90");
    await page.getByRole("button", { name: "Guardar políticas" }).click();
    await expect(page.getByText("El máximo es 30 minutos.")).toBeVisible();

    await page.getByLabel("Tiempo para pagar (minutos)").fill("10");
    await page.getByLabel("Devolución hasta (horas antes)").fill("12");
    await page.getByRole("button", { name: "Guardar políticas" }).click();

    await expect(page.getByText("Políticas guardadas")).toBeVisible();
    expect(pedidos.at(-1)?.cuerpo).toEqual({ ...POLITICAS, separacionMin: 10, cancelacionHoras: 12 });
  });

  test("restablece los valores recomendados", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/politicas`);

    await page.getByLabel("Adelanto (%)").fill("80");
    await page.getByRole("button", { name: "Usar los valores recomendados" }).click();

    await expect(page.getByLabel("Adelanto (%)")).toHaveValue("50");
  });
});

test.describe("Medios de pago", () => {
  test("muestra Yape activo con su QR, Plin inactivo y la tarjeta para la demo", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/medios-de-pago`);

    await expect(page.getByRole("img", { name: "Código QR de Yape" })).toBeVisible();
    await expect(page.getByText("Activo", { exact: true })).toBeVisible();
    await expect(page.getByText("En la demo", { exact: true })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("sube el QR de Plin como imagen y guarda sus datos", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/medios-de-pago`);

    const tarjeta = page.locator("section").filter({ has: page.getByRole("heading", { name: "Plin", exact: true }) });

    const selector = page.waitForEvent("filechooser");
    await tarjeta.getByRole("button", { name: "Subir QR" }).click();
    await (await selector).setFiles({ name: "qr.png", mimeType: "image/png", buffer: PNG });
    await expect.poll(() => pedidos.find((pedido) => pedido.ruta === "/api/medios-pago/plin/qr")?.tipo).toBe("image/webp");

    await tarjeta.getByLabel("Número de celular").fill("12");
    await tarjeta.getByRole("button", { name: "Guardar Plin" }).click();
    await expect(tarjeta.getByText("El número debe ser un celular de 9 dígitos que empiece con 9.")).toBeVisible();

    await tarjeta.getByLabel("Número de celular").fill("912345678");
    await tarjeta.getByLabel("Titular").fill("Canchas Lima SAC");
    await tarjeta.getByRole("checkbox", { name: "Aceptar pagos con Plin" }).check();
    await tarjeta.getByRole("button", { name: "Guardar Plin" }).click();

    await expect(tarjeta.getByText("Plin guardado")).toBeVisible();
    expect(pedidos.at(-1)).toMatchObject({ metodo: "PUT", ruta: "/api/medios-pago/plin", cuerpo: { numero: "912345678", titular: "Canchas Lima SAC", activo: true } });
  });
});
