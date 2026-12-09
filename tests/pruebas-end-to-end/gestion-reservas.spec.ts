import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const ANA = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const BETO = "8a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e";
const DEVOLUCION = "9a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";

const ACCIONES: { cancelar: boolean; devolucion: number | null; reprogramar: boolean; plazoHasta: string; inasistencia: boolean } = { cancelar: false, devolucion: null, reprogramar: false, plazoHasta: "2030-01-07T00:00:00.000Z", inasistencia: false };

const reserva = (id: string, nombre: string, inicio: string, acciones: Partial<typeof ACCIONES> = {}, extra: object = {}) => ({
  id,
  canchaId: UNO,
  canchaNombre: "Cancha 1",
  inicio,
  fin: new Date(new Date(inicio).getTime() + 3_600_000).toISOString(),
  turnos: 1,
  monto: 9000,
  estado: "pagada",
  venceEn: null,
  motivo: null,
  reprogramada: false,
  diferenciaPorCobrar: 0,
  pago: { medio: "yape", numeroOperacion: null, estado: "confirmado", tieneCaptura: true },
  mediosPago: [],
  cliente: { nombre, correo: null, celular: "987654321" },
  acciones: { ...ACCIONES, ...acciones },
  ...extra,
});

const TURNO_CAJA = {
  id: "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: "2030-01-07T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 15_000, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 1, largo: false,
};

const PENDIENTE = {
  id: DEVOLUCION, monto: 9000, estado: "pendiente", motivo: "Cancelada por el cliente", creadaEn: "2030-01-07T15:00:00.000Z", medio: null, hechaPor: null, hechaEn: null,
  reserva: { id: ANA, canchaNombre: "Cancha 1", inicio: "2030-01-08T00:00:00.000Z", fin: "2030-01-08T01:00:00.000Z", clienteNombre: "Ana Torres", clienteCelular: "987654321" },
};

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

/** Un cajero con el back simulado. Devuelve lo que se envió. */
async function comoCajero(page: Page) {
  const enviados: { ruta: string; cuerpo: unknown }[] = [];
  const anotar = (ruta: Parameters<Parameters<Page["route"]>[1]>[0]) => {
    const peticion = ruta.request();
    enviados.push({ ruta: new URL(peticion.url()).pathname, cuerpo: peticion.postData() ? peticion.postDataJSON() : null });
  };

  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Carla", correo: "caja@ejemplo.pe", rol: "cajero", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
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
        separableDesde: "2000-01-01T00:00:00.000Z", separableHasta: "2100-01-01T00:00:00.000Z",
        turnos: [
          { canchaId: UNO, inicio: "2030-01-07T19:00:00-05:00", fin: "2030-01-07T20:00:00-05:00", precio: 9000, estado: "reservado", motivo: null },
          { canchaId: UNO, inicio: "2030-01-07T21:00:00-05:00", fin: "2030-01-07T22:00:00-05:00", precio: 12000, estado: "disponible", motivo: null },
        ],
      },
    }),
  );
  await page.route("**/api/agenda?**", (ruta) =>
    ruta.fulfill({
      json: {
        fecha: "2030-01-07",
        reservas: [
          reserva(BETO, "Beto", "2030-01-07T15:00:00.000Z", { inasistencia: true }),
          reserva(ANA, "Ana", "2030-01-08T00:00:00.000Z", { cancelar: true, devolucion: 9000, reprogramar: true }),
        ],
      },
    }),
  );
  await page.route(/\/api\/reservas\/[^/]+\/(cancelar|reprogramar|inasistencia)$/, (ruta) => {
    anotar(ruta);
    const camino = new URL(ruta.request().url()).pathname;
    const id = camino.split("/")[3] ?? "";
    const hecha = reserva(id, "Ana", "2030-01-08T00:00:00.000Z", {}, { estado: camino.endsWith("cancelar") ? "cancelada" : camino.endsWith("inasistencia") ? "no_se_presento" : "pagada" });
    return ruta.fulfill({ json: camino.endsWith("cancelar") ? { reserva: hecha, devolucion: 9000 } : hecha });
  });

  let pendientes = [PENDIENTE];
  await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: TURNO_CAJA }));
  await page.route("**/api/caja/turno/movimientos", (ruta) => ruta.fulfill({ json: [] }));
  await page.route("**/api/devoluciones?**", (ruta) => ruta.fulfill({ json: pendientes }));
  await page.route(/\/api\/devoluciones\/[^/]+\/hecha$/, (ruta) => {
    anotar(ruta);
    pendientes = [];
    return ruta.fulfill({ json: { ...PENDIENTE, estado: "hecha", medio: "efectivo", hechaPor: "Carla", hechaEn: "2030-01-07T16:00:00.000Z" } });
  });

  return { enviados };
}

