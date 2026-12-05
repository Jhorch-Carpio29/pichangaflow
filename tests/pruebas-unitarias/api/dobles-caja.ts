import type { PorMedio } from "@pichangaflow/shared";
import type { ClienteMostradorGuardado, ComprobanteGuardado, MovimientoGuardado, RepositorioCaja, RepositorioMostrador, TurnoGuardado } from "../../../apps/api/src/application/puertos/caja";
import type { CambioAuditado } from "../../../apps/api/src/application/puertos/complejo";
import type { MovimientoInventarioGuardado, ProductoGuardado, RepositorioTienda } from "../../../apps/api/src/application/puertos/tienda";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";
import { SIN_TURNO } from "../../../apps/api/src/domain/caja/caja";
import { stockTrasMovimiento } from "../../../apps/api/src/domain/tienda/tienda";

type TurnoEnMemoria = Omit<TurnoGuardado, "sumas" | "movimientos">;

/** La caja de una empresa en memoria. Como en la base, el trabajo de un turno se aplica entero o nada. */
export function cajaEnMemoria(reloj: { ahora: Date }) {
  const datos = {
    turnos: [] as TurnoEnMemoria[],
    movimientos: [] as { turnoId: string; movimiento: MovimientoGuardado }[],
    auditoria: [] as CambioAuditado[],
  };

  const movimientosDe = (turnoId: string) => datos.movimientos.filter((guardado) => guardado.turnoId === turnoId).map(({ movimiento }) => movimiento);

  const conSumas = (turno: TurnoEnMemoria): TurnoGuardado => {
    const movimientos = movimientosDe(turno.id);
    const sumas: PorMedio = { efectivo: 0, yape: 0, plin: 0 };
    for (const { medio, monto } of movimientos) sumas[medio] += monto;
    return { ...turno, sumas, movimientos: movimientos.length };
  };

  const abiertoDe = (usuarioId: string) => datos.turnos.find((turno) => turno.usuarioId === usuarioId && turno.estado === "abierto");

  const repositorio: RepositorioCaja = {
    abrir: async ({ usuarioId, usuarioNombre, inicial }) => {
      if (abiertoDe(usuarioId)) throw new ErrorDeNegocio("caja_abierta", "Ya tienes un turno de caja abierto.");
      const turno: TurnoEnMemoria = { id: crypto.randomUUID(), usuarioId, usuarioNombre, inicial, estado: "abierto", abiertoEn: new Date(reloj.ahora), cerradoEn: null, esperado: null, contado: null };
      datos.turnos.push(turno);
      datos.auditoria.push({ usuarioId, accion: "caja.abrir", despues: { turnoId: turno.id, inicial } });
      return conSumas(turno);
    },
    enTurnoAbierto: async (usuarioId, trabajo) => {
      const turno = abiertoDe(usuarioId);
      if (!turno) throw new ErrorDeNegocio("sin_turno_caja", SIN_TURNO);

      const nuevos: typeof datos.movimientos = [];
      const auditados: CambioAuditado[] = [];
      let cierre: { esperado: PorMedio; contado: PorMedio } | null = null;

      const resultado = await trabajo(
        { turno: conSumas(turno), movimientos: movimientosDe(turno.id) },
        {
          agregarMovimiento: async ({ creadoPor, tipo, medio, monto, motivo, numeroOperacion }) => {
            const movimiento = { id: crypto.randomUUID(), tipo, medio, monto, motivo, numeroOperacion, creadoPor, creadoEn: new Date(reloj.ahora) };
            nuevos.push({ turnoId: turno.id, movimiento });
            return movimiento;
          },
          cerrar: async (datosCierre) => {
            cierre = datosCierre;
          },
          auditar: async (cambio) => void auditados.push(cambio),
        },
      );

      // Solo si el trabajo terminó bien se guarda todo.
      datos.movimientos.push(...nuevos);
      datos.auditoria.push(...auditados);
      if (cierre) Object.assign(turno, { estado: "cerrado", cerradoEn: new Date(reloj.ahora), ...(cierre as object) });
      return resultado;
    },
    turnoAbierto: async (usuarioId) => {
      const turno = abiertoDe(usuarioId);
      return turno ? { turno: conSumas(turno), movimientos: movimientosDe(turno.id) } : null;
    },
    listar: async ({ usuarioId, desde, hasta }) =>
      datos.turnos
        .filter((turno) => turno.abiertoEn >= desde && turno.abiertoEn < hasta && (!usuarioId || turno.usuarioId === usuarioId))
        .sort((a, b) => b.abiertoEn.getTime() - a.abiertoEn.getTime())
        .map(conSumas),
    detalle: async (id) => {
      const turno = datos.turnos.find((actual) => actual.id === id);
      return turno ? { turno: conSumas(turno), movimientos: movimientosDe(turno.id) } : null;
    },
  };

  return { datos, repositorio };
}

