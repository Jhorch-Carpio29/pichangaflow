import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const LUIS = "9a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";
const INICIO = "2030-01-07T19:00:00-05:00";
const FIN = "2030-01-07T20:00:00-05:00";

const PUBLICO = {
  nombre: "Canchas Lima", descripcion: null, direccion: "Av. Arenales 123", latitud: null, longitud: null, telefono: "014445555", whatsapp: null, horarioAtencion: null,
  servicios: [], colorMarca: null, logoUrl: null, fotos: [], horario: { duracionTurno: 60, dias: [] },
  canchas: [{ id: UNO, nombre: "Cancha 1", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 30, y: 40, giro: 0 }, fotos: [], precioDesde: 9000 }],
};

const TURNO_CAJA = {
  id: "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: "2030-01-07T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 5_000, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 0, largo: false,
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un cajero con su turno abierto y un back de mostrador en memoria. Devuelve lo que se envió. */
async function enCaja(page: Page, { conTurno = true } = {}) {
  const enviados: { ruta: string; cuerpo: Record<string, unknown> }[] = [];
  let ocupado = false;
  let cliente: object | null = null;

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Carla", correo: "caja@ejemplo.pe", rol: "cajero", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
  await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: conTurno ? TURNO_CAJA : null }));
  await page.route("**/api/publico/complejo", (ruta) => ruta.fulfill({ json: PUBLICO }));
  await page.route("**/api/publico/disponibilidad*", (ruta) =>
    ruta.fulfill({
      json: {
        fecha: "2030-01-07", cerrado: false, motivo: null, feriado: null, seVendeEnLinea: true, whatsapp: null,
        separableDesde: "2030-01-07T18:00:00.000Z", separableHasta: "2030-02-06T15:00:00.000Z",
        turnos: [{ canchaId: UNO, inicio: INICIO, fin: FIN, precio: 9000, estado: ocupado ? "reservado" : "disponible", motivo: null }],
      },
    }),
  );
  await page.route("**/api/clientes-mostrador*", (ruta) => {
    if (ruta.request().method() === "GET") return ruta.fulfill({ json: cliente });
    const cuerpo = ruta.request().postDataJSON();
    enviados.push({ ruta: "clientes", cuerpo });
    cliente = { id: LUIS, dni: cuerpo.dni, nombre: cuerpo.nombre, celular: cuerpo.celular, correo: cuerpo.correo || null };
    return ruta.fulfill({ status: 201, json: cliente });
  });
  await page.route("**/api/reservas/mostrador", (ruta) => {
    const cuerpo = ruta.request().postDataJSON();
    enviados.push({ ruta: "mostrador", cuerpo });
    ocupado = true;
    return ruta.fulfill({
      status: 201,
      json: {
        id: cuerpo.id, canchaId: UNO, canchaNombre: "Cancha 1", inicio: INICIO, fin: FIN, turnos: 1, monto: 9000, estado: "pagada", venceEn: null, motivo: null,
        reprogramada: false, diferenciaPorCobrar: 0, pago: { medio: cuerpo.medio, numeroOperacion: null, estado: "confirmado", tieneCaptura: false }, mediosPago: [],
        cliente: { nombre: "Luis Quispe", correo: null, celular: "987111222" }, acciones: null,
      },
    });
  });
  const comprobante = {
    numero: 123, documento: { tipo: "dni", numero: "45678912" }, clienteNombre: "Luis Quispe", detalle: [{ descripcion: "Alquiler de Cancha 1 (1 turno)", cantidad: 1, precio: 9000 }],
    total: 9000, medio: "efectivo", emitidoPor: "Carla", emitidoEn: "2030-01-07T23:00:00.000Z",
    complejo: { nombre: "Canchas Lima", direccion: "Av. Arenales 123", telefono: "014445555" }, clienteCelular: "987111222",
  };
  await page.route("**/api/comprobantes", (ruta) => {
    enviados.push({ ruta: "comprobantes", cuerpo: ruta.request().postDataJSON() });
    return ruta.fulfill({ status: 201, json: comprobante });
  });
  await page.route("**/api/comprobantes/123", (ruta) => ruta.fulfill({ json: comprobante }));
  await page.route("**/api/comprobantes/123/enviar", (ruta) => {
    enviados.push({ ruta: "enviar", cuerpo: ruta.request().postDataJSON() });
    return ruta.fulfill({ status: 204 });
  });

  return { enviados };
}

