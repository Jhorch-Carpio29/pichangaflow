"use client";

import { useSyncExternalStore } from "react";
import { CLAVE_TEMA } from "./script-tema";

/** Tema claro u oscuro: se guarda en el navegador; la primera vez sigue al sistema. */
export type Tema = "claro" | "oscuro";

const EVENTO = "pf-tema";

const actual = (): Tema => (document.documentElement.classList.contains("oscuro") ? "oscuro" : "claro");

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  return () => window.removeEventListener(EVENTO, avisar);
}

export function useTema() {
  const tema = useSyncExternalStore(suscribir, actual, () => "claro" as Tema);

  function cambiar() {
    const nuevo: Tema = tema === "oscuro" ? "claro" : "oscuro";
    document.documentElement.classList.toggle("oscuro", nuevo === "oscuro");
    localStorage.setItem(CLAVE_TEMA, nuevo);
    window.dispatchEvent(new Event(EVENTO));
  }

  return { tema, cambiar };
}
