import {
  TAMANO_PAGINA,
  type FiltrosClientes,
  type FiltrosReporte,
  type IngresosPorOrigen,
  type PaginaClientes,
  type Rankings,
  type ReporteIngresos,
  type ReporteOcupacion,
  type ResumenDia,
  type Turno,
} from "@pichangaflow/shared";
import { DESFASE_LIMA, hoyEnLima, sumarDias } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import { inicioDePeriodo, periodosDelRango, porcentaje, validarRango } from "../../../domain/reportes/reportes";
import type { Dependencias } from "../../dependencias";
import type { MontoDiario, RangoInstantes } from "../../puertos/reportes";
import { consultarDias } from "../complejo/horario";
import type { ContextoReserva } from "../reservas/comun";

type Deps = Pick<Dependencias, "reportesDe" | "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe">;

const MS_HORA = 3_600_000;
const ABIERTO: readonly Turno["estado"][] = ["disponible", "reservado", "en_proceso", "evento"];
const OCUPADO: readonly Turno["estado"][] = ["reservado", "en_proceso", "evento"];

/** Los reportes son solo del admin de la empresa (FR-012). */
export function exigirAdmin(contexto: ContextoReserva) {
  if (contexto.rol !== "admin_empresa") throw new ErrorDeNegocio("sin_permiso", "Los reportes son solo del administrador.");
}

/** Del primer instante del día `desde` al primer instante del día siguiente a `hasta`, en hora de Lima. */
export const instantesDe = (desde: string, hasta: string): RangoInstantes => ({
  desde: new Date(`${desde}T00:00:00${DESFASE_LIMA}`),
  hasta: new Date(`${sumarDias(hasta, 1)}T00:00:00${DESFASE_LIMA}`),
});

const horasDe = (turno: Turno) => (Date.parse(turno.fin) - Date.parse(turno.inicio)) / MS_HORA;
const redondear = (horas: number) => Math.round(horas * 10) / 10;
const vacio = (): IngresosPorOrigen => ({ reservas: 0, tienda: 0, eventos: 0, cochera: 0, devoluciones: 0, total: 0 });

function sumar(destino: IngresosPorOrigen, { origen, monto }: Pick<MontoDiario, "origen" | "monto">) {
  destino[origen] += monto;
  destino.total += monto;
}

function porMedio(montos: readonly MontoDiario[]) {
  const medios = { efectivo: 0, yape: 0, plin: 0, culqi: 0 };
  for (const { medio, monto } of montos) medios[medio] += monto;
  return medios;
}

/** El día de hoy de un vistazo (RF-REP-01). */
export async function verHoy(contexto: ContextoReserva, deps: Deps, ahora = new Date()): Promise<ResumenDia> {
  exigirAdmin(contexto);
  return resumenDelDia(contexto.empresa, deps, ahora);
}

/** El resumen de hoy sin revisar el rol: el chatbot del personal solo usa la parte que su rol ya ve. */
export async function resumenDelDia(empresa: Empresa, deps: Deps, ahora = new Date()): Promise<ResumenDia> {
  const hoy = hoyEnLima(ahora);
  const reportes = deps.reportesDe(empresa);
  const [[dia], canchas, montos, pendientes] = await Promise.all([
    consultarDias(hoy, hoy, undefined, empresa, deps),
    deps.canchasDe(empresa).listar(),
    reportes.montosPorDia(instantesDe(hoy, hoy), {}),
    reportes.pendientes(hoy, sumarDias(hoy, 7)),
  ]);

  const ingresos = vacio();
  for (const monto of montos) sumar(ingresos, monto);

  return {
    fecha: hoy,
    canchas: canchas
      .filter((cancha) => cancha.estado !== "inactiva")
      .map((cancha) => {
        const turnos = (dia?.turnos ?? []).filter((turno) => turno.canchaId === cancha.id);
        const horasAbiertas = redondear(turnos.filter((turno) => ABIERTO.includes(turno.estado)).reduce((suma, turno) => suma + horasDe(turno), 0));
        const horasReservadas = redondear(turnos.filter((turno) => OCUPADO.includes(turno.estado)).reduce((suma, turno) => suma + horasDe(turno), 0));
        return { id: cancha.id, nombre: cancha.nombre, horasAbiertas, horasReservadas, porcentaje: porcentaje(horasReservadas, horasAbiertas), cerrada: horasAbiertas === 0 };
      }),
    ingresos: { ...ingresos, porMedio: porMedio(montos) },
    ...pendientes,
    turnosAbiertos: pendientes.turnosAbiertos.map((turno) => ({ ...turno, abiertoEn: turno.abiertoEn.toISOString() })),
  };
}

