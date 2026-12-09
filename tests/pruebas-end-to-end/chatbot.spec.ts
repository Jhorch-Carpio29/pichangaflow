import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** 011: robot flotante del asistente y base de conocimiento del admin (T017). */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const EMPRESA = { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null };
const manana = () => new Date(Date.now() + 19 * 60 * 60 * 1000).toISOString().slice(0, 10);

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
  colorMarca: null,
  logoUrl: null,
  fotos: [],
  horario: { duracionTurno: 60, dias: [] },
  canchas: [
    { id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 50, y: 40, giro: 0 }, fotos: [], precioDesde: 6000 },
  ],
};
const INICIO = { nombre: "Canchas Lima", rol: "publico", whatsapp: "987654321", telefono: null, ejemplos: ["¿Hay cancha libre mañana a las 8 de la noche?", "¿Cuánto cuesta una hora de cancha?", "¿Hasta cuándo puedo cancelar mi reserva?"], restantes: 30 };

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function enLaPagina(page: Page) {
  await page.routeWebSocket(/\/api\/en-vivo/, () => {});
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: EMPRESA }));
  await page.route("**/api/publico/complejo", (ruta) => ruta.fulfill({ json: PUBLICO }));
  await page.route("**/api/publico/disponibilidad?**", (ruta) => {
    const fecha = new URL(ruta.request().url()).searchParams.get("fecha") as string;
    return ruta.fulfill({ json: { fecha, cerrado: false, motivo: null, feriado: null, turnos: [], seVendeEnLinea: true, whatsapp: "987654321", separableDesde: "2020-01-01T00:00:00.000Z", separableHasta: "2099-01-01T00:00:00.000Z" } });
  });
  await page.route("**/api/chatbot/inicio", (ruta) => ruta.fulfill({ json: INICIO }));
}

