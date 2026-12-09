import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const DOS = "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12";

const cancha = (id: string, nombre: string) => ({
  id,
  nombre,
  deporte: "futbol",
  superficie: "grass_sintetico",
  techada: false,
  capacidad: 14,
  estado: "activa",
  plano: { x: 20, y: 30, giro: 0 },
  fotos: [],
});

const HORARIO = { duracionTurno: 60, dias: [1, 2, 3, 4, 5, 6, 7].map((dia) => ({ dia, abre: true, apertura: "08:00", cierre: "23:00" })) };

const turno = (canchaId: string, hora: string, extra: object = {}) => ({
  canchaId,
  inicio: `2026-12-07T${hora}:00-05:00`,
  fin: `2026-12-07T${hora}:00-05:00`,
  precio: 6000,
  estado: "disponible",
  motivo: null,
  ...extra,
});

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Back simulado. Devuelve los pedidos que cambian algo. */
async function comoAdmin(page: Page) {
  const pedidos: { metodo: string; ruta: string; cuerpo: unknown }[] = [];

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "d@ejemplo.pe", rol: "admin_empresa", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/canchas", (ruta) => ruta.fulfill({ json: { maximo: 3, canchas: [cancha(UNO, "Cancha 1"), cancha(DOS, "Cancha 2")] } }));
  await page.route("**/api/turnos?**", (ruta) =>
    ruta.fulfill({
      json: {
        fecha: "2026-12-07",
        cerrado: false,
        motivo: null,
        feriado: null,
        turnos: [turno(UNO, "08:00"), turno(DOS, "08:00", { estado: "sin_precio", precio: null }), turno(UNO, "19:00", { precio: 9000 }), turno(DOS, "19:00", { estado: "bloqueado", motivo: "Riego" })],
      },
    }),
  );
  await page.route(/\/api\/(horario|canchas\/[^/]+\/tarifas(\/copiar)?)$/, async (ruta) => {
    const peticion = ruta.request();
    if (peticion.method() === "GET") {
      return ruta.fulfill({ json: peticion.url().endsWith("/api/horario") ? HORARIO : { tarifas: [{ dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "18:00", precio: 6000 }], precioFeriado: null } });
    }
    pedidos.push({ metodo: peticion.method(), ruta: new URL(peticion.url()).pathname, cuerpo: peticion.postDataJSON() });
    return ruta.fulfill({ status: 204 });
  });

  return pedidos;
}

test.describe("Horarios y tarifas", () => {
  test("muestra horario, tarifas y turnos sin errores de accesibilidad", async ({ page }) => {
    await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/tarifas`);

    await expect(page.getByRole("heading", { name: "Horarios y tarifas" })).toBeVisible();
    await expect(page.getByText("15 turnos")).toHaveCount(7);
    await expect(page.getByRole("radio", { name: "60 min" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByLabel("Precio de la franja 1, en soles")).toHaveValue("60.00");
    await expect(page.getByRole("cell", { name: "S/ 90.00" })).toBeVisible();
    await expect(page.getByText("Bloqueado: Riego")).toBeVisible();
    await expect(page.getByText("Sin precio")).toBeVisible();

    await sinErroresDeAccesibilidad(page);
  });

  test("guarda un horario que cruza la medianoche y cierra el domingo", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/tarifas`);

    await page.getByLabel("Cierre del Viernes").selectOption("01:00");
    await expect(page.getByText("Cruza la medianoche", { exact: true })).toBeVisible();
    await page.getByRole("checkbox", { name: "Domingo" }).uncheck();
    await page.getByRole("radio", { name: "90 min" }).click();
    await page.getByRole("button", { name: "Guardar horario" }).click();

    await expect(page.getByText("Horario guardado")).toBeVisible();
    const { cuerpo } = pedidos.find((pedido) => pedido.ruta === "/api/horario") ?? {};
    expect(cuerpo).toMatchObject({ duracionTurno: 90 });
    expect((cuerpo as typeof HORARIO).dias.find((dia) => dia.dia === 5)).toMatchObject({ cierre: "01:00" });
    expect((cuerpo as typeof HORARIO).dias.find((dia) => dia.dia === 7)).toMatchObject({ abre: false });
  });

  test("agrega una franja de noche y guarda las tarifas en céntimos", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/tarifas`);

    await page.getByRole("button", { name: "Agregar franja" }).click();
    await page.getByLabel("Fin de la franja 2").selectOption("24:00");
    await page.getByRole("group", { name: "Días de la franja 2" }).getByRole("button", { name: "Domingo" }).click();
    await page.getByRole("button", { name: "Guardar tarifas" }).click();
    await expect(page.getByText("Franja 2: Escribe el precio.")).toBeVisible();

    await page.getByLabel("Precio de la franja 2, en soles").fill("90");
    await page.getByRole("button", { name: "Guardar tarifas" }).click();

    await expect(page.getByText("Tarifas de Cancha 1 guardadas")).toBeVisible();
    expect(pedidos.at(-1)).toEqual({
      metodo: "PUT",
      ruta: `/api/canchas/${UNO}/tarifas`,
      cuerpo: {
        tarifas: [
          { dias: [1, 2, 3, 4, 5, 6, 7], desde: "08:00", hasta: "18:00", precio: 6000 },
          { dias: [1, 2, 3, 4, 5, 6], desde: "18:00", hasta: "24:00", precio: 9000 },
        ],
        precioFeriado: null,
      },
    });
  });

  test("copia las tarifas a otra cancha", async ({ page }) => {
    const pedidos = await comoAdmin(page);
    await page.goto(`${COMPLEJO}/panel/tarifas`);

    await page.getByRole("button", { name: "Copiar a otras canchas" }).click();
    await page.getByRole("dialog").getByRole("checkbox", { name: "Cancha 2" }).check();
    await page.getByRole("dialog").getByRole("button", { name: "Copiar", exact: true }).click();

    await expect.poll(() => pedidos.at(-1)).toEqual({ metodo: "POST", ruta: `/api/canchas/${UNO}/tarifas/copiar`, cuerpo: { destinos: [DOS] } });
  });
});
