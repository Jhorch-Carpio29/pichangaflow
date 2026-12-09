import type { DatosProducto } from "@pichangaflow/shared";
import { cruzaElMinimo } from "../../domain/avisos/avisos";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type {
  FiltroProductos,
  MovimientoInventarioGuardado,
  NuevaVentaGuardada,
  ProductoGuardado,
  RepositorioTienda,
  VentaGuardada,
} from "../../application/puertos/tienda";
import { calcularVuelto, SIN_TURNO } from "../../domain/caja/caja";
import { ErrorDeNegocio } from "../../domain/errores";
import { mensajeSinStock, stockTrasMovimiento, totalDeLineas, TURNO_CERRADO } from "../../domain/tienda/tienda";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, movimientoCaja, movimientoInventario, producto, turnoCaja, venta, ventaLinea } from "./esquema-empresa";

/** Código de PostgreSQL cuando se repite una clave única: aquí, el código del producto. */
const UNICO = "23505";

const CAMPOS = {
  id: producto.id,
  nombre: producto.nombre,
  categoria: producto.categoria,
  codigo: producto.codigo,
  precio: producto.precio,
  costo: producto.costo,
  fotoClave: producto.fotoClave,
  stock: producto.stock,
  stockMinimo: producto.stockMinimo,
  activo: producto.activo,
};

const codigoDe = (error: unknown) => (((error as { cause?: unknown }).cause ?? error) as { code?: string }).code;

/** Las ventas pedidas con sus líneas, en el orden en que se pidieron. */
async function leerVentas(tx: TransaccionEmpresa, condicion: SQL): Promise<VentaGuardada[]> {
  const ventas = await tx
    .select({
      id: venta.id,
      turnoId: venta.turnoId,
      total: venta.total,
      medio: venta.medio,
      recibido: venta.recibido,
      numeroOperacion: venta.numeroOperacion,
      estado: venta.estado,
      motivoAnulacion: venta.motivoAnulacion,
      creadaPor: venta.creadaPor,
      creadaEn: venta.creadaEn,
    })
    .from(venta)
    .where(condicion)
    .orderBy(desc(venta.creadaEn));
  if (ventas.length === 0) return [];
  const lineas = await tx.select().from(ventaLinea).where(inArray(ventaLinea.ventaId, ventas.map(({ id }) => id))).orderBy(asc(ventaLinea.nombre));
  return ventas.map((fila) => ({
    ...fila,
    lineas: lineas.filter((linea) => linea.ventaId === fila.id).map(({ productoId, nombre, cantidad, precio }) => ({ productoId, nombre, cantidad, precio })),
  }));
}

/** `%` y `_` se buscan tal cual, no como comodines. */
const patron = (texto: string) => `%${texto.replace(/[\\%_]/g, (letra) => `\\${letra}`)}%`;

async function conCodigoUnico<Resultado>(trabajo: () => Promise<Resultado>): Promise<Resultado> {
  try {
    return await trabajo();
  } catch (error) {
    const causa = ((error as { cause?: unknown }).cause ?? error) as { code?: string };
    if (causa.code === UNICO) throw new ErrorDeNegocio("codigo_duplicado", "Ya hay un producto con ese código.");
    throw error;
  }
}

/** Productos e inventario, con la RLS activa. */
export class TiendaPostgres implements RepositorioTienda {
  constructor(
    private readonly db: BaseEmpresa,
    private readonly empresaId: string,
  ) {}

  private en<Resultado>(trabajo: (tx: TransaccionEmpresa) => Promise<Resultado>) {
    return enEmpresa(this.db, this.empresaId, trabajo);
  }

  listar({ categoria, buscar, soloActivos }: FiltroProductos): Promise<ProductoGuardado[]> {
    const condiciones: (SQL | undefined)[] = [];
    if (categoria) condiciones.push(eq(producto.categoria, categoria));
    if (soloActivos) condiciones.push(eq(producto.activo, true));
    if (buscar) condiciones.push(or(ilike(producto.nombre, patron(buscar)), ilike(producto.codigo, patron(buscar))));

    return this.en((tx) => tx.select(CAMPOS).from(producto).where(and(...condiciones)).orderBy(asc(producto.nombre)));
  }

