import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Dos cajas venden la última agua a la vez (T034, quickstart 7): solo una venta se completa y la otra ve
 * que se agotó. El resto del flujo de caja y tienda tiene sus pruebas en turno-caja, mostrador, tienda,
 * productos, anular-ventas y gestion-reservas.
 */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const AGUA = {
  id: "7c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f", nombre: "Agua 625 ml", categoria: "bebidas", codigo: "7750001", precio: 200, costo: 100,
  stockMinimo: 2, activo: true, fotoUrl: null, stockBajo: true,
};
const TURNO_CAJA = {
  id: "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: "2030-01-07T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 5_000, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 0, largo: false,
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un almacén compartido por las dos cajas: la primera venta se lleva la última unidad, la segunda falla. */
function almacen() {
  const estado = { stock: 1, ventas: 0 };
  async function abrirCaja(page: Page) {
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Carla", correo: "caja@ejemplo.pe", rol: "cajero", correoConfirmado: true } }));
    await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
    await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
    await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: TURNO_CAJA }));
    await page.route(/\/api\/productos(\?.*)?$/, (ruta) => ruta.fulfill({ json: [{ ...AGUA, stock: estado.stock }] }));
    await page.route(/\/api\/productos\/codigo\/.+$/, (ruta) => ruta.fulfill({ json: { ...AGUA, stock: estado.stock } }));
    await page.route("**/api/ventas", (ruta) => {
      const cuerpo = ruta.request().postDataJSON();
      if (estado.stock < 1) return ruta.fulfill({ status: 409, json: { codigo: "sin_stock", mensaje: "Agua 625 ml se agotó." } });
      estado.stock -= 1;
      estado.ventas += 1;
      return ruta.fulfill({
        status: 201,
        json: {
          id: cuerpo.id, total: 200, medio: "yape", recibido: null, vuelto: null, estado: "cobrada", motivoAnulacion: null, creadaEn: "2030-01-07T15:00:00.000Z",
          lineas: [{ productoId: AGUA.id, nombre: AGUA.nombre, cantidad: 1, precio: 200 }],
        },
      });
    });
  }
  return { estado, abrirCaja };
}

async function agregarAguaConYape(page: Page) {
  await page.goto(`${COMPLEJO}/panel/tienda`);
  // El lector escribe el código y pulsa Enter.
  await page.getByLabel("Código de barras").fill("7750001");
  await page.getByLabel("Código de barras").press("Enter");
  await expect(page.getByLabel("Cantidad de Agua 625 ml")).toHaveValue("1");
  await page.getByText("Yape", { exact: true }).click();
}

test.describe("Caja y tienda", () => {
  test("dos cajas venden la última agua a la vez: solo una se cobra y la otra ve que se agotó, sin errores de accesibilidad", async ({ browser }) => {
    const { estado, abrirCaja } = almacen();
    const [uno, dos] = await Promise.all([browser.newContext(), browser.newContext()]);
    const [cajaUno, cajaDos] = await Promise.all([uno.newPage(), dos.newPage()]);
    await abrirCaja(cajaUno);
    await abrirCaja(cajaDos);

    await agregarAguaConYape(cajaUno);
    await agregarAguaConYape(cajaDos);

    await cajaUno.getByRole("button", { name: "Cobrar S/ 2.00" }).click();
    await expect(cajaUno.getByRole("heading", { name: "Venta cobrada" })).toBeVisible();

    await cajaDos.getByRole("button", { name: "Cobrar S/ 2.00" }).click();
    await expect(cajaDos.getByText("Agua 625 ml se agotó.")).toBeVisible();
    await expect(cajaDos.getByRole("heading", { name: "Venta cobrada" })).toHaveCount(0);
    await sinErroresDeAccesibilidad(cajaDos);

    expect(estado).toEqual({ stock: 0, ventas: 1 });
    await Promise.all([uno.close(), dos.close()]);
  });
});
