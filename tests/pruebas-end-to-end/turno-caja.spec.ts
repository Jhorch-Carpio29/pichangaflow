import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const TURNO_ID = "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const OTRO_TURNO = "6c0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12";
const ABIERTO_EN = "2030-01-07T13:00:00.000Z";

type Movimiento = { id: string; tipo: string; medio: string; monto: number; motivo: string | null; numeroOperacion: null; creadoEn: string };

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

function comoPersonal(page: Page, rol: "cajero" | "admin_empresa") {
  return Promise.all([
    page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Carla", correo: "caja@ejemplo.pe", rol, correoConfirmado: true } })),
    page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } })),
    page.routeWebSocket(/\/api\/en-vivo/, () => undefined),
  ]);
}

/** Un back de caja en memoria: abre, anota y cierra como el real. */
async function cajaSimulada(page: Page) {
  let inicial = 0;
  let abierto = false;
  let cerrado: object | null = null;
  const movimientos: Movimiento[] = [];

  const efectivo = () => inicial + movimientos.reduce((suma, { monto }) => suma + monto, 0);
  const turno = (extra: object = {}) => ({
    id: TURNO_ID,
    usuarioNombre: "Carla",
    inicial,
    estado: "abierto",
    abiertoEn: ABIERTO_EN,
    cerradoEn: null,
    esperado: { efectivo: efectivo(), yape: 0, plin: 0 },
    contado: null,
    diferencia: null,
    movimientos: movimientos.length,
    largo: false,
    ...extra,
  });

  await page.route("**/api/caja/turno", (ruta) => {
    if (ruta.request().method() === "GET") return ruta.fulfill({ json: abierto ? turno() : null });
    inicial = ruta.request().postDataJSON().inicial;
    abierto = true;
    return ruta.fulfill({ status: 201, json: turno() });
  });
  await page.route("**/api/caja/turno/movimientos", (ruta) => {
    if (ruta.request().method() === "GET") return ruta.fulfill({ json: movimientos });
    const { tipo, monto, motivo } = ruta.request().postDataJSON();
    const movimiento = { id: crypto.randomUUID(), tipo, medio: "efectivo", monto: tipo === "egreso" ? -monto : monto, motivo, numeroOperacion: null, creadoEn: "2030-01-07T14:00:00.000Z" };
    movimientos.push(movimiento);
    return ruta.fulfill({ status: 201, json: movimiento });
  });
  await page.route("**/api/caja/turno/cerrar", (ruta) => {
    const { contado } = ruta.request().postDataJSON();
    const esperado = { efectivo: efectivo(), yape: 0, plin: 0 };
    abierto = false;
    cerrado = turno({
      estado: "cerrado",
      cerradoEn: "2030-01-07T22:00:00.000Z",
      esperado,
      contado,
      diferencia: { efectivo: contado.efectivo - esperado.efectivo, yape: contado.yape, plin: contado.plin },
    });
    return ruta.fulfill({ json: cerrado });
  });
}

