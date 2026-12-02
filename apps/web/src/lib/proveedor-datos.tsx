"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ErrorApi } from "./api";

function crearCliente() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (intentos, error) => !(error instanceof ErrorApi && error.estado >= 400 && error.estado < 500) && intentos < 2,
      },
    },
  });
}

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [cliente] = useState(crearCliente);

  return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
}
