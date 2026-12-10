import { cocheraEnMemoria } from "./dobles-cochera";
import { reportesEnMemoria } from "./dobles-reportes";
import { avisosEnMemoria, clienteEnMemoria, cuentaEnMemoria } from "./dobles-avisos";
import { asistenteFalso, conocimientoEnMemoria, usoEnMemoria } from "./dobles-chatbot";
import { planesEnMemoria, plataformaEnMemoria, type RegistroAuditado } from "./dobles-plataforma";
import { eventosEnMemoria } from "./dobles-eventos";
import { POLITICAS_POR_DEFECTO, type EstadoEmpresa, type FichaPersonal, type Horario, type PerfilComplejo, type Politicas, type TarifasCancha } from "@pichangaflow/shared";
import type { Dependencias } from "../../../apps/api/src/application/dependencias";
import type { Correo, EnlaceGuardado } from "../../../apps/api/src/application/puertos/acceso";
import type {
  BloqueoGuardado,
  CambioAuditado,
  CanchaGuardada,
  DiaEspecial,
  FeriadoNacional,
  FotoGuardada,
  MedioPagoGuardado,
  RepositorioCanchas,
  RepositorioComplejo,
  RepositorioHorario,
  RepositorioPoliticas,
} from "../../../apps/api/src/application/puertos/complejo";
import type { Membresia, Usuario } from "../../../apps/api/src/domain/acceso/reglas";
import type { Empresa } from "../../../apps/api/src/domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../apps/api/src/domain/errores";
import { AlmacenEnMemoria } from "../../../apps/api/src/infrastructure/archivos/almacen-r2";
import { CacheEnMemoria } from "../../../apps/api/src/infrastructure/cache/cache-kv";
import { SalaEnMemoria } from "../../../apps/api/src/infrastructure/en-vivo/sala-empresa";
import type { DevolucionGuardada, RepositorioReservas, ReservaGuardada } from "../../../apps/api/src/application/puertos/reservas";
import { cajaEnMemoria, mostradorEnMemoria, tiendaEnMemoria } from "./dobles-caja";
import { externosEnMemoria } from "./dobles-externos";

const PLAN_ID = "4f4c9f3e-2d4e-4a1a-9c47-0b8a1f3c2d11";

export const ADMIN: Usuario = {
  id: "9a1c7c20-52c4-4b4d-8e0f-111111111111",
  correo: "admin@ejemplo.pe",
  nombre: "Admin Ejemplo",
  hashClave: "hash:clave-correcta",
  esAdminGlobal: true,
  correoConfirmado: true,
  dni: null,
};

/** Usuario común, sin rol de plataforma. */
export function usuarioDePrueba(correo: string, datos: Partial<Usuario> = {}): Usuario {
  return { ...ADMIN, id: crypto.randomUUID(), correo, nombre: correo.split("@")[0] ?? correo, esAdminGlobal: false, ...datos };
}

type Opciones = { usuarios?: Usuario[]; falloBase?: boolean };

/**
 * Reservas de una empresa en memoria, con la misma regla que el EXCLUDE de la base:
 * dos reservas activas de la misma cancha no se cruzan. `reloj.ahora` permite simular el paso del tiempo.
 */
