// Prueba de carga en vivo (feature 018): hasta 150 clientes miran la disponibilidad y
// separan el primer turno libre a la vez. Guía completa en tests/pruebas-de-carga/README.md.
//
//   $env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="tests/pruebas-de-carga/resultados/informe.html"
//   k6 run tests/pruebas-de-carga/reservas.js
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";
import exec from "k6/execution";

const { subdominio, sesiones } = JSON.parse(open("./sesiones.json"));
const BASE = __ENV.BASE ?? `https://${subdominio}.pichangaflow.online`;
const MAXIMO = Number(__ENV.USUARIOS ?? 150);
const DIAS = 7;

// Métricas propias: se ven en el panel de k6 y en el informe.
const reservasLogradas = new Counter("reservas_logradas");
const turnoOcupado = new Counter("turno_ocupado");
const limiteDelCliente = new Counter("limite_del_cliente");
const sinTurnosLibres = new Counter("sin_turnos_libres");
const otroRechazo = new Counter("otro_rechazo");
const erroresDelServidor = new Rate("errores_del_servidor");
const tiempoDeReserva = new Trend("tiempo_de_reserva", true);
// Cuántas consultas de disponibilidad salieron de Redis (cabecera x-cache-redis).
const cacheRedis = new Rate("cache_redis_hit");

export const options = {
  scenarios: {
    clientes: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "1m", target: Math.min(25, MAXIMO) },
        { duration: "1m", target: Math.min(75, MAXIMO) },
        { duration: "1m", target: MAXIMO },
        { duration: "2m", target: MAXIMO },
        { duration: "1m", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    // Si más del 10 % de las peticiones fallan por el servidor, la prueba se corta sola.
    errores_del_servidor: [{ threshold: "rate<0.10", abortOnFail: true, delayAbortEval: "30s" }],
    "http_req_duration{accion:disponibilidad}": ["p(95)<1500"],
    tiempo_de_reserva: ["p(95)<3000"],
  },
  // Los 409 (turno ocupado o límite del cliente) son respuestas correctas, no fallas.
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "max"],
};

function manana(dias) {
  // Fecha de Lima (UTC-5) dentro de `dias` días.
  const fecha = new Date(Date.now() - 5 * 3600 * 1000 + dias * 24 * 3600 * 1000);
  return fecha.toISOString().slice(0, 10);
}

function registrarServidor(respuesta) {
  erroresDelServidor.add(respuesta.status === 0 || respuesta.status >= 500);
}

export default function cliente() {
  // Cada cliente usa su propia sesión; todos rotan por los mismos 7 días, así chocan entre sí.
  const token = sesiones[(exec.vu.idInTest - 1) % sesiones.length];
  const cabeceras = { cookie: `pf_sesion=${token}`, "content-type": "application/json" };
  const fecha = manana(1 + (exec.scenario.iterationInTest % DIAS));

  const disponibilidad = http.get(`${BASE}/api/publico/disponibilidad?fecha=${fecha}`, { headers: cabeceras, tags: { accion: "disponibilidad" } });
  registrarServidor(disponibilidad);
  if (disponibilidad.status === 200) cacheRedis.add(disponibilidad.headers["X-Cache-Redis"] === "HIT");
  check(disponibilidad, { "disponibilidad responde 200": (r) => r.status === 200 });

  const libre = disponibilidad.status === 200 ? disponibilidad.json("turnos").find((turno) => turno.estado === "disponible") : null;
  if (!libre) {
    sinTurnosLibres.add(1);
    sleep(2 + Math.random() * 2);
    return;
  }

  const reserva = http.post(`${BASE}/api/reservas`, JSON.stringify({ canchaId: libre.canchaId, inicio: libre.inicio, turnos: 1 }), {
    headers: cabeceras,
    tags: { accion: "reservar" },
    responseCallback: http.expectedStatuses(201, 409),
  });
  registrarServidor(reserva);
  tiempoDeReserva.add(reserva.timings.duration);

  const codigo = reserva.status === 409 ? reserva.json("codigo") : null;
  if (reserva.status === 201) reservasLogradas.add(1);
  else if (codigo === "turno_ocupado") turnoOcupado.add(1);
  else if (codigo === "limite_alcanzado") limiteDelCliente.add(1);
  else otroRechazo.add(1);
  check(reserva, { "reservar responde 201 o 409": (r) => r.status === 201 || r.status === 409 });

  sleep(2 + Math.random() * 2);
}
