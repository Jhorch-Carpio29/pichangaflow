// RNF-CAR-01 y 03, RNF-REN-01 y 02: la mezcla real de uso con umbrales de rendimiento.
// La mayoría mira el complejo y la disponibilidad; 1 de cada 10 separa un turno y lo cancela.
import http from "k6/http";
import { check, sleep } from "k6";
import { BASE, cabeceras, cancelarSeparadas, fechaDePrueba, ingresar } from "./comun.js";

const PERFILES = {
  humo: [{ duration: "20s", target: 20 }, { duration: "40s", target: 20 }, { duration: "10s", target: 0 }],
  carga: [{ duration: "3m", target: 2000 }, { duration: "15m", target: 2000 }, { duration: "2m", target: 0 }],
  sostenida: [{ duration: "2m", target: 500 }, { duration: "60m", target: 500 }, { duration: "1m", target: 0 }],
};
const PERFIL = __ENV.PERFIL || "humo";
const CLIENTES = Number(__ENV.CLIENTES || 20);
const DIAS = 7;

export const options = {
  setupTimeout: "10m",
  teardownTimeout: "10m",
  scenarios: { mezcla: { executor: "ramping-vus", startVUs: 0, stages: PERFILES[PERFIL], gracefulRampDown: "30s" } },
  // "humo" solo comprueba que todo responda bien: en local cada petición viaja a Neon sin Hyperdrive.
  // Los tiempos (RNF-REN-01 y 02) se exigen en los perfiles reales, contra staging.
  thresholds: {
    http_req_failed: ["rate<0.01"],
    checks: ["rate>0.99"],
    ...(PERFIL === "humo" ? {} : { "http_req_duration{tipo:lectura}": ["p(95)<300"], "http_req_duration{tipo:escritura}": ["p(95)<800"] }),
  },
};

// 409 (turno tomado por otro o límite de separaciones) es una respuesta correcta del negocio.
const esperadas = http.expectedStatuses(200, 201, 409);

export function setup() {
  const sesiones = [];
  for (let numero = 1; numero <= CLIENTES; numero++) {
    const sesion = ingresar(numero);
    cancelarSeparadas(sesion);
    sesiones.push(sesion);
  }
  return { sesiones };
}

function leer(ruta) {
  return http.get(`${BASE}${ruta}`, { headers: cabeceras(), tags: { tipo: "lectura" } });
}

export default function usuario({ sesiones }) {
  const complejo = leer("/api/publico/complejo");
  check(complejo, { "complejo 200": (r) => r.status === 200 });

  const fecha = fechaDePrueba(1 + Math.floor(Math.random() * DIAS));
  const dia = leer(`/api/publico/disponibilidad?fecha=${fecha}`);
  check(dia, { "disponibilidad 200": (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);

  if (Math.random() >= 0.1 || dia.status !== 200) return;

  const { turnos, separableDesde, separableHasta } = dia.json();
  const libres = turnos.filter((turno) => turno.estado === "disponible" && Date.parse(turno.inicio) >= Date.parse(separableDesde) && Date.parse(turno.inicio) <= Date.parse(separableHasta));
  if (libres.length === 0) return;
  const turno = libres[Math.floor(Math.random() * libres.length)];
  const sesion = sesiones[(__VU - 1) % sesiones.length];
  const opciones = { headers: cabeceras(sesion), tags: { tipo: "escritura" }, responseCallback: esperadas };

  const separada = http.post(`${BASE}/api/reservas`, JSON.stringify({ canchaId: turno.canchaId, inicio: turno.inicio, turnos: 1 }), opciones);
  check(separada, { "separar 201 o 409": (r) => r.status === 201 || r.status === 409 });
  if (separada.status !== 201) return;

  sleep(1);
  const cancelada = http.post(`${BASE}/api/reservas/${separada.json("id")}/cancelar`, null, opciones);
  check(cancelada, { "cancelar 200": (r) => r.status === 200 });
}

export function teardown({ sesiones }) {
  for (const sesion of sesiones) cancelarSeparadas(sesion);
}
