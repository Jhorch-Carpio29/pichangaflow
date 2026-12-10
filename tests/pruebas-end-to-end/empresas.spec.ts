import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const ADMIN = `http://admin.localhost:${puerto}`;
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const PLAN = { id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", nombre: "Básico", precioMensual: 9900, maxCanchas: 3, maxPersonal: 5 };

const EMPRESA = {
  id: "2b7f1b1e-7a55-4c8e-a4b1-3e6c1b1f0a22",
  nombre: "Canchas Lima",
  ruc: "20123456789",
  subdominio: "canchaslima",
  estado: "activa",
  planId: PLAN.id,
  plan: PLAN.nombre,
  colorMarca: null,
  creadoEn: "2026-11-05T15:00:00.000Z",
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Simula un back con sesión abierta. */
async function conSesion(page: Page, empresas: object[] = [EMPRESA]) {
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Admin Ejemplo", correo: "admin@ejemplo.pe", rol: "admin_global", correoConfirmado: true } }));
  await page.route("**/api/planes", (ruta) => ruta.fulfill({ json: [PLAN] }));
  await page.route("**/api/empresas?*", (ruta) => ruta.fulfill({ json: empresas }));
}

test.describe("ingreso del Admin Global", () => {
  test("sin sesión envía al ingreso y muestra el error del back", async ({ page }) => {
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } }));
    await page.route("**/api/acceso/ingresar", (ruta) =>
      ruta.fulfill({ status: 401, json: { codigo: "credenciales_invalidas", mensaje: "El correo o la contraseña no son correctos." } }),
    );

    await page.goto(`${ADMIN}/empresas`);
    await expect(page).toHaveURL(/\/ingresar\?volver=%2Fempresas/);
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Correo").fill("admin@ejemplo.pe");
    await page.getByLabel("Contraseña").fill("mala");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  });

  test("con datos correctos vuelve a la página pedida", async ({ page }) => {
    let conectado = false;
    await page.route("**/api/acceso/sesion", (ruta) =>
      conectado
        ? ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Admin Ejemplo", correo: "admin@ejemplo.pe", rol: "admin_global", correoConfirmado: true } })
        : ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } }),
    );
    await page.route("**/api/acceso/ingresar", (ruta) => {
      conectado = true;
      return ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Admin Ejemplo", correo: "admin@ejemplo.pe", rol: "admin_global", correoConfirmado: true } });
    });
    await page.route("**/api/empresas?*", (ruta) => ruta.fulfill({ json: [EMPRESA] }));

    await page.goto(`${ADMIN}/ingresar?volver=%2Fempresas`);
    await page.getByLabel("Correo").fill("admin@ejemplo.pe");
    await page.getByLabel("Contraseña").fill("clave-correcta");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page.getByText("Canchas Lima")).toBeVisible();
  });
});

test.describe("panel de empresas", () => {
  test("lista las empresas sin errores de accesibilidad", async ({ page }) => {
    await conSesion(page);
    await page.goto(`${ADMIN}/empresas`);

    await expect(page.getByText("Canchas Lima")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("una dirección fuera del menú vuelve al panel global", async ({ page }) => {
    await conSesion(page);
    await page.goto(`${ADMIN}/opcion-futura`);

    await expect(page).toHaveURL(`${ADMIN}/`);
  });

  test("valida el formulario y crea una empresa", async ({ page }) => {
    await conSesion(page);
    await page.route("**/api/empresas", (ruta) => ruta.fulfill({ status: 201, json: EMPRESA }));
    await page.goto(`${ADMIN}/empresas/nueva`);

    await expect(page.getByRole("combobox", { name: "Plan" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Crear empresa" }).click();
    await expect(page.getByText("El RUC debe tener 11 dígitos.")).toBeVisible();

    await page.getByLabel("Nombre del complejo").fill("Canchas Lima");
    await page.getByLabel("RUC").fill("20123456789");
    await page.getByLabel("Subdominio").fill("canchaslima");
    await page.getByRole("combobox", { name: "Plan" }).click();
    await page.getByRole("option", { name: "Básico" }).click();
    await page.getByRole("button", { name: "Crear empresa" }).click();

    await expect(page).toHaveURL(`${ADMIN}/empresas`);
  });

  test("pide confirmación antes de suspender", async ({ page }) => {
    let suspendida = false;
    await conSesion(page);
    await page.route(`**/api/empresas/${EMPRESA.id}/suspender`, (ruta) => {
      suspendida = true;
      return ruta.fulfill({ json: { ...EMPRESA, estado: "suspendida" } });
    });
    await page.goto(`${ADMIN}/empresas`);

    await page.getByRole("button", { name: "Suspender" }).click();
    expect(suspendida).toBe(false);

    await page.getByRole("dialog").getByRole("button", { name: "Suspender" }).click();
    await expect.poll(() => suspendida).toBe(true);
  });
});

test.describe("página de cada complejo", () => {
  const responder = (page: Page, status: number, json: object) => page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ status, json }));

  test("muestra la empresa activa", async ({ page }) => {
    await responder(page, 200, { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: "#1b5da6" });
    await page.route("**/api/publico/complejo", (ruta) =>
      ruta.fulfill({
        json: {
          nombre: "Canchas Lima",
          descripcion: null,
          direccion: null,
          latitud: null,
          longitud: null,
          telefono: null,
          whatsapp: null,
          horarioAtencion: null,
          servicios: [],
          colorMarca: "#1b5da6",
          logoUrl: null,
          fotos: [],
          horario: { duracionTurno: 60, dias: [] },
          canchas: [],
        },
      }),
    );
    await page.goto(COMPLEJO);

    await expect(page.getByRole("heading", { name: "Canchas Lima" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("avisa si está suspendida", async ({ page }) => {
    await responder(page, 403, { codigo: "empresa_suspendida", mensaje: "Canchas Lima no está disponible por ahora." });
    await page.goto(COMPLEJO);

    await expect(page.getByRole("heading", { name: "Servicio suspendido" })).toBeVisible();
  });

  test("avisa si no existe", async ({ page }) => {
    await responder(page, 404, { codigo: "empresa_no_encontrada", mensaje: "No encontramos este complejo." });
    await page.goto(COMPLEJO);

    await expect(page.getByRole("heading", { name: "Complejo no encontrado" })).toBeVisible();
  });

  test("distingue un fallo temporal", async ({ page }) => {
    await responder(page, 503, { codigo: "servicio_no_disponible", mensaje: "Vuelve a intentarlo." });
    await page.goto(COMPLEJO);

    await expect(page.getByRole("heading", { name: "No pudimos cargar este complejo" })).toBeVisible();
  });
});

test("el panel y los complejos no se abren desde la dirección principal", async ({ page }) => {
  await page.goto("/global/empresas");

  await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
});
