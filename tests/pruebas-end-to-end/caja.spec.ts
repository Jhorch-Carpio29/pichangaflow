import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const ANA = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const BETO = "8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e";

const reserva = (id: string, nombre: string, inicio: string, extra: object = {}) => ({
  id,
  canchaId: UNO,
  canchaNombre: "Cancha 1",
  inicio,
  fin: new Date(new Date(inicio).getTime() + 3_600_000).toISOString(),
  turnos: 1,
  monto: 9000,
  estado: "por_verificar",
  venceEn: null,
  motivo: null,
  reprogramada: false,
  diferenciaPorCobrar: 0,
  pago: { medio: "yape", numeroOperacion: "00123", estado: "por_verificar", tieneCaptura: true },
  mediosPago: [],
  cliente: { nombre, correo: `${nombre.toLowerCase()}@ejemplo.pe`, celular: "987654321" },
  ...extra,
});

const PAGOS = {
  avisoMin: 30,
  pagos: [
    { reserva: reserva(ANA, "Ana", "2030-01-08T00:00:00.000Z"), subidoEn: "2030-01-07T23:00:00.000Z", minutos: 42, atrasado: true },
    { reserva: reserva(BETO, "Beto", "2030-01-08T01:00:00.000Z"), subidoEn: "2030-01-07T23:30:00.000Z", minutos: 5, atrasado: false },
  ],
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un cajero con el back simulado. Devuelve las decisiones enviadas y la sala en vivo. */
async function comoCajero(page: Page) {
  const decisiones: { ruta: string; cuerpo: unknown }[] = [];
  const sala: { conexion: WebSocketRoute | null } = { conexion: null };
  let pagos = PAGOS;

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Caja", correo: "caja@ejemplo.pe", rol: "cajero", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/reservas/*/captura", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route("**/api/pagos/por-verificar", (ruta) => ruta.fulfill({ json: pagos }));
  await page.route(/\/api\/pagos\/[^/]+\/(confirmar|rechazar)$/, (ruta) => {
    const peticion = ruta.request();
    const camino = new URL(peticion.url()).pathname;
    decisiones.push({ ruta: camino, cuerpo: peticion.postData() ? peticion.postDataJSON() : null });
    const id = camino.split("/")[3] ?? "";
    pagos = { ...pagos, pagos: pagos.pagos.filter((pago) => pago.reserva.id !== id) };
    return ruta.fulfill({ json: reserva(id, "Ana", "2030-01-08T00:00:00.000Z", { estado: camino.endsWith("confirmar") ? "pagada" : "cancelada" }) });
  });
  await page.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
    sala.conexion = conexion;
  });

  return { decisiones, sala, agregar: (extra: typeof PAGOS.pagos) => (pagos = { ...pagos, pagos: [...pagos.pagos, ...extra] }) };
}

test.describe("Pagos por verificar", () => {
  test("muestra captura, monto, cliente y resalta el atrasado, sin errores de accesibilidad", async ({ page }) => {
    await comoCajero(page);
    await page.goto(`${COMPLEJO}/panel/pagos`);

    await expect(page.getByText("Un pago lleva más de 30 minutos esperando")).toBeVisible();
    const ana = page.getByRole("listitem").filter({ hasText: "Ana" });
    await expect(ana).toContainText("S/ 90.00");
    await expect(ana).toContainText("N.° 00123");
    await expect(ana.getByText("Hace 42 min")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await ana.getByRole("button", { name: "Ver en grande la captura de Ana" }).click();
    await expect(page.getByRole("dialog").getByRole("img", { name: "Captura del pago de Ana" })).toBeVisible();
  });

  test("confirma uno, rechaza otro con motivo y la lista se vacía", async ({ page }) => {
    const { decisiones } = await comoCajero(page);
    await page.goto(`${COMPLEJO}/panel/pagos`);

    await page.getByRole("listitem").filter({ hasText: "Ana" }).getByRole("button", { name: "Confirmar pago" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Ana" })).toHaveCount(0);

    await page.getByRole("listitem").filter({ hasText: "Beto" }).getByRole("button", { name: "Rechazar" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByRole("button", { name: "Rechazar y avisar al cliente" }).click();
    await expect(dialogo.getByText("Explica el motivo en pocas palabras.")).toBeVisible();
    await dialogo.getByLabel("Motivo").fill("El monto no coincide");
    await dialogo.getByRole("button", { name: "Rechazar y avisar al cliente" }).click();

    await expect(page.getByText("Todo al día")).toBeVisible();
    expect(decisiones).toEqual([
      { ruta: `/api/pagos/${ANA}/confirmar`, cuerpo: null },
      { ruta: `/api/pagos/${BETO}/rechazar`, cuerpo: { motivo: "El monto no coincide" } },
    ]);
  });

  test("un pago nuevo aparece en vivo sin recargar", async ({ page }) => {
    const { sala, agregar } = await comoCajero(page);
    await page.goto(`${COMPLEJO}/panel/pagos`);
    await expect(page.getByText("2 por revisar")).toBeVisible();
    await expect.poll(() => sala.conexion !== null).toBe(true);

    const nuevo = "9a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";
    agregar([{ reserva: reserva(nuevo, "Carla", "2030-01-08T02:00:00.000Z"), subidoEn: "2030-01-07T23:59:00.000Z", minutos: 0, atrasado: false }]);
    sala.conexion?.send(JSON.stringify({ tipo: "pagos" }));

    await expect(page.getByText("3 por revisar")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Carla" })).toContainText("Recién llegado");
  });
});

test.describe("Agenda del día", () => {
  test("lista las reservas del día con su estado y muestra el mapa", async ({ page }) => {
    await comoCajero(page);
    await page.route("**/api/agenda?**", (ruta) =>
      ruta.fulfill({ json: { fecha: "2030-01-07", reservas: [reserva(ANA, "Ana", "2030-01-08T00:00:00.000Z", { estado: "pagada" }), reserva(BETO, "Beto", "2030-01-08T01:00:00.000Z", { estado: "separada" })] } }),
    );
    await page.route("**/api/publico/complejo", (ruta) =>
      ruta.fulfill({
        json: {
          nombre: "Canchas Lima", descripcion: null, direccion: null, latitud: null, longitud: null, telefono: null, whatsapp: null, horarioAtencion: null,
          servicios: [], colorMarca: null, logoUrl: null, fotos: [], horario: { duracionTurno: 60, dias: [] },
          canchas: [{ id: UNO, nombre: "Cancha 1", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 30, y: 40, giro: 0 }, fotos: [], precioDesde: 6000 }],
        },
      }),
    );
    await page.route("**/api/publico/disponibilidad?**", (ruta) =>
      ruta.fulfill({
        json: {
          fecha: "2030-01-07", cerrado: false, motivo: null, feriado: null, seVendeEnLinea: true, whatsapp: null,
          separableDesde: "2030-01-06T15:00:00.000Z", separableHasta: "2030-02-06T15:00:00.000Z",
          turnos: [{ canchaId: UNO, inicio: "2030-01-07T19:00:00-05:00", fin: "2030-01-07T20:00:00-05:00", precio: 9000, estado: "reservado", motivo: null }],
        },
      }),
    );
    await page.goto(`${COMPLEJO}/panel/agenda`);

    await expect(page.getByText("2 reservas")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Ana" })).toContainText("Pagada");
    await expect(page.getByRole("listitem").filter({ hasText: "Beto" })).toContainText("Separada");
    await expect(page.getByRole("img", { name: "Cancha 1, Reservado a las 19:00" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });
});
