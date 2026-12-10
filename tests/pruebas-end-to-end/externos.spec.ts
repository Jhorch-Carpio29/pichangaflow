import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** 013: DNI y RUC que se autocompletan y clima del turno (T017). */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const ADMIN = `http://admin.localhost:${puerto}`;
const EMPRESA_ACTUAL = { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null };
const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const DOS = "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12";
const INICIO = "2030-01-07T19:00:00-05:00";
const PERSONA = {
  numero: "45678912", nombres: "Luis Alberto", apellidoPaterno: "Quispe", apellidoMaterno: "Huamán", nombreCompleto: "Luis Alberto Quispe Huamán",
  direccion: null, distrito: null, provincia: null, departamento: null, fechaNacimiento: null, sexo: null, fuente: "Decolecta",
};
const FICHA = { ...PERSONA, direccion: "Jr. Lima 123", distrito: "Ayacucho", provincia: "Huamanga", departamento: "Ayacucho", fechaNacimiento: "1990-05-20", sexo: "M", fuente: "Factiliza" };
const OTRA = { ...FICHA, numero: "46013867", nombres: "Rosa", apellidoPaterno: "Tineo", apellidoMaterno: "Soto", nombreCompleto: "Rosa Tineo Soto", direccion: "Av. Cusco 9", sexo: "F" };
const PLAN = { id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", nombre: "Básico", precioMensual: 9900, maxCanchas: 3, maxPersonal: 5 };

async function sinErroresDeAccesibilidad(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animacion) => !(animacion instanceof CSSTransition)));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

const sesion = (rol: string) => ({ id: "11111111-1111-4111-8111-111111111111", nombre: "Persona Ejemplo", correo: "p@ejemplo.pe", rol, correoConfirmado: true });

test.describe("DNI que llena el nombre (RF-EXT-01)", () => {
  test("al invitar personal, el DNI llena la ficha completa con Factiliza; otro DNI la actualiza y se envía", async ({ page }) => {
    let invitado: unknown;
    const consultas: string[] = [];
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: sesion("admin_empresa") }));
    await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: EMPRESA_ACTUAL }));
    await page.route("**/api/personal", (ruta) => {
      if (ruta.request().method() === "POST") {
        invitado = ruta.request().postDataJSON();
        return ruta.fulfill({ status: 201, body: "" });
      }
      return ruta.fulfill({ json: [] });
    });
    await page.route("**/api/consultas/dni/*", (ruta) => {
      const url = new URL(ruta.request().url());
      consultas.push(url.pathname.split("/").at(-1) + url.search);
      return ruta.fulfill({ json: url.pathname.endsWith(OTRA.numero) ? OTRA : FICHA });
    });
    await page.goto(`${COMPLEJO}/panel/personal`);

    await page.getByRole("button", { name: "Invitar personal" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("DNI (opcional)").fill("4567891");
    expect(consultas).toEqual([]);
    await dialogo.getByLabel("DNI (opcional)").pressSequentially("2");
    await expect(dialogo.getByLabel("Nombre completo")).toHaveValue("Luis Alberto Quispe Huamán");
    await expect(dialogo.getByText("Luis Alberto Quispe Huamán · encontrado en Factiliza")).toBeVisible();
    await expect(dialogo.getByLabel("Distrito")).toHaveValue("Ayacucho");
    await expect(dialogo.getByLabel("Fecha de nacimiento")).toHaveValue("1990-05-20");
    await expect(dialogo.getByRole("combobox", { name: "Sexo" })).toHaveText("Masculino");
    await sinErroresDeAccesibilidad(page);

    await dialogo.getByLabel("DNI (opcional)").fill(OTRA.numero);
    await expect(dialogo.getByLabel("Nombre completo")).toHaveValue("Rosa Tineo Soto");
    await expect(dialogo.getByLabel("Dirección")).toHaveValue("Av. Cusco 9");
    await dialogo.getByLabel("Correo").fill("rosa@ejemplo.pe");
    await dialogo.getByLabel("Celular").fill("987654321");
    await dialogo.getByRole("button", { name: "Enviar invitación" }).click();

    await expect.poll(() => invitado).toEqual({
      nombre: "Rosa Tineo Soto", correo: "rosa@ejemplo.pe", dni: OTRA.numero, rol: "cajero",
      celular: "987654321", fechaNacimiento: "1990-05-20", sexo: "M", direccion: "Av. Cusco 9", distrito: "Ayacucho", provincia: "Huamanga", departamento: "Ayacucho",
    });
    expect(consultas).toEqual(["45678912?completo=si", `${OTRA.numero}?completo=si`]);
  });

  test("si no lo encuentra, pide escribirlo a mano y no pisa lo escrito", async ({ page }) => {
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: sesion("admin_empresa") }));
    await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: EMPRESA_ACTUAL }));
    await page.route("**/api/personal", (ruta) => ruta.fulfill({ json: [] }));
    await page.route("**/api/consultas/dni/11111111*", (ruta) => ruta.fulfill({ status: 404, json: { codigo: "documento_no_encontrado", mensaje: "No lo encontramos: escríbelo a mano." } }));
    await page.route("**/api/consultas/dni/45678912*", (ruta) => ruta.fulfill({ json: PERSONA }));
    await page.goto(`${COMPLEJO}/panel/personal`);

    await page.getByRole("button", { name: "Invitar personal" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("DNI (opcional)").fill("11111111");
    await expect(dialogo.getByText("No lo encontramos: escríbelo a mano.")).toBeVisible();

    await dialogo.getByLabel("Nombre completo").fill("Lucho");
    await dialogo.getByLabel("DNI (opcional)").fill("45678912");
    await expect(dialogo.getByText("Luis Alberto Quispe Huamán · encontrado en Decolecta")).toBeVisible();
    await expect(dialogo.getByLabel("Nombre completo")).toHaveValue("Lucho");
  });
});

