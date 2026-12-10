import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** 015: el inicio de cada rol del personal y del cliente, con gráficos y sin errores de accesibilidad. */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const HORA = 3_600_000;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const enHoras = (horas: number) => new Date(Math.floor(Date.now() / HORA) * HORA + horas * HORA).toISOString();

const reserva = (n: number, desde: number, estado: string) => ({
  id: id(100 + n), canchaId: id(1 + (n % 2)), canchaNombre: n % 2 ? "Cancha Dos" : "Cancha Uno", inicio: enHoras(desde), fin: enHoras(desde + 1), turnos: 1, monto: 7_000, estado,
  venceEn: null, motivo: null, reprogramada: false, diferenciaPorCobrar: 0, pago: null, mediosPago: [], cliente: { nombre: `Cliente ${n}`, correo: null, celular: null }, acciones: null,
});
const RESERVAS = [reserva(1, -2, "pagada"), reserva(2, 0, "pagada"), reserva(3, 2, "por_verificar"), reserva(4, 3, "separada")];

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** En celular nada debe ensanchar la página (los gráficos se desplazan dentro de su tarjeta). */
async function sinDesplazamientoHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

async function conRol(page: Page, rol: string) {
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Carla Ruiz", correo: "c@ejemplo.pe", rol, correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
  await page.route("**/api/avisos/sin-leer", (ruta) => ruta.fulfill({ json: { cantidad: 0 } }));
  await page.route("**/api/agenda?**", (ruta) => ruta.fulfill({ json: { fecha: new URL(ruta.request().url()).searchParams.get("fecha"), reservas: RESERVAS } }));
}

test("el cajero empieza en su inicio: caja por medio, pagos por verificar y próximas reservas", async ({ page }) => {
  await conRol(page, "cajero");
  await page.route("**/api/caja/turno", (ruta) =>
    ruta.fulfill({ json: { id: id(9), usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: enHoras(-3), cerradoEn: null, esperado: { efectivo: 20_000, yape: 10_000, plin: 0 }, contado: null, diferencia: null, movimientos: 3, largo: false } }),
  );
  await page.route("**/api/pagos/por-verificar", (ruta) => ruta.fulfill({ json: { avisoMin: 15, pagos: [{ reserva: RESERVAS[2], subidoEn: enHoras(0), minutos: 20, atrasado: true }] } }));
  await page.route(/\/api\/productos(\?.*)?$/, (ruta) => ruta.fulfill({ json: [] }));
  await page.route("**/api/ventas?**", (ruta) => ruta.fulfill({ json: [] }));

  await page.goto(`${COMPLEJO}/panel/personal`);
  await expect(page).toHaveURL(`${COMPLEJO}/panel`);
  const indicadores = page.getByRole("region", { name: "Indicadores del turno" });
  await expect(indicadores).toContainText("S/ 300.00");
  await expect(indicadores.getByRole("link", { name: /Pagos por verificar/ })).toContainText("1 esperan más de 15 min");
  await expect(page.getByRole("img", { name: /Caja del turno por medio de pago: Efectivo S\/ 200.00/ })).toBeVisible();
  await expect(page.getByText("Cliente 4")).toBeVisible();
  await expect(page.getByText("Cliente 1", { exact: true })).toHaveCount(0);
  await sinErroresDeAccesibilidad(page);
  await sinDesplazamientoHorizontal(page);
});

test("el garitero empieza en su inicio: llegadas, cochera y aforo", async ({ page }) => {
  await conRol(page, "garitero");
  await page.route("**/api/cochera", (ruta) =>
    ruta.fulfill({
      json: {
        configuracion: { espacios: 10, tarifaHora: 300, horasGratis: 2, activa: true }, ocupados: 1, libres: 9,
        adentro: [{ id: id(30), placa: "ABC123", tipo: "auto", reservaId: null, reserva: null, ingreso: enHoras(-1), salida: null, minutos: null, monto: null, medio: null }],
      },
    }),
  );
  await page.route("**/api/puerta", (ruta) => ruta.fulfill({ json: { concierto: null, aforo: null, proximo: null } }));

  await page.goto(`${COMPLEJO}/panel`);
  const indicadores = page.getByRole("region", { name: "Indicadores de la puerta" });
  await expect(indicadores).toContainText("1 / 10");
  await expect(indicadores).toContainText("No hay hoy");
  await expect(page.getByText("ABC123")).toBeVisible();
  await expect(page.getByRole("img", { name: "Canchas ocupadas por hora de hoy" })).toBeVisible();
  await sinErroresDeAccesibilidad(page);
  await sinDesplazamientoHorizontal(page);
});

test("el cliente ve su resumen con su próxima reserva y sus partidos", async ({ page }) => {
  await conRol(page, "cliente");
  await page.route("**/api/reservas/mias", (ruta) => ruta.fulfill({ json: [reserva(5, 26, "separada"), reserva(6, -48, "pagada"), reserva(7, -72, "pagada")] }));

  await page.goto(`${COMPLEJO}/cuenta`);
  const proxima = page.getByRole("region", { name: "Próxima reserva" });
  await expect(proxima).toContainText("Mañana");
  await expect(proxima.getByRole("link", { name: "Subir la captura del pago" })).toHaveAttribute("href", "/cuenta/reservas");
  await expect(page.getByRole("region", { name: "Tus números" })).toContainText("S/ 140.00");
  await sinErroresDeAccesibilidad(page);
  await sinDesplazamientoHorizontal(page);
});
