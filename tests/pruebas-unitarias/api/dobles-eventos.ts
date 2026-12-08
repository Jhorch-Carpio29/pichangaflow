import type { Choque } from "@pichangaflow/shared";
import type { BloqueoGuardado, DiaEspecial } from "../../../apps/api/src/application/puertos/complejo";
import type { EntradaGuardada, RepositorioEntradas } from "../../../apps/api/src/application/puertos/entradas";
import type { Aprobacion, EventoGuardado, PagoEventoGuardado, RepositorioEventos } from "../../../apps/api/src/application/puertos/eventos";
import type { ReservaGuardada } from "../../../apps/api/src/application/puertos/reservas";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";
import { FORMA_CODIGO, generarCodigoEntrada, resultadoDeIngreso, validarEntradas } from "../../../apps/api/src/domain/eventos/entradas";
import { validarPago, validarTransicionEvento } from "../../../apps/api/src/domain/eventos/eventos";
import type { cajaEnMemoria } from "./dobles-caja";
import type { canchasEnMemoria, reservasEnMemoria } from "./dobles";

type Fuentes = {
  canchas: ReturnType<typeof canchasEnMemoria>;
  reservas: ReturnType<typeof reservasEnMemoria>;
  caja: ReturnType<typeof cajaEnMemoria>;
  calendario: { especiales: DiaEspecial[]; bloqueos: BloqueoGuardado[] };
  auditoria: { accion: string }[];
};

