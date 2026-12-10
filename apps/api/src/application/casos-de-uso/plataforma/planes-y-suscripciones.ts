import { formatearSoles, type DatosPlan, type NuevoPagoSuscripcion, type PagoSuscripcion, type PlanResumen, type Suscripcion } from "@pichangaflow/shared";
import { hoyEnLima, sumarDias } from "../../../domain/complejo/turnos";
import { ErrorDeNegocio } from "../../../domain/errores";
import { DIAS_AVISO_SUSCRIPCION, estadoSuscripcion, periodoDelPago } from "../../../domain/plataforma/plataforma";
import type { Dependencias, DireccionDe } from "../../dependencias";

type Actor = { usuarioId: string; ip: string };

/** Crea un plan con precio y límites (RF-AG-08). */
export async function crearPlan(datos: DatosPlan, actor: Actor, deps: Pick<Dependencias, "planes" | "auditoria">): Promise<PlanResumen> {
  const plan = await deps.planes.crear(datos);
  await deps.auditoria.registrar({ ...actor, accion: "plan.crear", despues: plan });
  return plan;
}

/** Cambia un plan. Si baja los límites, las empresas que ya los pasan conservan lo que tienen pero no agregan más. */
export async function editarPlan(id: string, datos: DatosPlan, actor: Actor, deps: Pick<Dependencias, "planes" | "auditoria">): Promise<PlanResumen> {
  const antes = (await deps.planes.listar()).find((plan) => plan.id === id);
  const despues = antes ? await deps.planes.editar(id, datos) : null;
  if (!despues) throw new ErrorDeNegocio("recurso_no_encontrado", "Ese plan ya no existe.");
  await deps.auditoria.registrar({ ...actor, accion: "plan.editar", antes, despues });
  return despues;
}

/** Hasta cuándo está pagada cada empresa y en qué estado (RF-AG-09). */
export async function listarSuscripciones(deps: Pick<Dependencias, "plataforma">, ahora = new Date()): Promise<Suscripcion[]> {
  const hoy = hoyEnLima(ahora);
  return (await deps.plataforma.suscripciones()).map((suscripcion) => ({ ...suscripcion, estado: estadoSuscripcion(suscripcion.pagadaHasta, hoy) }));
}

export async function pagosDe(empresaId: string, deps: Pick<Dependencias, "plataforma" | "empresas">): Promise<PagoSuscripcion[]> {
  if (!(await deps.empresas.buscarPorId(empresaId))) throw new ErrorDeNegocio("empresa_no_encontrada", "Esa empresa no existe.");
  return deps.plataforma.pagos(empresaId);
}

/** Registra un pago hecho fuera del sistema y corre el vencimiento (desde el vencimiento vigente o desde hoy). */
export async function registrarPagoSuscripcion(
  empresaId: string,
  pago: NuevoPagoSuscripcion,
  actor: Actor,
  deps: Pick<Dependencias, "plataforma" | "auditoria">,
  ahora = new Date(),
): Promise<PagoSuscripcion> {
  const hoy = hoyEnLima(ahora);
  const guardado = await deps.plataforma.registrarPago({ ...pago, empresaId, registradoPor: actor.usuarioId }, (pagadaHasta) => periodoDelPago(pagadaHasta, hoy, pago.meses));
  if (!guardado) throw new ErrorDeNegocio("empresa_no_encontrada", "Esa empresa no existe.");
  await deps.auditoria.registrar({ ...actor, accion: "suscripcion.pago", despues: { empresaId, ...guardado } });
  return guardado;
}

/**
 * Tarea diaria: avisa por correo a los admins activos de cada empresa que vence en 7 días.
 * Cada vencimiento se avisa una sola vez aunque la tarea se repita.
 */
export async function avisarVencimientos(direccionDe: DireccionDe, deps: Pick<Dependencias, "plataforma" | "membresias" | "correo">, ahora = new Date()): Promise<number> {
  const vence = sumarDias(hoyEnLima(ahora), DIAS_AVISO_SUSCRIPCION);
  let avisadas = 0;

  for (const { empresaId, nombre, subdominio, precioMensual } of await deps.plataforma.vencenEl(vence)) {
    if (!(await deps.plataforma.marcarAvisada(empresaId, vence))) continue;
    const admins = (await deps.membresias.listarPersonal(empresaId)).filter((persona) => persona.rol === "admin_empresa" && persona.activa);
    const monto = precioMensual > 0 ? ` La mensualidad de tu plan es ${formatearSoles(precioMensual)}.` : "";

    for (const admin of admins) {
      await deps.correo.enviar({
        para: admin.correo,
        asunto: `Tu suscripción de ${nombre} vence en ${DIAS_AVISO_SUSCRIPCION} días`,
        texto: `Hola, ${admin.nombre}. La suscripción de ${nombre} a PichangaFlow vence el ${vence}.${monto} Para renovarla, comunícate con PichangaFlow.`,
        enlace: `${direccionDe(subdominio)}/panel`,
        textoBoton: "Ir a mi panel",
      });
    }
    avisadas += 1;
  }
  return avisadas;
}