test.describe("Reserva en mostrador", () => {
  test("cliente nuevo, turno de S/ 90 pagado con S/ 100: vuelto, comprobante con DNI y sin errores de accesibilidad", async ({ page }) => {
    const { enviados } = await enCaja(page);
    await page.goto(`${COMPLEJO}/panel/reservas/nueva`);

    await page.getByLabel("DNI del cliente").fill("45678912");
    await expect(page.getByText("No está registrado")).toBeVisible();
    await page.getByLabel("Nombre y apellido").fill("Luis Quispe");
    await page.getByLabel("Celular").fill("987111222");
    await page.getByRole("button", { name: "Registrar cliente" }).click();
    await expect(page.getByText("DNI 45678912 · 987111222")).toBeVisible();

    const turno = page.getByRole("button", { name: "Cancha 1 a las 19:00" });
    await turno.click();
    // Se espera a que termine la transición de color: axe mediría un color intermedio.
    await expect(turno).toHaveCSS("background-color", "rgb(0, 135, 90)");
    await expect(page.getByRole("button", { name: "Cobrar S/ 90.00" })).toBeEnabled();
    await page.getByLabel("Recibido (S/)").fill("100");
    await expect(page.getByText("Vuelto: S/ 10.00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Cobrar S/ 90.00" }).click();
    await expect(page.getByRole("heading", { name: "Reserva pagada" })).toBeVisible();
    await expect(page.getByText("Vuelto S/ 10.00")).toBeVisible();
    const cobro = enviados.find(({ ruta }) => ruta === "mostrador")?.cuerpo;
    expect(cobro).toMatchObject({ canchaId: UNO, turnos: 1, clienteId: LUIS, medio: "efectivo", recibido: 10_000 });
    expect(cobro?.id).toMatch(/^[0-9a-f-]{36}$/);

    await page.getByRole("radio", { name: "DNI", exact: true }).check({ force: true });
    await expect(page.getByRole("textbox", { name: "DNI", exact: true })).toHaveValue("45678912");
    await page.getByRole("button", { name: "Emitir comprobante" }).click();
    await expect(page).toHaveURL(/\/panel\/turno\/comprobantes\/123$/);
    expect(enviados.find(({ ruta }) => ruta === "comprobantes")?.cuerpo).toMatchObject({ documento: { tipo: "dni", numero: "45678912", nombre: "Luis Quispe" } });
  });

  test("sin dinero suficiente no se cobra", async ({ page }) => {
    const { enviados } = await enCaja(page);
    await page.goto(`${COMPLEJO}/panel/reservas/nueva`);
    await page.getByLabel("DNI del cliente").fill("45678912");
    await page.getByLabel("Nombre y apellido").fill("Luis Quispe");
    await page.getByLabel("Celular").fill("987111222");
    await page.getByRole("button", { name: "Registrar cliente" }).click();
    await page.getByRole("button", { name: "Cancha 1 a las 19:00" }).click();

    await page.getByLabel("Recibido (S/)").fill("50");
    await page.getByRole("button", { name: "Cobrar S/ 90.00" }).click();
    await expect(page.getByText("Lo recibido no alcanza: el total es S/ 90.00.")).toBeVisible();
    expect(enviados.some(({ ruta }) => ruta === "mostrador")).toBe(false);
  });

  test("sin turno de caja abierto pide abrirlo", async ({ page }) => {
    await enCaja(page, { conTurno: false });
    await page.goto(`${COMPLEJO}/panel/reservas/nueva`);
    await expect(page.getByRole("heading", { name: "Primero abre tu turno de caja" })).toBeVisible();
  });
});

test.describe("Comprobante", () => {
  test("muestra la leyenda, se envía por correo y se comparte por WhatsApp, sin errores de accesibilidad", async ({ page }) => {
    const { enviados } = await enCaja(page);
    await page.goto(`${COMPLEJO}/panel/turno/comprobantes/123`);

    const hoja = page.getByLabel("Comprobante N.° 000123");
    await expect(hoja).toContainText("Comprobante interno, no válido para SUNAT");
    await expect(hoja).toContainText("S/ 90.00");
    await expect(hoja).toContainText("Atendió");
    await sinErroresDeAccesibilidad(page);

    const whatsapp = page.getByRole("link", { name: "WhatsApp" });
    await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/51987111222\?text=.*000123/);

    await page.getByRole("button", { name: "Correo" }).click();
    await page.getByLabel("Correo del cliente").fill("luis@ejemplo.pe");
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.getByText("Comprobante enviado")).toBeVisible();
    expect(enviados.find(({ ruta }) => ruta === "enviar")?.cuerpo).toEqual({ correo: "luis@ejemplo.pe" });
  });
});
