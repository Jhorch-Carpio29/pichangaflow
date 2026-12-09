import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

type Producto = {
  id: string; nombre: string; categoria: string; codigo: string; precio: number; costo: number; stockMinimo: number;
  stock: number; activo: boolean; fotoUrl: string | null; stockBajo: boolean;
};
type Movimiento = { tipo: string; cantidad: number; stockDespues: number; motivo: string | null; usuarioNombre: string; creadoEn: string };

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un admin con un back de tienda en memoria. Devuelve lo que se envió. */
async function enTienda(page: Page, iniciales: Producto[] = []) {
  const productos = structuredClone(iniciales);
  const historial = new Map<string, Movimiento[]>(productos.map((producto) => [producto.id, []]));
  const enviados: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
  const conBajo = (producto: Producto) => ({ ...producto, stockBajo: producto.stock <= producto.stockMinimo });
  const anotar = (id: string, tipo: string, cantidad: number, stockDespues: number, motivo: string | null) =>
    historial.get(id)?.unshift({ tipo, cantidad, stockDespues, motivo, usuarioNombre: "Dueña", creadoEn: "2030-01-07T15:00:00.000Z" });

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "duena@ejemplo.pe", rol: "admin_empresa", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);

  await page.route(/\/api\/productos(\?.*)?$/, (ruta) => {
    if (ruta.request().method() === "GET") {
      const buscar = new URL(ruta.request().url()).searchParams.get("buscar")?.toLowerCase() ?? "";
      return ruta.fulfill({ json: productos.filter((producto) => `${producto.nombre} ${producto.codigo}`.toLowerCase().includes(buscar)).map(conBajo) });
    }
    const cuerpo = ruta.request().postDataJSON();
    enviados.push({ ruta: "crear", cuerpo });
    const { stockInicial, ...datos } = cuerpo;
    const producto = conBajo({ ...datos, id: crypto.randomUUID(), stock: stockInicial, activo: true, fotoUrl: null, stockBajo: false });
    productos.push(producto);
    historial.set(producto.id, []);
    if (stockInicial > 0) anotar(producto.id, "inicial", stockInicial, stockInicial, null);
    return ruta.fulfill({ status: 201, json: producto });
  });
  await page.route(/\/api\/productos\/[^/]+\/movimientos$/, (ruta) => {
    const id = ruta.request().url().split("/").at(-2) as string;
    if (ruta.request().method() === "GET") return ruta.fulfill({ json: historial.get(id) ?? [] });
    const cuerpo = ruta.request().postDataJSON();
    enviados.push({ ruta: "movimiento", cuerpo });
    const producto = productos.find((actual) => actual.id === id) as Producto;
    producto.stock += cuerpo.cantidad;
    anotar(id, cuerpo.tipo, cuerpo.cantidad, producto.stock, cuerpo.motivo);
    return ruta.fulfill({ status: 201, json: conBajo(producto) });
  });
  await page.route(/\/api\/inventario(\?.*)?$/, (ruta) => {
    const lista = productos.map((producto) => ({ ...conBajo(producto), valor: producto.stock * producto.costo }));
    return ruta.fulfill({
      json: {
        productos: lista,
        agotados: lista.filter(({ stock }) => stock === 0).length,
        stockBajo: lista.filter(({ stock, stockBajo }) => stock > 0 && stockBajo).length,
        valorTotal: lista.reduce((total, { valor }) => total + valor, 0),
      },
    });
  });

  return { enviados };
}

const AGUA: Producto = {
  id: "7c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f", nombre: "Agua 625 ml", categoria: "bebidas", codigo: "7751234000011", precio: 200, costo: 120, stockMinimo: 6,
  stock: 24, activo: true, fotoUrl: null, stockBajo: false,
};
const PAPAS: Producto = { ...AGUA, id: "8d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f", nombre: "Papas fritas", categoria: "snacks", codigo: "PAPAS-01", precio: 350, costo: 200, stock: 0, stockMinimo: 5 };

