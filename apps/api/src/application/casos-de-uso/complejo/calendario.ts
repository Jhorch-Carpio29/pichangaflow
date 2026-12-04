import type { Bloqueo, Calendario, NuevoBloqueo } from "@pichangaflow/shared";
import { hoyEnLima } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import type { BloqueoGuardado } from "../../puertos/complejo";
import { avisarDisponibilidad, diasDelRango, registrarCambio, type Contexto } from "./cambios";

type Deps = Pick<Dependencias, "calendarioDe" | "feriados" | "canchasDe" | "complejoDe" | "cachePublica" | "cacheDisponibilidad" | "sala">;

export type ResultadoCarga = { anio: number; nuevos: number; error: string | null };

/**
 * Carga los feriados del año actual y del siguiente si aún no están (RF-EXT-03).
 * La corre una tarea programada cada día: si el servicio falla, lo intenta al día siguiente.
 */
export async function cargarFeriados(deps: Pick<Dependencias, "feriados" | "fuenteFeriados">, ahora = new Date()): Promise<ResultadoCarga[]> {
  const actual = Number(hoyEnLima(ahora).slice(0, 4));
  const resultados: ResultadoCarga[] = [];

  for (const anio of [actual, actual + 1]) {
    if ((await deps.feriados.entre(`${anio}-01-01`, `${anio}-12-31`)).length > 0) {
      resultados.push({ anio, nuevos: 0, error: null });
      continue;
    }

    try {
      resultados.push({ anio, nuevos: await deps.feriados.guardar(await deps.fuenteFeriados.delAnio(anio)), error: null });
    } catch (error) {
      resultados.push({ anio, nuevos: 0, error: error instanceof Error ? error.message : "Fallo desconocido" });
    }
  }

  return resultados;
}

/**
 * Feriados del año (y si el complejo abre cada uno) y sus cierres propios. Si los feriados
 * del año actual o del siguiente aún no se cargaron, los carga en ese momento.
 */
export async function obtenerCalendario(
  anio: number,
  empresa: Empresa,
  deps: Pick<Dependencias, "calendarioDe" | "feriados" | "fuenteFeriados">,
  ahora = new Date(),
): Promise<Calendario> {
  const actual = Number(hoyEnLima(ahora).slice(0, 4));
  let feriados = await deps.feriados.entre(`${anio}-01-01`, `${anio}-12-31`);

  if (feriados.length === 0 && (anio === actual || anio === actual + 1)) {
    await cargarFeriados(deps, ahora);
    feriados = await deps.feriados.entre(`${anio}-01-01`, `${anio}-12-31`);
  }

  const especiales = await deps.calendarioDe(empresa).diasEspecialesEntre(`${anio}-01-01`, `${anio}-12-31`);
  const cerrados = new Set(especiales.filter((dia) => dia.tipo === "feriado_cerrado").map((dia) => dia.fecha));

  return {
    anio,
    feriados: feriados.map(({ fecha, nombre }) => ({ fecha, nombre, abre: !cerrados.has(fecha) })),
    cierres: especiales.filter((dia) => dia.tipo === "cierre_propio").map(({ fecha, motivo }) => ({ fecha, motivo: motivo ?? "Cerrado" })),
  };
}

/** Un feriado abre con precio de feriado o cierra. Solo vale para feriados nacionales. */
export async function cambiarFeriado(fecha: string, abre: boolean, contexto: Contexto, deps: Deps): Promise<void> {
  const [feriado] = await deps.feriados.entre(fecha, fecha);
  if (!feriado) throw new ErrorDeNegocio("recurso_no_encontrado", "Esa fecha no es un feriado nacional.");

  await deps.calendarioDe(contexto.empresa).marcarFeriado(fecha, abre);
  await registrarCambio(contexto, abre ? "feriado.abrir" : "feriado.cerrar", { despues: { fecha, nombre: feriado.nombre } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps, [fecha]);
}

export async function agregarCierre(fecha: string, motivo: string, contexto: Contexto, deps: Deps, ahora = new Date()): Promise<void> {
  if (fecha < hoyEnLima(ahora)) throw new ErrorDeNegocio("datos_invalidos", "No puedes cerrar un día que ya pasó.");

  await deps.calendarioDe(contexto.empresa).agregarCierre(fecha, motivo);
  await registrarCambio(contexto, "cierre.agregar", { despues: { fecha, motivo } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps, [fecha]);
}

export async function quitarCierre(fecha: string, contexto: Contexto, deps: Deps): Promise<void> {
  if (!(await deps.calendarioDe(contexto.empresa).quitarCierre(fecha))) {
    throw new ErrorDeNegocio("recurso_no_encontrado", "Ese día no tenía un cierre propio.");
  }

  await registrarCambio(contexto, "cierre.quitar", { antes: { fecha } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps, [fecha]);
}

function aBloqueo({ id, canchaId, inicio, fin, motivo }: BloqueoGuardado): Bloqueo {
  return { id, canchaId, inicio: inicio.toISOString(), fin: fin.toISOString(), motivo };
}

/** Bloqueos que tocan el rango, del más próximo al más lejano. */
export async function listarBloqueos(desde: Date, hasta: Date, empresa: Empresa, deps: Pick<Deps, "calendarioDe">): Promise<Bloqueo[]> {
  return (await deps.calendarioDe(empresa).bloqueosEntre(desde, hasta)).map(aBloqueo);
}

/** Bloquea un rango de horas de una cancha o de todo el complejo (RF-CFG-07). */
export async function crearBloqueo(datos: NuevoBloqueo, contexto: Contexto, deps: Deps, ahora = new Date()): Promise<Bloqueo> {
  const inicio = new Date(datos.inicio);
  const fin = new Date(datos.fin);

  if (fin <= inicio) throw new ErrorDeNegocio("datos_invalidos", "El fin debe ser después del inicio.");
  if (fin <= ahora) throw new ErrorDeNegocio("datos_invalidos", "Ese horario ya pasó.");

  if (datos.canchaId && !(await deps.canchasDe(contexto.empresa).buscar(datos.canchaId))) {
    throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos esa cancha.");
  }

  const creado = await deps.calendarioDe(contexto.empresa).crearBloqueo({ canchaId: datos.canchaId, inicio, fin, motivo: datos.motivo, creadoPor: contexto.usuario.id });
  await registrarCambio(contexto, "bloqueo.crear", { despues: datos }, deps);
  await avisarDisponibilidad(contexto.empresa, deps, diasDelRango(inicio, fin));

  return aBloqueo(creado);
}

export async function quitarBloqueo(id: string, contexto: Contexto, deps: Deps): Promise<void> {
  if (!(await deps.calendarioDe(contexto.empresa).quitarBloqueo(id))) {
    throw new ErrorDeNegocio("recurso_no_encontrado", "Ese bloqueo ya no existe.");
  }

  await registrarCambio(contexto, "bloqueo.quitar", { antes: { id } }, deps);
  await avisarDisponibilidad(contexto.empresa, deps);
}
