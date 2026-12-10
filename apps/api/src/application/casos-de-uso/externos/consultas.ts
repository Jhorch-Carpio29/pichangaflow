import { DIAS_PRONOSTICO, esquemaContribuyente, esquemaHoraClima, esquemaPersonaConsultada, type ClimaDelDia, type Contribuyente, type PersonaConsultada, type Rol } from "@pichangaflow/shared";
import { z } from "zod";
import { CONSULTAS_AL_DIA } from "../../../domain/externos/documentos";
import { hoyEnLima, sumarDias } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { obtenerVistaPublica } from "../complejo/publico";

const DIA = 24 * 60 * 60;
const VIDA = { dni: DIA, ruc: 30 * DIA, clima: 60 * 60 } as const;
const NO_ENCONTRADO = "No lo encontramos: escríbelo a mano.";

type Deps = Pick<Dependencias, "documentos" | "cacheExterna" | "limiteConsultas">;

/** Quién consulta: el cliente tiene menos consultas para que nadie recorra DNIs ajenos. */
export type Consultante = { usuarioId: string; rol: Rol };

async function contarConsulta({ usuarioId, rol }: Consultante, deps: Deps, ahora: Date) {
  const limite = rol === "cliente" ? CONSULTAS_AL_DIA.cliente : CONSULTAS_AL_DIA.personal;
  if (!(await deps.limiteConsultas.contar(`consultas:${usuarioId}:${hoyEnLima(ahora)}`, limite, DIA))) {
    throw new ErrorDeNegocio("limite_consultas", "Llegaste al límite de consultas de hoy: escribe los datos a mano.");
  }
}

/** Lee la caché; si no está, cuenta la consulta, pregunta afuera y guarda solo lo encontrado. */
async function consultar<T>(clave: string, esquema: z.ZodType<T>, segundos: number, pedir: () => Promise<T | null>, quien: Consultante, deps: Deps, ahora: Date): Promise<T> {
  const guardado = esquema.safeParse(await deps.cacheExterna.leer(clave));
  if (guardado.success) return guardado.data;

  await contarConsulta(quien, deps, ahora);
  const encontrado = await pedir();
  if (!encontrado) throw new ErrorDeNegocio("documento_no_encontrado", NO_ENCONTRADO);

  await deps.cacheExterna.guardar(clave, encontrado, segundos);
  return encontrado;
}

/**
 * Nombre completo desde el DNI (RF-EXT-01). `completo` (solo el Admin de empresa, al registrar personal)
 * busca también dirección, ubigeo, fecha de nacimiento y sexo; a los clientes solo se les piden nombres y apellidos.
 */
export function consultarDni(numero: string, quien: Consultante, deps: Deps, completo = false, ahora = new Date()): Promise<PersonaConsultada> {
  const conFicha = completo && quien.rol === "admin_empresa";
  return consultar(`${conFicha ? "dni-completo" : "dni"}:${numero}`, esquemaPersonaConsultada, VIDA.dni, () => deps.documentos.dni(numero, conFicha), quien, deps, ahora);
}

/** Razón social, dirección, estado y condición desde el RUC (RF-EXT-02). */
export function consultarRuc(numero: string, quien: Consultante, deps: Deps, ahora = new Date()): Promise<Contribuyente> {
  return consultar(`ruc:${numero}`, esquemaContribuyente, VIDA.ruc, () => deps.documentos.ruc(numero), quien, deps, ahora);
}

type DepsClima = Pick<Dependencias, "clima" | "cacheExterna" | "complejoDe" | "canchasDe" | "horarioDe" | "cachePublica">;

/**
 * Pronóstico por hora del día para la ubicación del complejo (RF-EXT-04, RF-RES-08).
 * Sin ubicación, fuera de los 16 días o si Open-Meteo falla, responde sin horas: la reserva sigue igual.
 */
export async function climaDelDia(fecha: string, empresa: Empresa, deps: DepsClima, ahora = new Date()): Promise<ClimaDelDia> {
  const hoy = hoyEnLima(ahora);
  if (fecha < hoy || fecha > sumarDias(hoy, DIAS_PRONOSTICO - 1)) return { fecha, horas: [] };

  const clave = `clima:${empresa.id}:${fecha}`;
  const guardado = z.array(esquemaHoraClima).safeParse(await deps.cacheExterna.leer(clave));
  if (guardado.success) return { fecha, horas: guardado.data };

  const { latitud, longitud } = await obtenerVistaPublica(empresa, deps);
  if (latitud === null || longitud === null) return { fecha, horas: [] };

  try {
    const horas = await deps.clima.porHora(latitud, longitud, fecha);
    await deps.cacheExterna.guardar(clave, horas, VIDA.clima);
    return { fecha, horas };
  } catch (error) {
    console.warn("No se pudo leer el clima", error instanceof Error ? error.message : error);
    return { fecha, horas: [] };
  }
}
