import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** US6 (quickstart 13 y 14): el admin configura la cochera; el garitero registra ingresos y salidas con cobro. */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const CONFIGURACION = { espacios: 20, tarifaHora: 300, horasGratis: 2, activa: true };
const TURNO_CAJA = {
  id: "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", usuarioNombre: "Puerta", inicial: 2_000, estado: "abierto", abiertoEn: "2031-01-20T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 2_000, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 0, largo: false,
};
const RESERVA = {
  id: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", canchaId: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", canchaNombre: "Cancha Uno", inicio: "2031-01-21T00:00:00.000Z", fin: "2031-01-21T01:00:00.000Z",
  turnos: 1, monto: 0, estado: "pagada", venceEn: null, motivo: null, reprogramada: false, diferenciaPorCobrar: 0, pago: null, mediosPago: [],
  cliente: { nombre: "Ana Torres", correo: null, celular: null }, acciones: null,
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function preparar(page: Page, rol: "garitero" | "admin_empresa") {
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Puerta", correo: "puerta@ejemplo.pe", rol, correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route(/\/api\/agenda/, (ruta) => ruta.fulfill({ json: { fecha: "2031-01-20", reservas: [RESERVA] } }));
}

/** Una cochera en memoria detrás de las rutas de la API. */
async function cocheraSimulada(page: Page, configuracion = CONFIGURACION) {
  const estado = { configuracion: { ...configuracion }, adentro: [] as Record<string, unknown>[], pedidos: [] as { ruta: string; cuerpo: unknown }[] };
  const vista = () => ({ configuracion: estado.configuracion, ocupados: estado.adentro.length, libres: estado.configuracion.espacios - estado.adentro.length, adentro: estado.adentro });
  await page.route("**/api/cochera", (ruta) => {
    if (ruta.request().method() === "PUT") {
      estado.pedidos.push({ ruta: "configurar", cuerpo: ruta.request().postDataJSON() });
      estado.configuracion = ruta.request().postDataJSON();
    }
    return ruta.fulfill({ json: vista() });
  });
  await page.route("**/api/cochera/ingresos", (ruta) => {
    const cuerpo = ruta.request().postDataJSON();
    estado.pedidos.push({ ruta: "ingreso", cuerpo });
    const estadia = { id: cuerpo.id, placa: cuerpo.placa, tipo: cuerpo.tipo, reservaId: cuerpo.reservaId ?? null, reserva: cuerpo.reservaId ? "Ana Torres · 19:00" : null, ingreso: new Date(Date.now() - 130 * 60_000).toISOString(), salida: null, minutos: null, monto: null, medio: null };
    estado.adentro.push(estadia);
    return ruta.fulfill({ status: 201, json: estadia });
  });
  await page.route(/\/api\/cochera\/estadias\/[^/]+\/salida$/, (ruta) => {
    if (ruta.request().method() === "GET") return ruta.fulfill({ json: { minutos: 130, horas: 3, horasGratis: 0, monto: 900 } });
    estado.pedidos.push({ ruta: "salida", cuerpo: ruta.request().postDataJSON() });
    const [estadia] = estado.adentro.splice(0, 1);
    return ruta.fulfill({ json: { estadia: { ...estadia, salida: new Date().toISOString(), minutos: 130, monto: 900, medio: "efectivo" }, vuelto: 100 } });
  });
  return estado;
}

test.describe("Cochera", () => {
  test("el garitero registra ABC-123, quedan 19 libres y al salir cobra S/ 9 en su turno, sin errores de accesibilidad", async ({ page }) => {
    await preparar(page, "garitero");
    await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: TURNO_CAJA }));
    const estado = await cocheraSimulada(page);

    await page.goto(`${COMPLEJO}/panel/cochera`);
    const libres = page.getByRole("region", { name: "Resumen de la cochera" });
    await expect(libres).toContainText("20");
    await expect(page.getByRole("heading", { name: "Configuración" })).toHaveCount(0);
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Placa").fill("abc-123");
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(page.getByText("Ingresó ABC-123.")).toBeVisible();
    await expect(libres).toContainText("19");
    await expect(page.getByText("ABC-123", { exact: true })).toBeVisible();
    expect(estado.pedidos[0]).toMatchObject({ ruta: "ingreso", cuerpo: { placa: "ABC123", tipo: "auto", reservaId: null } });

    await page.getByRole("button", { name: "Dar salida" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByText("2 h 10 min")).toBeVisible();
    await expect(dialogo.getByText("S/ 9.00").first()).toBeVisible();
    await dialogo.getByLabel("Recibido (S/)").fill("10");
    await expect(dialogo.getByText("Vuelto: S/ 1.00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Cobrar S/ 9.00 y dar salida" }).click();
    await expect(dialogo.getByText("Salió ABC-123.")).toBeVisible();
    expect(estado.pedidos[1]).toMatchObject({ ruta: "salida", cuerpo: { medio: "efectivo", recibido: 1_000 } });
    await dialogo.getByRole("button", { name: "Listo" }).click();
    await expect(page.getByText("No hay vehículos adentro")).toBeVisible();
  });

  test("con cobro y sin turno abierto, pide abrir el turno; el cliente con reserva se elige al entrar", async ({ page }) => {
    await preparar(page, "garitero");
    await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: null }));
    const estado = await cocheraSimulada(page);

    await page.goto(`${COMPLEJO}/panel/cochera`);
    await page.getByLabel("Placa").fill("XYZ789");
    await page.getByText("Moto", { exact: true }).click();
    await page.getByRole("combobox", { name: "Cliente con reserva hoy (opcional)" }).click();
    await page.getByRole("option", { name: /Ana Torres · 19:00 · Cancha Uno/ }).click();
    await page.getByRole("button", { name: "Registrar ingreso" }).click();
    await expect(page.getByText("Reserva: Ana Torres · 19:00")).toBeVisible();
    expect(estado.pedidos[0]).toMatchObject({ cuerpo: { placa: "XYZ789", tipo: "moto", reservaId: RESERVA.id } });

    await page.getByRole("button", { name: "Dar salida" }).click();
    await expect(page.getByRole("dialog").getByText("Primero abre tu turno de caja")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Abrir turno de caja" })).toHaveAttribute("href", "/panel/turno");
  });

  test("el admin abre la cochera con sus espacios y tarifa; el garitero ve Turno de caja en su menú", async ({ page, isMobile }) => {
    await preparar(page, "admin_empresa");
    const estado = await cocheraSimulada(page, { espacios: 0, tarifaHora: 0, horasGratis: 0, activa: false });

    await page.goto(`${COMPLEJO}/panel/cochera`);
    await expect(page.getByText("La cochera está cerrada.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar ingreso" })).toHaveCount(0);
    await sinErroresDeAccesibilidad(page);
    await page.getByLabel("Espacios").fill("20");
    await page.getByLabel("Tarifa por hora (S/)").fill("3");
    await page.getByLabel("Horas gratis con reserva").fill("2");
    await page.getByLabel("Cochera abierta: el garitero registra ingresos").check();
    await page.getByRole("button", { name: "Guardar configuración" }).click();
    await expect(page.getByRole("button", { name: "Registrar ingreso" })).toBeVisible();
    expect(estado.pedidos[0]).toEqual({ ruta: "configurar", cuerpo: CONFIGURACION });

    await page.unroute("**/api/acceso/sesion");
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Puerta", correo: "puerta@ejemplo.pe", rol: "garitero", correoConfirmado: true } }));
    await page.reload();
    if (isMobile) await page.getByRole("button", { name: "Abrir menú" }).click();
    await expect(page.getByRole("link", { name: "Turno de caja" })).toBeVisible();
  });
});
