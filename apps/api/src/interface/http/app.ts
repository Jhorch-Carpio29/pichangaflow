import { OpenAPIHono } from "@hono/zod-openapi";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { secureHeaders } from "hono/secure-headers";
import { ErrorDeNegocio, type CodigoError } from "../../domain/errores";
import type { EntornoApp, OpcionesApp } from "./contexto";
import { cacheDelBorde } from "./cache-borde";
import { prepararPeticion } from "./middleware/peticion";
import { registrarRutasAcceso } from "./rutas/acceso";
import { registrarRutaArchivos, SEGUNDOS_ARCHIVO } from "./rutas/archivos";
import { registrarRutasCalendario } from "./rutas/calendario";
import { registrarRutasCanchas } from "./rutas/canchas";
import { registrarRutasComplejo } from "./rutas/complejo";
import { registrarRutaEmpresaActual } from "./rutas/empresa-actual";
import { registrarRutaEnVivo } from "./rutas/en-vivo";
import { registrarRutasCochera } from "./rutas/cochera";
import { registrarRutasReportes } from "./rutas/reportes";
import { registrarRutasAvisos } from "./rutas/avisos";
import { registrarRutasCuenta } from "./rutas/cuenta";
import { registrarRutasChatbot } from "./rutas/chatbot";
import { registrarRutasEntradas } from "./rutas/entradas";
import { registrarRutasEventos } from "./rutas/eventos";
import { registrarRutasHorario } from "./rutas/horario";
import { registrarRutasEmpresas } from "./rutas/empresas";
import { registrarRutasPersonal } from "./rutas/personal";
import { registrarRutasPlataforma } from "./rutas/plataforma";
import { registrarRutasExternos } from "./rutas/externos";
import { registrarRutasPoliticas } from "./rutas/politicas";
import { registrarRutaPublico, SEGUNDOS_VISTA_PUBLICA } from "./rutas/publico";
import { registrarRutasCaja } from "./rutas/caja";
import { registrarRutasMostrador } from "./rutas/mostrador";
import { registrarRutasPagos } from "./rutas/pagos";
import { registrarRutasProductos } from "./rutas/productos";
import { registrarRutasReservas } from "./rutas/reservas";
import { registrarRutasVentas } from "./rutas/ventas";
import { registrarRutaSalud } from "./rutas/salud";

const ESTADO_HTTP: Record<CodigoError, ContentfulStatusCode> = {
  acceso_bloqueado: 429,
  accion_no_permitida: 409,
  archivo_muy_pesado: 413,
  asistente_no_disponible: 503,
  caja_abierta: 409,
  cancha_duplicada: 409,
  clave_incorrecta: 403,
  codigo_duplicado: 409,
  correo_en_uso: 409,
  correo_no_enviado: 502,
  credenciales_invalidas: 401,
  datos_invalidos: 422,
  documento_no_encontrado: 404,
  empresa_no_encontrada: 404,
  empresa_suspendida: 403,
  enlace_invalido: 410,
  es_personal: 409,
  limite_alcanzado: 409,
  limite_chatbot: 429,
  limite_consultas: 429,
  no_autenticado: 401,
  personal_duplicado: 409,
  persona_no_encontrada: 404,
  plan_no_encontrado: 422,
  recurso_no_encontrado: 404,
  ruc_duplicado: 409,
  plan_duplicado: 409,
  sin_permiso: 403,
  sin_stock: 409,
  sin_turno_caja: 409,
  subdominio_duplicado: 409,
  tiene_pendientes: 409,
  tipo_no_permitido: 415,
  transicion_invalida: 409,
  turno_ocupado: 409,
  verificacion_fallida: 403,
};

