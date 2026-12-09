import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** US1 de eventos (quickstart 1 a 3): el cliente solicita, el admin registra y revisa choques. */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;

const UNO = { id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", nombre: "Cancha Uno", tarifaDia: 50_000 };
const DOS = { id: "2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d", nombre: "Cancha Dos", tarifaDia: 40_000 };
const TARIFAS = { canchas: [UNO, DOS], complejo: 120_000 };

const EVENTO = {
  id: "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", tipo: "campeonato", estado: "solicitado",
  cliente: { nombre: "Ana Torres", correo: "ana@ejemplo.pe" }, contacto: { nombre: "Ana Torres", celular: "987654321" },
  primerDia: "2031-02-10", ultimoDia: "2031-02-11", dias: 2, complejoCompleto: false, canchas: [UNO, DOS], asistentes: 80, aforo: null,
  comentario: null, totalCalculado: 180_000, total: 180_000, motivoAjuste: null, adelanto: null, pagado: 0, saldo: 180_000,
  motivo: null, venceEn: null, creadoEn: "2031-01-20T15:00:00.000Z",
};

const TURNO_CAJA = {
  id: "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11", usuarioNombre: "Carla", inicial: 5_000, estado: "abierto", abiertoEn: "2031-01-20T13:00:00.000Z", cerradoEn: null,
  esperado: { efectivo: 5_000, yape: 0, plin: 0 }, contado: null, diferencia: null, movimientos: 0, largo: false,
};
const APROBADO = { ...EVENTO, estado: "aprobado", adelanto: 90_000, venceEn: "2031-01-23T15:00:00.000Z" };

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function preparar(page: Page, rol: "cliente" | "admin_empresa" | "cajero") {
  await page.routeWebSocket(/\/api\/en-vivo/, () => undefined);
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Ana Torres", correo: "ana@ejemplo.pe", rol, correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/publico/eventos/tarifas", (ruta) => ruta.fulfill({ json: TARIFAS }));
  await page.route("**/api/eventos/choques", (ruta) => ruta.fulfill({ json: [] }));
}

