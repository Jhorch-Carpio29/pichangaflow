import { esquemaComprobante, esquemaVenta, type NuevaVenta, type NuevoProducto } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { emitirComprobante } from "../../../apps/api/src/application/casos-de-uso/caja/comprobante";
import { abrirTurno, cerrarTurno, movimientosDelTurno, turnoActual } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { historialInventario } from "../../../apps/api/src/application/casos-de-uso/tienda/inventario";
import { cambiarEstadoProducto, crearProducto, editarProducto, listarProductos } from "../../../apps/api/src/application/casos-de-uso/tienda/productos";
import { anularVenta, vender, ventasDelTurno } from "../../../apps/api/src/application/casos-de-uso/tienda/ventas";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { AHORA, preparar } from "./escenario-reservas";

const AGUA: NuevoProducto = { nombre: "Agua 625 ml", categoria: "bebidas", codigo: "AGUA-625", precio: 200, costo: 120, stockMinimo: 6, stockInicial: 10 };
const GALLETA: NuevoProducto = { nombre: "Galleta de soda", categoria: "golosinas", codigo: "GALLETA-1", precio: 150, costo: 80, stockMinimo: 2, stockInicial: 3 };

/** Un cajero con su turno abierto (S/ 50) y dos productos creados por el admin. */
async function enTienda({ conTurno = true } = {}) {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const caja = base.como(base.cajero, "cajero");
  const agua = await crearProducto(AGUA, admin, base.deps);
  const galleta = await crearProducto(GALLETA, admin, base.deps);
  if (conTurno) await abrirTurno(5_000, caja, base.deps, AHORA);
  const carrito = (extra: Partial<NuevaVenta> = {}): NuevaVenta => ({
    id: crypto.randomUUID(),
    lineas: [
      { productoId: agua.id, cantidad: 2 },
      { productoId: galleta.id, cantidad: 1 },
    ],
    medio: "efectivo",
    recibido: 1_000,
    ...extra,
  });
  return { ...base, adminCtx: admin, caja, agua, galleta, carrito };
}

const stockDe = async (nombre: string, contexto: Parameters<typeof listarProductos>[1], deps: Parameters<typeof listarProductos>[2]) =>
  (await listarProductos({ buscar: nombre }, contexto, deps))[0]?.stock;

