import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

/** 009: dashboard en vivo, reportes con filtros y CSV, clientes y auditoría (T026). */

const puerto = process.env.PUERTO_E2E ?? "3100";
const COMPLEJO = `http://canchas.localhost:${puerto}`;
const UNO = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const CARLA = "5b0c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";
const cancha = { id: UNO, nombre: "Cancha Uno", deporte: "futbol", superficie: "grass_sintetico", techada: false, capacidad: 14, estado: "activa", plano: { x: 20, y: 30, giro: 0 }, fotos: [] };
const persona = { id: CARLA, nombre: "Carla Ruiz", correo: "carla@ejemplo.pe", dni: null, rol: "cajero", activa: true, cuentaActivada: true, ficha: null };

const ingresos = (reservas: number, tienda: number) => ({ reservas, tienda, eventos: 0, cochera: 0, devoluciones: 0, total: reservas + tienda });
const resumen = (tienda: number) => ({
  fecha: "2030-03-04",
  canchas: [{ id: UNO, nombre: "Cancha Uno", horasAbiertas: 15, horasReservadas: 2, porcentaje: 13, cerrada: false }],
  ingresos: { ...ingresos(10_000, tienda), porMedio: { efectivo: 10_000 + tienda, yape: 0, plin: 0, culqi: 0 } },
  pagosPorVerificar: 1,
  stockBajo: [{ id: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", nombre: "Agua 625 ml", stock: 2, minimo: 5 }],
  proximosEventos: [],
  turnosAbiertos: [{ id: "7d1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", usuarioNombre: "Carla Ruiz", abiertoEn: "2030-03-04T13:00:00.000Z" }],
});

async function sinErroresDeAccesibilidad(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((falla) => `${falla.id}: ${falla.nodes[0]?.target}`)).toEqual([]);
}

async function comoAdmin(page: Page) {
  const conexiones: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/api\/en-vivo/, (conexion) => {
    conexiones.push(conexion);
    conexion.onClose(() => conexiones.splice(conexiones.indexOf(conexion), 1));
  });
  await page.route("**/api/acceso/sesion", (ruta) => ruta.fulfill({ json: { id: "11111111-1111-4111-8111-111111111111", nombre: "Dueña", correo: "d@ejemplo.pe", rol: "admin_empresa", correoConfirmado: true } }));
  await page.route("**/api/empresa-actual", (ruta) => ruta.fulfill({ json: { id: "22222222-2222-4222-8222-222222222222", nombre: "Canchas Lima", subdominio: "canchas", colorMarca: null, logoUrl: null } }));
  await page.route("**/api/canchas", (ruta) => ruta.fulfill({ json: { maximo: 3, canchas: [cancha] } }));
  await page.route("**/api/personal", (ruta) => ruta.fulfill({ json: [persona] }));
  return conexiones;
}

