import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

type Rol = "admin_empresa" | "cajero" | "garitero" | "cliente";

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function conRol(page: Page, rol: Rol, correoConfirmado = true) {
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Persona Ejemplo", correo: "p@ejemplo.pe", rol, correoConfirmado } }));
}

const PERSONAL = [
  { id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", nombre: "Ana Cajera", correo: "ana@ejemplo.pe", dni: "12345678", rol: "cajero", activa: true, cuentaActivada: true, ficha: null },
  { id: "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12", nombre: "Beto Puerta", correo: "beto@ejemplo.pe", dni: null, rol: "garitero", activa: true, cuentaActivada: false, ficha: null },
];

test.describe("cada rol ve su propio panel", () => {
  const CASOS: [Rol, string, string, string][] = [
    ["admin_empresa", "/panel", "Personal", "Mis reservas"],
    ["cajero", "/panel/agenda", "Turno de caja", "Productos"],
    ["garitero", "/panel/reservas-de-hoy", "Cochera", "Tienda"],
    ["cliente", "/cuenta/reservas", "Mis reservas", "Personal"],
  ];

  for (const [rol, inicio, ve, noVe] of CASOS) {
    test(`${rol} ve su menú y no el de otros`, async ({ page, isMobile }) => {
      await conRol(page, rol);
      await page.goto(`${COMPLEJO}${inicio}`);
      if (isMobile) await page.getByRole("button", { name: "Abrir menú" }).click();

      const menu = page.getByRole("navigation").filter({ has: page.getByRole("link") }).first();
      await expect(menu.getByRole("link", { name: ve, exact: true })).toBeVisible();
      await expect(menu.getByRole("link", { name: noVe, exact: true })).toHaveCount(0);
    });
  }

  test("el buscador (Ctrl + K) lleva a cualquier pantalla del rol escribiendo su nombre", async ({ page }) => {
    await conRol(page, "cajero");
    await page.goto(`${COMPLEJO}/panel/agenda`);
    await expect(page.getByRole("heading", { level: 1, name: "Agenda del día" })).toBeVisible();

    await page.keyboard.press("ControlOrMeta+k");
    const buscador = page.getByRole("dialog", { name: "Buscar pantalla" });
    await buscador.getByLabel("Nombre de la pantalla").fill("zzz");
    await expect(buscador.getByText("Sin resultados para “zzz”.")).toBeVisible();

    await buscador.getByLabel("Nombre de la pantalla").fill("tien");
    await expect(buscador.getByRole("link").first()).toHaveText(/Tienda/);
    await expect(buscador.getByRole("link", { name: /Personal/ })).toHaveCount(0);
    await sinErroresDeAccesibilidad(page);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(`${COMPLEJO}/panel/tienda`);
    await expect(page.getByRole("heading", { level: 1, name: "Tienda" })).toBeVisible();
  });

  test("un cajero que abre una pantalla del admin vuelve a su inicio", async ({ page }) => {
    await conRol(page, "cajero");
    await page.goto(`${COMPLEJO}/panel/personal`);

    await expect(page).toHaveURL(`${COMPLEJO}/panel/agenda`);
  });

  test("un cliente que abre el panel del personal vuelve a su cuenta", async ({ page }) => {
    await conRol(page, "cliente", false);
    await page.goto(`${COMPLEJO}/panel`);

    await expect(page).toHaveURL(`${COMPLEJO}/cuenta/reservas`);
    await expect(page.getByText("Confirma tu correo")).toBeVisible();
  });

  test("sin sesión pide ingresar", async ({ page }) => {
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } }));
    await page.goto(`${COMPLEJO}/panel/personal`);

    await expect(page).toHaveURL(/\/ingresar\?volver=%2Fpanel%2Fpersonal/);
  });
});