describe("venta en la tienda (FR-017, FR-018)", () => {
  it("dos aguas y una galleta en efectivo: vuelto, stock descontado y la venta en el turno (prueba independiente de la US4)", async () => {
    const { deps, caja, adminCtx, carrito, sala, agua } = await enTienda();
    sala.avisos.length = 0;

    const venta = await vender(carrito(), caja, deps);

    expect(esquemaVenta.parse(venta)).toMatchObject({ total: 550, medio: "efectivo", recibido: 1_000, vuelto: 450, estado: "cobrada" });
    expect(venta.lineas).toEqual([
      { productoId: agua.id, nombre: "Agua 625 ml", cantidad: 2, precio: 200 },
      expect.objectContaining({ nombre: "Galleta de soda", cantidad: 1, precio: 150 }),
    ]);
    expect(await stockDe("Agua", adminCtx, deps)).toBe(8);
    expect(await stockDe("Galleta", adminCtx, deps)).toBe(2);
    expect((await movimientosDelTurno(caja, deps)).map(({ tipo, medio, monto }) => ({ tipo, medio, monto }))).toEqual([{ tipo: "venta", medio: "efectivo", monto: 550 }]);
    expect((await turnoActual(caja, deps, AHORA))?.esperado.efectivo).toBe(5_550);
    expect((await historialInventario(agua.id, adminCtx, deps))[0]).toMatchObject({ tipo: "venta", cantidad: -2, stockDespues: 8, usuarioNombre: "caja" });
    expect(sala.avisos.map(({ aviso }) => aviso.tipo)).toEqual(["stock", "caja", "avisos"]);
    expect((await ventasDelTurno(undefined, caja, deps)).map(({ id }) => id)).toEqual([venta.id]);
  });

  it("Yape guarda el número de operación y no da vuelto", async () => {
    const { deps, caja, carrito } = await enTienda();

    const venta = await vender(carrito({ medio: "yape", recibido: null, operacion: "00987" }), caja, deps);

    expect(venta).toMatchObject({ medio: "yape", recibido: null, vuelto: null });
    expect(await movimientosDelTurno(caja, deps)).toMatchObject([{ tipo: "venta", medio: "yape", monto: 550, numeroOperacion: "00987" }]);
  });

  it("repetir el cobro con el mismo id no vende dos veces", async () => {
    const { deps, caja, carrito, adminCtx, plataforma } = await enTienda();
    const mismo = carrito();

    const primera = await vender(mismo, caja, deps);
    const segunda = await vender(mismo, caja, deps);

    expect(segunda.id).toBe(primera.id);
    expect(await stockDe("Agua", adminCtx, deps)).toBe(8);
    expect(await movimientosDelTurno(caja, deps)).toHaveLength(1);
    // El panel global cuenta la venta una sola vez (RF-AG-06).
    expect([...plataforma.actividad.values()]).toEqual([{ reservas: 0, ventas: 550 }]);
  });

  it("sin turno abierto no se vende", async () => {
    const { deps, caja, carrito, adminCtx } = await enTienda({ conTurno: false });
    await expect(vender(carrito(), caja, deps)).rejects.toMatchObject({ codigo: "sin_turno_caja" });
    expect(await stockDe("Agua", adminCtx, deps)).toBe(10);
  });

  it("no vende más de lo que hay y dice cuánto queda; nada cambia", async () => {
    const { deps, caja, carrito, galleta, agua, adminCtx } = await enTienda();

    await expect(vender(carrito({ lineas: [{ productoId: agua.id, cantidad: 1 }, { productoId: galleta.id, cantidad: 4 }] }), caja, deps)).rejects.toMatchObject({
      codigo: "sin_stock",
      message: "De Galleta de soda solo quedan 3.",
    });
    expect(await stockDe("Agua", adminCtx, deps)).toBe(10);
    expect(await movimientosDelTurno(caja, deps)).toEqual([]);

    await vender(carrito({ lineas: [{ productoId: galleta.id, cantidad: 3 }] }), caja, deps);
    await expect(vender(carrito({ lineas: [{ productoId: galleta.id, cantidad: 1 }] }), caja, deps)).rejects.toMatchObject({ message: "Galleta de soda se agotó." });
  });

  it("un producto desactivado no se vende", async () => {
    const { deps, caja, carrito, galleta, adminCtx } = await enTienda();
    await cambiarEstadoProducto(galleta.id, false, adminCtx, deps);
    await expect(vender(carrito(), caja, deps)).rejects.toMatchObject({ codigo: "datos_invalidos", message: "Galleta de soda ya no se vende. Quítalo del carrito." });
  });

  it("cobra con el precio vigente, no con el que tenía el carrito", async () => {
    const { deps, caja, carrito, agua, adminCtx } = await enTienda();
    await editarProducto(agua.id, { ...AGUA, precio: 250 }, adminCtx, deps);

    expect((await vender(carrito({ lineas: [{ productoId: agua.id, cantidad: 2 }] }), caja, deps)).total).toBe(500);
  });

  it("si lo recibido no alcanza, no se cobra", async () => {
    const { deps, caja, carrito, adminCtx } = await enTienda();
    await expect(vender(carrito({ recibido: 500 }), caja, deps)).rejects.toMatchObject({ codigo: "datos_invalidos", message: "Lo recibido no alcanza: el total es S/ 5.50." });
    expect(await stockDe("Agua", adminCtx, deps)).toBe(10);
  });

  it("el comprobante de la venta lleva el detalle de productos y es uno por venta", async () => {
    const { deps, caja, carrito } = await enTienda();
    const venta = await vender(carrito(), caja, deps);

    const comprobante = esquemaComprobante.parse(await emitirComprobante({ ventaId: venta.id, documento: null }, caja, deps));
    const otra = await emitirComprobante({ ventaId: venta.id, documento: { tipo: "dni", numero: "45678912", nombre: "Luis" } }, caja, deps);

    expect(comprobante).toMatchObject({ total: 550, medio: "efectivo", clienteNombre: null, emitidoPor: "caja" });
    expect(comprobante.detalle).toEqual([
      { descripcion: "Agua 625 ml", cantidad: 2, precio: 200 },
      { descripcion: "Galleta de soda", cantidad: 1, precio: 150 },
    ]);
    expect(otra.numero).toBe(comprobante.numero);
    await expect(emitirComprobante({ ventaId: crypto.randomUUID() }, caja, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("anular una venta (FR-020)", () => {
  const MOTIVO = { motivo: "El cajero marcó de más" };

  it("el admin anula con motivo: vuelve el stock y la venta sale de lo esperado (prueba independiente de la US6)", async () => {
    const { deps, caja, adminCtx, carrito, sala, agua, tiendaDe, empresa } = await enTienda();
    const venta = await vender(carrito(), caja, deps);
    sala.avisos.length = 0;

    const anulada = await anularVenta(venta.id, MOTIVO, adminCtx, deps);

    expect(esquemaVenta.parse(anulada)).toMatchObject({ estado: "anulada", motivoAnulacion: "El cajero marcó de más" });
    expect(await stockDe("Agua", adminCtx, deps)).toBe(10);
    expect(await stockDe("Galleta", adminCtx, deps)).toBe(3);
    expect((await turnoActual(caja, deps, AHORA))?.esperado.efectivo).toBe(5_000);
    expect((await movimientosDelTurno(caja, deps)).map(({ tipo, monto }) => [tipo, monto])).toEqual([["venta", 550], ["anulacion", -550]]);
    expect((await historialInventario(agua.id, adminCtx, deps))[0]).toMatchObject({ tipo: "anulacion", cantidad: 2, stockDespues: 10, motivo: "El cajero marcó de más" });
    expect(tiendaDe(empresa).datos.auditoria.at(-1)).toMatchObject({ accion: "venta.anular", despues: { ventaId: venta.id, motivo: "El cajero marcó de más" } });
    expect(sala.avisos.map(({ aviso }) => aviso.tipo)).toEqual(["stock", "caja"]);
    expect((await ventasDelTurno(undefined, caja, deps))[0]?.estado).toBe("anulada");
  });

  it("una venta por Yape devuelve lo esperado de Yape", async () => {
    const { deps, caja, adminCtx, carrito } = await enTienda();
    const venta = await vender(carrito({ medio: "yape", recibido: null }), caja, deps);

    await anularVenta(venta.id, MOTIVO, adminCtx, deps);

    expect((await turnoActual(caja, deps, AHORA))?.esperado).toEqual({ efectivo: 5_000, yape: 0, plin: 0 });
  });

  it("el cajero no anula, ni se anula dos veces, ni una que no existe", async () => {
    const { deps, caja, adminCtx, carrito } = await enTienda();
    const venta = await vender(carrito(), caja, deps);

    await expect(anularVenta(venta.id, MOTIVO, caja, deps)).rejects.toMatchObject({ codigo: "sin_permiso" });
    await anularVenta(venta.id, MOTIVO, adminCtx, deps);
    await expect(anularVenta(venta.id, MOTIVO, adminCtx, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida", message: "Esta venta ya está anulada." });
    await expect(anularVenta(crypto.randomUUID(), MOTIVO, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    expect((await movimientosDelTurno(caja, deps)).filter(({ tipo }) => tipo === "anulacion")).toHaveLength(1);
  });

  it("con el turno ya cerrado no se anula: se explica que registre un ajuste", async () => {
    const { deps, caja, adminCtx, carrito } = await enTienda();
    const venta = await vender(carrito(), caja, deps);
    await cerrarTurno({ contado: { efectivo: 5_550, yape: 0, plin: 0 } }, caja, deps, AHORA);

    await expect(anularVenta(venta.id, MOTIVO, adminCtx, deps)).rejects.toMatchObject({ codigo: "accion_no_permitida", message: expect.stringContaining("ajuste de inventario") });
    expect(await stockDe("Agua", adminCtx, deps)).toBe(8);
  });
});

describe("rutas de ventas (cada rol)", () => {
  async function crearEntorno() {
    const base = await enTienda();
    const garitero = await base.deps.usuarios.crear({ correo: "puerta@ejemplo.pe", nombre: "Puerta", hashClave: "hash:clave", correoConfirmado: true });
    await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
    const otra = await base.deps.usuarios.crear({ correo: "caja2@ejemplo.pe", nombre: "Caja Dos", hashClave: "hash:clave", correoConfirmado: true });
    await base.deps.membresias.guardar({ usuarioId: otra.id, empresaId: base.empresa.id, rol: "cajero" });
    const app = crearApp({ verificadorPara: () => ({ estaDisponible: async () => true }), abrirDependencias: () => base.deps, confiaHostReenviado: () => false });
    const ingresar = async (correo: string) =>
      (
        await app.request("/api/acceso/ingresar", {
          method: "POST",
          headers: { host: "canchas.localhost", "content-type": "application/json" },
          body: JSON.stringify({ correo, clave: "clave" }),
        })
      ).headers
        .get("set-cookie")
        ?.split(";")[0] ?? "";
    const pedir = (ruta: string, cookie: string, method = "GET", cuerpo?: object) =>
      app.request(ruta, { method, headers: { host: "canchas.localhost", cookie, "content-type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    return { ...base, garitero, otra, ingresar, pedir };
  }

  it("el cajero vende y ve las ventas de su turno, no las de otro", async () => {
    const { cajero, otra, ingresar, pedir, carrito, galleta } = await crearEntorno();
    const cookie = await ingresar(cajero.correo);

    const respuesta = await pedir("/api/ventas", cookie, "POST", carrito());
    expect(respuesta.status).toBe(201);
    expect((await pedir("/api/ventas", cookie, "POST", carrito({ lineas: [{ productoId: galleta.id, cantidad: 9 }] }))).status).toBe(409);
    expect((await pedir("/api/ventas", cookie, "POST", carrito({ recibido: 1 }))).status).toBe(422);
    expect((await pedir("/api/ventas", cookie, "POST", carrito({ lineas: [] }))).status).toBe(422);

    const ventas = (await (await pedir("/api/ventas", cookie)).json()) as { id: string; turnoId?: string }[];
    expect(ventas).toHaveLength(1);

    const deOtra = await ingresar(otra.correo);
    expect((await pedir("/api/ventas", deOtra, "POST", carrito())).status).toBe(409);
    expect(await (await pedir("/api/ventas", deOtra)).json()).toEqual([]);
  });

  it("el cajero no ve el turno de otro; el admin sí", async () => {
    const { cajero, otra, ingresar, pedir, deps, empresa, carrito } = await crearEntorno();
    await pedir("/api/ventas", await ingresar(cajero.correo), "POST", carrito());
    const turnoId = (await deps.cajaDe(empresa).turnoAbierto(cajero.id))?.turno.id as string;

    expect((await pedir(`/api/ventas?turno=${turnoId}`, await ingresar(otra.correo))).status).toBe(403);
    expect((await pedir(`/api/ventas?turno=${crypto.randomUUID()}`, await ingresar(otra.correo))).status).toBe(404);
  });

  it("solo el admin de la empresa anula, con motivo", async () => {
    const { cajero, garitero, ana, ingresar, pedir, carrito, deps, empresa } = await crearEntorno();
    const duena = await deps.usuarios.crear({ correo: "duena@ejemplo.pe", nombre: "Dueña", hashClave: "hash:clave", correoConfirmado: true });
    await deps.membresias.guardar({ usuarioId: duena.id, empresaId: empresa.id, rol: "admin_empresa" });
    const venta = (await (await pedir("/api/ventas", await ingresar(cajero.correo), "POST", carrito())).json()) as { id: string };
    const anular = (cookie: string, motivo = "Error de cobro") => pedir(`/api/ventas/${venta.id}/anular`, cookie, "POST", { motivo });

    expect((await anular("")).status).toBe(401);
    for (const correo of [cajero.correo, garitero.correo, ana.correo]) expect((await anular(await ingresar(correo))).status).toBe(403);
    const cookie = await ingresar(duena.correo);
    expect((await anular(cookie, "x")).status).toBe(422);
    expect((await anular(cookie)).status).toBe(200);
    expect((await anular(cookie)).status).toBe(409);
    expect((await pedir(`/api/ventas/${crypto.randomUUID()}/anular`, cookie, "POST", { motivo: "Error de cobro" })).status).toBe(404);
  });

  it("el garitero y el cliente no venden", async () => {
    const { garitero, ana, ingresar, pedir, carrito } = await crearEntorno();
    for (const cookie of [await ingresar(garitero.correo), await ingresar(ana.correo)]) {
      expect((await pedir("/api/ventas", cookie, "POST", carrito())).status).toBe(403);
    }
    expect((await pedir("/api/ventas", "")).status).toBe(401);
  });
});
