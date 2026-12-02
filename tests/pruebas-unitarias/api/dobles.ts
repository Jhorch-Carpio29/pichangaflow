import type { EstadoEmpresa } from "@pichangaflow/shared";
import type { Dependencias } from "../../../apps/api/src/application/dependencias";
import type { Usuario } from "../../../apps/api/src/domain/acceso/reglas";
import type { Empresa } from "../../../apps/api/src/domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";

const PLAN_ID = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";

export const ADMIN: Usuario = {
  id: "9a1c7c20-52c4-4b4d-8e0f-111111111111",
  correo: "admin@ejemplo.pe",
  nombre: "Admin Ejemplo",
  hashClave: "hash:clave-correcta",
  esAdminGlobal: true,
};

type Opciones = { usuarios?: Usuario[]; falloBase?: boolean };

/** Dependencias en memoria para probar reglas y rutas sin red ni base de datos. */
export function crearDobles({ usuarios = [ADMIN], falloBase = false }: Opciones = {}) {
  const empresas = new Map<string, Empresa>();
  const sesiones = new Map<string, { usuario: Usuario; venceEn: Date }>();
  const intentos: { correo: string; ip: string }[] = [];
  const auditoria: { accion: string }[] = [];
  const estado = { falloBase, basesPreparadas: [] as string[], cerrada: false };

  const guardar = (empresa: Empresa) => {
    empresas.set(empresa.id, empresa);
    return empresa;
  };

  const deps: Dependencias = {
    usuarios: { buscarPorCorreo: async (correo) => usuarios.find((usuario) => usuario.correo === correo) ?? null },
    sesiones: {
      crear: async ({ hashToken, usuarioId, venceEn }) => {
        const usuario = usuarios.find(({ id }) => id === usuarioId);
        if (usuario) sesiones.set(hashToken, { usuario, venceEn });
      },
      buscarUsuarioVigente: async (hashToken, ahora) => {
        const sesion = sesiones.get(hashToken);
        return sesion && sesion.venceEn > ahora ? sesion.usuario : null;
      },
      eliminar: async (hashToken) => void sesiones.delete(hashToken),
    },
    intentos: {
      contar: async ({ correo, ip }) => intentos.filter((intento) => intento.correo === correo || intento.ip === ip).length,
      registrar: async (intento) => void intentos.push(intento),
      limpiar: async (correo) => {
        for (let i = intentos.length - 1; i >= 0; i -= 1) if (intentos[i]?.correo === correo) intentos.splice(i, 1);
      },
    },
    hash: {
      generar: async (clave) => `hash:${clave}`,
      verificar: async (clave, hash) => hash === `hash:${clave}`,
    },
    tokens: { nuevo: () => "token-de-prueba", huella: async (token) => `huella:${token}` },
    empresas: {
      listar: async (buscar) =>
        [...empresas.values()].filter((empresa) => !buscar || `${empresa.nombre} ${empresa.ruc} ${empresa.subdominio}`.includes(buscar)),
      buscarPorId: async (id) => empresas.get(id) ?? null,
      buscarPorSubdominio: async (subdominio) => [...empresas.values()].find((empresa) => empresa.subdominio === subdominio) ?? null,
      crear: async (datos) => {
        const lista = [...empresas.values()];
        if (lista.some((empresa) => empresa.subdominio === datos.subdominio)) {
          throw new ErrorDeNegocio("subdominio_duplicado", "Ese subdominio ya está en uso. Elige otro.");
        }
        if (lista.some((empresa) => empresa.ruc === datos.ruc)) {
          throw new ErrorDeNegocio("ruc_duplicado", "Ya existe una empresa con ese RUC.");
        }
        return guardar({
          ...datos,
          id: crypto.randomUUID(),
          estado: "preparando",
          plan: "Básico",
          creadoEn: new Date("2026-11-05T15:00:00.000Z"),
        });
      },
      actualizar: async (id, cambios) => guardar({ ...(empresas.get(id) as Empresa), ...cambios } as Empresa),
      cambiarEstado: async (id, nuevo: EstadoEmpresa) => guardar({ ...(empresas.get(id) as Empresa), estado: nuevo }),
    },
    planes: { listar: async () => [{ id: PLAN_ID, nombre: "Básico" }] },
    aprovisionador: {
      preparar: async (empresa) => {
        if (estado.falloBase) throw new Error("detalle-interno");
        estado.basesPreparadas.push(empresa.nombreBase);
      },
    },
    auditoria: { registrar: async ({ accion }) => void auditoria.push({ accion }) },
    cerrar: async () => {
      estado.cerrada = true;
    },
  };

  return { deps, intentos, auditoria, estado, empresas };
}

export const DATOS_EMPRESA = {
  nombre: "Canchas Lima",
  ruc: "20123456789",
  subdominio: "canchas-lima",
  planId: PLAN_ID,
};

export const ACTOR = { usuarioId: ADMIN.id, ip: "local" };
