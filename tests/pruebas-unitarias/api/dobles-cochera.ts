import type { ConfiguracionCochera } from "@pichangaflow/shared";
import type { EstadiaGuardada, RepositorioCochera } from "../../../apps/api/src/application/puertos/cochera";
import type { ReservaGuardada } from "../../../apps/api/src/application/puertos/reservas";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";
import type { cajaEnMemoria } from "./dobles-caja";

const hora = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Lima" });
const diaLima = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" });

/** La cochera en memoria: las mismas reglas que la base (llena, placa adentro, cobro en el turno). */
export function cocheraEnMemoria(reloj: { ahora: Date }, fuentes: { reservas: { reservas: ReservaGuardada[] }; caja: ReturnType<typeof cajaEnMemoria>; auditoria: { accion: string }[] }) {
  let configuracion: ConfiguracionCochera = { espacios: 0, tarifaHora: 0, horasGratis: 0, activa: false };
  const estadias: (Omit<EstadiaGuardada, "reserva" | "reservaPagada">)[] = [];

  const vista = (estadia: (typeof estadias)[number]): EstadiaGuardada => {
    const deReserva = fuentes.reservas.reservas.find(({ id }) => id === estadia.reservaId);
    return structuredClone({
      ...estadia,
      reserva: deReserva ? `${deReserva.cliente.nombre} · ${hora.format(deReserva.inicio)}` : null,
      reservaPagada: deReserva?.estado === "pagada",
    });
  };
  const adentro = () => estadias.filter(({ salida }) => salida === null);

  const repositorio: RepositorioCochera = {
    configuracion: async () => structuredClone(configuracion),
    configurar: async (datos) => {
      if (datos.espacios < adentro().length) throw new ErrorDeNegocio("accion_no_permitida", `Hay ${adentro().length} vehículos adentro: no puedes dejar menos espacios.`);
      configuracion = { ...datos };
      fuentes.auditoria.push({ accion: "cochera.configurar" });
    },
    adentro: async () => adentro().map(vista),
    buscar: async (id) => {
      const estadia = estadias.find((actual) => actual.id === id);
      return estadia ? vista(estadia) : null;
    },
    ingresar: async (datos) => {
      const yaHecha = estadias.find(({ id }) => id === datos.id);
      if (yaHecha) return { estadia: vista(yaHecha), nueva: false };
      if (!configuracion.activa) throw new ErrorDeNegocio("accion_no_permitida", "La cochera no está activa: el administrador la configura en Cochera.");
      if (adentro().length >= configuracion.espacios) throw new ErrorDeNegocio("accion_no_permitida", "La cochera está llena.");
      if (adentro().some(({ placa }) => placa === datos.placa)) throw new ErrorDeNegocio("accion_no_permitida", "Esa placa ya está adentro.");
      if (datos.reservaId) {
        const deHoy = fuentes.reservas.reservas.find(({ id, inicio, estado }) => id === datos.reservaId && diaLima.format(inicio) === datos.hoy && ["separada", "por_verificar", "pagada"].includes(estado));
        if (!deHoy) throw new ErrorDeNegocio("datos_invalidos", "Esa reserva no es de hoy.");
      }
      const estadia = { id: datos.id, placa: datos.placa, tipo: datos.tipo, reservaId: datos.reservaId, ingreso: new Date(reloj.ahora), salida: null, minutos: null, monto: null, medio: null };
      estadias.push(estadia);
      fuentes.auditoria.push({ accion: "cochera.ingreso" });
      return { estadia: vista(estadia), nueva: true };
    },
    salir: async (id, datos) => {
      const estadia = estadias.find((actual) => actual.id === id);
      if (!estadia) return null;
      if (estadia.salida) return { estadia: vista(estadia), nueva: false };
      const { minutos, monto } = datos.cobrar(vista(estadia), configuracion);
      const cerrar = () => {
        Object.assign(estadia, { salida: new Date(datos.ahora), minutos, monto, medio: monto > 0 ? datos.medio : null });
        fuentes.auditoria.push({ accion: "cochera.salida" });
        return { estadia: vista(estadia), nueva: true };
      };
      if (monto === 0) return cerrar();
      // Como en la base: el cobro entra al turno de quien registra la salida, en la misma transacción.
      return fuentes.caja.repositorio.enTurnoAbierto(datos.usuarioId, async (_turno, operaciones) => {
        await operaciones.agregarMovimiento({ tipo: "cochera", medio: datos.medio, monto, motivo: null, numeroOperacion: datos.numeroOperacion, creadoPor: datos.usuarioId });
        return cerrar();
      });
    },
  };
  return { repositorio, estadias };
}