  buscar(id: string): Promise<ProductoGuardado | null> {
    return this.en(async (tx) => (await tx.select(CAMPOS).from(producto).where(eq(producto.id, id)).limit(1))[0] ?? null);
  }

  porCodigo(codigo: string): Promise<ProductoGuardado | null> {
    return this.en(async (tx) => (await tx.select(CAMPOS).from(producto).where(eq(producto.codigo, codigo)).limit(1))[0] ?? null);
  }

  crear({ stockInicial, ...datos }: DatosProducto & { stockInicial: number }, usuarioId: string): Promise<ProductoGuardado> {
    return conCodigoUnico(() =>
      this.en(async (tx) => {
        const [creado] = await tx.insert(producto).values({ ...datos, stock: stockInicial, activo: true }).returning(CAMPOS);
        const { id } = creado as ProductoGuardado;
        if (stockInicial > 0) {
          await tx.insert(movimientoInventario).values({ productoId: id, tipo: "inicial", cantidad: stockInicial, stockDespues: stockInicial, motivo: null, usuarioId });
        }
        await tx.insert(auditoria).values({ usuarioId, accion: "producto.crear", despues: { id, ...datos, stockInicial } });
        return creado as ProductoGuardado;
      }),
    );
  }

  editar(id: string, datos: DatosProducto, usuarioId: string): Promise<ProductoGuardado | null> {
    return conCodigoUnico(() =>
      this.en(async (tx) => {
        const [antes] = await tx.select(CAMPOS).from(producto).where(eq(producto.id, id)).for("update");
        if (!antes) return null;
        const [despues] = await tx.update(producto).set(datos).where(eq(producto.id, id)).returning(CAMPOS);
        const { nombre, categoria, codigo, precio, costo, stockMinimo } = antes;
        await tx.insert(auditoria).values({ usuarioId, accion: "producto.editar", antes: { id, nombre, categoria, codigo, precio, costo, stockMinimo }, despues: { id, ...datos } });
        return despues as ProductoGuardado;
      }),
    );
  }

  cambiarActivo(id: string, activo: boolean, usuarioId: string): Promise<boolean> {
    return this.en(async (tx) => {
      const cambiados = await tx.update(producto).set({ activo }).where(eq(producto.id, id)).returning({ id: producto.id });
      if (cambiados.length === 0) return false;
      await tx.insert(auditoria).values({ usuarioId, accion: "producto.estado", despues: { id, activo } });
      return true;
    });
  }

  cambiarFoto(id: string, clave: string, usuarioId: string): Promise<string | null | undefined> {
    return this.en(async (tx) => {
      const [actual] = await tx.select({ fotoClave: producto.fotoClave }).from(producto).where(eq(producto.id, id)).for("update");
      if (!actual) return undefined;
      await tx.update(producto).set({ fotoClave: clave }).where(eq(producto.id, id));
      await tx.insert(auditoria).values({ usuarioId, accion: "producto.foto", antes: { id, clave: actual.fotoClave }, despues: { id, clave } });
      return actual.fotoClave;
    });
  }

  moverStock(id: string, { tipo, cantidad, motivo }: { tipo: "entrada" | "ajuste"; cantidad: number; motivo: string }, usuarioId: string): Promise<ProductoGuardado | null> {
    return this.en(async (tx) => {
      // La fila queda bloqueada hasta el final: otro ajuste o una venta esperan su turno.
      const [actual] = await tx.select(CAMPOS).from(producto).where(eq(producto.id, id)).for("update");
      if (!actual) return null;

      const stock = stockTrasMovimiento(actual.stock, cantidad);
      await tx.update(producto).set({ stock }).where(eq(producto.id, id));
      await tx.insert(movimientoInventario).values({ productoId: id, tipo, cantidad, stockDespues: stock, motivo, usuarioId });
      await tx.insert(auditoria).values({ usuarioId, accion: `inventario.${tipo}`, antes: { id, stock: actual.stock }, despues: { id, stock, cantidad, motivo } });
      return { ...actual, stock };
    });
  }

