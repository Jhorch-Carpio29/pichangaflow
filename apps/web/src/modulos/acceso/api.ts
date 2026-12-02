"use client";

import { esquemaUsuarioSesion, type Ingreso } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";

const CLAVE_SESION = ["sesion"];

export function useSesion() {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: () => pedirApi("/api/acceso/sesion", { esquema: esquemaUsuarioSesion }),
  });
}

export function useIngresar() {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: (datos: Ingreso) => pedirApi("/api/acceso/ingresar", { metodo: "POST", cuerpo: datos, esquema: esquemaUsuarioSesion }),
    onSuccess: (usuario) => cliente.setQueryData(CLAVE_SESION, usuario),
  });
}

export function useSalir() {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: () => pedirApi("/api/acceso/salir", { metodo: "POST" }),
    onSuccess: () => cliente.clear(),
  });
}
