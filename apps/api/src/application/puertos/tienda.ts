import type { CategoriaProducto, DatosProducto, TipoMovimientoInventario } from "@pichangaflow/shared";

export type ProductoGuardado = DatosProducto & {
  id: string;
  fotoClave: string | null;
  stock: number;
  activo: boolean;
};

export type MovimientoInventarioGuardado = {
  tipo: TipoMovimientoInventario;
  /** Con signo: + entra, − sale. */
  cantidad: number;
  stockDespues: number;
  motivo: string | null;
  usuarioId: string;
  creadoEn: Date;
};

export type FiltroProductos = { categoria?: CategoriaProducto; buscar?: string; soloActivos?: boolean };

/**
 * Productos e inventario de la empresa. Cada cambio queda en la auditoría en la misma transacción
 * (principio V), a nombre de `usuarioId`.
 */
export interface RepositorioTienda {
  /** Ordenados por nombre. `buscar` mira el nombre y el código. */
  listar(filtro: FiltroProductos): Promise<ProductoGuardado[]>;
  buscar(id: string): Promise<ProductoGuardado | null>;
  porCodigo(codigo: string): Promise<ProductoGuardado | null>;
  /** Con su movimiento de stock inicial. Un código repetido falla con `codigo_duplicado`. */
  crear(datos: DatosProducto & { stockInicial: number }, usuarioId: string): Promise<ProductoGuardado>;
  /** Devuelve `null` si no existe. Un código repetido falla con `codigo_duplicado`. */
  editar(id: string, datos: DatosProducto, usuarioId: string): Promise<ProductoGuardado | null>;
  /** Devuelve `false` si no existe. */
  cambiarActivo(id: string, activo: boolean, usuarioId: string): Promise<boolean>;
  /** Guarda la foto nueva y devuelve la clave de la anterior (para borrarla), o `undefined` si no existe el producto. */
  cambiarFoto(id: string, clave: string, usuarioId: string): Promise<string | null | undefined>;
  /**
   * Suma (o resta) unidades y anota el movimiento con el stock que queda. Bloquea la fila: dos ajustes
   * a la vez nunca dejan el stock en negativo (falla con `sin_stock`). `null` si no existe.
   */
  moverStock(id: string, movimiento: { tipo: "entrada" | "ajuste"; cantidad: number; motivo: string }, usuarioId: string): Promise<ProductoGuardado | null>;
  /** Del más reciente al más antiguo. */
  movimientos(id: string): Promise<MovimientoInventarioGuardado[]>;
}