test.describe("Turno de caja", () => {
  test("abre con S/ 100, anota un egreso y cierra viendo lo que falta, sin errores de accesibilidad", async ({ page }) => {
    await comoPersonal(page, "cajero");
    await cajaSimulada(page);
    await page.goto(`${COMPLEJO}/panel/turno`);

    await expect(page.getByRole("heading", { name: "Abre tu turno de caja" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await page.getByLabel("Efectivo inicial (S/)").fill("100");
    await page.getByRole("button", { name: "Abrir turno" }).click();
    await expect(page.getByText("Efectivo en caja")).toBeVisible();
    await expect(page.getByText("S/ 100.00").first()).toBeVisible();

    await page.getByRole("button", { name: "Anotar movimiento" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByText("Egreso").click();
    await dialogo.getByLabel("Monto (S/)").fill("150");
    await dialogo.getByLabel("Motivo").fill("Compra de hielo");
    await dialogo.getByRole("button", { name: "Anotar egreso" }).click();
    await expect(dialogo.getByText("En caja hay S/ 100.00 en efectivo.")).toBeVisible();
    await dialogo.getByLabel("Monto (S/)").fill("20");
    await dialogo.getByRole("button", { name: "Anotar egreso" }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText("Compra de hielo")).toBeVisible();
    await expect(page.getByText("-S/ 20.00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Cerrar turno" }).click();
    const cierre = page.getByRole("dialog");
    await expect(cierre.getByText("Esperado: S/ 80.00")).toBeVisible();
    await cierre.getByLabel("Efectivo contado (S/)").fill("75");
    await expect(cierre.getByText("Falta S/ 5.00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await cierre.getByRole("button", { name: "Cerrar turno" }).click();

    await expect(page.getByText("La caja tiene diferencias")).toBeVisible();
    await expect(page.getByText("Falta S/ 5.00")).toBeVisible();
    await page.getByRole("button", { name: "Listo" }).click();
    await expect(page.getByRole("heading", { name: "Abre tu turno de caja" })).toBeVisible();
  });

  test("sin turno, Movimientos lleva a abrirlo", async ({ page }) => {
    await comoPersonal(page, "cajero");
    await cajaSimulada(page);
    await page.goto(`${COMPLEJO}/panel/movimientos`);

    await expect(page.getByRole("heading", { name: "Primero abre tu turno de caja" })).toBeVisible();
    await page.getByRole("link", { name: "Abrir turno de caja" }).click();
    await expect(page).toHaveURL(/\/panel\/turno$/);
  });
});

test.describe("Cierres de caja", () => {
  test("el admin ve los turnos con su diferencia y el abierto de más resaltado", async ({ page }) => {
    await comoPersonal(page, "admin_empresa");
    const base = { inicial: 10_000, movimientos: 2, contado: null, diferencia: null, cerradoEn: null };
    await page.route(/\/api\/caja\/turnos\?/, (ruta) =>
      ruta.fulfill({
        json: [
          { ...base, id: OTRO_TURNO, usuarioNombre: "Pedro", estado: "abierto", abiertoEn: ABIERTO_EN, esperado: { efectivo: 12_000, yape: 3_000, plin: 0 }, largo: true },
          {
            ...base,
            id: TURNO_ID,
            usuarioNombre: "Carla",
            estado: "cerrado",
            abiertoEn: ABIERTO_EN,
            cerradoEn: "2030-01-07T22:00:00.000Z",
            esperado: { efectivo: 8_000, yape: 0, plin: 0 },
            contado: { efectivo: 7_500, yape: 0, plin: 0 },
            diferencia: { efectivo: -500, yape: 0, plin: 0 },
            largo: false,
          },
        ],
      }),
    );
    await page.route(`**/api/caja/turnos/${TURNO_ID}`, (ruta) =>
      ruta.fulfill({
        json: {
          turno: { ...base, id: TURNO_ID, usuarioNombre: "Carla", estado: "cerrado", abiertoEn: ABIERTO_EN, esperado: { efectivo: 8_000, yape: 0, plin: 0 }, largo: false },
          movimientos: [{ id: crypto.randomUUID(), tipo: "egreso", medio: "efectivo", monto: -2_000, motivo: "Hielo", numeroOperacion: null, creadoEn: "2030-01-07T14:00:00.000Z" }],
        },
      }),
    );
    await page.route("**/api/ventas?**", (ruta) => ruta.fulfill({ json: [] }));
    await page.goto(`${COMPLEJO}/panel/cierres`);

    await expect(page.getByText("Un turno sigue abierto hace más de 16 horas")).toBeVisible();
    const pedro = page.getByRole("row").filter({ hasText: "Pedro" });
    await expect(pedro.getByText("Abierto hace más de 16 h")).toBeVisible();
    const carla = page.getByRole("row").filter({ hasText: "Carla" });
    await expect(carla.getByText("Falta S/ 5.00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await carla.getByRole("button", { name: "Ver detalle" }).click();
    await expect(page.getByRole("dialog").getByText("Hielo")).toBeVisible();
  });
});