/** Clientes de mostrador y comprobantes en memoria: DNI único y un comprobante por cobro, como en la base. */
export function mostradorEnMemoria(reloj: { ahora: Date }) {
  const datos = { clientes: [] as ClienteMostradorGuardado[], comprobantes: [] as ComprobanteGuardado[], siguiente: 1 };

  const repositorio: RepositorioMostrador = {
    clientePorDni: async (dni) => structuredClone(datos.clientes.find((cliente) => cliente.dni === dni) ?? null),
    clientePorId: async (id) => structuredClone(datos.clientes.find((cliente) => cliente.id === id) ?? null),
    crearCliente: async (nuevo) => {
      if (datos.clientes.some((cliente) => cliente.dni === nuevo.dni)) throw new ErrorDeNegocio("codigo_duplicado", "Ese DNI ya está registrado. Búscalo para usarlo.");
      const cliente = { ...nuevo, id: crypto.randomUUID() };
      datos.clientes.push(cliente);
      return structuredClone(cliente);
    },
    emitirComprobante: async (nuevo) => {
      const existente = datos.comprobantes.find(
        (actual) => (nuevo.reservaId && actual.reservaId === nuevo.reservaId) || (nuevo.ventaId && actual.ventaId === nuevo.ventaId),
      );
      // Como la secuencia de la base, el número se gasta aunque el cobro ya tuviera comprobante.
      const numero = datos.siguiente++;
      if (existente) return structuredClone(existente);
      const comprobante = { ...nuevo, numero, emitidoEn: new Date(reloj.ahora) };
      datos.comprobantes.push(comprobante);
      return structuredClone(comprobante);
    },
    comprobante: async (numero) => structuredClone(datos.comprobantes.find((actual) => actual.numero === numero) ?? null),
  };

  return { datos, repositorio };
}

/** Productos e inventario de una empresa en memoria, con la misma auditoría que la base. */
export function tiendaEnMemoria(reloj: { ahora: Date }) {
  const datos = {
    productos: [] as ProductoGuardado[],
    movimientos: [] as { productoId: string; movimiento: MovimientoInventarioGuardado }[],
    auditoria: [] as CambioAuditado[],
  };

  const porId = (id: string) => datos.productos.find((producto) => producto.id === id);
  const exigirCodigoUnico = (codigo: string, id?: string) => {
    if (datos.productos.some((producto) => producto.codigo === codigo && producto.id !== id)) throw new ErrorDeNegocio("codigo_duplicado", "Ya hay un producto con ese código.");
  };
  const anotar = (productoId: string, movimiento: Omit<MovimientoInventarioGuardado, "creadoEn">) =>
    datos.movimientos.push({ productoId, movimiento: { ...movimiento, creadoEn: new Date(reloj.ahora) } });

  const repositorio: RepositorioTienda = {
    listar: async ({ categoria, buscar, soloActivos }) =>
      structuredClone(
        datos.productos
          .filter((producto) => (!categoria || producto.categoria === categoria) && (!soloActivos || producto.activo))
          .filter((producto) => !buscar || `${producto.nombre} ${producto.codigo}`.toLowerCase().includes(buscar.toLowerCase()))
          .sort((uno, otro) => uno.nombre.localeCompare(otro.nombre)),
      ),
    buscar: async (id) => structuredClone(porId(id) ?? null),
    porCodigo: async (codigo) => structuredClone(datos.productos.find((producto) => producto.codigo === codigo) ?? null),
    crear: async ({ stockInicial, ...nuevo }, usuarioId) => {
      exigirCodigoUnico(nuevo.codigo);
      const producto: ProductoGuardado = { ...nuevo, id: crypto.randomUUID(), fotoClave: null, stock: stockInicial, activo: true };
      datos.productos.push(producto);
      if (stockInicial > 0) anotar(producto.id, { tipo: "inicial", cantidad: stockInicial, stockDespues: stockInicial, motivo: null, usuarioId });
      datos.auditoria.push({ usuarioId, accion: "producto.crear", despues: { id: producto.id, ...nuevo, stockInicial } });
      return structuredClone(producto);
    },
    editar: async (id, cambios, usuarioId) => {
      const producto = porId(id);
      if (!producto) return null;
      exigirCodigoUnico(cambios.codigo, id);
      datos.auditoria.push({ usuarioId, accion: "producto.editar", antes: structuredClone(producto), despues: { id, ...cambios } });
      Object.assign(producto, cambios);
      return structuredClone(producto);
    },
    cambiarActivo: async (id, activo, usuarioId) => {
      const producto = porId(id);
      if (!producto) return false;
      producto.activo = activo;
      datos.auditoria.push({ usuarioId, accion: "producto.estado", despues: { id, activo } });
      return true;
    },
    cambiarFoto: async (id, clave, usuarioId) => {
      const producto = porId(id);
      if (!producto) return undefined;
      const anterior = producto.fotoClave;
      producto.fotoClave = clave;
      datos.auditoria.push({ usuarioId, accion: "producto.foto", antes: { id, clave: anterior }, despues: { id, clave } });
      return anterior;
    },
    moverStock: async (id, { tipo, cantidad, motivo }, usuarioId) => {
      const producto = porId(id);
      if (!producto) return null;
      const stock = stockTrasMovimiento(producto.stock, cantidad);
      datos.auditoria.push({ usuarioId, accion: `inventario.${tipo}`, antes: { id, stock: producto.stock }, despues: { id, stock, cantidad, motivo } });
      producto.stock = stock;
      anotar(id, { tipo, cantidad, stockDespues: stock, motivo, usuarioId });
      return structuredClone(producto);
    },
    movimientos: async (id) =>
      structuredClone(
        datos.movimientos
          .map((guardado, orden) => ({ ...guardado, orden }))
          .filter(({ productoId }) => productoId === id)
          .sort((uno, otro) => otro.movimiento.creadoEn.getTime() - uno.movimiento.creadoEn.getTime() || otro.orden - uno.orden)
          .map(({ movimiento }) => movimiento),
      ),
  };

  return { datos, repositorio };
}