export function reservasEnMemoria(reloj: { ahora: Date }, caja: ReturnType<typeof cajaEnMemoria> = cajaEnMemoria(reloj)) {
  const reservas: ReservaGuardada[] = [];
  const historial: { reservaId: string; de: string | null; a: string; usuarioId: string | null; motivo: string | null }[] = [];
  const devoluciones: DevolucionGuardada[] = [];

  const activa = (reserva: ReservaGuardada) =>
    reserva.estado === "por_verificar" || reserva.estado === "pagada" || (reserva.estado === "separada" && (reserva.venceEn ?? reloj.ahora) > reloj.ahora);
  const cruza = (canchaId: string, inicio: Date, fin: Date, salvo?: string) =>
    reservas.some((otra) => otra.id !== salvo && otra.canchaId === canchaId && activa(otra) && otra.inicio < fin && otra.fin > inicio);
  const buscar = (id: string) => reservas.find((reserva) => reserva.id === id);
  const cambiar = (reserva: ReservaGuardada, a: ReservaGuardada["estado"], usuarioId: string | null, motivo: string | null = null) => {
    historial.push({ reservaId: reserva.id, de: reserva.estado, a, usuarioId, motivo });
    reserva.estado = a;
  };

  const repositorio: RepositorioReservas = {
    activasEntre: async (desde, hasta) =>
      reservas
        .filter((reserva) => activa(reserva) && reserva.inicio < hasta && reserva.fin > desde)
        .map((reserva) => ({
          canchaId: reserva.canchaId,
          inicio: reserva.inicio,
          fin: reserva.fin,
          estado: (reserva as { eventoId?: string }).eventoId ? ("evento" as const) : (reserva.estado as "separada" | "por_verificar" | "pagada"),
        })),
    separar: async (nueva) => {
      for (const vieja of reservas) if (vieja.estado === "separada" && vieja.canchaId === nueva.canchaId && !activa(vieja)) cambiar(vieja, "vencida", null);
      if (cruza(nueva.canchaId, nueva.inicio, nueva.fin)) throw new ErrorDeNegocio("turno_ocupado", "Alguien acaba de tomar ese horario. Elige otro turno.");
      const reserva: ReservaGuardada = {
        ...nueva,
        id: crypto.randomUUID(),
        estado: "separada",
        motivo: null,
        reprogramada: false,
        diferenciaPorCobrar: 0,
        creadaEn: new Date(reloj.ahora),
        pago: null,
      };
      reservas.push(reserva);
      historial.push({ reservaId: reserva.id, de: null, a: "separada", usuarioId: nueva.cliente.usuarioId, motivo: null });
      return structuredClone(reserva);
    },
    reservarEnMostrador: async (nueva) => {
      const yaHecha = buscar(nueva.id);
      if (yaHecha) return { reserva: structuredClone(yaHecha), nueva: false };

      // Como en la base: el turno de caja queda bloqueado y todo se guarda junto o nada.
      return caja.repositorio.enTurnoAbierto(nueva.cobro.usuarioId, async ({ turno }, operaciones) => {
        for (const vieja of reservas) if (vieja.estado === "separada" && vieja.canchaId === nueva.canchaId && !activa(vieja)) cambiar(vieja, "vencida", null);
        if (cruza(nueva.canchaId, nueva.inicio, nueva.fin)) throw new ErrorDeNegocio("turno_ocupado", "Alguien acaba de tomar ese horario. Elige otro turno.");

        const { medio, numeroOperacion, usuarioId } = nueva.cobro;
        await operaciones.agregarMovimiento({ tipo: "reserva", medio, monto: nueva.monto, motivo: null, numeroOperacion, creadoPor: usuarioId, reservaId: nueva.id });
        await operaciones.auditar({ usuarioId, accion: "reserva.mostrador", despues: { reservaId: nueva.id, turnoId: turno.id, monto: nueva.monto, medio } });

        const reserva: ReservaGuardada = {
          id: nueva.id,
          canchaId: nueva.canchaId,
          inicio: nueva.inicio,
          fin: nueva.fin,
          turnos: nueva.turnos,
          monto: nueva.monto,
          estado: "pagada",
          venceEn: null,
          cliente: { usuarioId: null, nombre: nueva.cliente.nombre, correo: nueva.cliente.correo, celular: nueva.cliente.celular, dni: nueva.cliente.dni },
          motivo: null,
          reprogramada: false,
          diferenciaPorCobrar: 0,
          creadaEn: new Date(reloj.ahora),
          pago: { medio, monto: nueva.monto, capturaClave: null, numeroOperacion, estado: "confirmado", verificadoPor: usuarioId, verificadoEn: new Date(reloj.ahora), creadoEn: new Date(reloj.ahora) },
        };
        reservas.push(reserva);
        historial.push({ reservaId: reserva.id, de: null, a: "pagada", usuarioId, motivo: "Cobrada en mostrador" });
        return { reserva: structuredClone(reserva), nueva: true };
      });
    },
    buscar: async (id) => structuredClone(buscar(id) ?? null),
    deUsuario: async (usuarioId) => structuredClone(reservas.filter((reserva) => reserva.cliente.usuarioId === usuarioId).sort((a, b) => b.inicio.getTime() - a.inicio.getTime())),
    separadasVigentesDe: async (usuarioId) => reservas.filter((reserva) => reserva.cliente.usuarioId === usuarioId && reserva.estado === "separada" && activa(reserva)).length,
    registrarCaptura: async (id, datos, usuarioId) => {
      const reserva = buscar(id);
      if (!reserva || reserva.estado !== "separada" || !activa(reserva)) return null;
      cambiar(reserva, "por_verificar", usuarioId);
      reserva.venceEn = null;
      reserva.pago = { ...datos, estado: "por_verificar", verificadoPor: null, verificadoEn: null, creadoEn: new Date(reloj.ahora) };
      return structuredClone(reserva);
    },
    porVerificar: async () => structuredClone(reservas.filter((reserva) => reserva.estado === "por_verificar")),
    decidir: async (id, { estado, usuarioId, motivo }) => {
      const reserva = buscar(id);
      if (!reserva || reserva.estado !== "por_verificar") return null;
      cambiar(reserva, estado, usuarioId, motivo);
      reserva.motivo = motivo;
      if (reserva.pago) Object.assign(reserva.pago, { estado: estado === "pagada" ? "confirmado" : "rechazado", verificadoPor: usuarioId, verificadoEn: new Date(reloj.ahora) });
      return structuredClone(reserva);
    },
    cancelar: async (id, { usuarioId, motivo, devolucion }) => {
      const reserva = buscar(id);
      if (!reserva || !["separada", "por_verificar", "pagada"].includes(reserva.estado)) return null;
      cambiar(reserva, "cancelada", usuarioId, motivo);
      reserva.motivo = motivo;
      if (devolucion) {
        devoluciones.push({
          id: crypto.randomUUID(),
          reservaId: id,
          eventoId: null,
          monto: devolucion,
          estado: "pendiente",
          motivo,
          creadaEn: new Date(reloj.ahora),
          medio: null,
          hechaPor: null,
          hechaEn: null,
          reserva: { canchaId: reserva.canchaId, inicio: reserva.inicio, fin: reserva.fin, clienteNombre: reserva.cliente.nombre, clienteCelular: reserva.cliente.celular },
        });
      }
      return structuredClone(reserva);
    },
    reprogramar: async (id, { canchaId, inicio, fin, diferencia, usuarioId, cobro }) => {
      const mover = () => {
        const reserva = buscar(id);
        if (!reserva || reserva.estado !== "pagada" || reserva.reprogramada) return null;
        if (cruza(canchaId, inicio, fin, id)) throw new ErrorDeNegocio("turno_ocupado", "Alguien acaba de tomar ese horario. Elige otro turno.");
        Object.assign(reserva, { canchaId, inicio, fin, diferenciaPorCobrar: cobro && diferencia > 0 ? 0 : diferencia, reprogramada: true });
        historial.push({ reservaId: id, de: "pagada", a: "pagada", usuarioId, motivo: "Reprogramada" });
        return structuredClone(reserva);
      };
      if (!cobro || diferencia <= 0) return mover();

      // Como en la base: la diferencia entra al turno de quien cobra en la misma transacción.
      return caja.repositorio.enTurnoAbierto(cobro.usuarioId, async ({ turno }, operaciones) => {
        const movida = mover();
        if (!movida) return null;
        await operaciones.agregarMovimiento({ tipo: "diferencia", medio: cobro.medio, monto: diferencia, motivo: null, numeroOperacion: cobro.numeroOperacion, creadoPor: cobro.usuarioId, reservaId: id });
        await operaciones.auditar({ usuarioId: cobro.usuarioId, accion: "reserva.diferencia", despues: { reservaId: id, turnoId: turno.id, monto: diferencia, medio: cobro.medio } });
        return movida;
      });
    },
    marcarInasistencia: async (id, usuarioId) => {
      const reserva = buscar(id);
      if (!reserva || reserva.estado !== "pagada") return null;
      cambiar(reserva, "no_se_presento", usuarioId, "No se presentó");
      reserva.motivo = "No se presentó";
      return structuredClone(reserva);
    },
    devoluciones: async (estado) => structuredClone(devoluciones.filter((devolucion) => !estado || devolucion.estado === estado)),
    marcarDevolucionHecha: async (id, cobro) => {
      const devolucion = devoluciones.find((actual) => actual.id === id);
      if (!devolucion) return null;
      if (devolucion.estado === "hecha") throw new ErrorDeNegocio("accion_no_permitida", "Esta devolución ya se marcó como hecha.");
      const marcar = () => Object.assign(devolucion, { estado: "hecha", medio: cobro.medio, hechaPor: cobro.usuarioId, hechaEn: new Date(reloj.ahora) });

      if (cobro.medio !== "efectivo") marcar();
      else {
        await caja.repositorio.enTurnoAbierto(cobro.usuarioId, async (_actual, operaciones) => {
          await operaciones.agregarMovimiento({ tipo: "devolucion", medio: "efectivo", monto: -devolucion.monto, motivo: null, numeroOperacion: null, creadoPor: cobro.usuarioId, devolucionId: id });
          marcar();
        });
      }
      return structuredClone(devolucion);
    },
    vencerSeparaciones: async () => {
      const vencidas = reservas.filter((reserva) => reserva.estado === "separada" && !activa(reserva));
      for (const reserva of vencidas) cambiar(reserva, "vencida", null);
      return vencidas.map(({ id, inicio }) => ({ id, inicio }));
    },
    delRango: async (desde, hasta) =>
      structuredClone(reservas.filter((reserva) => (activa(reserva) || reserva.estado === "no_se_presento") && reserva.inicio < hasta && reserva.fin > desde)),
  };

  return { reservas, historial, devoluciones, repositorio };
}

