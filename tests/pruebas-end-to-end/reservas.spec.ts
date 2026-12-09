import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page, type Route, type WebSocketRoute } from "@playwright/test";

/**
 * Recorrido completo entre tres pestañas (T032): un visitante mira el mapa, Ana separa y paga,
 * y el cajero confirma. Un solo back simulado avisa en vivo a todas, como la sala de la empresa.
 */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const RESERVA = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const INICIO = "2030-01-07T19:00:00-05:00";

const PUBLICO = {
  nombre: "Canchas Lima", descripcion: null, direccion: null, latitud: null, longitud: null, telefono: null, whatsapp: "987654321", horarioAtencion: null,
  servicios: [], colorMarca: "#0b5cad", logoUrl: null, fotos: [], horario: { duracionTurno: 60, dias: [] },
  canchas: [{ id: UNO, nombre: "Cancha 1", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 30, y: 40, giro: 0 }, fotos: [], precioDesde: 6000 }],
};

const USUARIOS = {
  visitante: null,
  ana: { id: "11111111-1111-4111-8111-111111111111", nombre: "Ana", correo: "ana@ejemplo.pe", rol: "cliente", correoConfirmado: true },
  cajero: { id: "33333333-3333-4333-8333-333333333333", nombre: "Caja", correo: "caja@ejemplo.pe", rol: "cajero", correoConfirmado: true },
};

/** El back simulado: el estado del turno y de la reserva, y las pestañas conectadas. */
function crearBack() {
  const estado = { turno: "disponible", reserva: "separada", conexiones: [] as WebSocketRoute[] };
  const hoy = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const avisar = (...avisos: object[]) => {
    for (const conexion of estado.conexiones) for (const aviso of avisos) conexion.send(JSON.stringify(aviso));
  };

  const reserva = () => ({
    id: RESERVA, canchaId: UNO, canchaNombre: "Cancha 1", inicio: INICIO, fin: "2030-01-07T20:00:00-05:00", turnos: 1, monto: 9000,
    estado: estado.reserva,
    venceEn: estado.reserva === "separada" ? new Date(Date.now() + 5 * 60_000).toISOString() : null,
    motivo: null, reprogramada: false, diferenciaPorCobrar: 0,
    pago: estado.reserva === "separada" ? null : { medio: "yape", numeroOperacion: null, estado: estado.reserva === "pagada" ? "confirmado" : "por_verificar", tieneCaptura: true },
    mediosPago: estado.reserva === "separada" ? [{ tipo: "yape", numero: "987654321", titular: "Canchas Lima SAC", qrUrl: "/api/archivos/e/pagos/yape.png" }] : [],
    cliente: { nombre: "Ana", correo: "ana@ejemplo.pe", celular: "987654321" },
    acciones: null,
  });

  const disponibilidad = () => ({
    fecha: "2030-01-07", cerrado: false, motivo: null, feriado: null, seVendeEnLinea: true, whatsapp: "987654321",
    separableDesde: "2030-01-06T15:00:00.000Z", separableHasta: "2030-02-06T15:00:00.000Z",
    turnos: [{ canchaId: UNO, inicio: INICIO, fin: "2030-01-07T20:00:00-05:00", precio: 9000, estado: estado.turno, motivo: null }],
  });

  const pagos = () => ({
    avisoMin: 30,
    pagos: estado.reserva === "por_verificar" ? [{ reserva: reserva(), subidoEn: new Date().toISOString(), minutos: 0, atrasado: false }] : [],
  });

  /** Lo que hace el back real: cambia el estado y avisa a la sala, sin datos personales. */
  async function responder(ruta: Route) {
    const peticion = ruta.request();
    const { pathname } = new URL(peticion.url());
    const metodo = peticion.method();

    if (pathname === "/api/empresa-actual") return ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } });
    if (pathname === "/api/publico/complejo") return ruta.fulfill({ json: PUBLICO });
    if (pathname === "/api/publico/disponibilidad") return ruta.fulfill({ json: disponibilidad() });
    if (pathname.startsWith("/api/archivos/")) return ruta.fulfill({ body: PNG, contentType: "image/png" });
    if (pathname === "/api/pagos/por-verificar") return ruta.fulfill({ json: pagos() });

    if (pathname === "/api/reservas" && metodo === "POST") {
      estado.turno = "en_proceso";
      avisar({ tipo: "disponibilidad", fecha: hoy }, { tipo: "reserva", reservaId: RESERVA });
      return ruta.fulfill({ status: 201, json: reserva() });
    }
    if (pathname === `/api/reservas/${RESERVA}/captura` && metodo === "PUT") {
      estado.reserva = "por_verificar";
      avisar({ tipo: "reserva", reservaId: RESERVA }, { tipo: "pagos" });
      return ruta.fulfill({ json: reserva() });
    }
    if (pathname === `/api/reservas/${RESERVA}/captura`) return ruta.fulfill({ body: PNG, contentType: "image/png" });
    if (pathname === `/api/pagos/${RESERVA}/confirmar`) {
      estado.reserva = "pagada";
      estado.turno = "reservado";
      avisar({ tipo: "disponibilidad", fecha: hoy }, { tipo: "reserva", reservaId: RESERVA }, { tipo: "pagos" });
      return ruta.fulfill({ json: reserva() });
    }
    if (pathname === `/api/reservas/${RESERVA}`) return ruta.fulfill({ json: reserva() });
    return ruta.fulfill({ status: 404, json: { codigo: "recurso_no_encontrado", mensaje: "No existe." } });
  }

  return { estado, responder };
}

