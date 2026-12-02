"use client";

import { esquemaEmpresa, esquemaPlan, type CrearEmpresa, type EditarEmpresa } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";

const CLAVE_EMPRESAS = ["empresas"];

export type AccionEmpresa = "suspender" | "reactivar" | "reintentar";

export function useEmpresas(buscar = "") {
  return useQuery({
    queryKey: [...CLAVE_EMPRESAS, "lista", buscar],
    queryFn: () => pedirApi(`/api/empresas?buscar=${encodeURIComponent(buscar)}`, { esquema: z.array(esquemaEmpresa) }),
    placeholderData: (anterior) => anterior,
  });
}

export function usePlanes() {
  return useQuery({
    queryKey: ["planes"],
    queryFn: () => pedirApi("/api/planes", { esquema: z.array(esquemaPlan) }),
  });
}

function useActualizarEmpresas() {
  const cliente = useQueryClient();
  return () => cliente.invalidateQueries({ queryKey: CLAVE_EMPRESAS });
}

export function useCrearEmpresa() {
  const actualizar = useActualizarEmpresas();

  return useMutation({
    mutationFn: (datos: CrearEmpresa) => pedirApi("/api/empresas", { metodo: "POST", cuerpo: datos, esquema: esquemaEmpresa }),
    onSuccess: actualizar,
  });
}

export function useEditarEmpresa(id: string) {
  const actualizar = useActualizarEmpresas();

  return useMutation({
    mutationFn: (cambios: EditarEmpresa) => pedirApi(`/api/empresas/${id}`, { metodo: "PATCH", cuerpo: cambios, esquema: esquemaEmpresa }),
    onSuccess: actualizar,
  });
}

export function useAccionEmpresa(id: string) {
  const actualizar = useActualizarEmpresas();

  return useMutation({
    mutationFn: (accion: AccionEmpresa) => pedirApi(`/api/empresas/${id}/${accion}`, { metodo: "POST", esquema: esquemaEmpresa }),
    onSuccess: actualizar,
  });
}
