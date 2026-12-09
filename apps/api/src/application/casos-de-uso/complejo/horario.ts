import type { DiaTurnos, Horario, TarifasCancha } from "@pichangaflow/shared";
import { validarTarifas } from "../../../domain/complejo/tarifas";
import { calcularTurnos, DESFASE_LIMA, sumarDias } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { avisarDisponibilidad, registrarCambio, type Contexto } from "./cambios";

type Deps = Pick<Dependencias, "horarioDe" | "canchasDe" | "calendarioDe" | "feriados" | "complejoDe" | "cachePublica" | "reservasDe">;
/** Los cambios además avisan en vivo al mapa. */
type DepsCambio = Deps & Pick<Dependencias, "cacheDisponibilidad" | "sala">;

const NO_ENCONTRADA = "No encontramos esa cancha.";

async function exigirCancha(id: string, empresa: Empresa, deps: Pick<Deps, "canchasDe">) {
  const cancha = await deps.canchasDe(empresa).buscar(id);
  if (!cancha) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  return cancha;
}

export function obtenerHorario(empresa: Empresa, deps: Pick<Deps, "horarioDe">): Promise<Horario> {
  return deps.horarioDe(empresa).obtenerHorario();
}

export async function guardarHorario(horario: Horario, contexto: Contexto, deps: DepsCambio): Promise<void> {
  const repositorio = deps.horarioDe(contexto.empresa);
  const antes = await repositorio.obtenerHorario();

  await repositorio.guardarHorario(horario);
  await registrarCambio(contexto, "horario.editar", { antes, despues: horario }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}

export async function obtenerTarifas(canchaId: string, empresa: Empresa, deps: Pick<Deps, "horarioDe" | "canchasDe">): Promise<TarifasCancha> {
  await exigirCancha(canchaId, empresa, deps);
  return deps.horarioDe(empresa).tarifasDe(canchaId);
}

/** Reemplaza las franjas de una cancha. Rechaza franjas que se cruzan en un mismo día. */
export async function guardarTarifas(canchaId: string, datos: TarifasCancha, contexto: Contexto, deps: DepsCambio): Promise<void> {
  validarTarifas(datos.tarifas);
  await exigirCancha(canchaId, contexto.empresa, deps);

  const repositorio = deps.horarioDe(contexto.empresa);
  const antes = await repositorio.tarifasDe(canchaId);

  await repositorio.guardarTarifas(canchaId, datos);
  await registrarCambio(contexto, "tarifas.editar", { antes: { canchaId, ...antes }, despues: { canchaId, ...datos } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}

/** Copia las franjas y el precio de feriado de una cancha a otras (FR-011). */
export async function copiarTarifas(origen: string, destinos: readonly string[], contexto: Contexto, deps: DepsCambio): Promise<void> {
  const canchas = new Set((await deps.canchasDe(contexto.empresa).listar()).map((cancha) => cancha.id));
  const otros = destinos.filter((destino) => destino !== origen);

  if (!canchas.has(origen) || otros.some((destino) => !canchas.has(destino))) {
    throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);
  }

  const repositorio = deps.horarioDe(contexto.empresa);
  const tarifas = await repositorio.tarifasDe(origen);

  for (const destino of otros) await repositorio.guardarTarifas(destino, tarifas);
  await registrarCambio(contexto, "tarifas.copiar", { despues: { origen, destinos: otros } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}

/**
 * Los turnos de un día con su precio y su estado. Reúne lo guardado (horario, tarifas,
 * feriados, cierres y bloqueos) y deja el cálculo a la función pura del dominio.
 */
export async function consultarTurnos(fecha: string, canchaId: string | undefined, empresa: Empresa, deps: Deps): Promise<DiaTurnos> {
  const [dia] = await consultarDias(fecha, fecha, canchaId, empresa, deps);
  return dia as DiaTurnos;
}

/**
 * Los turnos de varios días seguidos con una sola lectura. Sin `conReservas` todos los
 * turnos con precio salen libres: sirve para saber las horas abiertas (reportes, 009).
 */
export async function consultarDias(desdeFecha: string, hastaFecha: string, canchaId: string | undefined, empresa: Empresa, deps: Deps, conReservas = true): Promise<DiaTurnos[]> {
  const manana = sumarDias(hastaFecha, 1);
  // Hasta el final del día siguiente, por los horarios que cruzan la medianoche.
  const desde = new Date(`${desdeFecha}T00:00:00${DESFASE_LIMA}`);
  const hasta = new Date(`${sumarDias(hastaFecha, 2)}T00:00:00${DESFASE_LIMA}`);
  const [horario, canchas, tarifas, feriados, especiales, bloqueos, reservas] = await Promise.all([
    deps.horarioDe(empresa).obtenerHorario(),
    deps.canchasDe(empresa).listar(),
    deps.horarioDe(empresa).todasLasTarifas(),
    deps.feriados.entre(desdeFecha, manana),
    deps.calendarioDe(empresa).diasEspecialesEntre(desdeFecha, manana),
    deps.calendarioDe(empresa).bloqueosEntre(desde, hasta),
    // Las reservas se leen siempre de la base principal (principio V).
    conReservas ? deps.reservasDe(empresa).activasEntre(desde, hasta) : Promise.resolve([]),
  ]);

  const elegidas = canchaId ? canchas.filter((cancha) => cancha.id === canchaId) : canchas;
  if (canchaId && elegidas.length === 0) throw new ErrorDeNegocio("recurso_no_encontrado", NO_ENCONTRADA);

  const nombres = new Map(feriados.map(({ fecha: dia, nombre }) => [dia, nombre]));
  const cierres = new Map<string, string>();
  const abiertos = new Map(nombres);

  for (const { fecha: dia, tipo, motivo } of especiales) {
    if (tipo === "feriado_cerrado") {
      cierres.set(dia, `Cerrado por feriado: ${nombres.get(dia) ?? "feriado"}`);
      abiertos.delete(dia);
    } else {
      cierres.set(dia, motivo ?? "Cerrado");
    }
  }

  const paraTurnos = elegidas.map(({ id, estado }) => ({ id, estado, precioFeriado: tarifas.get(id)?.precioFeriado ?? null, tarifas: tarifas.get(id)?.tarifas ?? [] }));
  const dias: DiaTurnos[] = [];
  for (let fecha = desdeFecha; fecha <= hastaFecha; fecha = sumarDias(fecha, 1)) {
    dias.push(calcularTurnos({ fecha, horario, canchas: paraTurnos, feriados: abiertos, cierres, bloqueos, reservas }));
  }
  return dias;
}
