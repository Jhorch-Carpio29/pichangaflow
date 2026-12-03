"use client";

import { esquemaFoto, esquemaPerfilCompleto, type PerfilComplejo } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";
import { prepararImagen } from "../subir-imagen";

const CLAVE_PERFIL = ["perfil-complejo"];

/** Tras cada cambio se recargan el perfil y la marca que usan el menú y el ingreso. */
function useAlTerminar() {
  const cliente = useQueryClient();

  return () => Promise.all([cliente.invalidateQueries({ queryKey: CLAVE_PERFIL }), cliente.invalidateQueries({ queryKey: ["empresa-actual"] })]);
}

export function usePerfilComplejo() {
  return useQuery({
    queryKey: CLAVE_PERFIL,
    queryFn: () => pedirApi("/api/complejo/perfil", { esquema: esquemaPerfilCompleto }),
  });
}

export function useGuardarPerfil() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: (perfil: PerfilComplejo) => pedirApi("/api/complejo/perfil", { metodo: "PUT", cuerpo: perfil }),
    onSuccess: alTerminar,
  });
}

export function useCambiarColor() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: (colorMarca: string) =>
      pedirApi("/api/complejo/marca", {
        metodo: "PUT",
        cuerpo: { colorMarca },
        esquema: z.object({ colorMarca: z.string(), ajustado: z.boolean() }),
      }),
    onSuccess: alTerminar,
  });
}

export function useSubirLogo() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: async (archivo: File) =>
      pedirApi("/api/complejo/logo", {
        metodo: "PUT",
        archivo: await prepararImagen(archivo, 512),
      }),
    onSuccess: alTerminar,
  });
}

export function useQuitarLogo() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: () => pedirApi("/api/complejo/logo", { metodo: "DELETE" }),
    onSuccess: alTerminar,
  });
}

export function useSubirFoto() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: async (archivo: File) =>
      pedirApi("/api/complejo/fotos", {
        metodo: "POST",
        archivo: await prepararImagen(archivo),
        esquema: esquemaFoto,
      }),
    onSuccess: alTerminar,
  });
}

export function useQuitarFoto() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: (id: string) => pedirApi(`/api/complejo/fotos/${id}`, { metodo: "DELETE" }),
    onSuccess: alTerminar,
  });
}

export function useOrdenarFotos() {
  const alTerminar = useAlTerminar();

  return useMutation({
    mutationFn: (ids: string[]) => pedirApi("/api/complejo/fotos/orden", { metodo: "PUT", cuerpo: { ids } }),
    onSuccess: alTerminar,
  });
}
