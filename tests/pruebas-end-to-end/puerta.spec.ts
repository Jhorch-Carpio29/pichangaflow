import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** US5 de eventos (quickstart 9 a 12): el garitero valida entradas y busca reservas de hoy. */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const CONCIERTO = "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b";
const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";

const aforo = (usadas: number) => ({
  eventoId: CONCIERTO, aforo: 300, porGenerar: 50,
  tipos: [{ nombre: "General", generadas: 200, usadas: 0, anuladas: 1, disponibles: 199 }, { nombre: "VIP", generadas: 50, usadas, anuladas: 0, disponibles: 50 - usadas }],
  total: { generadas: 250, usadas, anuladas: 1, disponibles: 249 - usadas },
});

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function comoGaritero(page: Page) {
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Puerta", correo: "puerta@ejemplo.pe", rol: "garitero", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
}

test.describe("La puerta", () => {
  test("digita un código: Válida · VIP en grande; otra vez, Rechazada con la hora; sin errores de accesibilidad", async ({ page }) => {
    await comoGaritero(page);
    let usadas = 0;
    await page.route("**/api/puerta", (ruta) =>
      ruta.fulfill({ json: { concierto: { id: CONCIERTO, nombre: "Concierto de Ana Torres · 2031-02-10", primerDia: "2031-02-10", ultimoDia: "2031-02-10" }, aforo: aforo(usadas), proximo: null } }),
    );
    const pedidos: unknown[] = [];
    await page.route("**/api/puerta/validar", (ruta) => {
      pedidos.push(ruta.request().postDataJSON());
      usadas += 1;
      return ruta.fulfill({
        json:
          usadas === 1
            ? { resultado: "valida", tipo: "VIP", evento: "Concierto de Ana Torres · 2031-02-10", usadaEn: null }
            : { resultado: "usada", tipo: "VIP", evento: "Concierto de Ana Torres · 2031-02-10", usadaEn: "2031-02-11T01:05:00.000Z" },
      });
    });

    await page.goto(`${COMPLEJO}/panel/escaner`);
    await expect(page.getByRole("heading", { name: "Concierto de Ana Torres · 2031-02-10" })).toBeVisible();
    await expect(page.getByText("Entraron 0 de 249 entradas válidas.")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Código de la entrada").fill("0a1b-2c3d-4e5f-6g7h");
    await page.getByRole("button", { name: "Validar" }).click();
    const resultado = page.getByRole("alert").filter({ hasText: /Válida|Rechazada/ });
    await expect(resultado).toContainText("Válida");
    await expect(resultado).toContainText("VIP · Concierto de Ana Torres");
    expect(pedidos[0]).toEqual({ codigo: "0a1b-2c3d-4e5f-6g7h", eventoId: CONCIERTO });
    await sinErroresDeAccesibilidad(page);
    await page.getByRole("button", { name: "Siguiente entrada" }).click();
    await expect(resultado).toBeHidden();

    await page.getByLabel("Código de la entrada").fill("0A1B2C3D4E5F6G7H");
    await page.keyboard.press("Enter");
    await expect(resultado).toContainText("Rechazada");
    await expect(resultado).toContainText("Ya se usó a las 20:05");
  });

  test("sin concierto hoy no hay escáner", async ({ page }) => {
    await comoGaritero(page);
    await page.route("**/api/puerta", (ruta) => ruta.fulfill({ json: { concierto: null, aforo: null, proximo: { id: CONCIERTO, nombre: "Concierto de Ana Torres · 2031-02-10", primerDia: "2031-02-10", ultimoDia: "2031-02-10" } } }));

    await page.goto(`${COMPLEJO}/panel/escaner`);
    await expect(page.getByText("Hoy no hay concierto")).toBeVisible();
    await expect(page.getByText(/El próximo es el lunes, 10 de febrero: Concierto de Ana Torres/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cómo funciona" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await expect(page.getByRole("button", { name: "Escanear con la cámara" })).toHaveCount(0);
  });

  test("en reservas de hoy busca por DNI y no ve montos ni acciones", async ({ page }) => {
    await comoGaritero(page);
    const vista = (id: string, nombre: string, inicio: string) => ({
      id, canchaId: UNO, canchaNombre: "Cancha 1", inicio, fin: new Date(new Date(inicio).getTime() + 3_600_000).toISOString(), turnos: 1, monto: 0, estado: "pagada",
      venceEn: null, motivo: null, reprogramada: false, diferenciaPorCobrar: 0, pago: null, mediosPago: [], cliente: { nombre, correo: null, celular: null }, acciones: null,
    });
    const busquedas: (string | null)[] = [];
    await page.route("**/api/agenda?**", (ruta) => {
      const buscar = new URL(ruta.request().url()).searchParams.get("buscar");
      busquedas.push(buscar);
      const todas = [vista("7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", "Luis Quispe", "2030-01-08T00:00:00.000Z"), vista("8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e", "Beto Ramos", "2030-01-08T01:00:00.000Z")];
      return ruta.fulfill({ json: { fecha: "2030-01-07", reservas: buscar ? todas.slice(0, 1) : todas } });
    });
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
          separableDesde: "2030-01-06T15:00:00.000Z", separableHasta: "2030-02-06T15:00:00.000Z", turnos: [],
        },
      }),
    );

    await page.goto(`${COMPLEJO}/panel/reservas-de-hoy`);
    await expect(page.getByText("2 reservas")).toBeVisible();
    await expect(page.getByText("S/ 0.00")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    await page.getByLabel("Buscar por DNI o nombre").fill("45678912");
    await expect(page.getByText("1 reservas")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Luis Quispe" })).toContainText("Pagada");
    expect(busquedas).toContain("45678912");
    await sinErroresDeAccesibilidad(page);
  });
});
