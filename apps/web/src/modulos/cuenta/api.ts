"use client";

import {
  esquemaComplejoCliente,
  esquemaHistorial,
  esquemaPendienteCuenta,
  esquemaPerfil,
  type CambioPerfil,
  type FiltrosHistorial,
} from "@pichangaflow/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { ErrorApi, pedirApi } from "@/lib/api";
import { CLAVE_SESION } from "@/modulos/acceso/api";

const PERFIL = ["cuenta-perfil"];
const COMPLEJOS = ["cuenta-complejos"];

export function usePerfil() {
  return useQuery({ queryKey: PERFIL, queryFn: () => pedirApi("/api/cuenta/perfil", { esquema: esquemaPerfil }) });
}

export function useGuardarPerfil() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (cambio: CambioPerfil) => pedirApi("/api/cuenta/perfil", { metodo: "PUT", cuerpo: cambio, esquema: esquemaPerfil }),
    onSuccess: (perfil) => {
      cliente.setQueryData(PERFIL, perfil);
      void cliente.invalidateQueries({ queryKey: CLAVE_SESION });
    },
  });
}

export function usePedirCambioCorreo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (correo: string) => pedirApi("/api/cuenta/correo", { metodo: "POST", cuerpo: { correo } }),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: PERFIL }),
  });
}

export function useCambiarClave() {
  return useMutation({ mutationFn: (datos: { actual: string; nueva: string }) => pedirApi("/api/cuenta/clave", { metodo: "PUT", cuerpo: datos }) });
}

export function useHistorial(filtros: Omit<FiltrosHistorial, "antesDe">) {
  return useInfiniteQuery({
    queryKey: ["cuenta-historial", filtros],
    queryFn: ({ pageParam }) => {
      const parametros = new URLSearchParams();
      if (filtros.empresaId) parametros.set("empresaId", filtros.empresaId);
      if (filtros.anio) parametros.set("anio", String(filtros.anio));
      if (pageParam) parametros.set("antesDe", pageParam);
      return pedirApi(`/api/cuenta/historial?${parametros}`, { esquema: esquemaHistorial });
    },
    initialPageParam: "",
    getNextPageParam: (pagina) => pagina.siguiente ?? undefined,
  });
}

export function useMisComplejos(activo = true) {
  return useQuery({ queryKey: COMPLEJOS, queryFn: () => pedirApi("/api/cuenta/complejos", { esquema: z.array(esquemaComplejoCliente) }), enabled: activo });
}

export function useFavorito() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: ({ empresaId, favorito }: { empresaId: string; favorito: boolean }) => pedirApi(`/api/cuenta/favoritos/${empresaId}`, { metodo: favorito ? "PUT" : "DELETE" }),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: COMPLEJOS }),
  });
}

/** El 409 de eliminar trae lo que falta cancelar. */
export class ErrorConPendientes extends ErrorApi {
  constructor(
    mensaje: string,
    readonly pendientes: z.infer<typeof esquemaPendienteCuenta>[],
  ) {
    super("tiene_pendientes", mensaje, 409);
  }
}

export function useEliminarCuenta() {
  return useMutation({
    mutationFn: async (clave: string) => {
      const respuesta = await fetch("/api/cuenta/eliminar", { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ clave }) });
      if (respuesta.ok) return;
      const datos = (await respuesta.json().catch(() => ({}))) as { codigo?: string; mensaje?: string; pendientes?: unknown };
      const pendientes = z.array(esquemaPendienteCuenta).safeParse(datos.pendientes);
      if (datos.codigo === "tiene_pendientes" && pendientes.success) throw new ErrorConPendientes(datos.mensaje ?? "", pendientes.data);
      throw new ErrorApi(datos.codigo ?? "error_desconocido", datos.mensaje ?? "No pudimos eliminar tu cuenta. Inténtalo de nuevo.", respuesta.status);
    },
  });
}