/** Políticas y medios de pago de una empresa en memoria. */
export function politicasEnMemoria() {
  const datos = {
    politicas: { ...POLITICAS_POR_DEFECTO } as Politicas,
    medios: (["yape", "plin", "culqi"] as const).map((tipo): MedioPagoGuardado => ({ tipo, numero: null, titular: null, qrClave: null, activo: false })),
  };

  const repositorio: RepositorioPoliticas = {
    obtener: async () => ({ ...datos.politicas }),
    guardar: async (politicas) => {
      datos.politicas = { ...politicas };
    },
    mediosDePago: async () => structuredClone(datos.medios),
    guardarMedio: async (tipo, cambios) => {
      Object.assign(datos.medios.find((medio) => medio.tipo === tipo) ?? {}, cambios);
    },
    guardarQr: async (tipo, qrClave) => {
      Object.assign(datos.medios.find((medio) => medio.tipo === tipo) ?? {}, { qrClave });
    },
  };

  return { datos, repositorio };
}

/** Horario y tarifas de una empresa en memoria. Empieza con el horario por defecto. */
export function horarioEnMemoria() {
  const datos = {
    horario: { duracionTurno: 60, dias: ([1, 2, 3, 4, 5, 6, 7] as const).map((dia) => ({ dia, abre: true, apertura: "08:00", cierre: "23:00" })) } as Horario,
    tarifas: new Map<string, TarifasCancha>(),
  };
  const vacias: TarifasCancha = { tarifas: [], precioFeriado: null };

  const repositorio: RepositorioHorario = {
    obtenerHorario: async () => structuredClone(datos.horario),
    guardarHorario: async (horario) => {
      datos.horario = structuredClone(horario);
    },
    tarifasDe: async (canchaId) => structuredClone(datos.tarifas.get(canchaId) ?? vacias),
    guardarTarifas: async (canchaId, tarifas) => void datos.tarifas.set(canchaId, structuredClone(tarifas)),
    todasLasTarifas: async () => structuredClone(datos.tarifas),
  };

  return { datos, repositorio };
}

