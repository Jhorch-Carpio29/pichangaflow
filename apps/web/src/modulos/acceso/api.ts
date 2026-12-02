"use client";

import { esquemaEnlace, esquemaUsuarioSesion, type Ingreso, type Registro, type UsarEnlace } from "@pichangaflow/shared";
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

function useCerrar(ruta: string) {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: () => pedirApi(ruta, { metodo: "POST" }),
    onSuccess: () => cliente.clear(),
  });
}

export const useSalir = () => useCerrar("/api/acceso/salir");

export const useSalirDeTodo = () => useCerrar("/api/acceso/salir-de-todo");

export function useRegistrar() {
  return useMutation({ mutationFn: (datos: Registro) => pedirApi("/api/cuentas", { metodo: "POST", cuerpo: datos }) });
}

export function useRecuperar() {
  return useMutation({ mutationFn: (correo: string) => pedirApi("/api/acceso/recuperar", { metodo: "POST", cuerpo: { correo } }) });
}

export function useEnlace(token: string | null) {
  return useQuery({
    queryKey: ["enlace", token],
    queryFn: () => pedirApi(`/api/acceso/enlace?token=${encodeURIComponent(token ?? "")}`, { esquema: esquemaEnlace }),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useUsarEnlace() {
  return useMutation({ mutationFn: (datos: UsarEnlace) => pedirApi("/api/acceso/enlace", { metodo: "POST", cuerpo: datos }) });
}
