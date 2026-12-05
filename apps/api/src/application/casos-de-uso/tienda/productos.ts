import { LIMITES_IMAGEN, type CategoriaProducto, type DatosProducto, type NuevoProducto, type Producto } from "@pichangaflow/shared";
import { claveDeArchivo, urlDeArchivo, validarImagen } from "../../../domain/complejo/imagenes";
import { ErrorDeNegocio } from "../../../domain/errores";
import { esStockBajo } from "../../../domain/tienda/tienda";
import type { Dependencias } from "../../dependencias";
import type { ProductoGuardado } from "../../puertos/tienda";
import type { Contexto } from "../complejo/cambios";

/** Quién pregunta: el admin ve también los productos desactivados. */
export type ContextoTienda = Contexto & { rol: string };

type Deps = Pick<Dependencias, "tiendaDe" | "sala">;

export const NO_ENCONTRADO = "No encontramos ese producto.";

export function aProducto({ fotoClave, ...producto }: ProductoGuardado): Producto {
  return { ...producto, fotoUrl: urlDeArchivo(fotoClave), stockBajo: esStockBajo(producto.stock, producto.stockMinimo) };
}

/** El stock o el catálogo cambió: la tienda y el inventario abiertos se ponen al día (RF-NOT-01). */
export const avisarStock = (contexto: Contexto, deps: Pick<Dependencias, "sala">) => deps.sala.avisar(contexto.empresa.id, { tipo: "stock" });

/** Productos por categoría o búsqueda. El cajero solo ve los activos, que son los que vende (FR-015). */
export async function listarProductos(filtro: { categoria?: CategoriaProducto; buscar?: string }, contexto: ContextoTienda, deps: Deps): Promise<Producto[]> {
  const productos = await deps.tiendaDe(contexto.empresa).listar({ ...filtro, soloActivos: contexto.rol !== "admin_empresa" });
  return productos.map(aProducto);
}

/** Lo que se lee con el lector de códigos al vender: solo productos activos. */
export async function productoPorCodigo(codigo: string, contexto: Contexto, deps: Deps): Promise<Producto> {
  const producto = await deps.tiendaDe(contexto.empresa).porCodigo(codigo);
  if (!producto?.activo) throw new ErrorDeNegocio("recurso_no_encontrado", "No hay un producto a la venta con ese código.");
  return aProducto(producto);
}

/** Crea el producto con su stock inicial, que queda en el historial (FR-014). */
export async function crearProducto(datos: NuevoProducto, contexto: Contexto, deps: Deps): Promise<Producto> {
  const creado = await deps.tiendaDe(contexto.empresa).crear(datos, contexto.usuario.id);
  await avisarStock(contexto, deps);
  return aProducto(creado);
}

/** Cambia los datos, no el stock: el stock solo se mueve con entradas, ajustes y ventas. */
export async function editarProducto(id: string, datos: DatosProducto, contexto: Contexto, deps: Deps): Promise<Producto> {
  const editado = await deps.tiendaDe(contexto.empresa).editar(id, datos, contexto.usuario.id);
  if (!editado) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  await avisarStock(contexto, deps);
  return aProducto(editado);
}

/** Un producto desactivado deja de venderse, pero su historial se conserva (FR-015). */
export async function cambiarEstadoProducto(id: string, activo: boolean, contexto: Contexto, deps: Deps): Promise<void> {
  if (!(await deps.tiendaDe(contexto.empresa).cambiarActivo(id, activo, contexto.usuario.id))) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  await avisarStock(contexto, deps);
}

/** Reemplaza la foto del producto; la anterior se borra del almacén. */
export async function cambiarFotoProducto(id: string, bytes: Uint8Array, contexto: Contexto, deps: Deps & Pick<Dependencias, "archivos">): Promise<{ url: string }> {
  const { tipo, extension } = validarImagen(bytes, LIMITES_IMAGEN.pesoFoto);
  const clave = claveDeArchivo(contexto.empresa.id, "productos", crypto.randomUUID(), extension);

  await deps.archivos.guardar(clave, bytes, tipo);
  const anterior = await deps.tiendaDe(contexto.empresa).cambiarFoto(id, clave, contexto.usuario.id);

  if (anterior === undefined) {
    await deps.archivos.borrar(clave);
    throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADO);
  }
  if (anterior) await deps.archivos.borrar(anterior);

  await avisarStock(contexto, deps);
  return { url: urlDeArchivo(clave) as string };
}
