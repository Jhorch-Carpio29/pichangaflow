import type { Asistente, RepositorioConocimiento, UsoChatbot } from "./puertos/chatbot";
import type {
  EnviadorCorreos,
  GeneradorTokens,
  HashContrasenas,
  RegistroIntentos,
  RepositorioEnlaces,
  RepositorioMembresias,
  RepositorioSesiones,
  RepositorioUsuarios,
  VerificadorHumano,
} from "./puertos/acceso";
import type { Empresa } from "../domain/empresa/empresa";
import type { RepositorioCaja, RepositorioMostrador } from "./puertos/caja";
import type { RepositorioCochera } from "./puertos/cochera";
import type { RepositorioReportes } from "./puertos/reportes";
import type { RepositorioAvisos } from "./puertos/avisos";
import type { DatosDeCliente, RepositorioCuenta } from "./puertos/cuenta";
import type {
  AlmacenArchivos,
  CachePublica,
  RepositorioCalendario,
  RepositorioCanchas,
  RepositorioComplejo,
  RepositorioFeriados,
  FuenteFeriados,
  RepositorioHorario,
  RepositorioPoliticas,
} from "./puertos/complejo";
import type { RepositorioEntradas } from "./puertos/entradas";
import type { RepositorioEventos } from "./puertos/eventos";
import type { AprovisionadorBases, Auditoria, RepositorioEmpresas, RepositorioPlanes } from "./puertos/empresas";
import type { CacheDisponibilidad, CandadoHorarios, RepositorioReservas, SalaEnVivo } from "./puertos/reservas";
import type { RepositorioPlataforma } from "./puertos/plataforma";
import type { CacheExterna, ConsultaDocumentos, FuenteClima, LimiteConsultas } from "./puertos/externos";
import type { RepositorioTienda } from "./puertos/tienda";

/** Todo lo que los casos de uso necesitan del exterior. */
export type Dependencias = {
  usuarios: RepositorioUsuarios;
  sesiones: RepositorioSesiones;
  membresias: RepositorioMembresias;
  enlaces: RepositorioEnlaces;
  intentos: RegistroIntentos;
  hash: HashContrasenas;
  tokens: GeneradorTokens;
  correo: EnviadorCorreos;
  humano: VerificadorHumano;
  empresas: RepositorioEmpresas;
  planes: RepositorioPlanes;
  aprovisionador: AprovisionadorBases;
  auditoria: Auditoria;
  /** Configuración guardada en la base de la empresa. La conexión se abre solo si se usa. */
  complejoDe(empresa: Empresa): RepositorioComplejo;
  canchasDe(empresa: Empresa): RepositorioCanchas;
  horarioDe(empresa: Empresa): RepositorioHorario;
  calendarioDe(empresa: Empresa): RepositorioCalendario;
  politicasDe(empresa: Empresa): RepositorioPoliticas;
  reservasDe(empresa: Empresa): RepositorioReservas;
  cajaDe(empresa: Empresa): RepositorioCaja;
  mostradorDe(empresa: Empresa): RepositorioMostrador;
  tiendaDe(empresa: Empresa): RepositorioTienda;
  eventosDe(empresa: Empresa): RepositorioEventos;
  entradasDe(empresa: Empresa): RepositorioEntradas;
  cocheraDe(empresa: Empresa): RepositorioCochera;
  reportesDe(empresa: Empresa): RepositorioReportes;
  avisosDe(empresa: Empresa): RepositorioAvisos;
  /** Lo del cliente en la base de una empresa: historial, datos y anonimización. */
  clienteEn(empresa: Empresa): DatosDeCliente;
  /** La cuenta del cliente en la base de control. */
  cuenta: RepositorioCuenta;
  /** Modelo de lenguaje del chatbot (Workers AI). */
  asistente: Asistente;
  conocimientoDe(empresa: Empresa): RepositorioConocimiento;
  /** Mensajes del chatbot por persona y por complejo cada día (base de control). */
  usoChatbot: UsoChatbot;
  /** Preguntas frecuentes de la plataforma para el chatbot de todos los complejos (base de control). */
  conocimientoGlobal: RepositorioConocimiento;
  /** Actividad, auditoría y suscripciones para el Admin Global (base de control). */
  plataforma: RepositorioPlataforma;
  /** Junta varias lecturas de la base de la empresa en una sola transacción (más rápido). Solo para leer. */
  leerJunto<Resultado>(empresa: Empresa, trabajo: () => Promise<Resultado>): Promise<Resultado>;
  candado: CandadoHorarios;
  cacheDisponibilidad: CacheDisponibilidad;
  sala: SalaEnVivo;
  /** Feriados nacionales, en la base de control. */
  feriados: RepositorioFeriados;
  fuenteFeriados: FuenteFeriados;
  archivos: AlmacenArchivos;
  cachePublica: CachePublica;
  /** DNI y RUC en APIs externas, con respaldo en cadena. */
  documentos: ConsultaDocumentos;
  clima: FuenteClima;
  /** Respuestas de servicios externos guardadas un tiempo (KV). */
  cacheExterna: CacheExterna;
  limiteConsultas: LimiteConsultas;
  /** Libera las conexiones abiertas para la petición. */
  cerrar(): Promise<void>;
};

/** Arma la dirección web de una empresa (o del panel global) para los enlaces de los correos. */
export type DireccionDe = (subdominio: string) => string;
