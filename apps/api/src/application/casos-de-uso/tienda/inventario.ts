import type { CategoriaProducto, Inventario, MovimientoInventario, NuevoMovimientoInventario, Producto } from "@pichangaflow/shared";
import { cruzaElMinimo } from "../../../domain/avisos/avisos";
import { ErrorDeNegocio } from "../../../domain/errores";
import { valorDeStock } from "../../../domain/tienda/tienda";
import type { Dependencias } from "../../dependencias";
import type { Contexto } from "../complejo/cambios";
import { notificar } from "../avisos/avisos";
import { aProducto, avisarStock, NO_ENCONTRADO } from "./productos";

type Deps = Pick<Dependencias, "tiendaDe" | "sala">;
type DepsMover = Deps & Pick<Dependencias, "avisosDe">;

const ALGUIEN = "Usuario eliminado";

/** Stock y valor de cada producto, con cuántos están agotados o bajo su mínimo (FR-016). */
export async function verInventario(categoria: CategoriaProducto | undefined, contexto: Contexto, deps: Deps): Promise<Inventario> {
  const productos = (await deps.tiendaDe(contexto.empresa).listar({ categoria })).map((guardado) => ({
    ...aProducto(guardado),
    valor: valorDeStock(guardado.stock, guardado.costo),
  }));

  return {
    productos,
    agotados: productos.filter(({ stock }) => stock === 0).length,
    stockBajo: productos.filter(({ stock, stockBajo }) => stock > 0 && stockBajo).length,
    valorTotal: productos.reduce((total, { valor }) => total + valor, 0),
  };
}

/** Entrada de mercadería o ajuste con motivo; nunca deja el stock en negativo (FR-019). */
export async function moverInventario(id: string, movimiento: NuevoMovimientoInventario, contexto: Contexto, deps: DepsMover): Promise<Producto> {
  const producto = await deps.tiendaDe(contexto.empresa).moverStock(id, movimiento, contexto.usuario.id);
  if (!producto) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  await avisarStock(contexto, deps);
  // Entrada y ajuste suman la cantidad con su signo: el stock de antes sale del de ahora.
  if (cruzaElMinimo(producto.stock - movimiento.cantidad, producto.stock, producto.stockMinimo)) {
    await notificar(contexto.empresa, { rol: "admin" }, "stock.bajo", { producto: producto.nombre, stock: producto.stock }, deps);
  }
  return aProducto(producto);
}

/** Cada cambio de stock con su motivo y el stock que dejó, del más reciente al más antiguo. */
export async function historialInventario(id: string, contexto: Contexto, deps: Deps & Pick<Dependencias, "usuarios">): Promise<MovimientoInventario[]> {
  const repositorio = deps.tiendaDe(contexto.empresa);
  if (!(await repositorio.buscar(id))) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);

  const movimientos = await repositorio.movimientos(id);
  // Los nombres están en la base de control: se pide cada persona una sola vez.
  const nombres = new Map<string, string>();
  for (const usuarioId of new Set(movimientos.map((movimiento) => movimiento.usuarioId))) {
    nombres.set(usuarioId, (await deps.usuarios.buscarPorId(usuarioId))?.nombre ?? ALGUIEN);
  }

  return movimientos.map(({ usuarioId, creadoEn, ...movimiento }) => ({ ...movimiento, usuarioNombre: nombres.get(usuarioId) ?? ALGUIEN, creadoEn: creadoEn.toISOString() }));
}
