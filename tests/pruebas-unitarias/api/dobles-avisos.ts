import type { CambioPerfil } from "@pichangaflow/shared";
import type { AvisoGuardado, Lector, NuevoAviso, RepositorioAvisos } from "../../../apps/api/src/application/puertos/avisos";
import type { ComplejoGuardado, DatosDeCliente, FilaHistorialGuardada, RepositorioCuenta } from "../../../apps/api/src/application/puertos/cuenta";
import type { CanchaGuardada } from "../../../apps/api/src/application/puertos/complejo";
import type { ReservaGuardada } from "../../../apps/api/src/application/puertos/reservas";
import type { Usuario } from "../../../apps/api/src/domain/acceso/reglas";
import { NOMBRE_ELIMINADO } from "../../../apps/api/src/domain/cuenta/cuenta";

type AvisoEnMemoria = NuevoAviso & { id: number; creadoEn: Date };

/** Campana en memoria con la misma regla de visibilidad y lectura que la base. */
export function avisosEnMemoria(reloj: { ahora: Date }, fuentes: { reservas: () => ReservaGuardada[]; canchas: () => CanchaGuardada[] }) {
  const avisos: AvisoEnMemoria[] = [];
  const lecturas = new Set<string>();
  const marcas = new Map<string, Date>();
  const recordadas = new Map<string, number>();
  let siguiente = 1;

  const visible = (aviso: AvisoEnMemoria, { usuarioId, roles }: Lector) =>
    "usuarioId" in aviso.destino ? aviso.destino.usuarioId === usuarioId : roles.includes(aviso.destino.rol);
  // Como en la base: "marcar todo" cubre lo creado hasta ese instante, incluido.
  const sinLeer = (aviso: AvisoEnMemoria, { usuarioId }: Lector) =>
    aviso.creadoEn > (marcas.get(usuarioId) ?? new Date(0)) && !lecturas.has(`${aviso.id}|${usuarioId}`);

  const repositorio: RepositorioAvisos = {
    crear: async (nuevo) => {
      avisos.push({ ...nuevo, id: siguiente++, creadoEn: new Date(reloj.ahora) });
    },
    listar: async (lector, { antesDe, limite }) =>
      avisos
        .filter((aviso) => visible(aviso, lector) && (!antesDe || aviso.id < antesDe))
        .sort((a, b) => b.id - a.id)
        .slice(0, limite)
        .map((aviso): AvisoGuardado => ({ id: aviso.id, tipo: aviso.tipo, texto: aviso.texto, enlace: aviso.enlace, creadoEn: aviso.creadoEn, leido: !sinLeer(aviso, lector) })),
    contarSinLeer: async (lector, maximo) => Math.min(maximo, avisos.filter((aviso) => visible(aviso, lector) && sinLeer(aviso, lector)).length),
    marcarLeido: async (lector, id) => {
      const aviso = avisos.find((actual) => actual.id === id);
      if (aviso && visible(aviso, lector)) lecturas.add(`${id}|${lector.usuarioId}`);
    },
    marcarTodo: async ({ usuarioId }, hasta) => {
      marcas.set(usuarioId, new Date(Math.max(hasta.getTime(), marcas.get(usuarioId)?.getTime() ?? 0)));
    },
    tomarPorRecordar: async (desde, hasta) =>
      fuentes
        .reservas()
        .filter((reserva) => reserva.estado === "pagada" && reserva.cliente.correo && reserva.inicio >= desde && reserva.inicio <= hasta && recordadas.get(reserva.id) !== reserva.inicio.getTime())
        .map((reserva) => {
          recordadas.set(reserva.id, reserva.inicio.getTime());
          return {
            reservaId: reserva.id,
            usuarioId: reserva.cliente.usuarioId,
            correo: reserva.cliente.correo as string,
            nombre: reserva.cliente.nombre,
            cancha: fuentes.canchas().find(({ id }) => id === reserva.canchaId)?.nombre ?? "Cancha",
            inicio: reserva.inicio,
            fin: reserva.fin,
          };
        }),
    borrarAntesDe: async (fecha) => {
      const antes = avisos.length;
      for (let i = avisos.length - 1; i >= 0; i--) if ((avisos[i] as AvisoEnMemoria).creadoEn < fecha) avisos.splice(i, 1);
      return antes - avisos.length;
    },
  };

  return { avisos, repositorio };
}