/** Ingresos por día, semana o mes, con los periodos sin ingresos en cero (RF-REP-02, RF-REP-03). */
export async function verIngresos(filtros: FiltrosReporte, contexto: ContextoReserva, deps: Pick<Deps, "reportesDe">): Promise<ReporteIngresos> {
  exigirAdmin(contexto);
  validarRango(filtros.desde, filtros.hasta);
  const montos = await deps.reportesDe(contexto.empresa).montosPorDia(instantesDe(filtros.desde, filtros.hasta), filtros);

  const periodos = new Map(periodosDelRango(filtros.desde, filtros.hasta, filtros.agrupar).map((inicio) => [inicio, vacio()]));
  const total = vacio();
  for (const monto of montos) {
    const periodo = periodos.get(inicioDePeriodo(monto.fecha, filtros.agrupar));
    if (periodo) sumar(periodo, monto);
    sumar(total, monto);
  }
  return { periodos: [...periodos].map(([inicio, ingresos]) => ({ inicio, ...ingresos })), total, porMedio: porMedio(montos) };
}

/** Horas de cada turno repartidas en las horas de reloj que toca, en hora de Lima. */
function repartirPorHora(turno: Turno, agregar: (diaSemana: number, hora: number, horas: number) => void) {
  const fin = Date.parse(turno.fin);
  for (let inicio = Date.parse(turno.inicio); inicio < fin; ) {
    const lima = new Date(inicio - 5 * MS_HORA);
    const finDeHora = inicio + (60 - lima.getUTCMinutes()) * 60_000 - lima.getUTCSeconds() * 1000;
    const corte = Math.min(fin, finDeHora);
    agregar(lima.getUTCDay() === 0 ? 7 : lima.getUTCDay(), lima.getUTCHours(), (corte - inicio) / MS_HORA);
    inicio = corte;
  }
}

/** Mapa de calor: porcentaje de ocupación por día de la semana y hora (RF-REP-02). */
export async function verOcupacion(filtros: FiltrosReporte, contexto: ContextoReserva, deps: Deps): Promise<ReporteOcupacion> {
  exigirAdmin(contexto);
  validarRango(filtros.desde, filtros.hasta);
  const [dias, reservadas] = await Promise.all([
    consultarDias(filtros.desde, filtros.hasta, filtros.canchaId, contexto.empresa, deps, false),
    deps.reportesDe(contexto.empresa).horasPorFranja(instantesDe(filtros.desde, filtros.hasta), filtros.canchaId),
  ]);

  const celdas = new Map<string, { diaSemana: number; hora: number; horasAbiertas: number; horasReservadas: number }>();
  const celda = (diaSemana: number, hora: number) => {
    const clave = `${diaSemana}-${hora}`;
    let actual = celdas.get(clave);
    if (!actual) celdas.set(clave, (actual = { diaSemana, hora, horasAbiertas: 0, horasReservadas: 0 }));
    return actual;
  };
  for (const dia of dias) {
    for (const turno of dia.turnos) if (ABIERTO.includes(turno.estado)) repartirPorHora(turno, (diaSemana, hora, horas) => (celda(diaSemana, hora).horasAbiertas += horas));
  }
  for (const { diaSemana, hora, horas } of reservadas) celda(diaSemana, hora).horasReservadas += horas;

  const lista = [...celdas.values()]
    .sort((a, b) => a.diaSemana - b.diaSemana || a.hora - b.hora)
    .map((actual) => ({ ...actual, horasAbiertas: redondear(actual.horasAbiertas), horasReservadas: redondear(actual.horasReservadas), porcentaje: porcentaje(actual.horasReservadas, actual.horasAbiertas) }));
  const abiertas = lista.reduce((suma, actual) => suma + actual.horasAbiertas, 0);
  const ocupadas = lista.reduce((suma, actual) => suma + Math.min(actual.horasReservadas, actual.horasAbiertas), 0);
  return { celdas: lista, porcentaje: porcentaje(ocupadas, abiertas) };
}

/** Canchas más reservadas y productos más vendidos del rango (RF-REP-02). */
export async function verRankings(filtros: FiltrosReporte, contexto: ContextoReserva, deps: Pick<Deps, "reportesDe">): Promise<Rankings> {
  exigirAdmin(contexto);
  validarRango(filtros.desde, filtros.hasta);
  const reportes = deps.reportesDe(contexto.empresa);
  const rango = instantesDe(filtros.desde, filtros.hasta);
  const [canchas, productos] = await Promise.all([reportes.rankingCanchas(rango, filtros.canchaId), reportes.rankingProductos(rango, filtros)]);
  return { canchas: canchas.map((cancha) => ({ ...cancha, horas: redondear(cancha.horas) })), productos };
}

/** Clientes frecuentes con sus reservas, gasto, última visita e inasistencias (RF-REP-07). */
export async function listarClientes(filtros: FiltrosClientes, contexto: ContextoReserva, deps: Pick<Deps, "reportesDe">): Promise<PaginaClientes> {
  exigirAdmin(contexto);
  return deps.reportesDe(contexto.empresa).clientes(filtros, TAMANO_PAGINA);
}