/** Las canchas de una empresa en memoria, con la misma regla de nombre único que la base. */
export function canchasEnMemoria() {
  const canchas: CanchaGuardada[] = [];
  const buscar = (id: string) => canchas.find((cancha) => cancha.id === id);
  const exigirNombreLibre = (nombre: string, id?: string) => {
    if (canchas.some((cancha) => cancha.id !== id && cancha.nombre.toLowerCase() === nombre.toLowerCase())) {
      throw new ErrorDeNegocio("cancha_duplicada", "Ya tienes una cancha con ese nombre. Usa otro.");
    }
  };

  const repositorio: RepositorioCanchas = {
    listar: async () => structuredClone(canchas),
    buscar: async (id) => structuredClone(buscar(id) ?? null),
    crear: async (datos, plano) => {
      exigirNombreLibre(datos.nombre);
      const cancha: CanchaGuardada = { ...datos, id: crypto.randomUUID(), estado: "activa", plano, fotos: [] };
      canchas.push(cancha);
      return structuredClone(cancha);
    },
    editar: async (id, datos) => {
      exigirNombreLibre(datos.nombre, id);
      Object.assign(buscar(id) ?? {}, datos);
    },
    cambiarEstado: async (id, estado) => {
      const cancha = buscar(id);
      if (cancha) cancha.estado = estado;
    },
    guardarPlano: async (posiciones) => {
      for (const { id, ...plano } of posiciones) {
        const cancha = buscar(id);
        if (cancha) cancha.plano = plano;
      }
    },
    agregarFoto: async (canchaId, clave) => {
      const cancha = buscar(canchaId) as CanchaGuardada;
      const foto = { id: crypto.randomUUID(), clave, orden: cancha.fotos.length + 1 };
      cancha.fotos.push(foto);
      return foto;
    },
    quitarFoto: async (canchaId, fotoId) => {
      const fotos = buscar(canchaId)?.fotos ?? [];
      const indice = fotos.findIndex((foto) => foto.id === fotoId);
      return indice < 0 ? null : (fotos.splice(indice, 1)[0]?.clave ?? null);
    },
  };

  return { canchas, repositorio };
}

/** La base de una empresa en memoria: perfil, fotos y auditoría. */
export function complejoEnMemoria(nombre: string) {
  const datos = {
    perfil: { nombre, descripcion: null, direccion: null, latitud: null, longitud: null, telefono: null, whatsapp: null, horarioAtencion: null, servicios: [] } as PerfilComplejo,
    fotos: [] as FotoGuardada[],
    auditoria: [] as CambioAuditado[],
  };

  const repositorio: RepositorioComplejo = {
    obtenerPerfil: async () => ({ ...datos.perfil }),
    guardarPerfil: async (perfil) => {
      datos.perfil = { ...perfil };
    },
    listarFotos: async () => [...datos.fotos].sort((a, b) => a.orden - b.orden),
    agregarFoto: async (clave) => {
      const foto = { id: crypto.randomUUID(), clave, orden: datos.fotos.length + 1 };
      datos.fotos.push(foto);
      return foto;
    },
    quitarFoto: async (id) => {
      const indice = datos.fotos.findIndex((foto) => foto.id === id);
      if (indice < 0) return null;
      return datos.fotos.splice(indice, 1)[0]?.clave ?? null;
    },
    ordenarFotos: async (ids) => {
      for (const foto of datos.fotos) foto.orden = ids.indexOf(foto.id) + 1;
    },
    auditar: async (cambio) => void datos.auditoria.push(cambio),
  };

  return { datos, repositorio };
}

