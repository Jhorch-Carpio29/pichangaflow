import type { Usuario } from "../../../domain/acceso/reglas";
import { hoyEnLima, sumarDias } from "../../../domain/complejo/turnos";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { Dependencias } from "../../dependencias";

/** Quién hace el cambio y en qué empresa. */
export type Contexto = { empresa: Empresa; usuario: Usuario };

/** Cada cambio de configuración queda en la auditoría de la empresa (FR-020) y renueva la copia pública. */
export async function registrarCambio(
  { empresa, usuario }: Contexto,
  accion: string,
  cambio: { antes?: unknown; despues?: unknown },
  deps: Pick<Dependencias, "complejoDe" | "cachePublica">,
) {
  await deps.complejoDe(empresa).auditar({ usuarioId: usuario.id, accion, ...cambio });
  await deps.cachePublica.olvidar(empresa.id);
}

/** Días por delante cuya disponibilidad guardada en caché se borra cuando cambia todo el complejo. */
const DIAS_EN_CACHE = 90;

/**
 * Lo que cambia los turnos (horario, tarifas, canchas, cierres, feriados y bloqueos) llega en vivo
 * al mapa (RF-NOT-01). Con `fechas`, solo esos días; sin ellas, todos los días.
 */
export async function avisarDisponibilidad(
  empresa: Empresa,
  deps: Pick<Dependencias, "cacheDisponibilidad" | "sala">,
  fechas?: readonly string[],
  ahora = new Date(),
) {
  const hoy = hoyEnLima(ahora);
  await deps.cacheDisponibilidad.olvidar(empresa.id, fechas ?? Array.from({ length: DIAS_EN_CACHE }, (_, dia) => sumarDias(hoy, dia)));

  if (!fechas) return deps.sala.avisar(empresa.id, { tipo: "disponibilidad" });
  for (const fecha of fechas) await deps.sala.avisar(empresa.id, { tipo: "disponibilidad", fecha });
}

/** Los días de Lima que toca un rango de horas, incluido el anterior por los turnos que pasan la medianoche. */
export function diasDelRango(inicio: Date, fin: Date): string[] {
  const ultimo = hoyEnLima(new Date(fin.getTime() - 1));
  const dias: string[] = [];
  for (let dia = sumarDias(hoyEnLima(inicio), -1); dia <= ultimo; dia = sumarDias(dia, 1)) dias.push(dia);
  return dias;
}
