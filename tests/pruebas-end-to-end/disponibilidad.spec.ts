import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const DOS = "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12";

const cancha = (id: string, nombre: string, x: number) => ({
  id,
  nombre,
  deporte: "futbol",
  superficie: "grass_sintetico",
  techada: false,
  capacidad: 14,
  estado: "activa",
  plano: { x, y: 40, giro: 0 },
  fotos: [],
  precioDesde: 6000,
});

const PUBLICO = {
  nombre: "Canchas Lima",
  descripcion: null,
  direccion: null,
  latitud: null,
  longitud: null,
  telefono: null,
  whatsapp: "987654321",
  horarioAtencion: null,
  servicios: [],
  colorMarca: "#0b5cad",
  logoUrl: null,
  fotos: [],
  horario: { duracionTurno: 60, dias: [] },
  canchas: [cancha(UNO, "Cancha 1", 25), cancha(DOS, "Cancha 2", 70)],
};

const turno = (canchaId: string, hora: string, estado = "disponible", precio: number | null = 6000) => ({
  canchaId,
  inicio: `2030-01-07T${hora}:00-05:00`,
  fin: `2030-01-07T${hora}:00-05:00`,
  precio,
  estado,
  motivo: null,
});

const dia = (estadoDeUno19: string, extra: object = {}) => ({
  fecha: "2030-01-07",
  cerrado: false,
  motivo: null,
  feriado: null,
  turnos: [turno(UNO, "18:00"), turno(UNO, "19:00", estadoDeUno19, 9000), turno(DOS, "18:00", "reservado"), turno(DOS, "19:00", "bloqueado")],
  seVendeEnLinea: true,
  whatsapp: "987654321",
  separableDesde: "2030-01-06T15:00:00.000Z",
  separableHasta: "2030-02-06T15:00:00.000Z",
  ...extra,
});

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un visitante sin cuenta. Devuelve la sala en vivo simulada para enviar avisos. */
async function comoVisitante(page: Page, respuestas: object[]) {
  const sala: { conexion: WebSocketRoute | null } = { conexion: null };
  let pedido = 0;

  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { nombre: "Canchas Lima", subdominio: "canchas", colorMarca: "#0b5cad", logoUrl: null } }));
  await page.route("**/api/publico/complejo", (ruta) => ruta.fulfill({ json: PUBLICO }));
  await page.route("**/api/publico/disponibilidad?**", (ruta) => ruta.fulfill({ json: respuestas[Math.min(pedido++, respuestas.length - 1)] }));
  await page.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
    sala.conexion = conexion;
  });

  return sala;
}

test.describe("Disponibilidad sin cuenta", () => {
  test("muestra turnos con precio y el mapa en colores, sin errores de accesibilidad", async ({ page }) => {
    await comoVisitante(page, [dia("disponible")]);
    await page.goto(COMPLEJO);

    const disponibilidad = page.locator("section").filter({ has: page.getByRole("heading", { name: "Disponibilidad" }) });
    await expect(disponibilidad.getByRole("radio", { name: "Hoy" })).toHaveAttribute("aria-checked", "true");
    await expect(disponibilidad.getByText("S/ 90.00")).toBeVisible();
    await expect(disponibilidad.locator('li[title="Reservado"]')).toBeVisible();
    await expect(page.getByRole("img", { name: "Cancha 1, Libre a las 18:00" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Cancha 2, Reservado a las 18:00" })).toBeVisible();

    await page.getByLabel("Ver el mapa a las").selectOption("19:00");
    await expect(page.getByRole("img", { name: "Cancha 2, Bloqueado a las 19:00" })).toBeVisible();

    await sinErroresDeAccesibilidad(page);
  });

  test("un aviso en vivo actualiza el turno sin recargar la página", async ({ page }) => {
    const sala = await comoVisitante(page, [dia("disponible"), dia("en_proceso")]);
    await page.goto(COMPLEJO);

    await page.getByLabel("Ver el mapa a las").selectOption("19:00");
    await expect(page.getByRole("img", { name: "Cancha 1, Libre a las 19:00" })).toBeVisible();
    await expect.poll(() => sala.conexion !== null).toBe(true);

    const hoy = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    sala.conexion?.send(JSON.stringify({ tipo: "disponibilidad", fecha: hoy }));

    await expect(page.getByRole("img", { name: "Cancha 1, En proceso a las 19:00" })).toBeVisible();
  });

  test("un día cerrado muestra el motivo y uno sin pagos en línea ofrece WhatsApp", async ({ page }) => {
    await comoVisitante(page, [dia("disponible", { cerrado: true, motivo: "Inventario anual", turnos: [] }), dia("disponible", { seVendeEnLinea: false })]);
    await page.goto(COMPLEJO);

    await expect(page.getByText("Inventario anual")).toBeVisible();

    await page.getByRole("radio", { name: "Mañana" }).click();
    await expect(page.getByRole("link", { name: "Reservar por WhatsApp" })).toHaveAttribute("href", "https://wa.me/51987654321");
  });
});
