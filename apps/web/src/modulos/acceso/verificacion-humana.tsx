"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const CLAVE_DEL_SITIO = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_TURNSTILE = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render(elemento: HTMLElement, opciones: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let cargaDelScript: Promise<Turnstile> | null = null;

/** Carga el script de Turnstile una sola vez, aunque haya varios formularios. */
function cargarTurnstile(): Promise<Turnstile> {
  cargaDelScript ??= new Promise((resolver, rechazar) => {
    const script = document.createElement("script");
    script.src = SCRIPT_TURNSTILE;
    script.async = true;
    script.onload = () => (window.turnstile ? resolver(window.turnstile) : rechazar(new Error("Turnstile no cargó")));
    script.onerror = () => rechazar(new Error("Turnstile no cargó"));
    document.head.append(script);
  });
  return cargaDelScript;
}

/**
 * Verificación anti-bots de Cloudflare (Turnstile). Sin clave del sitio, como en local,
 * no muestra nada y el back tampoco la exige.
 */
export function useVerificacionHumana() {
  const contenedor = useRef<HTMLDivElement>(null);
  const idWidget = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    if (!CLAVE_DEL_SITIO || !contenedor.current) return;

    const elemento = contenedor.current;
    let vigente = true;

    cargarTurnstile()
      .then((turnstile) => {
        if (!vigente) return;
        idWidget.current = turnstile.render(elemento, {
          sitekey: CLAVE_DEL_SITIO,
          language: "es",
          callback: (nuevo: string) => setToken(nuevo),
          "expired-callback": () => setToken(null),
          "error-callback": () => setToken(null),
        });
      })
      .catch(() => setToken(null));

    return () => {
      vigente = false;
      if (idWidget.current) window.turnstile?.remove(idWidget.current);
    };
  }, []);

  /** Cada token sirve una sola vez: se pide otro después de cada envío. */
  const reiniciar = useCallback(() => {
    setToken(null);
    if (idWidget.current) window.turnstile?.reset(idWidget.current);
  }, []);

  return {
    widget: CLAVE_DEL_SITIO ? <div ref={contenedor} className="min-h-16.5" /> : null,
    token,
    listo: !CLAVE_DEL_SITIO || token !== null,
    reiniciar,
  };
}

export const AVISO_VERIFICACION = "Espera a que termine la verificación de seguridad y vuelve a intentarlo.";
