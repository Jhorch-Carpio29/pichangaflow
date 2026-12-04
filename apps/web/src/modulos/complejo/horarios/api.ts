"use client";

import { esquemaDiaTurnos, esquemaHorario, esquemaTarifasCancha, type Horario, type TarifasCancha } from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";

/** Al cambiar horario o tarifas, los turnos calculados también cambian. */
function useRecargar(...claves: string[][]) {
  const cliente = useQueryClient();
  return () => Promise.all([...claves, ["turnos"]].map((queryKey) => cliente.invalidateQueries({ queryKey })));
}

export function useHorario() {
  return useQuery({ queryKey: ["horario"], queryFn: () => pedirApi("/api/horario", { esquema: esquemaHorario }) });
}

export function useGuardarHorario() {
  const recargar = useRecargar(["horario"]);
  return useMutation({ mutationFn: (horario: Horario) => pedirApi("/api/horario", { metodo: "PUT", cuerpo: horario }), onSuccess: recargar });
}

export function useTarifas(canchaId: string | undefined) {
  return useQuery({
    queryKey: ["tarifas", canchaId],
    queryFn: () => pedirApi(`/api/canchas/${canchaId}/tarifas`, { esquema: esquemaTarifasCancha }),
    enabled: Boolean(canchaId),
  });
}

export function useGuardarTarifas(canchaId: string) {
  const recargar = useRecargar(["tarifas", canchaId]);
  return useMutation({
    mutationFn: (tarifas: TarifasCancha) => pedirApi(`/api/canchas/${canchaId}/tarifas`, { metodo: "PUT", cuerpo: tarifas }),
    onSuccess: recargar,
  });
}

export function useCopiarTarifas(canchaId: string) {
  const recargar = useRecargar(["tarifas"]);
  return useMutation({
    mutationFn: (destinos: string[]) => pedirApi(`/api/canchas/${canchaId}/tarifas/copiar`, { metodo: "POST", cuerpo: { destinos } }),
    onSuccess: recargar,
  });
}

export function useTurnos(fecha: string) {
  return useQuery({
    queryKey: ["turnos", fecha],
    queryFn: () => pedirApi(`/api/turnos?fecha=${fecha}`, { esquema: esquemaDiaTurnos }),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(fecha),
  });
}
