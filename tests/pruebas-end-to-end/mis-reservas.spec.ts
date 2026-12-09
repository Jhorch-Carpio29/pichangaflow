import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const PAGADA = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const SEPARADA = "8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e";
const VIEJA = "9a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";

const reserva = (id: string, inicio: string, extra: object = {}) => ({
  id,
  canchaId: UNO,
  canchaNombre: "Cancha 1",
  inicio,
  fin: new Date(new Date(inicio).getTime() + 3_600_000).toISOString(),
  turnos: 1,
  monto: 9000,
  estado: "pagada",
  venceEn: null,
  motivo: null,
  reprogramada: false,
  diferenciaPorCobrar: 0,
  pago: null,
  mediosPago: [],
  cliente: null,
  acciones: null,
  ...extra,
});

const MIAS = [
  reserva(SEPARADA, "2030-01-07T13:00:00.000Z", { estado: "separada", monto: 6000, acciones: { cancelar: true, devolucion: null, reprogramar: false, plazoHasta: "2030-01-06T13:00:00.000Z" } }),
  reserva(PAGADA, "2030-01-08T00:00:00.000Z", { acciones: { cancelar: true, devolucion: 9000, reprogramar: true, plazoHasta: "2030-01-07T00:00:00.000Z" } }),
  reserva(VIEJA, "2020-01-08T00:00:00.000Z", { estado: "cancelada", motivo: "El monto no coincide" }),
];

const COMPLEJO_PUBLICO = {
  nombre: "Canchas Lima", descripcion: null, direccion: "Av. Lima 123", latitud: -13.15, longitud: -74.22, telefono: null, whatsapp: "987654321", horarioAtencion: null,
  servicios: [], colorMarca: null, logoUrl: null, fotos: [], horario: { duracionTurno: 60, dias: [] },
  canchas: [{ id: UNO, nombre: "Cancha 1", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 30, y: 40, giro: 0 }, fotos: [], precioDesde: 6000 }],
};

const turno = (hora: string, precio: number, estado = "disponible") => ({
  canchaId: UNO,
  inicio: `2030-01-07T${hora}:00-05:00`,
  fin: `2030-01-07T${String(Number(hora.slice(0, 2)) + 1).padStart(2, "0")}:00:00-05:00`,
  precio,
  estado,
  motivo: null,
});

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** La sala en vivo simulada y la lista que devuelve el back, para cambiarlas en la prueba. */
type Simulado = { conexion: WebSocketRoute | null; mias: object[] };

/** Ana con sesión y el back simulado. Devuelve lo que envió. */
async function comoAna(page: Page, simulado: Simulado = { conexion: null, mias: MIAS }) {
  const enviados: { ruta: string; cuerpo: unknown }[] = [];
  await page.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
    simulado.conexion = conexion;
  });
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Ana", correo: "ana@ejemplo.pe", rol: "cliente", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/publico/complejo", (ruta) => ruta.fulfill({ json: COMPLEJO_PUBLICO }));
  await page.route("**/api/reservas/mias", (ruta) => ruta.fulfill({ json: simulado.mias }));
  await page.route("**/api/publico/disponibilidad?**", (ruta) =>
    ruta.fulfill({
      json: {
        fecha: "2030-01-07", cerrado: false, motivo: null, feriado: null, seVendeEnLinea: true, whatsapp: "987654321",
        separableDesde: "2030-01-06T15:00:00.000Z", separableHasta: "2030-02-06T15:00:00.000Z",
        turnos: [turno("18:00", 6000), turno("19:00", 9000, "reservado"), turno("20:00", 12000)],
      },
    }),
  );
  await page.route(/\/api\/reservas\/[^/]+\/(cancelar|reprogramar)$/, (ruta) => {
    const peticion = ruta.request();
    const camino = new URL(peticion.url()).pathname;
    enviados.push({ ruta: camino, cuerpo: peticion.postData() ? peticion.postDataJSON() : null });
    const base = reserva(PAGADA, "2030-01-08T00:00:00.000Z");
    return ruta.fulfill({ json: camino.endsWith("cancelar") ? { reserva: { ...base, estado: "cancelada" }, devolucion: 9000 } : { ...base, reprogramada: true } });
  });
  return enviados;
}