test.describe("Dashboard y reportes", () => {
  test("el dashboard muestra el día y sube solo cuando caja vende, sin errores de accesibilidad", async ({ page }) => {
    const conexiones = await comoAdmin(page);
    let tienda = 1_000;
    await page.route("**/api/reportes/hoy", (ruta) => ruta.fulfill({ json: resumen(tienda) }));

    await page.goto(`${COMPLEJO}/panel`);
    const indicadores = page.getByRole("region", { name: "Indicadores de hoy" });
    await expect(indicadores).toContainText("S/ 110.00");
    await expect(page.getByRole("progressbar", { name: "Ocupación de Cancha Uno" })).toHaveAttribute("aria-valuenow", "13");
    await expect(page.getByText("2 h de 15 h")).toBeVisible();
    await expect(indicadores.getByRole("link", { name: /Pagos por verificar/ })).toHaveAttribute("href", "/panel/pagos");
    await expect(page.getByText("Agua 625 ml")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    tienda = 2_500;
    await expect.poll(() => conexiones.length).toBeGreaterThan(0);
    for (const conexion of conexiones) conexion.send(JSON.stringify({ tipo: "caja" }));
    await expect(indicadores).toContainText("S/ 125.00");
  });

  test("reportes: agrupa por semana, filtra por Yape, descarga el CSV y deja imprimir", async ({ page }) => {
    await comoAdmin(page);
    const pedidos: URLSearchParams[] = [];
    await page.route("**/api/reportes/ingresos?**", (ruta) => {
      const parametros = new URL(ruta.request().url()).searchParams;
      pedidos.push(parametros);
      const yape = parametros.get("medio") === "yape";
      const primera = ingresos(yape ? 6_000 : 12_000, yape ? 0 : 1_000);
      const periodos = [
        { inicio: "2030-02-25", ...primera },
        { inicio: "2030-03-04", ...ingresos(0, 0) },
      ];
      return ruta.fulfill({ json: { periodos, total: primera, porMedio: { efectivo: yape ? 0 : 7_000, yape: 6_000, plin: 0, culqi: 0 } } });
    });
    await page.route("**/api/reportes/ocupacion?**", (ruta) =>
      ruta.fulfill({ json: { porcentaje: 20, celdas: [{ diaSemana: 1, hora: 19, horasAbiertas: 2, horasReservadas: 1, porcentaje: 50 }, { diaSemana: 2, hora: 19, horasAbiertas: 2, horasReservadas: 0, porcentaje: 0 }] } }),
    );
    await page.route("**/api/reportes/rankings?**", (ruta) =>
      ruta.fulfill({ json: { canchas: [{ id: UNO, nombre: "Cancha Uno", horas: 12.5, monto: 60_000 }], productos: [{ id: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", nombre: "Agua 625 ml", unidades: 30, monto: 7_500 }] } }),
    );

    await page.goto(`${COMPLEJO}/panel/reportes`);
    await expect(page.getByText("Total del rango: S/ 130.00")).toBeVisible();
    await expect(page.getByRole("img", { name: "Ingresos por día" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Porcentaje de ocupación por día de la semana y hora" })).toContainText("50");
    await expect(page.getByText("1. Cancha Uno")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByText("Semana", { exact: true }).click();
    await expect.poll(() => pedidos.at(-1)?.get("agrupar")).toBe("semana");
    await page.getByRole("combobox", { name: "Medio de pago" }).click();
    await page.getByRole("option", { name: "Yape" }).click();
    await expect(page.getByText("Total del rango: S/ 60.00")).toBeVisible();
    await expect(page.getByText("Medio: Yape")).toBeVisible();

    const [descarga] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "CSV" }).first().click()]);
    expect(descarga.suggestedFilename()).toMatch(/^ingresos-.*\.csv$/);
    const contenido = await (await descarga.createReadStream()).toArray();
    const texto = Buffer.concat(contenido).toString("utf8");
    expect(texto.startsWith("\uFEFFSemana,Reservas (S/)")).toBe(true);
    expect(texto).toContain("Total,60.00,0.00,0.00,0.00,0.00,60.00");

    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Imprimir o guardar PDF" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Canchas Lima" })).toBeVisible();
  });

  test("clientes frecuentes: ordena por inasistencias y busca por DNI", async ({ page }) => {
    await comoAdmin(page);
    const pedidos: URLSearchParams[] = [];
    await page.route("**/api/reportes/clientes?**", (ruta) => {
      const parametros = new URL(ruta.request().url()).searchParams;
      pedidos.push(parametros);
      const filas = [
        { clave: "8e1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f", nombre: "Luis Rojas", dni: "45678912", correo: null, celular: "987654321", reservas: 3, gasto: 15_000, ultimaVisita: "2030-03-01T19:00:00.000Z", inasistencias: 1 },
      ];
      return ruta.fulfill({ json: { filas: parametros.get("buscar") === "nadie" ? [] : filas, total: parametros.get("buscar") === "nadie" ? 0 : 1, pagina: 1 } });
    });

    await page.goto(`${COMPLEJO}/panel/clientes`);
    await expect(page.getByRole("region", { name: "Clientes frecuentes" })).toContainText("Luis Rojas");
    await expect(page.getByText("DNI 45678912")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("combobox", { name: "Ordenar por" }).click();
    await page.getByRole("option", { name: "Inasistencias" }).click();
    await expect.poll(() => pedidos.at(-1)?.get("orden")).toBe("inasistencias");
    await page.getByLabel("Buscar por nombre, DNI o correo").fill("nadie");
    await expect(page.getByText("Nadie coincide con la búsqueda")).toBeVisible();
  });

  test("auditoría: filtra por persona y muestra el detalle de cada acción", async ({ page }) => {
    await comoAdmin(page);
    const pedidos: URLSearchParams[] = [];
    await page.route("**/api/auditoria**", (ruta) => {
      const parametros = new URL(ruta.request().url()).searchParams;
      pedidos.push(parametros);
      const filas = [
        { id: 2, creadoEn: "2030-03-04T15:30:00.000Z", usuarioId: CARLA, usuarioNombre: "Carla Ruiz", accion: "pago.rechazar", texto: "Rechazó un pago", antes: null, despues: { motivo: "El monto no coincide" } },
        { id: 1, creadoEn: "2030-03-04T14:00:00.000Z", usuarioId: CARLA, usuarioNombre: "Carla Ruiz", accion: "tarifas.editar", texto: "Cambió las tarifas", antes: { precio: 6000 }, despues: { precio: 7000 } },
      ];
      return ruta.fulfill({ json: { filas: parametros.get("categoria") === "pagos" ? [filas[0]] : filas, hayMas: false, personas: [{ id: CARLA, nombre: "Carla Ruiz" }] } });
    });

    await page.goto(`${COMPLEJO}/panel/auditoria`);
    const lista = page.getByRole("list", { name: "Registros de auditoría" });
    await expect(lista).toContainText("Carla Ruiz · Rechazó un pago");
    await lista.getByText("Ver detalle").last().click();
    await expect(lista.getByText("precio: 6000 → 7000")).toBeVisible();
    await sinErroresDeAccesibilidad(page);

    await page.getByRole("combobox", { name: "Persona" }).click();
    await page.getByRole("option", { name: "Carla Ruiz" }).click();
    await page.getByRole("combobox", { name: "Tipo de acción" }).click();
    await page.getByRole("option", { name: "Pagos y devoluciones" }).click();
    await expect.poll(() => [pedidos.at(-1)?.get("usuarioId"), pedidos.at(-1)?.get("categoria")]).toEqual([CARLA, "pagos"]);
    await expect(lista.getByRole("listitem")).toHaveCount(1);
  });
});
