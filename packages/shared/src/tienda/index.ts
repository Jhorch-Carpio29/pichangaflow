import { z } from "zod";
import { esquemaCobro, esquemaMonto, esquemaMotivo } from "../caja";

export const CATEGORIAS_PRODUCTO = { bebidas: "Bebidas", snacks: "Snacks", golosinas: "Golosinas", cervezas: "Cervezas", otros: "Otros" } as const;
export type CategoriaProducto = keyof typeof CATEGORIAS_PRODUCTO;
export const esquemaCategoria = z.enum(Object.keys(CATEGORIAS_PRODUCTO) as [CategoriaProducto, ...CategoriaProducto[]], "Elige la categoría.");

const esquemaCantidad = z.number("Escribe la cantidad.").int("Solo unidades enteras.").max(100_000, "La cantidad es muy alta.");

export const esquemaDatosProducto = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre.").max(80, "El nombre es muy largo."),
  categoria: esquemaCategoria,
  codigo: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{3,32}$/, "El código lleva de 3 a 32 letras, números o guiones."),
  precio: esquemaMonto("Escribe el precio de venta."),
  costo: esquemaMonto("Escribe el costo."),
  stockMinimo: esquemaCantidad.min(0, "El stock mínimo no puede ser negativo."),
});

/** Al crear se indica además el stock con el que empieza. */
export const esquemaNuevoProducto = esquemaDatosProducto.extend({ stockInicial: esquemaCantidad.min(0, "El stock no puede ser negativo.") });

export const esquemaProducto = esquemaDatosProducto.extend({
  id: z.uuid(),
  stock: z.number().int(),
  activo: z.boolean(),
  fotoUrl: z.string().nullable(),
  /** En o bajo su mínimo (RF-POS-08). */
  stockBajo: z.boolean(),
});

export const esquemaProductos = z.array(esquemaProducto);

export const esquemaInventario = z.object({
  productos: z.array(esquemaProducto.extend({ valor: z.number().int() })),
  agotados: z.number().int(),
  stockBajo: z.number().int(),
  valorTotal: z.number().int(),
});

/** Entrada de mercadería (siempre suma) o ajuste (suma o resta) con motivo (RF-POS-07). */
export const esquemaNuevoMovimientoInventario = z
  .object({ tipo: z.enum(["entrada", "ajuste"], "Elige el tipo."), cantidad: esquemaCantidad.refine((cantidad) => cantidad !== 0, "La cantidad no puede ser cero."), motivo: esquemaMotivo })
  .refine((datos) => datos.tipo === "ajuste" || datos.cantidad > 0, { message: "Una entrada suma unidades.", path: ["cantidad"] });

export const TIPOS_MOVIMIENTO_INVENTARIO = { inicial: "Stock inicial", entrada: "Entrada", ajuste: "Ajuste", venta: "Venta", anulacion: "Venta anulada" } as const;
export type TipoMovimientoInventario = keyof typeof TIPOS_MOVIMIENTO_INVENTARIO;

export const esquemaMovimientoInventario = z.object({
  tipo: z.enum(Object.keys(TIPOS_MOVIMIENTO_INVENTARIO) as [TipoMovimientoInventario, ...TipoMovimientoInventario[]]),
  cantidad: z.number().int(),
  stockDespues: z.number().int(),
  motivo: z.string().nullable(),
  /** Quién lo hizo (FR-016). */
  usuarioNombre: z.string(),
  creadoEn: z.string(),
});

export const esquemaNuevaVenta = z.object({
  /** Lo genera el navegador: repetir el cobro con el mismo id no vende dos veces. */
  id: z.uuid(),
  lineas: z
    .array(z.object({ productoId: z.uuid(), cantidad: esquemaCantidad.min(1, "Al menos una unidad.") }))
    .min(1, "El carrito está vacío.")
    .max(50, "Demasiados productos en un carrito.")
    .refine((lineas) => new Set(lineas.map((linea) => linea.productoId)).size === lineas.length, "Un producto aparece dos veces."),
  ...esquemaCobro,
});

export const esquemaVenta = z.object({
  id: z.uuid(),
  total: z.number().int(),
  medio: z.enum(["efectivo", "yape", "plin"]),
  recibido: z.number().int().nullable(),
  vuelto: z.number().int().nullable(),
  estado: z.enum(["cobrada", "anulada"]),
  motivoAnulacion: z.string().nullable(),
  lineas: z.array(z.object({ productoId: z.uuid(), nombre: z.string(), cantidad: z.number().int(), precio: z.number().int() })),
  creadaEn: z.string(),
});

export const esquemaAnulacionVenta = z.object({ motivo: esquemaMotivo });

export type DatosProducto = z.infer<typeof esquemaDatosProducto>;
export type NuevoProducto = z.infer<typeof esquemaNuevoProducto>;
export type Producto = z.infer<typeof esquemaProducto>;
export type Inventario = z.infer<typeof esquemaInventario>;
export type NuevoMovimientoInventario = z.infer<typeof esquemaNuevoMovimientoInventario>;
export type MovimientoInventario = z.infer<typeof esquemaMovimientoInventario>;
export type NuevaVenta = z.infer<typeof esquemaNuevaVenta>;
export type Venta = z.infer<typeof esquemaVenta>;
export type AnulacionVenta = z.infer<typeof esquemaAnulacionVenta>;