test.describe("Mis reservas", () => {
  test("se actualiza en vivo cuando vence una separación y recarga al volver la conexión (US5)", async ({ page }) => {
    const simulado: Simulado = { conexion: null, mias: MIAS };
    await comoAna(page, simulado);
    await page.goto(`${COMPLEJO}/cuenta/reservas`);

    const proximas = page.locator("section").filter({ has: page.getByRole("heading", { name: "Próximas" }) });
    await expect(proximas.getByRole("listitem")).toHaveCount(2);
    await expect.poll(() => simulado.conexion !== null).toBe(true);

    // La separación vence: el aviso no trae datos, solo el id; la pantalla vuelve a pedir la lista.
    simulado.mias = [{ ...MIAS[0], estado: "vencida", acciones: null }, ...MIAS.slice(1)];
    simulado.conexion?.send(JSON.stringify({ tipo: "reserva", reservaId: SEPARADA }));
    await expect(proximas.getByRole("listitem")).toHaveCount(1);
    await expect(page.locator("section").filter({ has: page.getByRole("heading", { name: "Historial" }) })).toContainText("Vencida");

    // Se corta la conexión y, al volver, recarga lo que cambió mientras tanto.
    const antes = simulado.conexion;
    simulado.mias = MIAS.slice(1).map((otra) => ({ ...otra, estado: "cancelada", acciones: null }));
    await antes?.close();
    await expect.poll(() => simulado.conexion !== antes, { timeout: 5_000 }).toBe(true);
    await expect(proximas.getByText("No tienes reservas próximas")).toBeVisible();
  });

  test("próximas primero con sus acciones e historial aparte, sin errores de accesibilidad", async ({ page }) => {
    await comoAna(page);
    await page.goto(`${COMPLEJO}/cuenta/reservas`);

    const proximas = page.locator("section").filter({ has: page.getByRole("heading", { name: "Próximas" }) });
    await expect(proximas.getByRole("listitem")).toHaveCount(2);
    await expect(proximas.getByRole("link", { name: "Pagar ahora" })).toHaveAttribute("href", `/cuenta/reservas/${SEPARADA}`);

    const pagada = proximas.getByRole("listitem").filter({ hasText: "Pagada" });
    await expect(pagada.getByRole("link", { name: "Google Calendar" })).toHaveAttribute("href", /calendar\.google\.com.*dates=20300108T000000Z%2F20300108T010000Z/);
    await expect(pagada.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/51987654321\?text=/);
    await expect(pagada.getByRole("link", { name: "Cómo llegar" })).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=-13.15,-74.22");

    const historial = page.locator("section").filter({ has: page.getByRole("heading", { name: "Historial" }) });
    await expect(historial).toContainText("Motivo: El monto no coincide");
    await sinErroresDeAccesibilidad(page);
  });

  test("cancelar una pagada a tiempo avisa la devolución antes de confirmar", async ({ page }) => {
    const enviados = await comoAna(page);
    await page.goto(`${COMPLEJO}/cuenta/reservas`);

    await page.getByRole("listitem").filter({ hasText: "Pagada" }).getByRole("button", { name: "Cancelar" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByText("Te devolveremos S/ 90.00")).toBeVisible();
    await dialogo.getByRole("button", { name: "Sí, cancelar mi reserva" }).click();

    await expect(dialogo).toBeHidden();
    expect(enviados).toEqual([{ ruta: `/api/reservas/${PAGADA}/cancelar`, cuerpo: null }]);
  });

  test("reprogramar muestra solo horarios libres y la diferencia a pagar en caja", async ({ page }) => {
    const enviados = await comoAna(page);
    await page.goto(`${COMPLEJO}/cuenta/reservas`);

    await page.getByRole("listitem").filter({ hasText: "Pagada" }).getByRole("button", { name: "Reprogramar" }).click();
    const dialogo = page.getByRole("dialog");
    const horarios = dialogo.getByRole("radiogroup", { name: "Nuevo horario" });
    await expect(horarios.getByRole("radio")).toHaveCount(2);

    await horarios.getByRole("radio", { name: /20:00/ }).click();
    await expect(dialogo.getByText("Este horario cuesta S/ 30.00 más: lo pagas en caja.")).toBeVisible();
    await dialogo.getByRole("button", { name: "Mover mi reserva a las 20:00" }).click();

    await expect(dialogo).toBeHidden();
    expect(enviados).toEqual([{ ruta: `/api/reservas/${PAGADA}/reprogramar`, cuerpo: { canchaId: UNO, inicio: "2030-01-07T20:00:00-05:00" } }]);
  });
});
