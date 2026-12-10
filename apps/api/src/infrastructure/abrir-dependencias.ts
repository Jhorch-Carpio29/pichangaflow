import { EmpresasConMemoria } from "./cache/empresas-con-memoria";
import { drizzle } from "drizzle-orm/postgres-js";
import type { Dependencias } from "../application/dependencias";
import { AlmacenEnMemoria, AlmacenR2 } from "./archivos/almacen-r2";
import { AprovisionadorPostgres } from "./base-de-datos/aprovisionador-postgres";
import { abrirConexion } from "./base-de-datos/conexion";
import { ConexionesDeEmpresa, enUnaLectura } from "./base-de-datos/conexion-empresa";
import { CajaPostgres } from "./base-de-datos/repositorio-caja";
import { EventosPostgres } from "./base-de-datos/repositorio-eventos";
import { CocheraPostgres } from "./base-de-datos/repositorio-cochera";
import { ReportesPostgres } from "./base-de-datos/repositorio-reportes";
import { AvisosPostgres } from "./base-de-datos/repositorio-avisos";
import { ClientePostgres } from "./base-de-datos/repositorio-cliente";
import { CuentaPostgres } from "./base-de-datos/repositorio-cuenta";
import { ConocimientoPostgres, UsoChatbotPostgres } from "./base-de-datos/repositorio-chatbot";
import { ConocimientoGlobalPostgres, PlataformaPostgres } from "./base-de-datos/repositorio-plataforma";
import { AsistenteWorkersAI, SinAsistente } from "./ia/asistente-workers-ai";
import { EntradasPostgres } from "./base-de-datos/repositorio-entradas";
import { MostradorPostgres } from "./base-de-datos/repositorio-mostrador";
import { TiendaPostgres } from "./base-de-datos/repositorio-tienda";
import { CalendarioPostgres, FeriadosPostgres } from "./base-de-datos/repositorio-calendario";
import { CanchasPostgres } from "./base-de-datos/repositorio-canchas";
import { ComplejoPostgres } from "./base-de-datos/repositorio-complejo";
import { HorarioPostgres } from "./base-de-datos/repositorio-horario";
import { PoliticasPostgres } from "./base-de-datos/repositorio-politicas";
import { ReservasPostgres } from "./base-de-datos/repositorio-reservas";
import { EnlacesPostgres, IntentosPostgres, MembresiasPostgres, SesionesPostgres, UsuariosPostgres } from "./base-de-datos/repositorios-acceso";
import { AuditoriaPostgres, EmpresasPostgres, PlanesPostgres } from "./base-de-datos/repositorios-empresas";
import { CacheEnMemoria, CacheKV } from "./cache/cache-kv";
import { abrirRedis, CacheDisponibilidadRedis, CandadoRedis, SinCacheDisponibilidad, SinCandado } from "./redis/redis-upstash";
import type { Configuracion } from "./config/entorno";
import { CorreoConsola } from "./correo/correo-consola";
import { CorreoEnCola } from "./correo/cola-correos";
import { CorreoResend } from "./correo/correo-resend";
import { SalaDurable, SalaEnMemoria } from "./en-vivo/sala-empresa";
import { FeriadosNagerDate } from "./feriados/nager-date";
import { CacheExternaEnMemoria, CacheExternaKV, LimiteConsultasEnMemoria, LimiteConsultasRedis } from "./externos/cache-externa";
import { DocumentosEnCadena, proveedoresConClave } from "./externos/documentos-en-cadena";
import { ClimaOpenMeteo } from "./externos/open-meteo";
import { HashPbkdf2 } from "./seguridad/hash-pbkdf2";
import { TokensSeguros } from "./seguridad/tokens";
import { TurnstileCloudflare, VerificacionDesactivada } from "./seguridad/turnstile";

/** Envía sin cola: Resend si hay clave; si no, la consola. También lo usa el consumidor de la cola. */
export function enviadorDirecto({ resend }: Pick<Configuracion, "resend">) {
  return resend ? new CorreoResend(resend.clave, resend.remitente) : new CorreoConsola();
}

