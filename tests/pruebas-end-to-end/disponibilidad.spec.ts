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
  fin: `2030-01-07T${String(Number(hora.slice(0, 2)) + 1).padStart(2, "0")}:00:00-05:00`,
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
  // Los colores de un turno recién elegido cambian con una transición: se revisa cuando terminan.
  await page.waitForFunction(() => document.getAnimations().every((animacion) => !(animacion instanceof CSSTransition)));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un visitante sin cuenta. Devuelve la sala en vivo simulada para enviar avisos. */
async function comoVisitante(page: Page, respuestas: object[]) {
  const sala: { conexion: WebSocketRoute | null } = { conexion: null };
  let pedido = 0;

  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: "#0b5cad", logoUrl: null } }));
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

  test("los días de un evento se ven morados y no se pueden separar, sin errores de accesibilidad", async ({ page }) => {
    await comoVisitante(page, [dia("evento", { turnos: [turno(UNO, "18:00", "evento"), turno(UNO, "19:00", "evento"), turno(DOS, "18:00", "evento")] })]);
    await page.goto(COMPLEJO);

    const disponibilidad = page.locator("section").filter({ has: page.getByRole("heading", { name: "Disponibilidad" }) });
    await expect(disponibilidad.locator('li[title="Evento"]').first()).toBeVisible();
    await expect(page.getByRole("img", { name: "Cancha 1, Evento a las 18:00" })).toBeVisible();
    await expect(disponibilidad.getByRole("button", { name: /18:00/ })).toHaveCount(0);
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

const RESERVA_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const reserva = (extra: object = {}) => ({
  id: RESERVA_ID,
  canchaId: UNO,
  canchaNombre: "Cancha 1",
  inicio: "2030-01-08T00:00:00.000Z",
  fin: "2030-01-08T01:00:00.000Z",
  turnos: 1,
  monto: 9000,
  estado: "separada",
  venceEn: new Date(Date.now() + 5 * 60_000).toISOString(),
  motivo: null,
  reprogramada: false,
  diferenciaPorCobrar: 0,
  pago: null,
  mediosPago: [
    { tipo: "yape", numero: "987654321", titular: "Canchas Lima SAC", qrUrl: "/api/archivos/e/pagos/yape.png" },
    { tipo: "plin", numero: "912345678", titular: "Canchas Lima SAC", qrUrl: "/api/archivos/e/pagos/plin.png" },
  ],
  cliente: null,
  ...extra,
});

/** Un cliente con sesión: la sesión, el separar, la reserva y la captura simulados. */
async function comoCliente(page: Page, { correoConfirmado = true } = {}) {
  await comoVisitante(page, [dia("disponible")]);
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Ana", correo: "ana@ejemplo.pe", rol: "cliente", correoConfirmado } }));
  await page.route("**/api/archivos/**", (ruta) => ruta.fulfill({ body: PNG, contentType: "image/png" }));

  const pedidos: { separar: unknown[]; captura: string[] } = { separar: [], captura: [] };
  await page.route("**/api/reservas", (ruta) => {
    pedidos.separar.push(ruta.request().postDataJSON());
    return ruta.fulfill({ status: 201, json: reserva() });
  });
  // Como el servidor: tras subir la captura, recargar la reserva (por ejemplo al conectarse en vivo) ya la trae por verificar.
  const conCaptura = () => reserva({ estado: "por_verificar", venceEn: null, mediosPago: [], pago: { medio: "plin", numeroOperacion: "00123", estado: "por_verificar", tieneCaptura: true } });
  await page.route(`**/api/reservas/${RESERVA_ID}`, (ruta) => ruta.fulfill({ json: pedidos.captura.length > 0 ? conCaptura() : reserva() }));
  await page.route(`**/api/reservas/${RESERVA_ID}/captura?**`, (ruta) => {
    pedidos.captura.push(ruta.request().url());
    return ruta.fulfill({ json: conCaptura() });
  });
  return pedidos;
}

test.describe("Separar y pagar", () => {
  test("elige dos turnos seguidos y, sin sesión, va a ingresar sin perder el turno", async ({ page }) => {
    await comoVisitante(page, [dia("disponible")]);
    await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ status: 401, json: { codigo: "sin_sesion", mensaje: "Ingresa a tu cuenta." } }));
    await page.goto(COMPLEJO);

    await page.getByRole("button", { name: "Cancha 1 a las 18:00" }).click();
    await page.getByRole("button", { name: "Cancha 1 a las 19:00" }).click();
    await expect(page.getByRole("button", { name: "Cancha 1 a las 19:00" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("status").filter({ hasText: "18:00 – 20:00" })).toContainText("S/ 150.00");
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("link", { name: "Separar" }).click();
    await expect(page).toHaveURL(/\/ingresar\?volver=%2Freservar%3Fcancha%3D.*turnos%3D2/);
  });

  test("separa, paga con el QR y sube la captura", async ({ page }) => {
    const pedidos = await comoCliente(page);
    await page.goto(`${COMPLEJO}/reservar?cancha=${UNO}&inicio=${encodeURIComponent("2030-01-07T19:00:00-05:00")}&turnos=1`);

    await expect(page).toHaveURL(new RegExp(`/cuenta/reservas/${RESERVA_ID}$`));
    expect(pedidos.separar).toEqual([{ canchaId: UNO, inicio: "2030-01-07T19:00:00-05:00", turnos: 1 }]);
    await expect(page.getByText(/Te quedan \d:\d\d para pagar/)).toBeVisible();
    await expect(page.getByRole("img", { name: "Código QR de Yape" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("radio", { name: "Plin" }).click();
    await expect(page.getByText("912345678")).toBeVisible();
    await page.getByLabel("Número de operación (opcional)").fill("00123");
    await page.locator('input[type="file"]').setInputFiles({ name: "pago.png", mimeType: "image/png", buffer: PNG });

    await expect(page.getByText("Recibimos tu captura")).toBeVisible();
    expect(pedidos.captura[0]).toContain("medio=plin&operacion=00123");
  });

  test("sin sesión: elige, ingresa y vuelve a separar el mismo turno hasta la página de pago", async ({ page }) => {
    const pedidos = await comoCliente(page);
    let conectado = false;
    const ana = { id: "11111111-1111-4111-8111-111111111111", nombre: "Ana", correo: "ana@ejemplo.pe", rol: "cliente", correoConfirmado: true };
    await page.route("**/api/acceso/sesion", (ruta) => (conectado ? ruta.fulfill({ json: ana }) : ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } })));
    await page.route("**/api/acceso/ingresar", (ruta) => {
      conectado = true;
      return ruta.fulfill({ json: ana });
    });

    await page.goto(COMPLEJO);
    await page.getByRole("button", { name: "Cancha 1 a las 19:00" }).click();
    await page.getByRole("link", { name: "Separar" }).click();
    await expect(page).toHaveURL(/\/ingresar\?volver=/);

    await page.getByLabel("Correo").fill("ana@ejemplo.pe");
    await page.getByLabel("Contraseña").fill("clave-correcta");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page).toHaveURL(new RegExp(`/cuenta/reservas/${RESERVA_ID}$`));
    expect(pedidos.separar).toEqual([{ canchaId: UNO, inicio: "2030-01-07T19:00:00-05:00", turnos: 1 }]);
  });

  test("los turnos libres que ya pasaron o están fuera de plazo se ven en gris y no se eligen", async ({ page }) => {
    // Hasta las 18:30 de Lima del 7: el turno de las 19:00 queda fuera de la anticipación máxima.
    await comoVisitante(page, [
      dia("disponible", {
        separableHasta: "2030-01-07T23:30:00.000Z",
        turnos: [{ ...turno(UNO, "18:00"), inicio: "2020-01-07T18:00:00-05:00", fin: "2020-01-07T19:00:00-05:00" }, turno(UNO, "19:00")],
      }),
    ]);
    await page.goto(COMPLEJO);

    const disponibilidad = page.locator("section").filter({ has: page.getByRole("heading", { name: "Disponibilidad" }) });
    await expect(disponibilidad.locator('li[title="Ya pasó"]')).toBeVisible();
    await expect(disponibilidad.locator('li[title="Fuera de plazo"]')).toBeVisible();
    await expect(disponibilidad.getByRole("button", { name: /Cancha 1 a las/ })).toHaveCount(0);
  });

  test("sin el correo confirmado no separa y lo explica", async ({ page }) => {
    const pedidos = await comoCliente(page, { correoConfirmado: false });
    await page.goto(`${COMPLEJO}/reservar?cancha=${UNO}&inicio=${encodeURIComponent("2030-01-07T19:00:00-05:00")}&turnos=1`);

    await expect(page.getByText("Confirma tu correo para reservar")).toBeVisible();
    expect(pedidos.separar).toEqual([]);
  });
});
