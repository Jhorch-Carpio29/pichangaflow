"use client";

import { esquemaPersona, type InvitarPersonal } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";

const CLAVE_PERSONAL = ["personal"];

export type AccionPersonal = "desactivar" | "reactivar" | "reenviar";

export function usePersonal() {
  return useQuery({
    queryKey: CLAVE_PERSONAL,
    queryFn: () => pedirApi("/api/personal", { esquema: z.array(esquemaPersona) }),
  });
}

export function useInvitarPersonal() {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: (datos: InvitarPersonal) => pedirApi("/api/personal", { metodo: "POST", cuerpo: datos }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CLAVE_PERSONAL }),
  });
}

export function useAccionPersonal(id: string) {
  const cliente = useQueryClient();

  return useMutation({
    mutationFn: (accion: AccionPersonal) => pedirApi(`/api/personal/${id}/${accion}`, { metodo: "POST" }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: CLAVE_PERSONAL }),
  });
}