/** Eventos de una empresa en memoria, con las mismas reglas que la base: los días aprobados son reservas. */
export function eventosEnMemoria(reloj: { ahora: Date }, { canchas, reservas, caja, calendario, auditoria }: Fuentes) {
  const eventos: EventoGuardado[] = [];
  const pagos: PagoEventoGuardado[] = [];
  const tarifas = new Map<string, number | null>();
  const datos = { tarifaComplejo: null as number | null };
  /** De qué evento es cada reserva que aparta días. */
  const reservaDeEvento = new Map<string, string>();

  const activa = (reserva: ReservaGuardada) =>
    reserva.estado === "por_verificar" || reserva.estado === "pagada" || (reserva.estado === "separada" && (reserva.venceEn ?? reloj.ahora) > reloj.ahora);
  const nombreDe = (canchaId: string | null) => canchas.canchas.find((cancha) => cancha.id === canchaId)?.nombre ?? null;
  const buscar = (id: string) => eventos.find((evento) => evento.id === id);

  /** Los días aprobados son reservas pagadas de monto cero, una por cancha (como en la base). */
  const exigirLibres = (aprobacion: Aprobacion) => {
    const choca = reservas.reservas.some((otra) => aprobacion.canchaIds.includes(otra.canchaId) && activa(otra) && otra.inicio < aprobacion.fin && otra.fin > aprobacion.inicio);
    if (choca) throw new ErrorDeNegocio("turno_ocupado", "Alguien acaba de tomar esos días. Revisa los choques.");
  };
  const apartar = (evento: EventoGuardado, aprobacion: Aprobacion) => {
    for (const canchaId of aprobacion.canchaIds) {
      const id = crypto.randomUUID();
      reservaDeEvento.set(id, evento.id);
      reservas.reservas.push({
        id,
        canchaId,
        inicio: aprobacion.inicio,
        fin: aprobacion.fin,
        turnos: 1,
        monto: 0,
        estado: "pagada",
        venceEn: null,
        cliente: { usuarioId: null, nombre: evento.cliente.nombre, correo: null, celular: null },
        motivo: null,
        reprogramada: false,
        diferenciaPorCobrar: 0,
        creadaEn: new Date(reloj.ahora),
        pago: null,
        // El doble de reservas lo usa para mostrar el turno como "evento".
        ...({ eventoId: evento.id } as object),
      });
    }
  };

  /** Cancela, libera sus días y deja pendiente lo que haya que devolver (como la base). */
  const anular = (evento: EventoGuardado, motivo: string, devolver: number) => {
    Object.assign(evento, { estado: "cancelado", motivo, venceEn: null });
    for (const reserva of reservas.reservas) {
      if (reservaDeEvento.get(reserva.id) === evento.id && reserva.estado === "pagada") Object.assign(reserva, { estado: "cancelada", motivo });
    }
    if (devolver > 0) {
      const { inicio, fin } = { inicio: new Date(`${evento.primerDia}T05:00:00.000Z`), fin: new Date(`${evento.ultimoDia}T05:00:00.000Z`) };
      reservas.devoluciones.push({
        id: crypto.randomUUID(),
        reservaId: null,
        eventoId: evento.id,
        monto: devolver,
        estado: "pendiente",
        motivo,
        creadaEn: new Date(reloj.ahora),
        medio: null,
        hechaPor: null,
        hechaEn: null,
        reserva: { canchaId: null, inicio, fin: new Date(fin.getTime() + 86_400_000), clienteNombre: evento.cliente.nombre, clienteCelular: evento.contacto.celular },
      });
    }
  };

  const repositorio: RepositorioEventos = {
    canchasConTarifa: async () => canchas.canchas.map(({ id, nombre, estado }) => ({ id, nombre, estado, tarifaDia: tarifas.get(id) ?? null })),
    tarifaComplejo: async () => datos.tarifaComplejo,
    fijarTarifaCancha: async (id, tarifaDia) => {
      if (!canchas.canchas.some((cancha) => cancha.id === id)) return false;
      tarifas.set(id, tarifaDia);
      auditoria.push({ accion: "cancha.tarifa_dia" });
      return true;
    },
    fijarTarifaComplejo: async (tarifaDia) => {
      datos.tarifaComplejo = tarifaDia;
      auditoria.push({ accion: "politica.tarifa_complejo_dia" });
    },
    crear: async (nuevo) => {
      const { aprobacion } = nuevo;
      if (aprobacion) exigirLibres(aprobacion);
      const evento: EventoGuardado = {
        ...structuredClone(nuevo),
        id: crypto.randomUUID(),
        estado: aprobacion ? "aprobado" : "solicitado",
        canchas: nuevo.canchas.map(({ id, tarifaDia }) => ({ id, tarifaDia, nombre: nombreDe(id) ?? "" })),
        adelanto: aprobacion?.adelanto ?? null,
        pagado: 0,
        motivo: null,
        venceEn: aprobacion?.venceEn ?? null,
        aprobadoEn: aprobacion ? new Date(reloj.ahora) : null,
        creadoEn: new Date(reloj.ahora),
      };
      eventos.push(evento);
      if (aprobacion) apartar(evento, aprobacion);
      auditoria.push({ accion: aprobacion ? "evento.registrar" : "evento.solicitar" });
      return structuredClone(evento);
    },
    aprobar: async (id, aprobacion) => {
      const evento = buscar(id);
      if (!evento) return null;
      validarTransicionEvento(evento.estado, "aprobado");
      exigirLibres(aprobacion);
      Object.assign(evento, { estado: "aprobado", adelanto: aprobacion.adelanto, venceEn: aprobacion.venceEn, aprobadoEn: new Date(reloj.ahora) });
      apartar(evento, aprobacion);
      auditoria.push({ accion: "evento.aprobar" });
      return structuredClone(evento);
    },
    rechazar: async (id, { motivo }) => {
      const evento = buscar(id);
      if (!evento) return null;
      validarTransicionEvento(evento.estado, "rechazado");
      Object.assign(evento, { estado: "rechazado", motivo });
      auditoria.push({ accion: "evento.rechazar" });
      return structuredClone(evento);
    },
    buscar: async (id) => structuredClone(buscar(id) ?? null),
    listar: async (filtro) =>
      structuredClone(
        eventos
          .filter(
            (evento) =>
              (!filtro.estado || evento.estado === filtro.estado) &&
              (!filtro.usuarioId || evento.cliente.usuarioId === filtro.usuarioId) &&
              (!filtro.hasta || evento.primerDia <= filtro.hasta) &&
              (!filtro.desde || evento.ultimoDia >= filtro.desde),
          )
          .sort((a, b) => (filtro.usuarioId ? b.primerDia.localeCompare(a.primerDia) : a.primerDia.localeCompare(b.primerDia))),
      ),
    pagar: async (id, nuevo) => {
      const yaHecho = pagos.find((pago) => pago.id === nuevo.id);
      if (yaHecho) return { evento: structuredClone(buscar(yaHecho.eventoId) as EventoGuardado), pago: structuredClone(yaHecho), nuevo: false };
      // Como en la base: el pago entra al turno de quien cobra en la misma transacción.
      return caja.repositorio.enTurnoAbierto(nuevo.creadoPor, async ({ turno }, operaciones) => {
        const evento = buscar(id);
        if (!evento) return null;
        validarPago(evento.estado, evento.total, evento.pagado, nuevo.monto);
        await operaciones.agregarMovimiento({ tipo: "evento", medio: nuevo.medio, monto: nuevo.monto, motivo: null, numeroOperacion: nuevo.numeroOperacion, creadoPor: nuevo.creadoPor, eventoId: id });
        await operaciones.auditar({ usuarioId: nuevo.creadoPor, accion: "evento.pagar", despues: { eventoId: id, turnoId: turno.id, monto: nuevo.monto } });
        const pago: PagoEventoGuardado = { ...nuevo, eventoId: id, creadoEn: new Date(reloj.ahora) };
        pagos.push(pago);
        evento.pagado += nuevo.monto;
        if (evento.estado === "aprobado" && evento.pagado >= (evento.adelanto ?? 0)) Object.assign(evento, { estado: "confirmado", venceEn: null });
        auditoria.push({ accion: "evento.pagar" });
        return { evento: structuredClone(evento), pago: structuredClone(pago), nuevo: true };
      });
    },
    pagos: async (eventoId) => structuredClone(pagos.filter((pago) => pago.eventoId === eventoId)),
    pago: async (id) => structuredClone(pagos.find((pago) => pago.id === id) ?? null),
    cancelar: async (id, { motivo, devolucion }) => {
      const evento = buscar(id);
      if (!evento) return null;
      validarTransicionEvento(evento.estado, "cancelado");
      const monto = devolucion(structuredClone(evento));
      anular(evento, motivo, monto);
      auditoria.push({ accion: "evento.cancelar" });
      return { evento: structuredClone(evento), devolucion: monto };
    },
    vencer: async () => {
      const vencidos = eventos.filter((evento) => evento.estado === "aprobado" && evento.venceEn !== null && evento.venceEn <= reloj.ahora);
      for (const evento of vencidos) anular(evento, "No se pagó el adelanto a tiempo.", evento.pagado);
      return structuredClone(vencidos);
    },
    finalizar: async (hoy) => {
      const terminados = eventos.filter((evento) => evento.estado === "confirmado" && evento.ultimoDia < hoy);
      for (const evento of terminados) evento.estado = "finalizado";
      return structuredClone(terminados);
    },
    choques: async ({ canchaIds, inicio, fin, primerDia, ultimoDia, sinEvento }) => {
      const choques: Choque[] = [];
      for (const reserva of reservas.reservas) {
        const eventoId = reservaDeEvento.get(reserva.id);
        if (!canchaIds.includes(reserva.canchaId) || !activa(reserva) || reserva.inicio >= fin || reserva.fin <= inicio || (sinEvento && eventoId === sinEvento)) continue;
        choques.push({
          tipo: eventoId ? "evento" : "reserva",
          id: eventoId ?? reserva.id,
          canchaNombre: nombreDe(reserva.canchaId),
          inicio: reserva.inicio.toISOString(),
          fin: reserva.fin.toISOString(),
          detalle: eventoId ? `Evento de ${reserva.cliente.nombre}` : reserva.cliente.nombre,
        });
      }
      for (const dia of calendario.especiales) {
        if (dia.fecha >= primerDia && dia.fecha <= ultimoDia) {
          choques.push({ tipo: "cierre", id: dia.fecha, canchaNombre: null, inicio: `${dia.fecha}T05:00:00.000Z`, fin: `${dia.fecha}T05:00:00.000Z`, detalle: dia.motivo ?? "Día cerrado" });
        }
      }
      for (const bloqueo of calendario.bloqueos) {
        if (bloqueo.inicio < fin && bloqueo.fin > inicio && (bloqueo.canchaId === null || canchaIds.includes(bloqueo.canchaId))) {
          choques.push({ tipo: "bloqueo", id: bloqueo.id, canchaNombre: nombreDe(bloqueo.canchaId), inicio: bloqueo.inicio.toISOString(), fin: bloqueo.fin.toISOString(), detalle: bloqueo.motivo });
        }
      }
      return choques;
    },
    ajustarTotal: async (id, { total, motivo }) => {
      const evento = buscar(id);
      if (!evento) return null;
      if (!["solicitado", "aprobado", "confirmado"].includes(evento.estado)) throw new ErrorDeNegocio("transicion_invalida", "Este evento ya no se puede cambiar.");
      if (total < evento.pagado) throw new ErrorDeNegocio("accion_no_permitida", "El total no puede ser menor a lo ya pagado.");
      Object.assign(evento, { total, motivoAjuste: motivo });
      auditoria.push({ accion: "evento.ajustar_total" });
      return structuredClone(evento);
    },
  };

  const entradas: EntradaGuardada[] = [];
  /** De qué tipo es cada entrada (como `tipo_entrada_id`). */
  const tipoDe = new Map<string, string>();
  const tipos: { id: string; eventoId: string; nombre: string; cantidad: number }[] = [];
  const solicitudes = new Set<string>();
  const ingresos: { codigo: string; resultado: string; gariteroId: string }[] = [];

  /** Entradas de los conciertos con las mismas reglas que la base. */
  const repositorioEntradas: RepositorioEntradas = {
    generar: async (eventoId, { id, tipos: nuevos }) => {
      const evento = buscar(eventoId);
      if (!evento) return null;
      if (solicitudes.has(id)) return { nuevo: false };
      const delEvento = tipos.filter((tipo) => tipo.eventoId === eventoId);
      validarEntradas(evento, delEvento.reduce((suma, tipo) => suma + tipo.cantidad, 0), nuevos.reduce((suma, tipo) => suma + tipo.cantidad, 0));
      for (const { nombre, cantidad } of nuevos) {
        let tipo = delEvento.find((actual) => actual.nombre.toLowerCase() === nombre.toLowerCase());
        if (tipo) tipo.cantidad += cantidad;
        else tipos.push((tipo = { id: crypto.randomUUID(), eventoId, nombre, cantidad }));
        for (let i = 0; i < cantidad; i++) {
          const entradaId = crypto.randomUUID();
          tipoDe.set(entradaId, tipo.id);
          entradas.push({ id: entradaId, eventoId, tipo: tipo.nombre, codigo: generarCodigoEntrada(), estado: "valida", usadaEn: null, motivoAnulacion: null });
        }
      }
      solicitudes.add(id);
      auditoria.push({ accion: "entradas.generar" });
      return { nuevo: true };
    },
    listar: async (eventoId) =>
      entradas
        .filter((entrada) => entrada.eventoId === eventoId)
        .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.codigo.localeCompare(b.codigo))
        .map((entrada) => structuredClone(entrada)),
    anular: async (id, { motivo }) => {
      const entrada = entradas.find((actual) => actual.id === id);
      if (!entrada) return null;
      if (entrada.estado !== "valida") throw new ErrorDeNegocio("transicion_invalida", entrada.estado === "usada" ? "Esta entrada ya se usó en la puerta." : "Esta entrada ya está anulada.");
      Object.assign(entrada, { estado: "anulada", motivoAnulacion: motivo });
      auditoria.push({ accion: "entrada.anular" });
      return structuredClone(entrada);
    },
    conteo: async (eventoId) =>
      tipos
        .filter((tipo) => tipo.eventoId === eventoId)
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((tipo) => {
          const suyas = entradas.filter((entrada) => tipoDe.get(entrada.id) === tipo.id);
          return { nombre: tipo.nombre, cantidad: suyas.length, usadas: suyas.filter((e) => e.estado === "usada").length, anuladas: suyas.filter((e) => e.estado === "anulada").length };
        }),
    validar: async (codigo, { gariteroId, hoy, eventoEnPuerta }) => {
      const entrada = FORMA_CODIGO.test(codigo) ? entradas.find((actual) => actual.codigo === codigo) : undefined;
      const evento = entrada ? (buscar(entrada.eventoId) as EventoGuardado) : undefined;
      const resultado = entrada && evento ? resultadoDeIngreso(entrada, evento, hoy, eventoEnPuerta) : "no_existe";
      if (entrada && resultado === "valida") {
        Object.assign(entrada, { estado: "usada", usadaEn: new Date(reloj.ahora) });
        auditoria.push({ accion: "entrada.usar" });
      }
      ingresos.push({ codigo, resultado, gariteroId });
      return { resultado, entrada: entrada && evento ? { ...structuredClone(entrada), concierto: { clienteNombre: evento.cliente.nombre, primerDia: evento.primerDia } } : null };
    },
  };

  return { eventos, pagos, tarifas, datos, reservaDeEvento, repositorio, entradas, ingresos, repositorioEntradas };
}
