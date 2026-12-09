import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const cancha = (id: string, nombre: string, extra: object = {}) => ({
  id,
  nombre,
  deporte: "futbol",
  superficie: "grass_sintetico",
  techada: false,
  capacidad: 14,
  estado: "activa",
  plano: { x: 20, y: 30, giro: 0 },
  fotos: [],
  precioDesde: 6000,
  ...extra,
});

const PUBLICO = {
  nombre: "Canchas Lima",
  descripcion: "Cuatro canchas de grass sintético con iluminación LED",
  direccion: "Av. Los Héroes 123, Ayacucho",
  latitud: -13.1588,
  longitud: -74.2232,
  telefono: "066 312345",
  whatsapp: "987654321",
  horarioAtencion: "Todos los días, de 8:00 a 23:00",
  servicios: ["cochera", "vestuarios"],
  colorMarca: "#0b5cad",
  logoUrl: null,
  fotos: [
    { id: "7f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d17", url: "/api/archivos/portada.png" },
    { id: "8f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d18", url: "/api/archivos/foto-2.png" },
  ],
  horario: { duracionTurno: 60, dias: [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ dia, abre: dia !== 7, apertura: "08:00", cierre: "23:00" })) },
  canchas: [
    cancha("4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", "Cancha 1"),
    cancha("5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12", "Fulbito techado", { deporte: "futsal", techada: true, precioDesde: null, plano: { x: 60, y: 50, giro: 90 } }),
    cancha("6f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d13", "Vóley", { deporte: "voley", estado: "mantenimiento", plano: { x: 30, y: 75, giro: 0 } }),
  ],
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un visitante sin cuenta: nada de sesión, solo datos públicos. */
async function comoVisitante(page: Page) {
  await page.route("https://tile.openstreetmap.org/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route("**/api/archivos/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: "#0b5cad", logoUrl: null } }));
  await page.route("**/api/publico/complejo", (ruta) => ruta.fulfill({ json: PUBLICO }));
  await page.route("**/api/publico/disponibilidad?**", (ruta) =>
    ruta.fulfill({
      json: {
        fecha: "2030-01-07",
        cerrado: false,
        motivo: null,
        feriado: null,
        turnos: PUBLICO.canchas.map((cancha) => ({ canchaId: cancha.id, inicio: "2030-01-07T19:00:00-05:00", fin: "2030-01-07T20:00:00-05:00", precio: 9000, estado: "disponible", motivo: null })),
        seVendeEnLinea: true,
        whatsapp: "987654321",
        separableDesde: "2030-01-06T15:00:00.000Z",
        separableHasta: "2030-02-06T15:00:00.000Z",
      },
    }),
  );
  // Sin back en las pruebas: la conexión en vivo se acepta y no envía nada.
  await page.routeWebSocket(/\/api\/en-vivo/, () => {});
}

test.describe("Página pública del complejo", () => {
  test("muestra perfil, canchas con precio, plano, contacto y horario sin errores de accesibilidad", async ({ page }) => {
    await comoVisitante(page);
    await page.goto(COMPLEJO);

    await expect(page.getByRole("heading", { level: 1, name: "Canchas Lima" })).toBeVisible();
    await expect(page.getByText("Cuatro canchas de grass sintético con iluminación LED")).toBeVisible();
    await expect(page.getByRole("list", { name: "Servicios" }).getByText("Cochera")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Nuestras canchas" })).toBeVisible();
    await expect(page.getByText("S/ 60.00").first()).toBeVisible();
    await expect(page.getByText("Precio por confirmar")).toBeVisible();
    await expect(page.getByText("En mantenimiento")).toBeVisible();
    await expect(page.getByRole("group", { name: "Mapa de canchas a las 19:00" }).getByRole("img")).toHaveCount(3);
    await expect(page.getByText("Cerrado", { exact: true })).toBeVisible();

    await sinErroresDeAccesibilidad(page);
  });

  test("los enlaces de contacto llevan a WhatsApp, al mapa y al teléfono", async ({ page }) => {
    await comoVisitante(page);
    await page.goto(COMPLEJO);

    await expect(page.getByRole("link", { name: "Escribir por WhatsApp" })).toHaveAttribute("href", "https://wa.me/51987654321");
    await expect(page.getByRole("link", { name: "Cómo llegar" }).first()).toHaveAttribute("href", "https://www.google.com/maps/dir/?api=1&destination=-13.1588,-74.2232");
    await expect(page.getByRole("link", { name: "066 312345" })).toHaveAttribute("href", "tel:066312345");
  });

  test("invita a ingresar o crear cuenta sin pedirla para mirar", async ({ page }) => {
    await comoVisitante(page);
    await page.goto(COMPLEJO);

    await expect(page.getByRole("link", { name: "Crear cuenta" })).toHaveAttribute("href", "/registrarse");
    await expect(page.getByRole("link", { name: "Ingresar" })).toHaveAttribute("href", "/ingresar");
    await expect(page).toHaveURL(`${COMPLEJO}/`);
  });
});
