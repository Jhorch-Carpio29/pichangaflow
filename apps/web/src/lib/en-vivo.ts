"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { esquemaAvisoEnVivo, type AvisoEnVivo } from "@pichangaflow/shared";

type Oyente = { alAvisar: (aviso: AvisoEnVivo) => void; alReconectar: () => void };

const PING_MS = 25_000;
const ESPERA_MAXIMA_MS = 30_000;

/**
 * En producción, `/api/*` llega al back en el mismo dominio. En local, el proxy de Next no
 * reenvía WebSocket: el navegador se conecta directo al back (puerto 8787) del mismo complejo.
 */
function direccionEnVivo(): string {
  const { protocol, hostname, host } = window.location;
  if (hostname === "localhost" || hostname.endsWith(".localhost")) return `ws://${hostname}:8787/api/en-vivo`;
  return `${protocol === "https:" ? "wss" : "ws"}://${host}/api/en-vivo`;
}

/** Una sola conexión por pestaña, compartida por todas las pantallas que escuchan. */
const conexion = {
  oyentes: new Set<Oyente>(),
  socket: null as WebSocket | null,
  intentos: 0,
  ping: undefined as ReturnType<typeof setInterval> | undefined,
  reintento: undefined as ReturnType<typeof setTimeout> | undefined,
  yaConecto: false,
};

function conectar() {
  if (conexion.socket || conexion.oyentes.size === 0) return;

  const socket = new WebSocket(direccionEnVivo());
  conexion.socket = socket;

  socket.addEventListener("open", () => {
    // Al volver de un corte, cada pantalla recarga lo que muestra (RF-NOT-02).
    if (conexion.yaConecto) for (const oyente of conexion.oyentes) oyente.alReconectar();
    conexion.yaConecto = true;
    conexion.intentos = 0;
    conexion.ping = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send("ping"), PING_MS);
  });

  socket.addEventListener("message", ({ data }) => {
    if (data === "pong") return;
    try {
      const aviso = esquemaAvisoEnVivo.safeParse(JSON.parse(String(data)));
      if (aviso.success) for (const oyente of conexion.oyentes) oyente.alAvisar(aviso.data);
    } catch {
      // Un mensaje que no entendemos se ignora.
    }
  });

  socket.addEventListener("close", () => {
    clearInterval(conexion.ping);
    conexion.socket = null;
    if (conexion.oyentes.size === 0) return;

    // Reintento con espera creciente: 1 s, 2 s, 4 s… hasta 30 s.
    const espera = Math.min(ESPERA_MAXIMA_MS, 1000 * 2 ** conexion.intentos);
    conexion.intentos += 1;
    conexion.reintento = setTimeout(conectar, espera);
  });
}

function desconectarSiNadieEscucha() {
  if (conexion.oyentes.size > 0) return;
  clearTimeout(conexion.reintento);
  conexion.socket?.close();
  conexion.socket = null;
  conexion.yaConecto = false;
}

/**
 * Escucha los avisos en vivo de la empresa. `alAvisar` recibe cada aviso (sin datos personales);
 * `alReconectar` se llama al recuperar la conexión, para recargar lo que se muestra.
 */
export function useEnVivo(alAvisar: (aviso: AvisoEnVivo) => void, alReconectar: () => void) {
  const actual = useRef<Oyente>({ alAvisar, alReconectar });

  useEffect(() => {
    actual.current = { alAvisar, alReconectar };
  }, [alAvisar, alReconectar]);

  useEffect(() => {
    const oyente: Oyente = {
      alAvisar: (aviso) => actual.current.alAvisar(aviso),
      alReconectar: () => actual.current.alReconectar(),
    };
    conexion.oyentes.add(oyente);
    conectar();

    return () => {
      conexion.oyentes.delete(oyente);
      desconectarSiNadieEscucha();
    };
  }, []);
}

/** Recarga las consultas indicadas cuando llega un aviso que les importa, y todas al reconectar. */
export function useRecargarConAvisos(claves: readonly string[], leImporta: (aviso: AvisoEnVivo) => boolean) {
  const cliente = useQueryClient();
  const recargar = useCallback(() => claves.forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] })), [cliente, claves]);
  const alAvisar = useCallback((aviso: AvisoEnVivo) => leImporta(aviso) && recargar(), [leImporta, recargar]);
  useEnVivo(alAvisar, recargar);
}