  movimientos(id: string): Promise<MovimientoInventarioGuardado[]> {
    return this.en((tx) =>
      tx
        .select({ tipo: movimientoInventario.tipo, cantidad: movimientoInventario.cantidad, stockDespues: movimientoInventario.stockDespues, motivo: movimientoInventario.motivo, usuarioId: movimientoInventario.usuarioId, creadoEn: movimientoInventario.creadoEn })
        .from(movimientoInventario)
        .where(eq(movimientoInventario.productoId, id))
        .orderBy(desc(movimientoInventario.creadoEn), desc(movimientoInventario.id)),
    );
  }

  async vender(nueva: NuevaVentaGuardada): ReturnType<RepositorioTienda["vender"]> {
    try {
      return await this.en(async (tx) => {
        // Si el navegador reintentó el cobro, se devuelve la venta que ya existe: no se cobra dos veces.
        const [yaHecha] = await leerVentas(tx, eq(venta.id, nueva.id));
        if (yaHecha) return { venta: yaHecha, nueva: false, bajoMinimo: [] };

        // Bloquea el turno: nadie lo cierra mientras entra este cobro.
        const [turno] = await tx
          .select({ id: turnoCaja.id })
          .from(turnoCaja)
          .where(and(eq(turnoCaja.usuarioId, nueva.usuarioId), eq(turnoCaja.estado, "abierto")))
          .for("update");
        if (!turno) throw new ErrorDeNegocio("sin_turno_caja", SIN_TURNO);

        // Bloquea los productos siempre en el mismo orden (por id): dos carritos nunca se traban entre sí.
        const ids = nueva.lineas.map(({ productoId }) => productoId);
        const productos = await tx.select(CAMPOS).from(producto).where(inArray(producto.id, ids)).orderBy(asc(producto.id)).for("update");

        const lineas = nueva.lineas.map(({ productoId, cantidad }) => {
          const actual = productos.find(({ id }) => id === productoId);
          if (!actual) throw new ErrorDeNegocio("datos_invalidos", "Un producto del carrito ya no existe. Quítalo e inténtalo de nuevo.");
          if (!actual.activo) throw new ErrorDeNegocio("datos_invalidos", `${actual.nombre} ya no se vende. Quítalo del carrito.`);
          if (actual.stock < cantidad) throw new ErrorDeNegocio("sin_stock", mensajeSinStock(actual.nombre, actual.stock));
          return { productoId, nombre: actual.nombre, cantidad, precio: actual.precio, stock: actual.stock - cantidad, antes: actual.stock, minimo: actual.stockMinimo };
        });

        const total = totalDeLineas(lineas);
        calcularVuelto(total, nueva.medio, nueva.recibido);

        const { id, usuarioId, medio, recibido, numeroOperacion } = nueva;
        await tx.insert(venta).values({ id, turnoId: turno.id, total, medio, recibido, numeroOperacion, creadaPor: usuarioId });
        await tx.insert(ventaLinea).values(lineas.map(({ productoId, nombre, cantidad, precio }) => ({ ventaId: id, productoId, nombre, cantidad, precio })));
        for (const linea of lineas) {
          await tx.update(producto).set({ stock: linea.stock }).where(eq(producto.id, linea.productoId));
          await tx.insert(movimientoInventario).values({ productoId: linea.productoId, tipo: "venta", cantidad: -linea.cantidad, stockDespues: linea.stock, motivo: null, ventaId: id, usuarioId });
        }
        if (total > 0) await tx.insert(movimientoCaja).values({ turnoId: turno.id, tipo: "venta", medio, monto: total, ventaId: id, numeroOperacion, creadoPor: usuarioId });
        await tx.insert(auditoria).values({ usuarioId, accion: "venta.cobrar", despues: { ventaId: id, turnoId: turno.id, total, medio } });

        const [guardada] = await leerVentas(tx, eq(venta.id, id));
        const bajoMinimo = lineas.filter((linea) => cruzaElMinimo(linea.antes, linea.stock, linea.minimo)).map(({ nombre, stock }) => ({ nombre, stock }));
        return { venta: guardada as VentaGuardada, nueva: true, bajoMinimo };
      });
    } catch (error) {
      // Dos pedidos con el mismo id a la vez: el segundo choca con la clave y recibe la venta del primero.
      if (codigoDe(error) !== UNICO) throw error;
      const existente = await this.venta(nueva.id);
      if (!existente) throw error;
      return { venta: existente, nueva: false, bajoMinimo: [] };
    }
  }

