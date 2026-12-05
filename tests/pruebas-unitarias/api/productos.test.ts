import { esquemaInventario, esquemaProducto, type NuevoProducto } from "@pichangaflow/shared";
import { describe, expect, it } from "vitest";
import { historialInventario, moverInventario, verInventario } from "../../../apps/api/src/application/casos-de-uso/tienda/inventario";
import {
  cambiarEstadoProducto,
  cambiarFotoProducto,
  crearProducto,
  editarProducto,
  listarProductos,
  productoPorCodigo,
} from "../../../apps/api/src/application/casos-de-uso/tienda/productos";
import { crearApp } from "../../../apps/api/src/interface/http/app";
import { PDF, PNG, preparar } from "./escenario-reservas";

const AGUA: NuevoProducto = { nombre: "Agua 625 ml", categoria: "bebidas", codigo: "7751234000011", precio: 200, costo: 120, stockMinimo: 6, stockInicial: 24 };
const PAPAS: NuevoProducto = { nombre: "Papas fritas", categoria: "snacks", codigo: "PAPAS-01", precio: 350, costo: 200, stockMinimo: 5, stockInicial: 0 };

async function enTienda() {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const caja = base.como(base.cajero, "cajero");
  return { ...base, adminCtx: admin, caja };
}

describe("productos (FR-014, FR-015)", () => {
  it("crea con stock inicial, que queda en el historial, y avisa en vivo", async () => {
    const { deps, adminCtx, sala, tiendaDe, empresa } = await enTienda();
    sala.avisos.length = 0;

    const agua = await crearProducto(AGUA, adminCtx, deps);

    expect(esquemaProducto.parse(agua)).toMatchObject({ nombre: "Agua 625 ml", stock: 24, activo: true, fotoUrl: null, stockBajo: false });
    expect(await historialInventario(agua.id, adminCtx, deps)).toMatchObject([{ tipo: "inicial", cantidad: 24, stockDespues: 24, usuarioNombre: "Admin Ejemplo" }]);
    expect(sala.avisos.map(({ aviso }) => aviso)).toEqual([{ tipo: "stock" }]);
    expect(tiendaDe(empresa).datos.auditoria.map(({ accion }) => accion)).toEqual(["producto.crear"]);
  });

  it("no repite el código, ni al crear ni al editar", async () => {
    const { deps, adminCtx } = await enTienda();
    await crearProducto(AGUA, adminCtx, deps);
    const papas = await crearProducto(PAPAS, adminCtx, deps);

    await expect(crearProducto({ ...PAPAS, nombre: "Otra" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "codigo_duplicado" });
    await expect(editarProducto(papas.id, { ...PAPAS, codigo: AGUA.codigo }, adminCtx, deps)).rejects.toMatchObject({ codigo: "codigo_duplicado" });
  });

  it("editar cambia los datos pero no el stock", async () => {
    const { deps, adminCtx } = await enTienda();
    const agua = await crearProducto(AGUA, adminCtx, deps);

    const editada = await editarProducto(agua.id, { ...AGUA, precio: 250, stockMinimo: 30 }, adminCtx, deps);

    expect(editada).toMatchObject({ precio: 250, stock: 24, stockBajo: true });
    await expect(editarProducto(crypto.randomUUID(), AGUA, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("desactivado: el admin lo sigue viendo, el cajero ya no lo vende", async () => {
    const { deps, adminCtx, caja } = await enTienda();
    const agua = await crearProducto(AGUA, adminCtx, deps);
    await crearProducto(PAPAS, adminCtx, deps);

    await cambiarEstadoProducto(agua.id, false, adminCtx, deps);

    expect((await listarProductos({}, adminCtx, deps)).map(({ nombre, activo }) => ({ nombre, activo }))).toEqual([
      { nombre: "Agua 625 ml", activo: false },
      { nombre: "Papas fritas", activo: true },
    ]);
    expect((await listarProductos({}, caja, deps)).map(({ nombre }) => nombre)).toEqual(["Papas fritas"]);
    await expect(productoPorCodigo(AGUA.codigo, caja, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
    expect((await productoPorCodigo(PAPAS.codigo, caja, deps)).nombre).toBe("Papas fritas");
  });

  it("filtra por categoría y busca por nombre o código", async () => {
    const { deps, adminCtx } = await enTienda();
    await crearProducto(AGUA, adminCtx, deps);
    await crearProducto(PAPAS, adminCtx, deps);

    expect((await listarProductos({ categoria: "snacks" }, adminCtx, deps)).map(({ nombre }) => nombre)).toEqual(["Papas fritas"]);
    expect((await listarProductos({ buscar: "agua" }, adminCtx, deps)).map(({ nombre }) => nombre)).toEqual(["Agua 625 ml"]);
    expect((await listarProductos({ buscar: "papas-0" }, adminCtx, deps)).map(({ nombre }) => nombre)).toEqual(["Papas fritas"]);
  });

  it("la foto se valida, reemplaza a la anterior y se sirve desde el complejo", async () => {
    const { deps, adminCtx, archivos } = await enTienda();
    const agua = await crearProducto(AGUA, adminCtx, deps);

    const primera = await cambiarFotoProducto(agua.id, PNG, adminCtx, deps);
    const segunda = await cambiarFotoProducto(agua.id, PNG, adminCtx, deps);

    expect(segunda.url).toMatch(/^\/api\/archivos\/.+\/productos\/.+\.png$/);
    expect(await archivos.leer(primera.url.replace("/api/archivos/", ""))).toBeNull();
    expect((await listarProductos({}, adminCtx, deps))[0]?.fotoUrl).toBe(segunda.url);
    await expect(cambiarFotoProducto(agua.id, PDF, adminCtx, deps)).rejects.toMatchObject({ codigo: "tipo_no_permitido" });
    await expect(cambiarFotoProducto(crypto.randomUUID(), PNG, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });
});

describe("inventario (FR-015, FR-016, FR-019)", () => {
  it("Agua 625 ml: 24, entrada de 12 y ajuste de −1 → 35 con su historial (prueba independiente de la US3)", async () => {
    const { deps, adminCtx, tiendaDe, empresa } = await enTienda();
    const agua = await crearProducto(AGUA, adminCtx, deps);

    await moverInventario(agua.id, { tipo: "entrada", cantidad: 12, motivo: "Compra al distribuidor" }, adminCtx, deps);
    const ajustada = await moverInventario(agua.id, { tipo: "ajuste", cantidad: -1, motivo: "Botella rota" }, adminCtx, deps);

    expect(ajustada.stock).toBe(35);
    expect((await historialInventario(agua.id, adminCtx, deps)).map(({ tipo, cantidad, stockDespues, motivo }) => ({ tipo, cantidad, stockDespues, motivo }))).toEqual([
      { tipo: "ajuste", cantidad: -1, stockDespues: 35, motivo: "Botella rota" },
      { tipo: "entrada", cantidad: 12, stockDespues: 36, motivo: "Compra al distribuidor" },
      { tipo: "inicial", cantidad: 24, stockDespues: 24, motivo: null },
    ]);
    expect(tiendaDe(empresa).datos.auditoria.map(({ accion }) => accion)).toEqual(["producto.crear", "inventario.entrada", "inventario.ajuste"]);
  });

  it("un ajuste nunca deja el stock en negativo", async () => {
    const { deps, adminCtx } = await enTienda();
    const agua = await crearProducto({ ...AGUA, stockInicial: 3 }, adminCtx, deps);

    await expect(moverInventario(agua.id, { tipo: "ajuste", cantidad: -4, motivo: "Conteo" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "sin_stock" });
    expect((await moverInventario(agua.id, { tipo: "ajuste", cantidad: -3, motivo: "Conteo" }, adminCtx, deps)).stock).toBe(0);
    await expect(moverInventario(crypto.randomUUID(), { tipo: "entrada", cantidad: 1, motivo: "Compra" }, adminCtx, deps)).rejects.toMatchObject({ codigo: "recurso_no_encontrado" });
  });

  it("valor por producto y total, agotados, stock bajo y filtro por categoría", async () => {
    const { deps, adminCtx } = await enTienda();
    await crearProducto(AGUA, adminCtx, deps);
    await crearProducto(PAPAS, adminCtx, deps);
    await crearProducto({ ...PAPAS, nombre: "Chifles", codigo: "CHIFLES", stockInicial: 4 }, adminCtx, deps);

    const inventario = esquemaInventario.parse(await verInventario(undefined, adminCtx, deps));

    expect(inventario.productos.map(({ nombre, valor, stockBajo }) => ({ nombre, valor, stockBajo }))).toEqual([
      { nombre: "Agua 625 ml", valor: 2_880, stockBajo: false },
      { nombre: "Chifles", valor: 800, stockBajo: true },
      { nombre: "Papas fritas", valor: 0, stockBajo: true },
    ]);
    expect(inventario).toMatchObject({ agotados: 1, stockBajo: 1, valorTotal: 3_680 });
    expect((await verInventario("bebidas", adminCtx, deps)).valorTotal).toBe(2_880);
  });
});

describe("rutas de productos (cada rol)", () => {
  async function crearEntorno() {
    const base = await enTienda();
    const duena = await base.deps.usuarios.crear({ correo: "duena@ejemplo.pe", nombre: "Dueña", hashClave: "hash:clave", correoConfirmado: true });
    await base.deps.membresias.guardar({ usuarioId: duena.id, empresaId: base.empresa.id, rol: "admin_empresa" });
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
    const pedir = (ruta: string, cookie: string, method = "GET", cuerpo?: object | Uint8Array) =>
      app.request(ruta, {
        method,
        headers: { host: "canchas.localhost", cookie, "content-type": cuerpo instanceof Uint8Array ? "image/png" : "application/json" },
        body: cuerpo instanceof Uint8Array ? new Blob([cuerpo as Uint8Array<ArrayBuffer>]) : cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
    return { ...base, duena, ingresar, pedir };
  }

  it("el admin crea, edita, ajusta, sube la foto y ve el inventario", async () => {
    const { duena, ingresar, pedir } = await crearEntorno();
    const cookie = await ingresar(duena.correo);

    const creada = await pedir("/api/productos", cookie, "POST", AGUA);
    expect(creada.status).toBe(201);
    const { id } = (await creada.json()) as { id: string };
    expect((await pedir("/api/productos", cookie, "POST", AGUA)).status).toBe(409);
    expect((await pedir("/api/productos", cookie, "POST", { ...AGUA, codigo: "a" })).status).toBe(422);

    expect((await pedir(`/api/productos/${id}`, cookie, "PUT", { ...AGUA, precio: 250 })).status).toBe(200);
    expect((await pedir(`/api/productos/${id}/movimientos`, cookie, "POST", { tipo: "ajuste", cantidad: -30, motivo: "Conteo" })).status).toBe(409);
    expect(await (await pedir(`/api/productos/${id}/movimientos`, cookie, "POST", { tipo: "entrada", cantidad: 12, motivo: "Compra" })).json()).toMatchObject({ stock: 36 });
    expect(await (await pedir(`/api/productos/${id}/movimientos`, cookie)).json()).toHaveLength(2);
    expect((await pedir(`/api/productos/${id}/foto`, cookie, "PUT", PNG)).status).toBe(200);
    expect((await pedir(`/api/productos/${id}/foto`, cookie, "PUT", PDF)).status).toBe(415);
    expect((await pedir(`/api/productos/${id}/estado`, cookie, "PUT", { activo: false })).status).toBe(204);
    expect(await (await pedir("/api/inventario?categoria=bebidas", cookie)).json()).toMatchObject({ valorTotal: 4_320 });
    expect((await pedir(`/api/productos/${crypto.randomUUID()}/movimientos`, cookie)).status).toBe(404);
  });

  it("el cajero consulta lo que vende pero no crea, edita ni ajusta (403)", async () => {
    const { duena, cajero, ingresar, pedir } = await crearEntorno();
    const delAdmin = await ingresar(duena.correo);
    const { id } = (await (await pedir("/api/productos", delAdmin, "POST", AGUA)).json()) as { id: string };
    const cookie = await ingresar(cajero.correo);

    expect(await (await pedir("/api/productos?categoria=bebidas", cookie)).json()).toHaveLength(1);
    expect((await pedir(`/api/productos/codigo/${AGUA.codigo}`, cookie)).status).toBe(200);
    expect((await pedir("/api/productos/codigo/NO-EXISTE", cookie)).status).toBe(404);

    expect((await pedir("/api/productos", cookie, "POST", { ...AGUA, codigo: "OTRO" })).status).toBe(403);
    expect((await pedir(`/api/productos/${id}`, cookie, "PUT", AGUA)).status).toBe(403);
    expect((await pedir(`/api/productos/${id}/estado`, cookie, "PUT", { activo: false })).status).toBe(403);
    expect((await pedir(`/api/productos/${id}/foto`, cookie, "PUT", PNG)).status).toBe(403);
    expect((await pedir(`/api/productos/${id}/movimientos`, cookie, "POST", { tipo: "entrada", cantidad: 1, motivo: "Compra" })).status).toBe(403);
    expect((await pedir(`/api/productos/${id}/movimientos`, cookie)).status).toBe(403);
    expect((await pedir("/api/inventario", cookie)).status).toBe(403);
  });

  it("el cliente y el visitante no entran", async () => {
    const { ana, ingresar, pedir } = await crearEntorno();
    expect((await pedir("/api/productos", await ingresar(ana.correo))).status).toBe(403);
    expect((await pedir("/api/productos", "")).status).toBe(401);
  });
});
