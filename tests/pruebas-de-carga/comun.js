// Configuración y ayudas comunes de las pruebas de carga (014). Corre con k6, no con Node.
import http from "k6/http";
import { fail } from "k6";

/** Dónde está el back. En Docker, `host.docker.internal` es tu equipo. */
export const BASE = __ENV.BASE_URL || "http://host.docker.internal:8787";
/** Host del complejo en local (`canchaslima.localhost:3000`). Contra un dominio real no hace falta. */
const COMPLEJO = __ENV.COMPLEJO || "";
const CLAVE = __ENV.CLAVE_CARGA || "";

export function cabeceras(sesion) {
  const lista = { "Content-Type": "application/json" };
  if (COMPLEJO) lista["X-Forwarded-Host"] = COMPLEJO;
  if (sesion) lista.Cookie = `pf_sesion=${sesion}`;
  return lista;
}

/** Mañana en Lima (UTC-5), o la fecha de `FECHA`. */
export function fechaDePrueba(diasDespues = 1) {
  if (__ENV.FECHA) return __ENV.FECHA;
  return new Date(Date.now() - 5 * 3600 * 1000 + diasDespues * 86400 * 1000).toISOString().slice(0, 10);
}

export const correoDe = (numero) => `carga-${String(numero).padStart(3, "0")}@pfprueba.pe`;

/** Ingresa con una cuenta de `npm run preparar-carga` y devuelve su cookie de sesión. */
export function ingresar(numero) {
  if (!CLAVE) fail("Falta CLAVE_CARGA: la misma de apps/api/.dev.vars.");
  const respuesta = http.post(`${BASE}/api/acceso/ingresar`, JSON.stringify({ correo: correoDe(numero), clave: CLAVE }), { headers: cabeceras(), tags: { tipo: "ingreso" } });
  const cookie = respuesta.cookies.pf_sesion && respuesta.cookies.pf_sesion[0];
  if (respuesta.status !== 200 || !cookie) fail(`No pudo ingresar ${correoDe(numero)}: ${respuesta.status} ${respuesta.body}`);
  return cookie.value;
}

/** Turnos libres y separables de un día; falla si el complejo no vende en línea. */
export function turnosLibres(fecha) {
  const respuesta = http.get(`${BASE}/api/publico/disponibilidad?fecha=${fecha}`, { headers: cabeceras(), tags: { tipo: "lectura" } });
  if (respuesta.status !== 200) fail(`No se pudo leer la disponibilidad: ${respuesta.status} ${respuesta.body}`);
  const dia = respuesta.json();
  if (!dia.seVendeEnLinea) fail("El complejo no vende en línea: activa Yape o Plin en Medios de pago.");
  const desde = Date.parse(dia.separableDesde);
  const hasta = Date.parse(dia.separableHasta);
  return dia.turnos.filter((turno) => turno.estado === "disponible" && Date.parse(turno.inicio) >= desde && Date.parse(turno.inicio) <= hasta);
}

/** Cancela las separaciones que dejó la prueba, para poder repetirla. */
export function cancelarSeparadas(sesion) {
  const respuesta = http.get(`${BASE}/api/reservas/mias`, { headers: cabeceras(sesion), tags: { tipo: "limpieza" } });
  if (respuesta.status !== 200) return 0;
  const separadas = respuesta.json().filter((reserva) => reserva.estado === "separada");
  for (const reserva of separadas) http.post(`${BASE}/api/reservas/${reserva.id}/cancelar`, null, { headers: cabeceras(sesion), tags: { tipo: "limpieza" } });
  return separadas.length;
}