test.describe("Asistente virtual en la página del complejo", () => {
  test("abre con el aviso de IA, responde y su enlace lleva al día para reservar, sin errores de accesibilidad", async ({ page }) => {
    await enLaPagina(page);
    const pedidos: unknown[] = [];
    await page.route("**/api/chatbot", (ruta) => {
      pedidos.push(ruta.request().postDataJSON());
      return ruta.fulfill({ contentType: "text/plain; charset=utf-8", body: `Mañana la cancha **Uno** está libre de 20:00 a 21:00 por S/ 90.00.\n[Reservar mañana](/?fecha=${manana()}) [otro](https://malo.example)` });
    });

    await page.goto(COMPLEJO);
    await page.getByRole("button", { name: "Abrir el asistente virtual" }).click();
    const chat = page.getByRole("dialog", { name: "Asistente virtual de Canchas Lima" });
    await expect(chat.getByText(/Soy una inteligencia artificial/)).toBeVisible();
    await expect(chat.getByRole("textbox", { name: "Tu pregunta" })).toBeFocused();
    await sinErroresDeAccesibilidad(page);

    await chat.getByRole("button", { name: "¿Hay cancha libre mañana a las 8 de la noche?" }).click();
    await expect(chat.getByText(/está libre de 20:00 a 21:00/)).toBeVisible();
    expect(pedidos).toEqual([{ mensajes: [{ rol: "usuario", texto: "¿Hay cancha libre mañana a las 8 de la noche?" }] }]);
    // Solo los enlaces internos para reservar se vuelven enlaces.
    await expect(chat.getByRole("link")).toHaveCount(1);
    await sinErroresDeAccesibilidad(page);

    await chat.getByRole("link", { name: "Reservar mañana" }).click();
    await expect(page).toHaveURL(new RegExp(`\\?fecha=${manana()}$`));
    await expect(page.getByRole("radio", { name: "Mañana" })).toHaveAttribute("aria-checked", "true");

    // Escape cierra y devuelve el foco al robot.
    await page.getByRole("textbox", { name: "Tu pregunta" }).press("Escape");
    await expect(page.getByRole("button", { name: "Abrir el asistente virtual" })).toBeFocused();
  });

  test("al llegar al límite ofrece el WhatsApp", async ({ page }) => {
    await enLaPagina(page);
    await page.route("**/api/chatbot", (ruta) =>
      ruta.fulfill({ status: 429, json: { codigo: "limite_chatbot", mensaje: "Llegaste al límite de 30 mensajes de hoy. Escríbenos por WhatsApp y te ayudamos.", whatsapp: "987654321" } }),
    );

    await page.goto(COMPLEJO);
    await page.getByRole("button", { name: "Abrir el asistente virtual" }).click();
    await page.getByRole("textbox", { name: "Tu pregunta" }).fill("hola");
    await page.getByRole("button", { name: "Enviar" }).click();

    const alerta = page.getByRole("alert").filter({ hasText: "límite de 30 mensajes" });
    await expect(alerta).toBeVisible();
    await expect(alerta.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/51987654321");
    await expect(alerta.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  });

  test("con menos movimiento el robot queda quieto", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await enLaPagina(page);
    await page.goto(COMPLEJO);
    const robot = page.getByRole("button", { name: "Abrir el asistente virtual" }).locator("svg");
    await expect(robot).toBeVisible();
    expect(await robot.evaluate((svg) => getComputedStyle(svg).animationIterationCount)).toBe("1");
  });
});

async function enElPanel(page: Page, rol: "cliente" | "admin_empresa") {
  await page.routeWebSocket(/\/api\/en-vivo/, () => {});
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Ana Torres", correo: "ana@ejemplo.pe", rol, correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: EMPRESA }));
  await page.route("**/api/avisos/sin-leer", (ruta) => ruta.fulfill({ json: { total: 0 } }));
  await page.route("**/api/chatbot/inicio", (ruta) =>
    ruta.fulfill({ json: { ...INICIO, rol: rol === "cliente" ? "cliente" : "admin_empresa", ejemplos: rol === "cliente" ? INICIO.ejemplos : ["¿Cuánto llevamos vendido hoy?", "¿Qué productos están con poco stock?", "¿Dónde cambio las tarifas?"] } }),
  );
  await page.route("**/api/cuenta/perfil", (ruta) => ruta.fulfill({ json: { nombre: "Ana Torres", correo: "ana@ejemplo.pe", dni: null, celular: null, correoPendiente: null } }));
}

test.describe("Robot en los paneles", () => {
  test("acompaña al cliente en su panel", async ({ page }) => {
    await enElPanel(page, "cliente");
    await page.goto(`${COMPLEJO}/cuenta/perfil`);
    await expect(page.getByRole("button", { name: "Abrir el asistente virtual" })).toBeVisible();
  });

  test("el admin también lo tiene, con saludo y ejemplos de su panel, y gestiona la base de conocimiento, sin errores de accesibilidad", async ({ page }) => {
    await enElPanel(page, "admin_empresa");
    const fichas: { id: string; titulo: string; texto: string; actualizadoEn: string }[] = [];
    await page.route("**/api/conocimiento", (ruta) => {
      if (ruta.request().method() === "GET") return ruta.fulfill({ json: fichas });
      const ficha = { id: "33333333-3333-4333-8333-333333333333", ...ruta.request().postDataJSON(), actualizadoEn: new Date().toISOString() };
      fichas.push(ficha);
      return ruta.fulfill({ status: 201, json: ficha });
    });

    await page.goto(`${COMPLEJO}/panel/conocimiento`);
    await expect(page.getByRole("heading", { name: "Aún no hay fichas" })).toBeVisible();
    await page.getByRole("button", { name: "Abrir el asistente virtual" }).click();
    const chat = page.getByRole("dialog", { name: "Asistente virtual de Canchas Lima" });
    await expect(chat.getByText(/te ayudo a usar tu panel y con los datos de hoy/)).toBeVisible();
    await expect(chat.getByRole("button", { name: "¿Cuánto llevamos vendido hoy?" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await page.getByRole("button", { name: "Cerrar el asistente", exact: true }).click();
    await expect(page.getByRole("link", { name: "Chatbot" })).toHaveCount(0);
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Nueva ficha" }).click();
    const dialogo = page.getByRole("dialog", { name: "Nueva ficha" });
    await dialogo.getByRole("button", { name: "Guardar" }).click();
    await expect(dialogo.getByText("Escribe un título.")).toBeVisible();
    await dialogo.getByLabel("Título o pregunta").fill("¿Tienen duchas?");
    await dialogo.getByLabel("Respuesta o información").fill("Sí, con agua caliente.");
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Guardar" }).click();

    await expect(dialogo).toBeHidden();
    await expect(page.getByRole("list", { name: "Fichas" }).getByText("Sí, con agua caliente.")).toBeVisible();
    await expect(page.getByText("1 de 30 fichas")).toBeVisible();
  });
});
