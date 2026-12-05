import type { DatosProducto } from "@pichangaflow/shared";
import { and, asc, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import type { FiltroProductos, MovimientoInventarioGuardado, ProductoGuardado, RepositorioTienda } from "../../application/puertos/tienda";
import { ErrorDeNegocio } from "../../domain/errores";
import { stockTrasMovimiento } from "../../domain/tienda/tienda";
import { enEmpresa, type BaseEmpresa, type TransaccionEmpresa } from "./conexion-empresa";
import { auditoria, movimientoInventario, producto } from "./esquema-empresa";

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
}