/** Une los adaptadores reales según la configuración. Las pruebas unitarias usan dobles en su lugar. */
export function abrirDependencias(configuracion: Configuracion): Dependencias {
  const sql = abrirConexion(configuracion.cadenaControl);
  const db = drizzle(sql);
  const { colaCorreos, secretoTurnstile, cubeta, espacioKV, salas } = configuracion;
  const redis = configuracion.redis ? abrirRedis(configuracion.redis.url, configuracion.redis.token) : null;
  const basesDeEmpresa = new ConexionesDeEmpresa(configuracion.cadenaDirecta);

  return {
    usuarios: new UsuariosPostgres(db),
    sesiones: new SesionesPostgres(db),
    membresias: new MembresiasPostgres(db),
    enlaces: new EnlacesPostgres(db),
    intentos: new IntentosPostgres(db),
    hash: new HashPbkdf2(),
    tokens: new TokensSeguros(),
    correo: colaCorreos ? new CorreoEnCola(colaCorreos) : enviadorDirecto(configuracion),
    humano: secretoTurnstile ? new TurnstileCloudflare(secretoTurnstile) : new VerificacionDesactivada(),
    empresas: new EmpresasConMemoria(new EmpresasPostgres(db)),
    planes: new PlanesPostgres(db),
    aprovisionador: new AprovisionadorPostgres(configuracion.cadenaDirecta),
    auditoria: new AuditoriaPostgres(db),
    complejoDe: (empresa) => new ComplejoPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    canchasDe: (empresa) => new CanchasPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    horarioDe: (empresa) => new HorarioPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    calendarioDe: (empresa) => new CalendarioPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    reservasDe: (empresa) => new ReservasPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    cajaDe: (empresa) => new CajaPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    mostradorDe: (empresa) => new MostradorPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    tiendaDe: (empresa) => new TiendaPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    eventosDe: (empresa) => new EventosPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    entradasDe: (empresa) => new EntradasPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    cocheraDe: (empresa) => new CocheraPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    reportesDe: (empresa) => new ReportesPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    avisosDe: (empresa) => new AvisosPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    clienteEn: (empresa) => new ClientePostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    cuenta: new CuentaPostgres(db),
    asistente: configuracion.ia ? new AsistenteWorkersAI(configuracion.ia.enlace, configuracion.ia.gateway) : new SinAsistente(),
    conocimientoDe: (empresa) => new ConocimientoPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    usoChatbot: new UsoChatbotPostgres(db),
    conocimientoGlobal: new ConocimientoGlobalPostgres(db),
    plataforma: new PlataformaPostgres(db),
    leerJunto: (empresa, trabajo) => enUnaLectura(basesDeEmpresa.base(empresa.nombreBase), empresa.id, trabajo),
    candado: redis ? new CandadoRedis(redis) : new SinCandado(),
    cacheDisponibilidad: redis ? new CacheDisponibilidadRedis(redis) : new SinCacheDisponibilidad(),
    sala: salas ? new SalaDurable(salas) : new SalaEnMemoria(),
    politicasDe: (empresa) => new PoliticasPostgres(basesDeEmpresa.base(empresa.nombreBase), empresa.id),
    feriados: new FeriadosPostgres(db),
    fuenteFeriados: new FeriadosNagerDate(),
    archivos: cubeta ? new AlmacenR2(cubeta) : new AlmacenEnMemoria(),
    cachePublica: espacioKV ? new CacheKV(espacioKV) : new CacheEnMemoria(),
    documentos: new DocumentosEnCadena(proveedoresConClave(configuracion.documentos)),
    clima: new ClimaOpenMeteo(),
    cacheExterna: espacioKV ? new CacheExternaKV(espacioKV) : new CacheExternaEnMemoria(),
    limiteConsultas: redis ? new LimiteConsultasRedis(redis) : new LimiteConsultasEnMemoria(),
    cerrar: async () => {
      await Promise.all([sql.end({ timeout: 5 }), basesDeEmpresa.cerrar()]);
    },
  };
}
