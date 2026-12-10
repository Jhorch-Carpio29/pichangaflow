import type { PagoSuscripcion, PlanResumen } from "@pichangaflow/shared";
import type { EventoAuditoria, RepositorioPlanes } from "../../../apps/api/src/application/puertos/empresas";
import type { RepositorioPlataforma } from "../../../apps/api/src/application/puertos/plataforma";
import type { Empresa } from "../../../apps/api/src/domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";

/** Un registro de la auditoría global tal como lo guarda la base. */
export type RegistroAuditado = EventoAuditoria & { id: number; creadoEn: Date };

export function planesEnMemoria(planIdInicial: string) {
  const planes: PlanResumen[] = [{ id: planIdInicial, nombre: "Básico", precioMensual: 9900, maxCanchas: 3, maxPersonal: 5 }];
  const duplicado = (nombre: string, id?: string) => {
    if (planes.some((plan) => plan.nombre === nombre && plan.id !== id)) throw new ErrorDeNegocio("plan_duplicado", "Ya existe un plan con ese nombre.");
  };
  const repositorio: RepositorioPlanes = {
    listar: async () => planes.map((plan) => ({ ...plan })),
    crear: async (datos) => {
      duplicado(datos.nombre);
      const plan = { ...datos, id: crypto.randomUUID() };
      planes.push(plan);
      return plan;
    },
    editar: async (id, datos) => {
      const indice = planes.findIndex((plan) => plan.id === id);
      if (indice < 0) return null;
      duplicado(datos.nombre, id);
      planes[indice] = { ...datos, id };
      return planes[indice];
    },
  };
  return { repositorio, planes };
}

/** La base de control en memoria para el Admin Global, con las mismas reglas que la de verdad. */
export function plataformaEnMemoria(fuentes: {
  empresas: Map<string, Empresa>;
  planes: PlanResumen[];
  auditoria: RegistroAuditado[];
  usoFilas: Map<string, number>;
  usuarios: { id: string; nombre: string }[];
}) {
  const actividad = new Map<string, { reservas: number; ventas: number }>();
  const pagadaHasta = new Map<string, string>();
  const pagos: (PagoSuscripcion & { empresaId: string })[] = [];
  const avisadas = new Set<string>();
  const estado = { falla: false };

  const cifras = (empresaId: string, desde: string, hasta: string) => {
    let reservas = 0;
    let ventas = 0;
    let mensajes = 0;
    for (const [clave, valor] of actividad) {
      const [id, fecha] = clave.split("|") as [string, string];
      if (id === empresaId && fecha >= desde && fecha <= hasta) {
        reservas += valor.reservas;
        ventas += valor.ventas;
      }
    }
    for (const [clave, valor] of fuentes.usoFilas) {
      const [id, quien, fecha] = clave.split("|") as [string, string, string];
      if (id === empresaId && quien === "*" && fecha >= desde && fecha <= hasta) mensajes += valor;
    }
    return { reservas, ventas, mensajes };
  };

  const sinEmpresa = ({ id, monto, meses, medio, nota, desde, hasta, creadoEn }: PagoSuscripcion): PagoSuscripcion => ({ id, monto, meses, medio, nota, desde, hasta, creadoEn });
  const planDe = (empresa: Empresa) => fuentes.planes.find((plan) => plan.id === empresa.planId);

  const repositorio: RepositorioPlataforma = {
    sumarActividad: async (empresaId, fecha, { reservas = 0, ventas = 0 }) => {
      if (estado.falla) throw new Error("La base de control no responde");
      const actual = actividad.get(`${empresaId}|${fecha}`) ?? { reservas: 0, ventas: 0 };
      actividad.set(`${empresaId}|${fecha}`, { reservas: actual.reservas + reservas, ventas: actual.ventas + ventas });
    },
    actividad: async (hoy, inicioMes) =>
      [...fuentes.empresas.values()]
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((empresa) => ({ id: empresa.id, nombre: empresa.nombre, subdominio: empresa.subdominio, estado: empresa.estado, hoy: cifras(empresa.id, hoy, hoy), mes: cifras(empresa.id, inicioMes, hoy) })),
    altasFallidas: async (desde) =>
      fuentes.auditoria
        .filter(({ accion, creadoEn }) => accion === "empresa.alta_fallida" && creadoEn >= desde)
        .map(({ id, despues, creadoEn }) => ({ id, empresa: (despues as { nombre?: string } | undefined)?.nombre ?? null, creadoEn }))
        .reverse(),
    auditoria: async ({ acciones, desde, hasta, antesDe, tamano }) =>
      fuentes.auditoria
        .filter(({ accion, creadoEn, id }) => (!acciones || acciones.includes(accion)) && (!desde || creadoEn >= desde) && (!hasta || creadoEn < hasta) && (!antesDe || id < antesDe))
        .reverse()
        .slice(0, tamano)
        .map(({ id, usuarioId, accion, antes, despues, ip, creadoEn }) => ({
          id,
          usuario: fuentes.usuarios.find((usuario) => usuario.id === usuarioId)?.nombre ?? null,
          accion,
          antes: antes ?? null,
          despues: despues ?? null,
          ip,
          creadoEn,
        })),
    suscripciones: async () =>
      [...fuentes.empresas.values()].map((empresa) => ({
        empresaId: empresa.id,
        nombre: empresa.nombre,
        estadoEmpresa: empresa.estado,
        plan: planDe(empresa)?.nombre ?? empresa.plan,
        precioMensual: planDe(empresa)?.precioMensual ?? 0,
        pagadaHasta: pagadaHasta.get(empresa.id) ?? null,
      })),
    pagos: async (empresaId) => pagos.filter((pago) => pago.empresaId === empresaId).map(sinEmpresa),
    registrarPago: async ({ empresaId, monto, meses, medio, nota }, periodo) => {
      if (!fuentes.empresas.has(empresaId)) return null;
      const { desde, hasta } = periodo(pagadaHasta.get(empresaId) ?? null);
      const pago = { id: crypto.randomUUID(), empresaId, monto, meses, medio, nota: nota || null, desde, hasta, creadoEn: new Date().toISOString() };
      pagos.unshift(pago);
      pagadaHasta.set(empresaId, hasta);
      return sinEmpresa(pago);
    },
    vencenEl: async (fecha) =>
      [...fuentes.empresas.values()]
        .filter((empresa) => empresa.estado === "activa" && pagadaHasta.get(empresa.id) === fecha && !avisadas.has(`${empresa.id}|${fecha}`))
        .map((empresa) => ({ empresaId: empresa.id, nombre: empresa.nombre, subdominio: empresa.subdominio, precioMensual: planDe(empresa)?.precioMensual ?? 0 })),
    marcarAvisada: async (empresaId, vence) => {
      if (avisadas.has(`${empresaId}|${vence}`)) return false;
      avisadas.add(`${empresaId}|${vence}`);
      return true;
    },
  };
  return { repositorio, actividad, pagadaHasta, pagos, estado };
}
