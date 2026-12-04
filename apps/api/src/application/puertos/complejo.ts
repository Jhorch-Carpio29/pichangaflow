import type { DatosCancha, DatosMedioPago, EstadoCancha, Horario, PerfilComplejo, Politicas, Posicion, TarifasCancha, TipoMedioPago } from "@pichangaflow/shared";

export type FotoGuardada = { id: string; clave: string; orden: number };

export type CambioAuditado = {
  usuarioId: string;
  accion: string;
  antes?: unknown;
  despues?: unknown;
};

/** Configuración de un complejo, guardada en la base de su empresa. */
export interface RepositorioComplejo {
  obtenerPerfil(): Promise<PerfilComplejo>;
  guardarPerfil(perfil: PerfilComplejo): Promise<void>;
  listarFotos(): Promise<FotoGuardada[]>;
  agregarFoto(clave: string): Promise<FotoGuardada>;
  /** Devuelve la clave de la foto quitada, o `null` si no existía. */
  quitarFoto(id: string): Promise<string | null>;
  ordenarFotos(ids: readonly string[]): Promise<void>;
  /** Auditoría de solo inserción de la empresa. */
  auditar(cambio: CambioAuditado): Promise<void>;
}

export type CanchaGuardada = DatosCancha & {
  id: string;
  estado: EstadoCancha;
  plano: Posicion;
  fotos: FotoGuardada[];
};

/** Canchas de un complejo, en la base de su empresa. */
export interface RepositorioCanchas {
  listar(): Promise<CanchaGuardada[]>;
  buscar(id: string): Promise<CanchaGuardada | null>;
  /** Lanza `ErrorDeNegocio` con `cancha_duplicada` si el nombre ya existe. */
  crear(datos: DatosCancha, plano: Posicion): Promise<CanchaGuardada>;
  editar(id: string, datos: DatosCancha): Promise<void>;
  cambiarEstado(id: string, estado: EstadoCancha): Promise<void>;
  guardarPlano(posiciones: readonly (Posicion & { id: string })[]): Promise<void>;
  agregarFoto(canchaId: string, clave: string): Promise<FotoGuardada>;
  /** Devuelve la clave de la foto quitada, o `null` si no era de esa cancha. */
  quitarFoto(canchaId: string, fotoId: string): Promise<string | null>;
}

/** Horario de operación y tarifas, en la base de la empresa. */
export interface RepositorioHorario {
  /** Si nunca se guardó, devuelve un horario por defecto: todos los días de 08:00 a 23:00. */
  obtenerHorario(): Promise<Horario>;
  guardarHorario(horario: Horario): Promise<void>;
  tarifasDe(canchaId: string): Promise<TarifasCancha>;
  /** Reemplaza todas las franjas de la cancha y su precio de feriado. */
  guardarTarifas(canchaId: string, tarifas: TarifasCancha): Promise<void>;
  todasLasTarifas(): Promise<Map<string, TarifasCancha>>;
}

export type MedioPagoGuardado = DatosMedioPago & { tipo: TipoMedioPago; qrClave: string | null };

/** Políticas de reserva y medios de pago de la empresa. */
export interface RepositorioPoliticas {
  /** Si nunca se guardaron, devuelve los valores por defecto. */
  obtener(): Promise<Politicas>;
  guardar(politicas: Politicas): Promise<void>;
  /** Siempre devuelve Yape, Plin y Culqi, aunque no se hayan configurado. */
  mediosDePago(): Promise<MedioPagoGuardado[]>;
  guardarMedio(tipo: TipoMedioPago, datos: DatosMedioPago): Promise<void>;
  guardarQr(tipo: TipoMedioPago, qrClave: string): Promise<void>;
}

export type DiaEspecial = { fecha: string; tipo: "feriado_cerrado" | "cierre_propio"; motivo: string | null };

export type BloqueoGuardado = { id: string; canchaId: string | null; inicio: Date; fin: Date; motivo: string };

/** Días especiales y bloqueos de la empresa. */
export interface RepositorioCalendario {
  /** Fechas "AAAA-MM-DD", ambas incluidas. */
  diasEspecialesEntre(desde: string, hasta: string): Promise<DiaEspecial[]>;
  /** Bloqueos que tocan el rango [desde, hasta). */
  bloqueosEntre(desde: Date, hasta: Date): Promise<BloqueoGuardado[]>;
  /** Cerrado: guarda el feriado como cerrado. Abierto: borra esa marca. */
  marcarFeriado(fecha: string, abre: boolean): Promise<void>;
  /** Lanza `ErrorDeNegocio` con `accion_no_permitida` si ese día ya está cerrado. */
  agregarCierre(fecha: string, motivo: string): Promise<void>;
  /** Devuelve `false` si no había un cierre propio en esa fecha. */
  quitarCierre(fecha: string): Promise<boolean>;
  crearBloqueo(bloqueo: Omit<BloqueoGuardado, "id"> & { creadoPor: string }): Promise<BloqueoGuardado>;
  /** Devuelve `false` si el bloqueo no existía. */
  quitarBloqueo(id: string): Promise<boolean>;
}

export type FeriadoNacional = { fecha: string; nombre: string };

/** Feriados del Perú, comunes a todas las empresas (base de control). */
export interface RepositorioFeriados {
  /** Fechas "AAAA-MM-DD", ambas incluidas. */
  entre(desde: string, hasta: string): Promise<FeriadoNacional[]>;
  /** Guarda sin duplicar. Devuelve cuántos eran nuevos. */
  guardar(feriados: readonly FeriadoNacional[]): Promise<number>;
}

/** De dónde salen los feriados del Perú (Nager.Date). */
export interface FuenteFeriados {
  delAnio(anio: number): Promise<FeriadoNacional[]>;
}

export type ArchivoGuardado = {
  cuerpo: ReadableStream | Uint8Array;
  tipo: string;
};

/** Imágenes de cada empresa: logos, fotos y QR de pago. */
export interface AlmacenArchivos {
  guardar(clave: string, bytes: Uint8Array, tipo: string): Promise<void>;
  leer(clave: string): Promise<ArchivoGuardado | null>;
  borrar(clave: string): Promise<void>;
}

/** Copia ya armada de lo que se muestra al público, para no abrir la base en cada visita. */
export interface CachePublica {
  leer(empresaId: string): Promise<unknown>;
  guardar(empresaId: string, vista: unknown): Promise<void>;
  /** Se llama tras cada cambio del admin: la siguiente visita arma una copia nueva. */
  olvidar(empresaId: string): Promise<void>;
}