/** Lo del cliente dentro de una empresa, sobre el doble de reservas. */
export function clienteEnMemoria(fuentes: { reservas: () => ReservaGuardada[]; canchas: () => CanchaGuardada[] }, opciones: { falla?: boolean } = {}) {
  const estado = { falla: opciones.falla ?? false, anonimizados: [] as string[], eventosPendientes: [] as { usuarioId: string; detalle: string; inicio: string }[] };
  const nombre = (id: string) => fuentes.canchas().find((cancha) => cancha.id === id)?.nombre ?? "Cancha";
  const deUsuario = (usuarioId: string) => fuentes.reservas().filter((reserva) => reserva.cliente.usuarioId === usuarioId);

  const repositorio: DatosDeCliente = {
    historial: async (usuarioId, { anio, antesDe, limite }) => {
      if (estado.falla) throw new Error("La base no responde");
      return deUsuario(usuarioId)
        .filter((reserva) => !anio || new Date(reserva.inicio.getTime() - 5 * 3_600_000).getUTCFullYear() === anio)
        .filter((reserva) => !antesDe || reserva.inicio < antesDe.inicio || (reserva.inicio.getTime() === antesDe.inicio.getTime() && reserva.id < antesDe.id))
        .sort((a, b) => b.inicio.getTime() - a.inicio.getTime() || b.id.localeCompare(a.id))
        .slice(0, limite)
        .map((reserva): FilaHistorialGuardada => ({
          id: reserva.id,
          cancha: nombre(reserva.canchaId),
          inicio: reserva.inicio,
          fin: reserva.fin,
          monto: reserva.monto,
          estado: reserva.estado,
          medio: reserva.pago?.medio ?? null,
        }));
    },
    pendientes: async (usuarioId, ahora) => [
      ...deUsuario(usuarioId)
        .filter((reserva) => ["separada", "por_verificar", "pagada"].includes(reserva.estado) && reserva.inicio > ahora)
        .map((reserva) => ({ detalle: `Reserva en ${nombre(reserva.canchaId)}`, inicio: reserva.inicio.toISOString() })),
      ...estado.eventosPendientes.filter((evento) => evento.usuarioId === usuarioId).map(({ detalle, inicio }) => ({ detalle, inicio })),
    ],
    exportar: async (usuarioId) => ({ reservas: deUsuario(usuarioId).map((reserva) => ({ id: reserva.id, monto: reserva.monto, estado: reserva.estado })), eventos: [], avisos: [] }),
    anonimizar: async (usuarioId, nuevoNombre) => {
      if (estado.falla) throw new Error("La base no responde");
      for (const reserva of deUsuario(usuarioId)) reserva.cliente = { ...reserva.cliente, nombre: nuevoNombre, correo: null, celular: null };
      estado.anonimizados.push(usuarioId);
    },
  };
  return { estado, repositorio };
}

/** La cuenta del cliente sobre la lista de usuarios de los dobles. */
export function cuentaEnMemoria(usuarios: Usuario[], fuentes: { enlacesDeCorreo: () => { usuarioId: string; dato: string | null; venceEn: Date; usadoEn: Date | null }[]; membresiaActiva: (usuarioId: string) => boolean; cerrarSesiones: (usuarioId: string) => void }) {
  const complejos: (ComplejoGuardado & { usuarioId: string })[] = [];
  const buscar = (id: string) => usuarios.find((usuario) => usuario.id === id && !usuario.correo.endsWith("@pichangaflow.invalid"));

  const repositorio: RepositorioCuenta = {
    perfil: async (usuarioId) => {
      const usuario = buscar(usuarioId);
      return usuario ? { nombre: usuario.nombre, correo: usuario.correo, dni: usuario.dni, celular: usuario.celular ?? null } : null;
    },
    guardarPerfil: async (usuarioId, { nombre, dni, celular }: CambioPerfil) => {
      const usuario = buscar(usuarioId);
      if (usuario) Object.assign(usuario, { nombre, dni, celular });
    },
    correoPendiente: async (usuarioId, ahora) => fuentes.enlacesDeCorreo().find((enlace) => enlace.usuarioId === usuarioId && !enlace.usadoEn && enlace.venceEn > ahora)?.dato ?? null,
    registrarComplejo: async (usuarioId, empresaId, ahora) => {
      const actual = complejos.find((fila) => fila.usuarioId === usuarioId && fila.empresaId === empresaId);
      if (actual) actual.reservoEn ??= ahora;
      else complejos.push({ usuarioId, empresaId, favorito: false, reservoEn: ahora });
    },
    complejos: async (usuarioId) => complejos.filter((fila) => fila.usuarioId === usuarioId).map(({ empresaId, favorito, reservoEn }) => ({ empresaId, favorito, reservoEn })),
    marcarFavorito: async (usuarioId, empresaId, favorito) => {
      const actual = complejos.find((fila) => fila.usuarioId === usuarioId && fila.empresaId === empresaId);
      if (actual) actual.favorito = favorito;
      else complejos.push({ usuarioId, empresaId, favorito, reservoEn: null });
    },
    tieneMembresiaActiva: async (usuarioId) => fuentes.membresiaActiva(usuarioId),
    eliminar: async (usuarioId, correoAnonimo) => {
      const usuario = usuarios.find(({ id }) => id === usuarioId);
      if (usuario) Object.assign(usuario, { correo: correoAnonimo, nombre: NOMBRE_ELIMINADO, dni: null, celular: null, hashClave: null, correoConfirmado: false });
      fuentes.cerrarSesiones(usuarioId);
      for (let i = complejos.length - 1; i >= 0; i--) if (complejos[i]?.usuarioId === usuarioId) complejos.splice(i, 1);
    },
  };
  return { complejos, repositorio };
}
