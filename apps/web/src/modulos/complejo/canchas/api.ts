"use client";

import { esquemaCancha, esquemaFoto, esquemaListaCanchas, type DatosCancha, type EstadoCancha, type Posicion } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { prepararImagen } from "../subir-imagen";

const CLAVE_CANCHAS = ["canchas"];

function useRecargar() {
  const cliente = useQueryClient();
  return () => cliente.invalidateQueries({ queryKey: CLAVE_CANCHAS });
}

export function useCanchas() {
  return useQuery({ queryKey: CLAVE_CANCHAS, queryFn: () => pedirApi("/api/canchas", { esquema: esquemaListaCanchas }) });
}

export function useCrearCancha() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (datos: DatosCancha) => pedirApi("/api/canchas", { metodo: "POST", cuerpo: datos, esquema: esquemaCancha }),
    onSuccess: recargar,
  });
}

export function useEditarCancha(id: string) {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (datos: DatosCancha) => pedirApi(`/api/canchas/${id}`, { metodo: "PUT", cuerpo: datos }), onSuccess: recargar });
}

export function useCambiarEstadoCancha(id: string) {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (estado: EstadoCancha) => pedirApi(`/api/canchas/${id}/estado`, { metodo: "POST", cuerpo: { estado } }),
    onSuccess: recargar,
  });
}

export function useGuardarPlano() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (canchas: (Posicion & { id: string })[]) => pedirApi("/api/canchas/plano", { metodo: "PUT", cuerpo: { canchas } }),
    onSuccess: recargar,
  });
}

export function useSubirFotoCancha(id: string) {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: async (archivo: File) => pedirApi(`/api/canchas/${id}/fotos`, { metodo: "POST", archivo: await prepararImagen(archivo), esquema: esquemaFoto }),
    onSuccess: recargar,
  });
}

export function useQuitarFotoCancha(id: string) {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (fotoId: string) => pedirApi(`/api/canchas/${id}/fotos/${fotoId}`, { metodo: "DELETE" }), onSuccess: recargar });
}
