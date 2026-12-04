"use client";

import { esquemaMedioPago, esquemaPoliticas, type DatosMedioPago, type Politicas, type TipoMedioPago } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";
import { prepararImagen } from "../subir-imagen";

export function usePoliticas() {
  return useQuery({ queryKey: ["politicas"], queryFn: () => pedirApi("/api/complejo/politicas", { esquema: esquemaPoliticas }) });
}

export function useGuardarPoliticas() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (politicas: Politicas) => pedirApi("/api/complejo/politicas", { metodo: "PUT", cuerpo: politicas }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["politicas"] }),
  });
}

export function useMediosPago() {
  return useQuery({ queryKey: ["medios-pago"], queryFn: () => pedirApi("/api/medios-pago", { esquema: z.array(esquemaMedioPago) }) });
}

export function useGuardarMedioPago(tipo: TipoMedioPago) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: DatosMedioPago) => pedirApi(`/api/medios-pago/${tipo}`, { metodo: "PUT", cuerpo: datos }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["medios-pago"] }),
  });
}

export function useSubirQr(tipo: TipoMedioPago) {
  const cliente = useQueryClient();
  return useMutation({
    // El QR no se reduce tanto: debe seguir siendo legible para la cámara del celular.
    mutationFn: async (archivo: File) => pedirApi(`/api/medios-pago/${tipo}/qr`, { metodo: "PUT", archivo: await prepararImagen(archivo, 1200) }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["medios-pago"] }),
  });
}