test.describe("personal", () => {
  test("el admin ve su personal e invita a una persona", async ({ page }) => {
    let invitado: unknown;
    await conRol(page, "admin_empresa");
    await page.route("**/api/personal", (ruta) => {
      if (ruta.request().method() === "POST") {
        invitado = ruta.request().postDataJSON();
        return ruta.fulfill({ status: 201, body: "" });
      }
      return ruta.fulfill({ json: PERSONAL });
    });
    await page.goto(`${COMPLEJO}/panel/personal`);

    await expect(page.getByText("Invitación pendiente")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Invitar personal" }).click();
    await page.getByLabel("Nombre completo").fill("Carla Caja");
    await page.getByLabel("Correo").fill("carla@ejemplo.pe");
    await page.getByLabel("DNI (opcional)").fill("87654321");
    await page.getByRole("button", { name: "Enviar invitación" }).click();

    await expect(page.getByText("Invitación enviada")).toBeVisible();
    expect(invitado).toEqual({ nombre: "Carla Caja", correo: "carla@ejemplo.pe", dni: "87654321", rol: "cajero" });
  });
});

test.describe("cuentas", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: "#1b5da6" } }));
  });

  test("el ingreso lleva la marca del complejo y da la bienvenida al invitado", async ({ page, isMobile }) => {
    await page.goto(`${COMPLEJO}/ingresar?bienvenida=equipo`);

    await expect(page.getByText("Bienvenido a Canchas Lima.")).toBeVisible();
    await expect(page.getByText("Ya formas parte del equipo")).toBeVisible();
    if (!isMobile) await expect(page.getByText("Con tecnología de PichangaFlow")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("el registro exige aceptar el tratamiento de datos", async ({ page }) => {
    await page.route("**/api/cuentas", (ruta) => ruta.fulfill({ status: 202, body: "" }));
    await page.goto(`${COMPLEJO}/registrarse`);
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Nombre completo").fill("Pedro Jugador");
    await page.getByLabel("Correo").fill("pedro@ejemplo.pe");
    await page.getByLabel("Contraseña").fill("clave-segura");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Debes aceptar los términos")).toBeVisible();

    await page.getByLabel(/Acepto los términos/).check();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Revisa tu correo")).toBeVisible();
  });

  test("la recuperación siempre muestra el mismo mensaje", async ({ page }) => {
    await page.route("**/api/acceso/recuperar", (ruta) => ruta.fulfill({ status: 202, body: "" }));
    await page.goto(`${COMPLEJO}/recuperar`);

    await page.getByLabel("Correo").fill("nadie@ejemplo.pe");
    await page.getByRole("button", { name: "Enviar enlace" }).click();

    await expect(page.getByText(/Si el correo tiene una cuenta/)).toBeVisible();
  });

  test("con una invitación se crea la contraseña", async ({ page }) => {
    let usado: unknown;
    await page.route("**/api/acceso/enlace?*", (ruta) => ruta.fulfill({ json: { tipo: "invitacion", correo: "ana@ejemplo.pe" } }));
    await page.route("**/api/acceso/enlace", (ruta) => {
      usado = ruta.request().postDataJSON();
      return ruta.fulfill({ json: { tipo: "invitacion" } });
    });
    await page.goto(`${COMPLEJO}/enlace?token=abc`);

    await page.getByLabel("Nueva contraseña").fill("clave-segura");
    await page.getByLabel("Repite la contraseña").fill("otra-clave");
    await page.getByRole("button", { name: "Crear mi contraseña" }).click();
    await expect(page.getByText("Las contraseñas no coinciden.")).toBeVisible();

    await page.getByLabel("Repite la contraseña").fill("clave-segura");
    await page.getByRole("button", { name: "Crear mi contraseña" }).click();

    await expect(page.getByText("Tu cuenta está lista.")).toBeVisible();
    expect(usado).toEqual({ token: "abc", clave: "clave-segura" });
  });

  test("un enlace vencido ofrece pedir otro", async ({ page }) => {
    await page.route("**/api/acceso/enlace?*", (ruta) =>
      ruta.fulfill({ status: 410, json: { codigo: "enlace_invalido", mensaje: "Este enlace ya se usó o venció. Pide uno nuevo." } }),
    );
    await page.goto(`${COMPLEJO}/enlace?token=viejo`);

    await expect(page.getByText("Este enlace ya se usó o venció. Pide uno nuevo.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Pedir un enlace nuevo" })).toBeVisible();
  });
});
