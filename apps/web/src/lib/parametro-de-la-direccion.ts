"use client";

import { useSyncExternalStore } from "react";

const sinCambios = () => () => {};

/** Lee un parámetro de la dirección (`?nombre=valor`) sin bloquear el armado de la página. */
export function useParametroDeLaDireccion(nombre: string): string | null {
  return useSyncExternalStore(
    sinCambios,
    () => new URLSearchParams(window.location.search).get(nombre),
    () => null,
  );
}