test.describe("El personal gestiona reservas", () => {
  test("desde la agenda cancela con aviso de devolución, marca la inasistencia y escribe por WhatsApp, sin errores de accesibilidad", async ({ page }) => {
    const { enviados } = await comoCajero(page);
    await page.goto(`${COMPLEJO}/panel/agenda`);

    const ana = page.getByRole("listitem").filter({ hasText: "Ana" });
    const beto = page.getByRole("listitem").filter({ hasText: "Beto" });
    await expect(ana.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/51987654321\?text=Hola%20Ana/);
    await expect(beto.getByRole("button", { name: "Cancelar" })).toHaveCount(0);
    await sinErroresDeAccesibilidad(page);

    await ana.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByRole("dialog")).toContainText("Corresponde devolver S/ 90.00");
    await page.getByRole("button", { name: "Sí, cancelar la reserva" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await beto.getByRole("button", { name: "No se presentó" }).click();
    await page.getByRole("button", { name: "Marcar inasistencia" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    expect(enviados.map(({ ruta }) => ruta)).toEqual([`/api/reservas/${ANA}/cancelar`, `/api/reservas/${BETO}/inasistencia`]);
  });

  test("al reprogramar a un turno más caro cobra la diferencia con el medio elegido", async ({ page }) => {
    const { enviados } = await comoCajero(page);
    await page.goto(`${COMPLEJO}/panel/agenda`);

    await page.getByRole("listitem").filter({ hasText: "Ana" }).getByRole("button", { name: "Reprogramar" }).click();
    await page.getByRole("radio", { name: /21:00/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Cobra S/ 30.00 de diferencia");
    await page.getByRole("dialog").getByText("Yape", { exact: true }).click();
    await page.getByRole("button", { name: "Mover la reserva a las 21:00" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    expect(enviados).toEqual([{ ruta: `/api/reservas/${ANA}/reprogramar`, cuerpo: { canchaId: UNO, inicio: "2030-01-07T21:00:00-05:00", medio: "yape", operacion: "" } }]);
  });

  test("en Turno de caja marca una devolución pendiente como hecha en efectivo", async ({ page }) => {
    const { enviados } = await comoCajero(page);
    await page.goto(`${COMPLEJO}/panel/turno`);

    const fila = page.getByRole("listitem").filter({ hasText: "Ana Torres" });
    await expect(page.getByText("1 por devolver")).toBeVisible();
    await expect(fila).toContainText("S/ 90.00");
    await sinErroresDeAccesibilidad(page);

    await fila.getByRole("button", { name: "Marcar hecha" }).click();
    await expect(page.getByRole("dialog")).toContainText("Sale del efectivo de tu turno de caja.");
    await page.getByRole("button", { name: "Confirmar devolución" }).click();

    await expect(page.getByText("Sin devoluciones pendientes")).toBeVisible();
    expect(enviados).toEqual([{ ruta: `/api/devoluciones/${DEVOLUCION}/hecha`, cuerpo: { medio: "efectivo", operacion: null } }]);
  });
});