test.describe("Eventos", () => {
  test("el cliente solicita dos días de dos canchas con el total estimado, sin errores de accesibilidad", async ({ page }) => {
    await preparar(page, "cliente");
    let enviado: Record<string, unknown> | null = null;
    await page.route("**/api/eventos/solicitudes", (ruta) => {
      enviado = ruta.request().postDataJSON();
      return ruta.fulfill({ status: 201, json: EVENTO });
    });

    await page.goto(`${COMPLEJO}/cuenta/eventos/solicitar`);
    await expect(page.getByRole("heading", { name: "Tu evento" })).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByLabel("Asistentes estimados").fill("80");
    await page.getByLabel("Primer día").fill("2031-02-10");
    await page.getByLabel("Último día").fill("2031-02-11");
    await page.getByLabel(/Cancha Uno/).check();
    await page.getByLabel(/Cancha Dos/).check();
    await page.getByLabel("Celular de contacto").fill("987654321");
    await expect(page.getByText("S/ 1,800.00")).toBeVisible();
    await expect(page.getByText("Esos días están libres.")).toBeVisible();

    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    await expect(page.getByRole("heading", { name: "Solicitud enviada" })).toBeVisible();
    expect(enviado).toMatchObject({ tipo: "campeonato", primerDia: "2031-02-10", ultimoDia: "2031-02-11", canchas: [UNO.id, DOS.id], asistentes: 80 });
  });

  test("el detalle no deja aprobar con choques; sin ellos aprueba, y rechazar pide motivo", async ({ page }) => {
    await preparar(page, "admin_empresa");
    const estado = { choques: [{ tipo: "reserva", id: "r1", canchaNombre: "Cancha Uno", inicio: "2031-02-10T23:00:00.000Z", fin: "2031-02-11T00:00:00.000Z", detalle: "Luis · Pagada" }] as object[], evento: { ...EVENTO } as Record<string, unknown> };
    const acciones: string[] = [];
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) => ruta.fulfill({ json: { evento: estado.evento, pagos: [], choques: estado.choques } }));
    await page.route(`**/api/eventos/${EVENTO.id}/aprobar`, (ruta) => {
      acciones.push("aprobar");
      estado.evento = { ...EVENTO, estado: "aprobado", adelanto: 90_000, venceEn: "2031-01-23T15:00:00.000Z" };
      return ruta.fulfill({ json: estado.evento });
    });
    await page.route(`**/api/eventos/${EVENTO.id}/rechazar`, (ruta) => {
      acciones.push(`rechazar:${ruta.request().postDataJSON().motivo}`);
      return ruta.fulfill({ status: 409, json: { codigo: "transicion_invalida", mensaje: "Este evento ya no se puede cambiar así." } });
    });

    await page.goto(`${COMPLEJO}/panel/eventos/${EVENTO.id}`);
    await expect(page.getByText("Cancha Uno: Luis · Pagada")).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprobar evento" })).toBeDisabled();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("button", { name: "Rechazar" }).click();
    await page.getByRole("dialog").getByLabel("Motivo").fill("Hay torneo");
    await page.getByRole("dialog").getByRole("button", { name: "Rechazar solicitud" }).click();
    await expect(page.getByRole("dialog").getByText("Este evento ya no se puede cambiar así.")).toBeVisible();
    await page.keyboard.press("Escape");

    // El cliente de la reserva la canceló: la lista se actualiza y ya se puede aprobar.
    estado.choques = [];
    await page.reload();
    await expect(page.getByText("Sin choques: los días están libres.")).toBeVisible();
    await page.getByRole("button", { name: "Aprobar evento" }).click();
    await expect(page.getByText("Adelanto de S/ 900.00")).toBeVisible();
    expect(acciones).toEqual(["rechazar:Hay torneo", "aprobar"]);
  });

  test("sin tarifa por día el admin registra con el total acordado y no puede chocar con una reserva", async ({ page }) => {
    await preparar(page, "admin_empresa");
    await page.unroute("**/api/publico/eventos/tarifas");
    await page.route("**/api/publico/eventos/tarifas", (ruta) => ruta.fulfill({ json: { canchas: [{ ...UNO, tarifaDia: null }, { ...DOS, tarifaDia: null }], complejo: null } }));
    await page.unroute("**/api/eventos/choques");
    await page.route("**/api/eventos/choques", (ruta) =>
      ruta.fulfill({
        json: ruta.request().postDataJSON().primerDia === "2031-03-01" ? [{ tipo: "reserva", id: "r1", canchaNombre: "Cancha Uno", inicio: "2031-03-01T23:00:00.000Z", fin: "2031-03-02T00:00:00.000Z", detalle: "Luis · Pagada" }] : [],
      }),
    );
    const registrados: Record<string, unknown>[] = [];
    await page.route(/\/api\/eventos(\?.*)?$/, (ruta) => {
      if (ruta.request().method() !== "POST") return ruta.fulfill({ json: [] });
      registrados.push(ruta.request().postDataJSON());
      return ruta.fulfill({ status: 201, json: { ...EVENTO, estado: "aprobado" } });
    });

    await page.goto(`${COMPLEJO}/panel/eventos`);
    await page.getByRole("button", { name: "Registrar evento" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("Asistentes estimados").fill("100");
    await dialogo.getByLabel("Primer día").fill("2031-03-01");
    await dialogo.getByLabel("Cancha Uno · precio a acordar").check();
    await expect(dialogo.getByText("Esos días ya están ocupados")).toBeVisible();
    await expect(dialogo.getByText("Cancha Uno: Luis · Pagada")).toBeVisible();
    await expect(dialogo.getByRole("button", { name: "Registrar evento" })).toBeDisabled();
    await sinErroresDeAccesibilidad(page);

    await dialogo.getByLabel("Primer día").fill("2031-03-08");
    await expect(dialogo.getByText("Esos días están libres.")).toBeVisible();
    await expect(dialogo.getByText("Por definir")).toBeVisible();
    await dialogo.getByLabel("Nombre de contacto").fill("Rubén León");
    await dialogo.getByLabel("Celular de contacto").fill("987654321");
    await dialogo.getByLabel("Correo del cliente").fill("ruben@ejemplo.pe");
    await expect(dialogo.getByText("Sin tarifa por día: escribe el total que acordaron.")).toBeVisible();
    await dialogo.getByLabel("Total acordado (S/)").fill("1500");
    await dialogo.getByRole("button", { name: "Registrar evento" }).click();
    await expect(dialogo).toHaveCount(0);
    expect(registrados[0]).toMatchObject({ primerDia: "2031-03-08", canchas: [UNO.id], total: 150_000 });
  });

  test("el admin ve la solicitud con sus choques y registra un evento que nace aprobado", async ({ page }) => {
    await preparar(page, "admin_empresa");
    const registrados: Record<string, unknown>[] = [];
    await page.route(/\/api\/eventos(\?.*)?$/, (ruta) => {
      if (ruta.request().method() === "POST") {
        registrados.push(ruta.request().postDataJSON());
        return ruta.fulfill({ status: 201, json: { ...EVENTO, id: "8e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", estado: "aprobado" } });
      }
      return ruta.fulfill({ json: [EVENTO] });
    });
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) =>
      ruta.fulfill({
        json: { evento: EVENTO, pagos: [], choques: [{ tipo: "reserva", id: "r1", canchaNombre: "Cancha Uno", inicio: "2031-02-10T23:00:00.000Z", fin: "2031-02-11T00:00:00.000Z", detalle: "Reserva de Luis, 18:00" }] },
      }),
    );

    await page.goto(`${COMPLEJO}/panel/eventos/solicitudes`);
    await expect(page.getByText("1 choque(s) por resolver")).toBeVisible();
    await expect(page.getByText("Cancha Uno: Reserva de Luis, 18:00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.goto(`${COMPLEJO}/panel/eventos`);
    await page.getByRole("button", { name: "Registrar evento" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("Asistentes estimados").fill("200");
    await dialogo.getByLabel("Primer día").fill("2031-03-01");
    await dialogo.getByLabel(/Todo el complejo/).check();
    await dialogo.getByLabel("Nombre de contacto").fill("Ana Torres");
    await dialogo.getByLabel("Celular de contacto").fill("987654321");
    await dialogo.getByLabel("Correo del cliente").fill("ana@ejemplo.pe");
    await expect(dialogo.getByText("S/ 1,200.00")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Registrar evento" }).click();
    await expect(dialogo).toHaveCount(0);
    expect(registrados[0]).toMatchObject({ canchas: "complejo", primerDia: "2031-03-01", ultimoDia: "2031-03-01", cliente: { tipo: "cuenta", correo: "ana@ejemplo.pe" } });
  });

  test("caja cobra el adelanto en Yape: el evento queda confirmado y ofrece el comprobante", async ({ page }) => {
    await preparar(page, "cajero");
    await page.route("**/api/caja/turno", (ruta) => ruta.fulfill({ json: TURNO_CAJA }));
    const estado = { evento: APROBADO as Record<string, unknown>, pagos: [] as object[] };
    let cobrado: Record<string, unknown> | null = null;
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) => ruta.fulfill({ json: { evento: estado.evento, choques: [], pagos: estado.pagos } }));
    await page.route(`**/api/eventos/${EVENTO.id}/pagos`, (ruta) => {
      cobrado = ruta.request().postDataJSON();
      const pago = { id: (cobrado as { id: string }).id, monto: 90_000, medio: "yape", cobradoPor: "Carla", creadoEn: "2031-01-20T15:00:00.000Z" };
      estado.evento = { ...APROBADO, estado: "confirmado", venceEn: null, pagado: 90_000, saldo: 90_000 };
      estado.pagos = [pago];
      return ruta.fulfill({ status: 201, json: { evento: estado.evento, pago, vuelto: null } });
    });

    await page.goto(`${COMPLEJO}/panel/eventos/${EVENTO.id}`);
    await expect(page.getByRole("button", { name: "Cancelar evento" })).toHaveCount(0);
    await page.getByRole("button", { name: "Cobrar" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByLabel("Monto a cobrar (S/)")).toHaveValue("900.00");
    await dialogo.getByText("Yape", { exact: true }).click();
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Cobrar S/ 900.00" }).click();

    await expect(dialogo.getByText("Cobrado S/ 900.00")).toBeVisible();
    await expect(dialogo.getByRole("button", { name: "Emitir comprobante" })).toBeVisible();
    expect(cobrado).toMatchObject({ monto: 90_000, medio: "yape" });
    await dialogo.getByRole("button", { name: "Listo" }).click();
    await expect(page.getByText("Saldo: S/ 900.00")).toBeVisible();
  });

  test("el admin cancela un evento pagado y ve la devolución pendiente", async ({ page }) => {
    await preparar(page, "admin_empresa");
    const confirmado = { ...APROBADO, estado: "confirmado", pagado: 90_000, saldo: 90_000 };
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) => ruta.fulfill({ json: { evento: confirmado, choques: [], pagos: [] } }));
    let pedido: Record<string, unknown> | null = null;
    await page.route(`**/api/eventos/${EVENTO.id}/cancelar`, (ruta) => {
      pedido = ruta.request().postDataJSON();
      return ruta.fulfill({ json: { evento: { ...confirmado, estado: "cancelado", motivo: "Lluvias" }, devolucion: 90_000 } });
    });

    await page.goto(`${COMPLEJO}/panel/eventos/${EVENTO.id}`);
    await page.getByRole("button", { name: "Cancelar evento" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("Motivo").fill("Lluvias");
    await dialogo.getByLabel("Devolver todo lo pagado").check();
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Sí, cancelar evento" }).click();
    await expect(dialogo.getByText("Queda por devolver S/ 900.00")).toBeVisible();
    expect(pedido).toEqual({ motivo: "Lluvias", devolverTodo: true });
  });

  test("el cliente ve sus eventos con lo pagado, el saldo y el plazo del adelanto, sin errores de accesibilidad", async ({ page }) => {
    await preparar(page, "cliente");
    await page.route("**/api/mis-eventos", (ruta) =>
      ruta.fulfill({ json: [APROBADO, { ...EVENTO, id: "7e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", estado: "confirmado", primerDia: "2031-03-01", ultimoDia: "2031-03-01", dias: 1, pagado: 180_000, saldo: 0 }] }),
    );

    await page.goto(`${COMPLEJO}/cuenta/eventos`);
    await expect(page.getByText("Paga el adelanto de S/ 900.00")).toBeVisible();
    await expect(page.getByText("Pagado", { exact: true }).last()).toBeVisible();
    await expect(page.getByText("Confirmado")).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("quien organiza un concierto confirmado imprime sus entradas con QR desde Mis eventos", async ({ page }) => {
    await preparar(page, "cliente");
    const concierto = { ...APROBADO, tipo: "concierto", aforo: 300, estado: "confirmado" };
    const pedido = { ...EVENTO, id: "6e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b", total: 0, totalCalculado: 0, saldo: 0 };
    await page.route("**/api/mis-eventos", (ruta) => ruta.fulfill({ json: [concierto, pedido] }));
    await page.route(`**/api/eventos/${EVENTO.id}/entradas`, (ruta) =>
      ruta.fulfill({ json: [{ id: "3c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", codigo: "0A1B2C3D4E5F6G7H", tipo: "General", estado: "valida", usadaEn: null, motivoAnulacion: null }] }),
    );

    await page.goto(`${COMPLEJO}/cuenta/eventos`);
    await expect(page.getByText("Por definir")).toBeVisible();
    await expect(page.getByText("El complejo revisará tu pedido y te dirá el total al aprobarlo.")).toBeVisible();
    await page.getByRole("link", { name: "Ver mis entradas" }).click();
    const hoja = page.getByRole("region", { name: "Entradas para imprimir" });
    await expect(hoja.locator("article svg")).toHaveCount(1);
    await expect(hoja).toContainText("0A1B-2C3D-4E5F-6G7H");
    await expect(page.getByRole("link", { name: "Mis eventos" }).last()).toBeVisible();
    await sinErroresDeAccesibilidad(page);
  });

  test("en un concierto confirmado el admin genera entradas, ve el aforo, anula por código y descarga el CSV", async ({ page }) => {
    await preparar(page, "admin_empresa");
    const concierto = { ...APROBADO, tipo: "concierto", aforo: 300, estado: "confirmado", pagado: 90_000, saldo: 90_000 };
    const entradas = [
      { id: "3c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", codigo: "0A1B2C3D4E5F6G7H", tipo: "General", estado: "valida", usadaEn: null, motivoAnulacion: null },
      { id: "4c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", codigo: "9Z8Y7X6W5V4T3S2R", tipo: "VIP", estado: "valida", usadaEn: null, motivoAnulacion: null },
    ];
    let generadas = 0;
    const aforo = () => ({
      eventoId: EVENTO.id, aforo: 300, porGenerar: 300 - generadas,
      tipos: generadas ? [{ nombre: "General", generadas, usadas: 0, anuladas: 0, disponibles: generadas }] : [],
      total: { generadas, usadas: 0, anuladas: 0, disponibles: generadas },
    });
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) => ruta.fulfill({ json: { evento: concierto, choques: [], pagos: [] } }));
    await page.route(`**/api/eventos/${EVENTO.id}/aforo`, (ruta) => ruta.fulfill({ json: aforo() }));
    let pedido: Record<string, unknown> | null = null;
    await page.route(`**/api/eventos/${EVENTO.id}/entradas`, (ruta) => {
      if (ruta.request().method() === "GET") return ruta.fulfill({ json: entradas });
      pedido = ruta.request().postDataJSON();
      generadas = 200;
      return ruta.fulfill({ status: 201, json: aforo() });
    });
    let anulacion: Record<string, unknown> | null = null;
    await page.route(`**/api/entradas/${entradas[0]?.id}/anular`, (ruta) => {
      anulacion = ruta.request().postDataJSON();
      return ruta.fulfill({ json: { ...entradas[0], estado: "anulada", motivoAnulacion: "Se perdió" } });
    });

    await page.goto(`${COMPLEJO}/panel/eventos/${EVENTO.id}`);
    await expect(page.getByRole("heading", { name: "Entradas" })).toBeVisible();
    await page.getByRole("button", { name: "Generar entradas" }).click();
    const dialogo = page.getByRole("dialog");
    await dialogo.getByLabel("Cantidad").fill("200");
    await sinErroresDeAccesibilidad(page);
    await dialogo.getByRole("button", { name: "Generar", exact: true }).click();
    await expect(dialogo).toBeHidden();
    expect((pedido as Record<string, unknown> | null)?.tipos).toEqual([{ nombre: "General", cantidad: 200 }]);
    await expect(page.getByText("Aforo de 300: 200 generadas, 0 ya entraron.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Aforo por tipo de entrada" })).toContainText("General");

    await page.getByRole("button", { name: "Anular" }).click();
    await dialogo.getByLabel("Código de la entrada").fill("0a1b-2c3d-4e5f-6g7h");
    await dialogo.getByLabel("Motivo").fill("Se perdió");
    await dialogo.getByRole("button", { name: "Anular entrada" }).click();
    await expect(dialogo).toBeHidden();
    expect(anulacion).toEqual({ motivo: "Se perdió" });

    const descarga = page.waitForEvent("download");
    await page.getByRole("button", { name: "CSV" }).click();
    expect((await descarga).suggestedFilename()).toBe(`entradas-${EVENTO.primerDia}.csv`);

    await page.getByRole("button", { name: "Ver las entradas" }).click();
    const lista = page.getByRole("region", { name: "Entradas del concierto" });
    await expect(lista).toContainText("0A1B-2C3D-4E5F-6G7H");
    await page.getByLabel("Buscar por código o tipo").fill("vip");
    await expect(lista).not.toContainText("0A1B-2C3D-4E5F-6G7H");
    await expect(lista).toContainText("9Z8Y-7X6W-5V4T-3S2R");
    await sinErroresDeAccesibilidad(page);
  });

  test("la hoja para imprimir trae un QR por entrada válida; un campeonato no tiene entradas", async ({ page }) => {
    await preparar(page, "admin_empresa");
    const concierto = { ...APROBADO, tipo: "concierto", aforo: 300, estado: "confirmado" };
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) => ruta.fulfill({ json: { evento: concierto, choques: [], pagos: [] } }));
    await page.route(`**/api/eventos/${EVENTO.id}/entradas`, (ruta) =>
      ruta.fulfill({
        json: [
          { id: "3c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", codigo: "0A1B2C3D4E5F6G7H", tipo: "General", estado: "valida", usadaEn: null, motivoAnulacion: null },
          { id: "4c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", codigo: "9Z8Y7X6W5V4T3S2R", tipo: "VIP", estado: "valida", usadaEn: null, motivoAnulacion: null },
          { id: "5c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", codigo: "1111222233334444", tipo: "VIP", estado: "anulada", usadaEn: null, motivoAnulacion: "Duplicada" },
        ],
      }),
    );

    await page.goto(`${COMPLEJO}/panel/eventos/${EVENTO.id}/entradas`);
    const hoja = page.getByRole("region", { name: "Entradas para imprimir" });
    await expect(hoja.locator("article svg")).toHaveCount(2);
    await expect(hoja).toContainText("0A1B-2C3D-4E5F-6G7H");
    await expect(page.getByRole("button", { name: "Imprimir o guardar PDF (2)" })).toBeEnabled();
    await sinErroresDeAccesibilidad(page);

    await page.unroute(`**/api/eventos/${EVENTO.id}`);
    await page.route(`**/api/eventos/${EVENTO.id}`, (ruta) => ruta.fulfill({ json: { evento: { ...APROBADO, estado: "confirmado" }, choques: [], pagos: [] } }));
    await page.goto(`${COMPLEJO}/panel/eventos/${EVENTO.id}`);
    await expect(page.getByRole("heading", { name: "Evento", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Entradas" })).toHaveCount(0);
  });
});