export function crearApp<Env extends object>(opciones: OpcionesApp<Env>) {
  const app = new OpenAPIHono<EntornoApp<Env>>({
    defaultHook: (resultado, c) => {
      if (resultado.success) return;

      const mensaje = resultado.error.issues[0]?.message ?? "Revisa los datos ingresados.";
      return c.json({ codigo: "datos_invalidos", mensaje }, 422);
    },
  });

  // HSTS de un año con subdominios: el navegador ya no intenta entrar por http.
  app.use(secureHeaders({ strictTransportSecurity: "max-age=31536000; includeSubDomains" }));

  registrarRutaSalud(app, opciones.verificadorPara);

  for (const ruta of ["/api/acceso/*", "/api/cuentas", "/api/empresas", "/api/empresas/*", "/api/planes", "/api/planes/*", "/api/plataforma/*", "/api/empresa-actual", "/api/personal", "/api/personal/*", "/api/complejo/*", "/api/canchas", "/api/canchas/*", "/api/horario", "/api/turnos", "/api/calendario", "/api/feriados/*", "/api/cierres", "/api/cierres/*", "/api/bloqueos", "/api/bloqueos/*", "/api/medios-pago", "/api/medios-pago/*", "/api/publico/*", "/api/en-vivo", "/api/reservas", "/api/reservas/*", "/api/pagos/*", "/api/agenda", "/api/caja/*", "/api/clientes-mostrador", "/api/comprobantes", "/api/comprobantes/*", "/api/productos", "/api/productos/*", "/api/inventario", "/api/ventas", "/api/ventas/*", "/api/devoluciones", "/api/devoluciones/*", "/api/eventos", "/api/eventos/*", "/api/mis-eventos", "/api/entradas/*", "/api/puerta", "/api/puerta/*", "/api/cochera", "/api/cochera/*", "/api/reportes/*", "/api/auditoria", "/api/avisos", "/api/avisos/*", "/api/cuenta/*", "/api/chatbot", "/api/chatbot/*", "/api/conocimiento", "/api/conocimiento/*", "/api/archivos/*", "/api/consultas/*"]) {
    app.use(ruta, prepararPeticion(opciones));
  }

  // Caché del borde: imágenes (nunca cambian de nombre) y la vista pública de cada complejo.
  app.use("/api/archivos/*", cacheDelBorde((c) => `archivos/${new URL(c.req.url).pathname.slice("/api/archivos/".length)}`, SEGUNDOS_ARCHIVO));
  app.use("/api/publico/complejo", cacheDelBorde((c) => (c.get("subdominio") ? `publico/${c.get("subdominio")}` : null), SEGUNDOS_VISTA_PUBLICA));

  registrarRutasAcceso(app);
  registrarRutasEmpresas(app);
  registrarRutasPlataforma(app);
  registrarRutasExternos(app);
  registrarRutaEmpresaActual(app);
  registrarRutasPersonal(app);
  registrarRutasComplejo(app);
  registrarRutasCanchas(app);
  registrarRutasHorario(app);
  registrarRutasCalendario(app);
  registrarRutasPoliticas(app);
  registrarRutaPublico(app);
  registrarRutaEnVivo(app);
  registrarRutasReservas(app);
  registrarRutasMostrador(app);
  registrarRutasPagos(app);
  registrarRutasCaja(app);
  registrarRutasProductos(app);
  registrarRutasVentas(app);
  registrarRutasEventos(app);
  registrarRutasEntradas(app);
  registrarRutasCochera(app);
  registrarRutasReportes(app);
  registrarRutasAvisos(app);
  registrarRutasCuenta(app);
  registrarRutasChatbot(app);
  registrarRutaArchivos(app);

  app.doc31("/api/openapi.json", {
    openapi: "3.1.0",
    info: { title: "API de PichangaFlow", version: "0.5.0" },
  });

  app.notFound((c) => c.json({ codigo: "no_encontrado", mensaje: "No encontramos lo que buscas." }, 404));

  app.onError((error, c) => {
    if (error instanceof ErrorDeNegocio) {
      return c.json({ codigo: error.codigo, mensaje: error.message }, ESTADO_HTTP[error.codigo]);
    }

    console.error(error);
    return c.json({ codigo: "error_interno", mensaje: "Ocurrió un problema. Vuelve a intentarlo en unos segundos." }, 500);
  });

  return app;
}