/** Una pestaña con su propia sesión simulada, conectada al mismo back. */
async function abrirPestana(contexto: BrowserContext, quien: keyof typeof USUARIOS) {
  const pagina = await contexto.newPage();
  const usuario = USUARIOS[quien];
  await pagina.route("**/api/acceso/sesion", (ruta) =>
    usuario ? ruta.fulfill({ json: usuario }) : ruta.fulfill({ status: 401, json: { codigo: "no_autenticado", mensaje: "Ingresa." } }),
  );
  return pagina;
}

async function sinErroresDeAccesibilidad(page: Page) {
  // Tras navegar en el cliente, Next pone el título un instante después: se espera antes de revisar.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

test("separar, pagar y verificar llega en vivo a las otras pestañas (US5)", async ({ context }) => {
  const back = crearBack();
  await context.route("**/api/**", back.responder);
  await context.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
    // En desarrollo React monta dos veces: solo cuentan las conexiones que siguen abiertas.
    back.estado.conexiones.push(conexion);
    conexion.onClose(() => {
      const posicion = back.estado.conexiones.indexOf(conexion);
      if (posicion >= 0) back.estado.conexiones.splice(posicion, 1);
    });
  });

  // 1. Un visitante mira el mapa: el turno de las 19:00 está libre.
  const visitante = await abrirPestana(context, "visitante");
  await visitante.goto(COMPLEJO);
  await visitante.getByLabel("Ver el mapa a las").selectOption("19:00");
  await expect(visitante.getByRole("img", { name: "Cancha 1, Libre a las 19:00" })).toBeVisible();

  // 2. El cajero abre los pagos por verificar: aún no hay nada.
  const cajero = await abrirPestana(context, "cajero");
  await cajero.goto(`${COMPLEJO}/panel/pagos`);
  await expect(cajero.getByText("Todo al día")).toBeVisible();
  await expect.poll(() => back.estado.conexiones.length).toBe(2);

  // 3. Ana separa el turno: el visitante lo ve en proceso sin recargar.
  const ana = await abrirPestana(context, "ana");
  await ana.goto(`${COMPLEJO}/reservar?cancha=${UNO}&inicio=${encodeURIComponent(INICIO)}&turnos=1`);
  await expect(ana).toHaveURL(new RegExp(`/cuenta/reservas/${RESERVA}$`));
  await expect(visitante.getByRole("img", { name: "Cancha 1, En proceso a las 19:00" })).toBeVisible();
  await sinErroresDeAccesibilidad(ana);

  // 4. Ana sube la captura: el pago aparece al cajero sin recargar.
  await ana.locator('input[type="file"]').setInputFiles({ name: "pago.png", mimeType: "image/png", buffer: PNG });
  await expect(ana.getByText("Recibimos tu captura")).toBeVisible();
  await expect(cajero.getByRole("listitem").filter({ hasText: "Ana" })).toContainText("S/ 90.00");
  await sinErroresDeAccesibilidad(cajero);

  // 5. El cajero confirma: Ana ve su reserva pagada y el visitante, el turno reservado.
  await cajero.getByRole("listitem").filter({ hasText: "Ana" }).getByRole("button", { name: "Confirmar pago" }).click();
  await expect(cajero.getByText("Todo al día")).toBeVisible();
  await expect(ana.getByText("¡Reserva pagada! Te esperamos en la cancha.")).toBeVisible();
  await expect(visitante.getByRole("img", { name: "Cancha 1, Reservado a las 19:00" })).toBeVisible();
  await sinErroresDeAccesibilidad(visitante);
});
