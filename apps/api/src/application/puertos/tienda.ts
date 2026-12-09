import type { CategoriaProducto, DatosProducto, MedioCaja, TipoMovimientoInventario } from "@pichangaflow/shared";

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

export type LineaVendida = { productoId: string; nombre: string; cantidad: number; precio: number };

export type VentaGuardada = {
  id: string;
  turnoId: string;
  total: number;
  medio: MedioCaja;
  recibido: number | null;
  numeroOperacion: string | null;
  estado: "cobrada" | "anulada";
  motivoAnulacion: string | null;
  creadaPor: string;
  creadaEn: Date;
  lineas: LineaVendida[];
};

export type NuevaVentaGuardada = {
  /** Lo genera el navegador: el mismo id nunca vende dos veces. */
  id: string;
  lineas: { productoId: string; cantidad: number }[];
  medio: MedioCaja;
  recibido: number | null;
  numeroOperacion: string | null;
  usuarioId: string;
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
  /**
   * Cobra el carrito en el turno abierto de quien vende, en una sola transacción: la venta con los
   * precios vigentes, el stock que baja, el movimiento de caja y el de inventario (FR-018).
   * Bloquea el turno y los productos: dos cajas nunca venden la misma última unidad.
   * Falla con `sin_turno_caja`, `sin_stock` (con lo que queda) o `datos_invalidos` (producto
   * desactivado o lo recibido no alcanza). Si la venta ya existe, la devuelve con `nueva: false`.
   */
  /** `bajoMinimo`: los productos que esta venta dejó en su stock mínimo o menos (antes estaban sobre él). */
  vender(nueva: NuevaVentaGuardada): Promise<{ venta: VentaGuardada; nueva: boolean; bajoMinimo: { nombre: string; stock: number }[] }>;
  /**
   * Anula una venta cobrada de un turno abierto, en una sola transacción: el stock vuelve con su
   * movimiento de inventario, entra un movimiento de caja `anulacion` en negativo al turno de la venta
   * y queda en la auditoría con el motivo (FR-020). `null` si no existe; `accion_no_permitida` si ya
   * estaba anulada o su turno ya se cerró.
   */
  anular(id: string, datos: { motivo: string; usuarioId: string }): Promise<VentaGuardada | null>;
  venta(id: string): Promise<VentaGuardada | null>;
  /** De la más reciente a la más antigua. */
  ventasDelTurno(turnoId: string): Promise<VentaGuardada[]>;
}