  anular(id: string, { motivo, usuarioId }: { motivo: string; usuarioId: string }): Promise<VentaGuardada | null> {
    return this.en(async (tx) => {
      // Bloquea la venta y su turno: dos anulaciones a la vez, o un cierre en medio, no la cuentan dos veces.
      const [actual] = await tx.select({ estado: venta.estado, turnoId: venta.turnoId, total: venta.total, medio: venta.medio }).from(venta).where(eq(venta.id, id)).for("update");
      if (!actual) return null;
      if (actual.estado === "anulada") throw new ErrorDeNegocio("accion_no_permitida", "Esta venta ya está anulada.");

      const [turno] = await tx.select({ estado: turnoCaja.estado }).from(turnoCaja).where(eq(turnoCaja.id, actual.turnoId)).for("update");
      if (turno?.estado !== "abierto") throw new ErrorDeNegocio("accion_no_permitida", TURNO_CERRADO);

      const lineas = await tx.select({ productoId: ventaLinea.productoId, cantidad: ventaLinea.cantidad }).from(ventaLinea).where(eq(ventaLinea.ventaId, id));
      const productos = await tx
        .select({ id: producto.id, stock: producto.stock })
        .from(producto)
        .where(inArray(producto.id, lineas.map(({ productoId }) => productoId)))
        .orderBy(asc(producto.id))
        .for("update");

      for (const { productoId, cantidad } of lineas) {
        const stock = (productos.find((actualProducto) => actualProducto.id === productoId)?.stock ?? 0) + cantidad;
        await tx.update(producto).set({ stock }).where(eq(producto.id, productoId));
        await tx.insert(movimientoInventario).values({ productoId, tipo: "anulacion", cantidad, stockDespues: stock, motivo, ventaId: id, usuarioId });
      }
      if (actual.total > 0) {
        await tx.insert(movimientoCaja).values({ turnoId: actual.turnoId, tipo: "anulacion", medio: actual.medio, monto: -actual.total, motivo, ventaId: id, creadoPor: usuarioId });
      }
      await tx.update(venta).set({ estado: "anulada", motivoAnulacion: motivo, anuladaPor: usuarioId, anuladaEn: sql`now()` as unknown as Date }).where(eq(venta.id, id));
      await tx.insert(auditoria).values({ usuarioId, accion: "venta.anular", antes: { estado: "cobrada" }, despues: { ventaId: id, turnoId: actual.turnoId, total: actual.total, medio: actual.medio, motivo } });

      return (await leerVentas(tx, eq(venta.id, id)))[0] ?? null;
    });
  }

  venta(id: string): Promise<VentaGuardada | null> {
    return this.en(async (tx) => (await leerVentas(tx, eq(venta.id, id)))[0] ?? null);
  }

  ventasDelTurno(turnoId: string): Promise<VentaGuardada[]> {
    return this.en((tx) => leerVentas(tx, eq(venta.turnoId, turnoId)));
  }
}