test.describe("Ficha del personal", () => {
  test("el admin ve la ficha guardada del trabajador", async ({ page }) => {
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: sesion("admin_empresa") }));
    await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: EMPRESA_ACTUAL }));
    await page.route("**/api/personal", (ruta) =>
      ruta.fulfill({
        json: [
          { id: "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", nombre: "Rosa Tineo Soto", correo: "rosa@ejemplo.pe", dni: "46013867", rol: "cajero", activa: true, cuentaActivada: true, ficha: { celular: "987654321", sexo: "F", distrito: "Ayacucho" } },
          { id: "5f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d12", nombre: "Beto Puerta", correo: "beto@ejemplo.pe", dni: null, rol: "garitero", activa: true, cuentaActivada: false, ficha: null },
        ],
      }),
    );
    await page.goto(`${COMPLEJO}/panel/personal`);

    await expect(page.getByRole("button", { name: "Ver la ficha de Beto Puerta" })).toHaveCount(0);
    await page.getByRole("button", { name: "Ver la ficha de Rosa Tineo Soto" }).click();
    const ficha = page.getByRole("dialog", { name: "Rosa Tineo Soto" });
    await expect(ficha.getByText("987654321")).toBeVisible();
    await expect(ficha.getByText("Femenino")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });
});

test.describe("RUC que llena la razón social (RF-EXT-02)", () => {
  test("avisa el RUC inválido sin consultar y llena el nombre con uno válido", async ({ page }) => {
    const consultas: string[] = [];
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: sesion("admin_global") }));
    await page.route("**/api/planes", (ruta) => ruta.fulfill({ json: [PLAN] }));
    await page.route("**/api/consultas/ruc/*", (ruta) => {
      consultas.push(ruta.request().url());
      return ruta.fulfill({ json: { numero: "20131312955", razonSocial: "CANCHAS LIMA S.A.C.", direccion: "AV. LIMA 123", estado: "ACTIVO", condicion: "NO HABIDO", fuente: "apiperu.dev" } });
    });
    await page.goto(`${ADMIN}/empresas/nueva`);

    await page.getByLabel("RUC").fill("20131312956");
    await expect(page.getByText("El RUC no es válido: revisa sus 11 dígitos.")).toBeVisible();
    expect(consultas).toEqual([]);

    await page.getByLabel("RUC").fill("20131312955");
    await expect(page.getByLabel("Nombre del complejo")).toHaveValue("CANCHAS LIMA S.A.C.");
    await expect(page.getByText("CANCHAS LIMA S.A.C. · Atención: ACTIVO · NO HABIDO · encontrado en apiperu.dev")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });
});

test.describe("Clima del turno (RF-RES-08)", () => {
  async function enLaPagina(page: Page) {
    const pedidos: string[] = [];
    await page.routeWebSocket(/\/api\/en-vivo/, () => {});
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } }));
    await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: EMPRESA_ACTUAL }));
    await page.route("**/api/publico/complejo", (ruta) =>
      ruta.fulfill({
        json: {
          nombre: "Canchas Lima", descripcion: null, direccion: null, latitud: -13.16, longitud: -74.22, telefono: null, whatsapp: null, horarioAtencion: null,
          servicios: [], colorMarca: null, logoUrl: null, fotos: [], horario: { duracionTurno: 60, dias: [] },
          canchas: [
            { id: UNO, nombre: "Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 30, y: 40, giro: 0 }, fotos: [], precioDesde: 9000 },
            { id: DOS, nombre: "Dos", deporte: "voley", superficie: "losa", techada: true, capacidad: 12, estado: "activa", plano: { x: 60, y: 40, giro: 0 }, fotos: [], precioDesde: 6000 },
          ],
        },
      }),
    );
    await page.route("**/api/publico/disponibilidad?**", (ruta) =>
      ruta.fulfill({
        json: {
          fecha: "2030-01-07", cerrado: false, motivo: null, feriado: null, seVendeEnLinea: true, whatsapp: null,
          separableDesde: "2020-01-01T00:00:00.000Z", separableHasta: "2099-01-01T00:00:00.000Z",
          turnos: [
            { canchaId: UNO, inicio: INICIO, fin: "2030-01-07T20:00:00-05:00", precio: 9000, estado: "disponible", motivo: null },
            { canchaId: DOS, inicio: INICIO, fin: "2030-01-07T20:00:00-05:00", precio: 6000, estado: "disponible", motivo: null },
          ],
        },
      }),
    );
    await page.route("**/api/publico/clima?**", (ruta) => {
      pedidos.push(new URL(ruta.request().url()).search);
      return ruta.fulfill({ json: { fecha: "2030-01-07", horas: [{ hora: "19:00", temperatura: 18, lluvia: 60, codigo: 61 }] } });
    });
    return pedidos;
  }

  test("muestra el pronóstico en la cancha al aire libre y nunca en la techada", async ({ page }) => {
    const pedidos = await enLaPagina(page);
    await page.goto(COMPLEJO);

    await page.getByRole("button", { name: "Dos a las 19:00" }).click();
    await expect(page.getByRole("status").getByText("Dos")).toBeVisible();
    expect(pedidos).toEqual([]);

    await page.getByRole("button", { name: "Uno a las 19:00" }).click();
    const barra = page.getByRole("status").filter({ hasText: "Uno" });
    await expect(barra.getByText("Lluvia · 18 °C · lluvia 60 %")).toBeVisible();
    expect(pedidos).toEqual(["?fecha=2030-01-07"]);
    await sinErroresDeAccesibilidad(page);
  });
});
