import { ErrorDeNegocio } from "../errores";

/** En o bajo su mínimo: se avisa en la tienda y en el inventario (RF-POS-08). */
export function esStockBajo(stock: number, minimo: number): boolean {
  return stock <= minimo;
}

/** Valor del inventario de un producto: lo que costó lo que queda. */
export function valorDeStock(stock: number, costo: number): number {
  return stock * costo;
}

/** Un ajuste o una entrada nunca deja el stock en negativo (RF-POS-07). */
export function stockTrasMovimiento(stock: number, cantidad: number): number {
  const nuevo = stock + cantidad;
  if (nuevo < 0) throw new ErrorDeNegocio("sin_stock", `Solo hay ${stock} unidades: el ajuste no puede quitar ${-cantidad}.`);
  return nuevo;
}

export type LineaCobrada = { cantidad: number; precio: number };

/** Total de un carrito con los precios vigentes al cobrar. */
export function totalDeLineas(lineas: readonly LineaCobrada[]): number {
  return lineas.reduce((total, { cantidad, precio }) => total + cantidad * precio, 0);
}

/** Mensaje claro cuando el carrito pide más de lo que hay (RF-POS-05). */
export function mensajeSinStock(nombre: string, disponible: number): string {
  return disponible === 0 ? `${nombre} se agotó.` : `De ${nombre} solo quedan ${disponible}.`;
}

/** Una venta solo se anula mientras su turno sigue abierto: después, se corrige con un ajuste (FR-020). */
export const TURNO_CERRADO =
  "El turno de esta venta ya se cerró. Corrígelo con un ajuste de inventario y un ingreso o egreso en el turno actual.";
