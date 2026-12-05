"use client";

import {
  esquemaClienteMostrador,
  esquemaComplejoPublico,
  esquemaComprobante,
  esquemaDni,
  esquemaReserva,
  type NuevoClienteMostrador,
  type NuevoComprobante,
  type ReservaMostrador,
} from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";

/** Las canchas del complejo para el mapa (las mismas que ve el público). */
export function useCanchasDelComplejo() {
  return useQuery({
    queryKey: ["complejo-publico"],
    queryFn: () => pedirApi("/api/publico/complejo", { esquema: esquemaComplejoPublico }),
    staleTime: 60_000,
    select: (complejo) => complejo.canchas,
  });
}

/** Busca al cliente apenas el DNI tiene 8 dígitos. */
export function useClientePorDni(dni: string) {
  const valido = esquemaDni.safeParse(dni).success;
  return useQuery({
    queryKey: ["cliente-mostrador", dni],
    queryFn: () => pedirApi(`/api/clientes-mostrador?dni=${dni}`, { esquema: esquemaClienteMostrador.nullable() }),
    enabled: valido,
  });
}

export function useRegistrarCliente() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (datos: NuevoClienteMostrador) => pedirApi("/api/clientes-mostrador", { metodo: "POST", cuerpo: datos, esquema: esquemaClienteMostrador }),
    onSuccess: (registrado) => cliente.setQueryData(["cliente-mostrador", registrado.dni], registrado),
  });
}

export function useReservarEnMostrador() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (pedido: ReservaMostrador) => pedirApi("/api/reservas/mostrador", { metodo: "POST", cuerpo: pedido, esquema: esquemaReserva }),
    // El cobro entra al turno: lo esperado en caja se pone al día.
    onSettled: () => void cliente.invalidateQueries({ queryKey: ["caja-turno"] }),
  });
}

export function useEmitirComprobante() {
  return useMutation({
    mutationFn: (pedido: NuevoComprobante) => pedirApi("/api/comprobantes", { metodo: "POST", cuerpo: pedido, esquema: esquemaComprobante }),
  });
}
