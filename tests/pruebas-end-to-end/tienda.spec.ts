import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const BASE = { categoria: "bebidas", costo: 100, stockMinimo: 2, activo: true, fotoUrl: null, stockBajo: false };
const AGUA = { ...BASE, id: "7c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f", nombre: "Agua 625 ml", codigo: "7751234000011", precio: 200, stock: 10 };
const GALLETA = { ...BASE, id: "8d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f", nombre: "Galleta de soda", categoria: "golosinas", codigo: "GALLETA-1", precio: 150, stock: 1, stockBajo: true };
const TURNO_CAJA = {
  id: "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: "2030-01-07T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 5_000, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 0, largo: false,
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un cajero con su turno abierto y una tienda en memoria. Devuelve lo que se envió. */
async function enTienda(page: Page) {
  const enviados: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Carla", correo: "caja@ejemplo.pe", rol: "cajero", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
  await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: TURNO_CAJA }));
  await page.route(/\/api\/productos(\?.*)?$/, (ruta) => {
    const buscar = new URL(ruta.request().url()).searchParams.get("buscar")?.toLowerCase() ?? "";
    return ruta.fulfill({ json: [AGUA, GALLETA].filter(({ nombre }) => nombre.toLowerCase().includes(buscar)) });
  });
  await page.route(/\/api\/productos\/codigo\/.+$/, (ruta) => {
    const codigo = decodeURIComponent(ruta.request().url().split("/").at(-1) as string);
    const producto = [AGUA, GALLETA].find((actual) => actual.codigo === codigo);
    return producto ? ruta.fulfill({ json: producto }) : ruta.fulfill({ status: 404, json: { codigo: "recurso_no_encontrado", mensaje: "No hay un producto a la venta con ese código." } });
  });
  await page.route("**/api/ventas", (ruta) => {
    const cuerpo = ruta.request().postDataJSON();
    enviados.push({ ruta: "ventas", cuerpo });
    return ruta.fulfill({
      status: 201,
      json: {
        id: cuerpo.id, total: 550, medio: "efectivo", recibido: 1_000, vuelto: 450, estado: "cobrada", motivoAnulacion: null, creadaEn: "2030-01-07T15:00:00.000Z",
        lineas: [
          { productoId: AGUA.id, nombre: AGUA.nombre, cantidad: 2, precio: 200 },
          { productoId: GALLETA.id, nombre: GALLETA.nombre, cantidad: 1, precio: 150 },
        ],
      },
    });
  });
  await page.route("**/api/comprobantes", (ruta) => {
    enviados.push({ ruta: "comprobantes", cuerpo: ruta.request().postDataJSON() });
    return ruta.fulfill({
      status: 201,
      json: {
        numero: 124, documento: null, clienteNombre: null, detalle: [{ descripcion: "Agua 625 ml", cantidad: 2, precio: 200 }], total: 550, medio: "efectivo",
        emitidoPor: "Carla", emitidoEn: "2030-01-07T15:00:00.000Z", complejo: { nombre: "Canchas Lima", direccion: null, telefono: null }, clienteCelular: null,
      },
    });
  });
  await page.route("**/api/comprobantes/124", (ruta) => ruta.fulfill({ json: { numero: 124, documento: null, clienteNombre: null, detalle: [], total: 550, medio: "efectivo", emitidoPor: "Carla", emitidoEn: "2030-01-07T15:00:00.000Z", complejo: { nombre: "Canchas Lima", direccion: null, telefono: null }, clienteCelular: null } }));
  return { enviados };
}

test.describe("Tienda", () => {
  test("dos aguas por código y una galleta tocándola, cobro en efectivo con vuelto y comprobante, sin errores de accesibilidad", async ({ page }) => {
    const { enviados } = await enTienda(page);
    await page.goto(`${COMPLEJO}/panel/tienda`);

    // El lector USB escribe el código y pulsa Enter.
    const lector = page.getByLabel("Código de barras");
    await expect(lector).toBeFocused();
    await lector.fill("7751234000011");
    await lector.press("Enter");
    // Cada lectura se registra antes de la siguiente, como con un lector real.
    await expect(page.getByLabel("Cantidad de Agua 625 ml")).toHaveValue("1");
    await lector.fill("7751234000011");
    await lector.press("Enter");
    await expect(page.getByLabel("Cantidad de Agua 625 ml")).toHaveValue("2");

    await page.getByRole("button", { name: "Agregar Galleta de soda" }).click();
    await expect(page.getByRole("button", { name: "Cobrar S/ 5.50" })).toBeVisible();
    await page.getByLabel("Recibido (S/)").fill("10");
    await expect(page.getByText("Vuelto: S/ 4.50")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Cobrar S/ 5.50" }).click();
    await expect(page.getByRole("heading", { name: "Venta cobrada" })).toBeVisible();
    await expect(page.getByText("Vuelto S/ 4.50")).toBeVisible();
    const venta = enviados.find(({ ruta }) => ruta === "ventas")?.cuerpo;
    expect(venta).toMatchObject({ lineas: [{ productoId: AGUA.id, cantidad: 2 }, { productoId: GALLETA.id, cantidad: 1 }], medio: "efectivo", recibido: 1_000 });
    expect(venta?.id).toMatch(/^[0-9a-f-]{36}$/);
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Emitir comprobante" }).click();
    await expect(page).toHaveURL(/\/panel\/turno\/comprobantes\/124$/);
    expect(enviados.find(({ ruta }) => ruta === "comprobantes")?.cuerpo).toEqual({ ventaId: venta?.id, documento: null });
  });

  test("avisa si el código no existe y no deja pasar del stock", async ({ page }) => {
    const { enviados } = await enTienda(page);
    await page.goto(`${COMPLEJO}/panel/tienda`);

    await page.getByLabel("Código de barras").fill("NO-EXISTE");
    await page.getByLabel("Código de barras").press("Enter");
    await expect(page.getByText("No hay un producto a la venta con ese código.")).toBeVisible();
    await expect(page.getByText("El carrito está vacío")).toBeVisible();

    await page.getByRole("button", { name: "Agregar Galleta de soda" }).click();
    await page.getByRole("button", { name: "Agregar Galleta de soda" }).click();
    await expect(page.getByText("De Galleta de soda solo quedan 1.")).toBeVisible();
    await expect(page.getByLabel("Cantidad de Galleta de soda")).toHaveValue("1");
    await expect(page.getByRole("button", { name: "Agregar una unidad de Galleta de soda" })).toBeDisabled();

    await page.getByLabel("Recibido (S/)").fill("1");
    await page.getByRole("button", { name: "Cobrar S/ 1.50" }).click();
    await expect(page.getByText("Lo recibido no alcanza: el total es S/ 1.50.")).toBeVisible();
    expect(enviados).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});
