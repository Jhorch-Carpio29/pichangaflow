"use client";

import { esquemaEnlace, esquemaUsuarioSesion, type Ingreso, type Registro, type UsarEnlace } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";

export const CLAVE_SESION = ["sesion"];

/** Datos de un formulario público junto con el token de la verificación anti-bots. */
type ConVerificacion<Datos> = { datos: Datos; verificacion: string | null };

const cabeceraVerificacion = (token: string | null) => (token ? { "cf-turnstile-response": token } : undefined);

export function useSesion() {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: () => pedirApi("/api/acceso/sesion", { esquema: esquemaUsuarioSesion }),
  });
}

export function useIngresar() {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: ({ datos, verificacion }: ConVerificacion<Ingreso>) =>
      pedirApi("/api/acceso/ingresar", { metodo: "POST", cuerpo: datos, esquema: esquemaUsuarioSesion, cabeceras: cabeceraVerificacion(verificacion) }),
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
  return useMutation({
    mutationFn: ({ datos, verificacion }: ConVerificacion<Registro>) =>
      pedirApi("/api/cuentas", { metodo: "POST", cuerpo: datos, cabeceras: cabeceraVerificacion(verificacion) }),
  });
}

export function useRecuperar() {
  return useMutation({
    mutationFn: ({ datos, verificacion }: ConVerificacion<{ correo: string }>) =>
      pedirApi("/api/acceso/recuperar", { metodo: "POST", cuerpo: datos, cabeceras: cabeceraVerificacion(verificacion) }),
  });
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
