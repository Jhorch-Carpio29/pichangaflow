import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const TURNO_ID = "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const VENTA_ID = "6c0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const AGUA_ID = "7c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";

const TURNO = {
  id: TURNO_ID, usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: "2030-01-07T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 5_400, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 1, largo: false,
};
const VENTA = {
  id: VENTA_ID, total: 400, medio: "efectivo", recibido: 500, vuelto: 100, estado: "cobrada", motivoAnulacion: null as string | null, creadaEn: "2030-01-07T15:00:00.000Z",
  lineas: [{ productoId: AGUA_ID, nombre: "Agua 625 ml", cantidad: 2, precio: 200 }],
};
const AGUA = { id: AGUA_ID, nombre: "Agua 625 ml", categoria: "bebidas", codigo: "7751234000011", precio: 200, costo: 100, stockMinimo: 3, activo: true, fotoUrl: null };

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function comoPersonal(page: Page, rol: "admin_empresa" | "cajero") {
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "duena@ejemplo.pe", rol, correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
}

test.describe("Anular ventas y stock en vivo", () => {
  test("el admin anula una venta del turno abierto con motivo desde Cierres, sin errores de accesibilidad", async ({ page }) => {
    await comoPersonal(page, "admin_empresa");
    await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
    let venta = VENTA;
    const enviados: unknown[] = [];
    await page.route("**/api/caja/turnos?**", (ruta) => ruta.fulfill({ json: [TURNO] }));
    await page.route(`**/api/caja/turnos/${TURNO_ID}`, (ruta) =>
      ruta.fulfill({ json: { turno: TURNO, movimientos: [{ id: crypto.randomUUID(), tipo: "venta", medio: "efectivo", monto: 400, motivo: null, numeroOperacion: null, creadoEn: VENTA.creadaEn }] } }),
    );
    await page.route("**/api/ventas?**", (ruta) => ruta.fulfill({ json: [venta] }));
    await page.route(`**/api/ventas/${VENTA_ID}/anular`, (ruta) => {
      enviados.push(ruta.request().postDataJSON());
      venta = { ...VENTA, estado: "anulada", motivoAnulacion: "Se marcó de más" };
      return ruta.fulfill({ json: venta });
    });
    await page.goto(`${COMPLEJO}/panel/cierres`);

    await page.getByRole("row").filter({ hasText: "Carla" }).getByRole("button", { name: "Ver detalle" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByText("2 × Agua 625 ml")).toBeVisible();
    await dialogo.getByRole("button", { name: /Anular la venta de las/ }).click();
    await sinErroresDeAccesibilidad(page);

    await dialogo.getByRole("button", { name: "Anular venta" }).click();
    await expect(dialogo.getByText("Escribe el motivo.")).toBeVisible();
    await dialogo.getByLabel(/Motivo para anular/).fill("Se marcó de más");
    await dialogo.getByRole("button", { name: "Anular venta" }).click();

    await expect(dialogo.getByText("Anulada")).toBeVisible();
    await expect(dialogo.getByText("Motivo: Se marcó de más")).toBeVisible();
    expect(enviados).toEqual([{ motivo: "Se marcó de más" }]);
  });

  test("con el turno cerrado no se anula: se indica registrar un ajuste", async ({ page }) => {
    await comoPersonal(page, "admin_empresa");
    await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
    const cerrado = { ...TURNO, estado: "cerrado", cerradoEn: "2030-01-07T22:00:00.000Z", contado: TURNO.esperado, diferencia: { efectivo: 0, yape: 0, plin: 0 } };
    await page.route("**/api/caja/turnos?**", (ruta) => ruta.fulfill({ json: [cerrado] }));
    await page.route(`**/api/caja/turnos/${TURNO_ID}`, (ruta) => ruta.fulfill({ json: { turno: cerrado, movimientos: [] } }));
    await page.route("**/api/ventas?**", (ruta) => ruta.fulfill({ json: [VENTA] }));
    await page.goto(`${COMPLEJO}/panel/cierres`);

    await page.getByRole("row").filter({ hasText: "Carla" }).getByRole("button", { name: "Ver detalle" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByText("2 × Agua 625 ml")).toBeVisible();
    await expect(dialogo.getByRole("button", { name: /Anular/ })).toHaveCount(0);
    await expect(dialogo.getByText(/registra un ajuste de inventario/)).toBeVisible();
  });

  test("cuando otra caja vende, el stock y el aviso de stock bajo llegan a la tienda sin recargar", async ({ page }) => {
    await comoPersonal(page, "cajero");
    const conexiones: WebSocketRoute[] = [];
    await page.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
      conexiones.push(conexion);
      conexion.onClose(() => conexiones.splice(conexiones.indexOf(conexion), 1));
    });
    let stock = 10;
    await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: TURNO }));
    await page.route(/\/api\/productos(\?.*)?$/, (ruta) => ruta.fulfill({ json: [{ ...AGUA, stock, stockBajo: stock <= AGUA.stockMinimo }] }));
    await page.goto(`${COMPLEJO}/panel/tienda`);

    const agua = page.getByRole("listitem").filter({ hasText: "Agua 625 ml" });
    await expect(agua).toContainText("Stock: 10");
    await expect(agua.getByText("Stock bajo")).toHaveCount(0);

    // Otra caja vende 8 aguas: la sala avisa a todas las pantallas de la empresa.
    stock = 2;
    await expect.poll(() => conexiones.length).toBeGreaterThan(0);
    for (const conexion of conexiones) conexion.send(JSON.stringify({ tipo: "stock" }));

    await expect(agua).toContainText("Stock: 2");
    await expect(agua.getByText("Stock bajo")).toBeVisible();
  });
});