test.describe("Productos", () => {
  test("crea un producto con precio en soles y stock inicial, sin errores de accesibilidad", async ({ page }) => {
    const { enviados } = await enTienda(page);
    await page.goto(`${COMPLEJO}/panel/productos`);
    await expect(page.getByText("Aún no tienes productos")).toBeVisible();

    await page.getByRole("button", { name: "Nuevo producto" }).click();
    const dialogo = page.getByRole("dialog", { name: "Nuevo producto" });
    await dialogo.getByLabel("Nombre").fill("Agua 625 ml");
    await dialogo.getByLabel("Código").fill("7751234000011");
    await dialogo.getByLabel("Precio de venta (S/)").fill("2");
    await dialogo.getByLabel("Costo (S/)").fill("1.20");
    await dialogo.getByLabel("Stock inicial").fill("24");
    await dialogo.getByLabel("Stock mínimo").fill("6");
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Crear producto" }).click();

    await expect(dialogo).toBeHidden();
    expect(enviados.find(({ ruta }) => ruta === "crear")?.cuerpo).toEqual({ nombre: "Agua 625 ml", categoria: "bebidas", codigo: "7751234000011", precio: 200, costo: 120, stockMinimo: 6, stockInicial: 24 });
    const fila = page.getByRole("row", { name: /Agua 625 ml/ });
    await expect(fila).toContainText("S/ 2.00");
    await expect(fila).toContainText("Activo");
    await sinErroresDeAccesibilidad(page);
  });

  test("marca agotados y avisa si falta un dato", async ({ page }) => {
    await enTienda(page, [AGUA, PAPAS]);
    await page.goto(`${COMPLEJO}/panel/productos`);
    await expect(page.getByRole("row", { name: /Papas fritas/ })).toContainText("Agotado");
    // La tabla se desliza dentro de su caja: la página nunca queda más ancha que la pantalla.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    await page.getByLabel("Buscar").fill("papas");
    await expect(page.getByRole("row", { name: /Agua 625 ml/ })).toBeHidden();

    await page.getByRole("button", { name: "Nuevo producto" }).click();
    await page.getByRole("dialog").getByLabel("Precio de venta (S/)").fill("dos");
    await page.getByRole("button", { name: "Crear producto" }).click();
    await expect(page.getByText("Escribe un monto válido, por ejemplo 2.50.")).toBeVisible();
    await expect(page.getByText("Escribe el nombre.")).toBeVisible();
    await expect(page.getByText("Escribe el costo.")).toBeVisible();
  });
});

test.describe("Inventario", () => {
  test("Agua 625 ml: 24, entrada de 12 y ajuste de −1 → 35 con su historial, sin errores de accesibilidad", async ({ page }) => {
    const { enviados } = await enTienda(page, [AGUA, PAPAS]);
    await page.goto(`${COMPLEJO}/panel/inventario`);

    await expect(page.getByText("S/ 28.80").first()).toBeVisible();
    await expect(page.getByRole("row", { name: /Papas fritas/ })).toContainText("Agotado");
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Mover stock de Agua 625 ml" }).click();
    let dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("Cantidad").fill("12");
    await dialogo.getByLabel("Motivo").fill("Compra al distribuidor");
    await expect(dialogo.getByText("Quedarán 36 unidades.")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(dialogo).toBeHidden();

    await page.getByRole("button", { name: "Mover stock de Agua 625 ml" }).click();
    dialogo = page.getByRole("dialog");
    await dialogo.getByRole("radio", { name: "Ajuste" }).check({ force: true });
    await dialogo.getByLabel("Cantidad").fill("-40");
    await dialogo.getByLabel("Motivo").fill("Botella rota");
    await dialogo.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(dialogo.getByText("Solo hay 36 unidades: el ajuste no puede quitar 40.")).toBeVisible();
    await dialogo.getByLabel("Cantidad").fill("-1");
    await dialogo.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(dialogo).toBeHidden();

    expect(enviados.filter(({ ruta }) => ruta === "movimiento").map(({ cuerpo }) => cuerpo)).toEqual([
      { tipo: "entrada", cantidad: 12, motivo: "Compra al distribuidor" },
      { tipo: "ajuste", cantidad: -1, motivo: "Botella rota" },
    ]);
    await expect(page.getByRole("row", { name: /Agua 625 ml/ })).toContainText("35");

    await page.getByRole("button", { name: "Historial de Agua 625 ml" }).click();
    const historial = page.getByRole("dialog", { name: "Historial de Agua 625 ml" }).getByRole("listitem");
    await expect(historial).toHaveCount(2);
    await expect(historial.first()).toContainText("Botella rota");
    await expect(historial.first()).toContainText("Quedó en 35");
    await sinErroresDeAccesibilidad(page);
  });
});

