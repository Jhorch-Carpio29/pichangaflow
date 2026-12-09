import { AVISOS_POR_PAGINA, MAXIMO_SIN_LEER, type PaginaAvisos, type Rol, type TipoAviso } from "@pichangaflow/shared";
import { contenidoDe, paraDe, rolesQueVe, type DatosAviso, type DestinoAviso } from "../../../domain/avisos/avisos";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { Usuario } from "../../../domain/acceso/reglas";
import type { Dependencias } from "../../dependencias";
import type { Lector } from "../../puertos/avisos";

type Deps = Pick<Dependencias, "avisosDe" | "sala">;

export type ContextoAvisos = { empresa: Empresa; usuario: Usuario; rol: string };

const lectorDe = ({ usuario, rol }: ContextoAvisos): Lector => ({ usuarioId: usuario.id, roles: rolesQueVe(rol as Rol) });

/**
 * Deja un aviso en la campana y avisa en vivo solo a quien le toca (RF-NOT-03). Se llama después de
 * que el hecho quedó guardado: si el aviso falla, la operación no se deshace (FR-013).
 */
export async function notificar(empresa: Empresa, destino: DestinoAviso, tipo: TipoAviso, datos: DatosAviso, deps: Deps): Promise<void> {
  try {
    await deps.avisosDe(empresa).crear({ destino, tipo, ...contenidoDe(tipo, datos) });
    await deps.sala.avisar(empresa.id, { tipo: "avisos", para: paraDe(destino) });
  } catch (error) {
    console.error(`No se pudo crear el aviso ${tipo}`, error);
  }
}

export async function listarAvisos({ antesDe }: { antesDe?: number }, contexto: ContextoAvisos, deps: Deps): Promise<PaginaAvisos> {
  const filas = await deps.avisosDe(contexto.empresa).listar(lectorDe(contexto), { antesDe, limite: AVISOS_POR_PAGINA + 1 });
  return {
    avisos: filas.slice(0, AVISOS_POR_PAGINA).map(({ creadoEn, ...aviso }) => ({ ...aviso, creadoEn: creadoEn.toISOString() })),
    hayMas: filas.length > AVISOS_POR_PAGINA,
  };
}

export async function contarSinLeer(contexto: ContextoAvisos, deps: Deps): Promise<{ total: number }> {
  return { total: await deps.avisosDe(contexto.empresa).contarSinLeer(lectorDe(contexto), MAXIMO_SIN_LEER) };
}

/** Marca leído y avisa a las demás pestañas y equipos de la misma persona. */
export async function marcarLeido(id: number, contexto: ContextoAvisos, deps: Deps): Promise<void> {
  await deps.avisosDe(contexto.empresa).marcarLeido(lectorDe(contexto), id);
  await deps.sala.avisar(contexto.empresa.id, { tipo: "avisos", para: contexto.usuario.id });
}

export async function marcarTodo(contexto: ContextoAvisos, deps: Deps, ahora = new Date()): Promise<void> {
  await deps.avisosDe(contexto.empresa).marcarTodo(lectorDe(contexto), ahora);
  await deps.sala.avisar(contexto.empresa.id, { tipo: "avisos", para: contexto.usuario.id });
}