/** Dependencias en memoria para probar reglas y rutas sin red ni base de datos. */
export function crearDobles({ usuarios: iniciales = [ADMIN], falloBase = false }: Opciones = {}) {
  const usuarios = [...iniciales];
  const empresas = new Map<string, Empresa>();
  const sesiones = new Map<string, { usuarioId: string; venceEn: Date; ambito: string }>();
  const membresias = new Map<string, Membresia & { ficha?: FichaPersonal }>();
  const enlaces = new Map<string, EnlaceGuardado>();
  const intentos: { correo: string; ip: string }[] = [];
  const auditoria: RegistroAuditado[] = [];
  const correos: Correo[] = [];
  const estado = { falloBase, basesPreparadas: [] as string[], cerrada: false, siguienteToken: 1 };
  const complejos = new Map<string, ReturnType<typeof complejoEnMemoria>>();
  const archivos = new AlmacenEnMemoria();
  const cachePublica = new CacheEnMemoria();
  const externos = externosEnMemoria();
  const complejoDe = (empresa: Empresa) => {
    if (!complejos.has(empresa.id)) complejos.set(empresa.id, complejoEnMemoria(empresa.nombre));
    return complejos.get(empresa.id) as ReturnType<typeof complejoEnMemoria>;
  };
  const horarios = new Map<string, ReturnType<typeof horarioEnMemoria>>();
  const horarioDe = (empresa: Empresa) => {
    if (!horarios.has(empresa.id)) horarios.set(empresa.id, horarioEnMemoria());
    return horarios.get(empresa.id) as ReturnType<typeof horarioEnMemoria>;
  };
  /** Reloj de las reservas: las pruebas lo adelantan para simular el vencimiento. */
  const reloj = { ahora: new Date() };
  const reservasPorEmpresa = new Map<string, ReturnType<typeof reservasEnMemoria>>();
  const reservasDe = (empresa: Empresa) => {
    if (!reservasPorEmpresa.has(empresa.id)) reservasPorEmpresa.set(empresa.id, reservasEnMemoria(reloj, cajaDe(empresa)));
    return reservasPorEmpresa.get(empresa.id) as ReturnType<typeof reservasEnMemoria>;
  };
  const cajasPorEmpresa = new Map<string, ReturnType<typeof cajaEnMemoria>>();
  const cajaDe = (empresa: Empresa) => {
    if (!cajasPorEmpresa.has(empresa.id)) cajasPorEmpresa.set(empresa.id, cajaEnMemoria(reloj));
    return cajasPorEmpresa.get(empresa.id) as ReturnType<typeof cajaEnMemoria>;
  };
  const mostradores = new Map<string, ReturnType<typeof mostradorEnMemoria>>();
  const mostradorDe = (empresa: Empresa) => {
    if (!mostradores.has(empresa.id)) mostradores.set(empresa.id, mostradorEnMemoria(reloj));
    return mostradores.get(empresa.id) as ReturnType<typeof mostradorEnMemoria>;
  };
  const tiendas = new Map<string, ReturnType<typeof tiendaEnMemoria>>();
  const tiendaDe = (empresa: Empresa) => {
    if (!tiendas.has(empresa.id)) tiendas.set(empresa.id, tiendaEnMemoria(reloj, cajaDe(empresa)));
    return tiendas.get(empresa.id) as ReturnType<typeof tiendaEnMemoria>;
  };
  const eventosPorEmpresa = new Map<string, ReturnType<typeof eventosEnMemoria>>();
  const eventosDe = (empresa: Empresa) => {
    if (!eventosPorEmpresa.has(empresa.id)) {
      eventosPorEmpresa.set(empresa.id, eventosEnMemoria(reloj, { canchas: canchasDe(empresa), reservas: reservasDe(empresa), caja: cajaDe(empresa), calendario, auditoria }));
    }
    return eventosPorEmpresa.get(empresa.id) as ReturnType<typeof eventosEnMemoria>;
  };
  const cocherasPorEmpresa = new Map<string, ReturnType<typeof cocheraEnMemoria>>();
  const cocheraDe = (empresa: Empresa) => {
    if (!cocherasPorEmpresa.has(empresa.id)) cocherasPorEmpresa.set(empresa.id, cocheraEnMemoria(reloj, { reservas: reservasDe(empresa), caja: cajaDe(empresa), auditoria }));
    return cocherasPorEmpresa.get(empresa.id) as ReturnType<typeof cocheraEnMemoria>;
  };
  const reportesPorEmpresa = new Map<string, ReturnType<typeof reportesEnMemoria>>();
  const reportesDe = (empresa: Empresa) => {
    if (!reportesPorEmpresa.has(empresa.id)) reportesPorEmpresa.set(empresa.id, reportesEnMemoria());
    return reportesPorEmpresa.get(empresa.id) as ReturnType<typeof reportesEnMemoria>;
  };
  const avisosPorEmpresa = new Map<string, ReturnType<typeof avisosEnMemoria>>();
  const fuentesDe = (empresa: Empresa) => ({ reservas: () => reservasDe(empresa).reservas, canchas: () => canchasDe(empresa).canchas });
  const avisosDe = (empresa: Empresa) => {
    if (!avisosPorEmpresa.has(empresa.id)) avisosPorEmpresa.set(empresa.id, avisosEnMemoria(reloj, fuentesDe(empresa)));
    return avisosPorEmpresa.get(empresa.id) as ReturnType<typeof avisosEnMemoria>;
  };
  const clientesPorEmpresa = new Map<string, ReturnType<typeof clienteEnMemoria>>();
  const clienteEn = (empresa: Empresa) => {
    if (!clientesPorEmpresa.has(empresa.id)) clientesPorEmpresa.set(empresa.id, clienteEnMemoria(fuentesDe(empresa)));
    return clientesPorEmpresa.get(empresa.id) as ReturnType<typeof clienteEnMemoria>;
  };
  const ia = asistenteFalso();
  const uso = usoEnMemoria();
  const planes = planesEnMemoria(PLAN_ID);
  const conocimientoGlobal = conocimientoEnMemoria();
  const plataforma = plataformaEnMemoria({ empresas, planes: planes.planes, auditoria, usoFilas: uso.filas, usuarios });
  const conocimientosPorEmpresa = new Map<string, ReturnType<typeof conocimientoEnMemoria>>();
  const conocimientoDe = (empresa: Empresa) => {
    if (!conocimientosPorEmpresa.has(empresa.id)) conocimientosPorEmpresa.set(empresa.id, conocimientoEnMemoria());
    return conocimientosPorEmpresa.get(empresa.id) as ReturnType<typeof conocimientoEnMemoria>;
  };
  const cuenta = cuentaEnMemoria(usuarios, {
    enlacesDeCorreo: () => [...enlaces.values()].filter(({ tipo }) => tipo === "cambio_correo"),
    membresiaActiva: (usuarioId) => [...membresias.entries()].some(([llave, { activa }]) => llave.startsWith(`${usuarioId}|`) && activa),
    cerrarSesiones: (usuarioId) => {
      for (const [hash, sesion] of sesiones) if (sesion.usuarioId === usuarioId) sesiones.delete(hash);
    },
  });
  const candados = new Map<string, string>();
  const disponibilidades = new Map<string, unknown>();
  const sala = new SalaEnMemoria();
  const politicasPorEmpresa = new Map<string, ReturnType<typeof politicasEnMemoria>>();
  const politicasDe = (empresa: Empresa) => {
    if (!politicasPorEmpresa.has(empresa.id)) politicasPorEmpresa.set(empresa.id, politicasEnMemoria());
    return politicasPorEmpresa.get(empresa.id) as ReturnType<typeof politicasEnMemoria>;
  };
  const calendario = { especiales: [] as DiaEspecial[], bloqueos: [] as BloqueoGuardado[] };
  const feriadosNacionales: FeriadoNacional[] = [];
  /** Nager.Date simulado: anota los años pedidos y puede fallar. */
  const fuente = { falla: false, pedidos: [] as number[] };
  const canchasPorEmpresa = new Map<string, ReturnType<typeof canchasEnMemoria>>();
  const canchasDe = (empresa: Empresa) => {
    if (!canchasPorEmpresa.has(empresa.id)) canchasPorEmpresa.set(empresa.id, canchasEnMemoria());
    return canchasPorEmpresa.get(empresa.id) as ReturnType<typeof canchasEnMemoria>;
  };

  const clave = (usuarioId: string, empresaId: string) => `${usuarioId}|${empresaId}`;
  const buscarUsuario = (id: string) => usuarios.find((usuario) => usuario.id === id) ?? null;
  const guardarEmpresa = (empresa: Empresa) => {
    empresas.set(empresa.id, empresa);
    return empresa;
  };

  const deps: Dependencias = {
    usuarios: {
      buscarPorCorreo: async (correo) => usuarios.find((usuario) => usuario.correo === correo) ?? null,
      buscarPorId: async (id) => buscarUsuario(id),
      crear: async ({ correo, nombre, hashClave, dni, correoConfirmado }) => {
        const usuario = usuarioDePrueba(correo, { nombre, hashClave, dni: dni ?? null, correoConfirmado });
        usuarios.push(usuario);
        return usuario;
      },
      cambiarClave: async (id, hashClave) => {
        const usuario = buscarUsuario(id);
        if (usuario) usuario.hashClave = hashClave;
      },
      confirmarCorreo: async (id) => {
        const usuario = buscarUsuario(id);
        if (usuario) usuario.correoConfirmado = true;
      },
      cambiarCorreo: async (id, correo) => {
        const usuario = buscarUsuario(id);
        if (usuario) Object.assign(usuario, { correo, correoConfirmado: true });
      },
    },
    sesiones: {
      crear: async ({ hashToken, ...datos }) => void sesiones.set(hashToken, datos),
      buscarVigente: async (hashToken, ahora) => {
        const sesion = sesiones.get(hashToken);
        const usuario = sesion ? buscarUsuario(sesion.usuarioId) : null;
        return sesion && usuario && sesion.venceEn > ahora ? { usuario, ambito: sesion.ambito } : null;
      },
      eliminar: async (hashToken) => void sesiones.delete(hashToken),
      eliminarDeUsuario: async (usuarioId, ambito, excepto) => {
        for (const [hash, sesion] of sesiones) {
          if (sesion.usuarioId === usuarioId && (!ambito || sesion.ambito === ambito) && hash !== excepto) sesiones.delete(hash);
        }
      },
    },
    membresias: {
      buscar: async (usuarioId, empresaId) => membresias.get(clave(usuarioId, empresaId)) ?? null,
      listarPersonal: async (empresaId) =>
        [...membresias.entries()]
          .filter(([llave]) => llave.endsWith(`|${empresaId}`))
          .map(([llave, { rol, activa, ficha }]) => {
            const usuario = buscarUsuario(llave.split("|")[0] ?? "") as Usuario;
            return { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, dni: usuario.dni, rol, activa, cuentaActivada: usuario.hashClave !== null, ficha: ficha ?? null };
          }),
      guardar: async ({ usuarioId, empresaId, rol, ficha }) => void membresias.set(clave(usuarioId, empresaId), { rol, activa: true, ficha: ficha ?? membresias.get(clave(usuarioId, empresaId))?.ficha }),
      cambiarActiva: async (usuarioId, empresaId, activa) => {
        const membresia = membresias.get(clave(usuarioId, empresaId));
        if (membresia) membresia.activa = activa;
      },
    },
    enlaces: {
      crear: async ({ hashToken, ...datos }) => {
        for (const [hash, enlace] of enlaces) {
          if (enlace.usuarioId === datos.usuarioId && enlace.tipo === datos.tipo && !enlace.usadoEn) enlaces.delete(hash);
        }
        enlaces.set(hashToken, { ...datos, dato: datos.dato ?? null, usadoEn: null });
      },
      buscar: async (hashToken) => enlaces.get(hashToken) ?? null,
      marcarUsado: async (hashToken, ahora) => {
        const enlace = enlaces.get(hashToken);
        if (!enlace || enlace.usadoEn) return false;
        enlace.usadoEn = ahora;
        return true;
      },
    },
    intentos: {
      contar: async ({ correo, ip }) => intentos.filter((intento) => intento.correo === correo || intento.ip === ip).length,
      registrar: async (intento) => void intentos.push(intento),
      limpiar: async (correo) => {
        for (let i = intentos.length - 1; i >= 0; i -= 1) if (intentos[i]?.correo === correo) intentos.splice(i, 1);
      },
    },
    hash: {
      generar: async (texto) => `hash:${texto}`,
      verificar: async (texto, hash) => hash === `hash:${texto}`,
    },
    tokens: {
      nuevo: () => `token-${estado.siguienteToken++}`,
      huella: async (token) => `huella:${token}`,
    },
    correo: { enviar: async (correo) => void correos.push(correo) },
    humano: { esHumano: async (token) => token !== "bot" },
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
        return guardarEmpresa({ ...datos, id: crypto.randomUUID(), estado: "preparando", plan: "Básico", maxCanchas: 3, maxPersonal: 5, logoClave: null, creadoEn: new Date("2026-11-05T15:00:00.000Z") });
      },
      actualizar: async (id, cambios) => guardarEmpresa({ ...(empresas.get(id) as Empresa), ...cambios } as Empresa),
      cambiarEstado: async (id, nuevo: EstadoEmpresa) => guardarEmpresa({ ...(empresas.get(id) as Empresa), estado: nuevo }),
      actualizarMarca: async (id, cambios) => guardarEmpresa({ ...(empresas.get(id) as Empresa), ...cambios }),
    },
    planes: planes.repositorio,
    aprovisionador: {
      preparar: async (empresa) => {
        if (estado.falloBase) throw new Error("detalle-interno");
        estado.basesPreparadas.push(empresa.nombreBase);
      },
    },
    auditoria: { registrar: async (evento) => void auditoria.push({ ...evento, id: auditoria.length + 1, creadoEn: new Date() }) },
    complejoDe: (empresa) => complejoDe(empresa).repositorio,
    canchasDe: (empresa) => canchasDe(empresa).repositorio,
    horarioDe: (empresa) => horarioDe(empresa).repositorio,
    politicasDe: (empresa) => politicasDe(empresa).repositorio,
    reservasDe: (empresa) => reservasDe(empresa).repositorio,
    cajaDe: (empresa) => cajaDe(empresa).repositorio,
    mostradorDe: (empresa) => mostradorDe(empresa).repositorio,
    tiendaDe: (empresa) => tiendaDe(empresa).repositorio,
    eventosDe: (empresa) => eventosDe(empresa).repositorio,
    entradasDe: (empresa) => eventosDe(empresa).repositorioEntradas,
    cocheraDe: (empresa) => cocheraDe(empresa).repositorio,
    reportesDe: (empresa) => reportesDe(empresa).repositorio,
    avisosDe: (empresa) => avisosDe(empresa).repositorio,
    clienteEn: (empresa) => clienteEn(empresa).repositorio,
    cuenta: cuenta.repositorio,
    asistente: ia.asistente,
    conocimientoDe: (empresa) => conocimientoDe(empresa).repositorio,
    usoChatbot: uso.repositorio,
    conocimientoGlobal: conocimientoGlobal.repositorio,
    plataforma: plataforma.repositorio,
    leerJunto: (_empresa, trabajo) => trabajo(),
    candado: {
      tomar: async (clave, duenio) => {
        if (candados.has(clave) && candados.get(clave) !== duenio) return false;
        candados.set(clave, duenio);
        return true;
      },
      soltar: async (clave, duenio) => {
        if (candados.get(clave) === duenio) candados.delete(clave);
      },
    },
    cacheDisponibilidad: {
      leer: async (empresaId, fecha) => disponibilidades.get(`${empresaId}:${fecha}`) ?? null,
      guardar: async (empresaId, fecha, valor) => void disponibilidades.set(`${empresaId}:${fecha}`, valor),
      olvidar: async (empresaId, fechas) => {
        for (const fecha of fechas) disponibilidades.delete(`${empresaId}:${fecha}`);
      },
    },
    sala,
    calendarioDe: () => ({
      diasEspecialesEntre: async (desde, hasta) => calendario.especiales.filter(({ fecha }) => fecha >= desde && fecha <= hasta),
      bloqueosEntre: async (desde, hasta) => calendario.bloqueos.filter(({ inicio, fin }) => inicio < hasta && fin > desde),
      marcarFeriado: async (fecha, abre) => {
        calendario.especiales = calendario.especiales.filter((dia) => !(dia.fecha === fecha && dia.tipo === "feriado_cerrado"));
        if (!abre) calendario.especiales.push({ fecha, tipo: "feriado_cerrado", motivo: null });
      },
      agregarCierre: async (fecha, motivo) => {
        if (calendario.especiales.some((dia) => dia.fecha === fecha)) throw new ErrorDeNegocio("accion_no_permitida", "Ese día ya está cerrado.");
        calendario.especiales.push({ fecha, tipo: "cierre_propio", motivo });
      },
      quitarCierre: async (fecha) => {
        const antes = calendario.especiales.length;
        calendario.especiales = calendario.especiales.filter((dia) => !(dia.fecha === fecha && dia.tipo === "cierre_propio"));
        return calendario.especiales.length < antes;
      },
      crearBloqueo: async ({ canchaId, inicio, fin, motivo }) => {
        const bloqueo = { canchaId, inicio, fin, motivo, id: crypto.randomUUID() };
        calendario.bloqueos.push(bloqueo);
        return bloqueo;
      },
      quitarBloqueo: async (id) => {
        const antes = calendario.bloqueos.length;
        calendario.bloqueos = calendario.bloqueos.filter((bloqueo) => bloqueo.id !== id);
        return calendario.bloqueos.length < antes;
      },
    }),
    feriados: {
      entre: async (desde, hasta) => feriadosNacionales.filter(({ fecha }) => fecha >= desde && fecha <= hasta),
      guardar: async (nuevos) => {
        const libres = nuevos.filter((nuevo) => !feriadosNacionales.some(({ fecha }) => fecha === nuevo.fecha));
        feriadosNacionales.push(...libres);
        return libres.length;
      },
    },
    fuenteFeriados: {
      delAnio: async (anio) => {
        fuente.pedidos.push(anio);
        if (fuente.falla) throw new Error("Nager.Date no responde");
        return [
          { fecha: `${anio}-07-28`, nombre: "Fiestas Patrias" },
          { fecha: `${anio}-12-08`, nombre: "Inmaculada Concepción" },
        ];
      },
    },
    archivos,
    cachePublica,
    documentos: externos.documentos,
    clima: externos.clima,
    cacheExterna: externos.cacheExterna,
    limiteConsultas: externos.limiteConsultas,
    cerrar: async () => {
      estado.cerrada = true;
    },
  };

  /** Crea una empresa activa lista para usar. */
  async function empresaActiva(subdominio = "canchas-lima") {
    const empresa = await deps.empresas.crear({ ...DATOS_EMPRESA, subdominio, ruc: `20${Math.floor(Math.random() * 1e9).toString().padStart(9, "0")}`, nombreBase: `pf_${subdominio}`, colorMarca: null });
    return deps.empresas.cambiarEstado(empresa.id, "activa");
  }

  /** El último enlace enviado por correo, para simular que la persona lo abre. */
  const ultimoToken = () => correos.at(-1)?.enlace?.split("token=")[1] ?? "";

  return { deps, usuarios, intentos, auditoria, estado, empresas, sesiones, correos, empresaActiva, ultimoToken, complejoDe, canchasDe, horarioDe, politicasDe, reservasDe, cajaDe, mostradorDe, tiendaDe, eventosDe, cocheraDe, reportesDe, avisosDe, clienteEn, cuenta, ia, uso, conocimientoDe, conocimientoGlobal, plataforma, planes, reloj, candados, disponibilidades, sala, calendario, feriadosNacionales, fuente, archivos, cachePublica, externos };
}

export const DATOS_EMPRESA = {
  nombre: "Canchas Lima",
  ruc: "20123456789",
  subdominio: "canchas-lima",
  planId: PLAN_ID,
};

export const ACTOR = { usuarioId: ADMIN.id, ip: "local" };

export const direccionDe = (subdominio: string) => `http://${subdominio}.localhost:3000`;
