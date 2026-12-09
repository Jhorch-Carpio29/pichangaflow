import type { PaginaClientes } from "@pichangaflow/shared";
import type { FiltrosAuditoriaGuardada, FiltrosMonto, HorasFranja, MontoDiario, PendientesDelDia, RangoInstantes, RegistroGuardado, RepositorioReportes } from "../../../apps/api/src/application/puertos/reportes";

const diaLima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });

/**
 * Reportes en memoria: las pruebas cargan lo que la base devolvería ya resumido. Las sumas en SQL
 * se prueban contra PostgreSQL real en `tests/pruebas-de-integracion/reportes.test.ts`.
 */
export function reportesEnMemoria() {
  const datos = {
    montos: [] as (MontoDiario & { canchaId?: string; usuarioId?: string })[],
    franjas: [] as HorasFranja[],
    canchas: [] as { id: string; nombre: string; horas: number; monto: number }[],
    productos: [] as { id: string; nombre: string; unidades: number; monto: number }[],
    pendientes: { pagosPorVerificar: 0, stockBajo: [], proximosEventos: [], turnosAbiertos: [] } as PendientesDelDia,
    clientes: { filas: [], total: 0, pagina: 1 } as PaginaClientes,
    auditoria: [] as RegistroGuardado[],
    pedidos: [] as { metodo: string; filtros: unknown }[],
  };

  const enRango = (fecha: string, { desde, hasta }: RangoInstantes) => fecha >= diaLima.format(desde) && fecha < diaLima.format(hasta);

  const repositorio: RepositorioReportes = {
    montosPorDia: async (rango, filtros: FiltrosMonto) => {
      datos.pedidos.push({ metodo: "montosPorDia", filtros });
      return datos.montos
        .filter((monto) => enRango(monto.fecha, rango))
        .filter((monto) => (!filtros.medio || monto.medio === filtros.medio) && (!filtros.canchaId || monto.canchaId === filtros.canchaId) && (!filtros.usuarioId || monto.usuarioId === filtros.usuarioId))
        .map(({ fecha, origen, medio, monto }) => ({ fecha, origen, medio, monto }));
    },
    horasPorDia: async () => [],
    horasPorFranja: async (_rango, canchaId) => {
      datos.pedidos.push({ metodo: "horasPorFranja", filtros: { canchaId } });
      return structuredClone(datos.franjas);
    },
    rankingCanchas: async () => structuredClone(datos.canchas),
    rankingProductos: async (_rango, filtros) => {
      datos.pedidos.push({ metodo: "rankingProductos", filtros });
      return structuredClone(datos.productos);
    },
    pendientes: async (hoy, enUnaSemana) => {
      datos.pedidos.push({ metodo: "pendientes", filtros: { hoy, enUnaSemana } });
      return structuredClone(datos.pendientes);
    },
    clientes: async (filtros, tamano) => {
      datos.pedidos.push({ metodo: "clientes", filtros: { ...filtros, tamano } });
      return structuredClone(datos.clientes);
    },
    auditoria: async (filtros: FiltrosAuditoriaGuardada) => {
      datos.pedidos.push({ metodo: "auditoria", filtros });
      return datos.auditoria
        .filter((registro) => (!filtros.usuarioId || registro.usuarioId === filtros.usuarioId) && (!filtros.antesDe || registro.id < filtros.antesDe))
        .filter((registro) => !filtros.prefijos?.length || filtros.prefijos.some((prefijo) => registro.accion.startsWith(prefijo)))
        .filter((registro) => (!filtros.desde || registro.creadoEn >= filtros.desde) && (!filtros.hasta || registro.creadoEn < filtros.hasta))
        .sort((a, b) => b.id - a.id)
        .slice(0, filtros.limite);
    },
  };
  return { repositorio, datos };
}
