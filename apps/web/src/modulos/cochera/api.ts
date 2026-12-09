"use client";

import {
  esquemaCochera,
  esquemaCuentaCochera,
  esquemaEstadia,
  esquemaSalidaRegistrada,
  type AvisoEnVivo,
  type ConfiguracionCochera,
  type NuevoIngreso,
  type SalidaCochera,
} from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";

const COCHERA = "cochera";
const CUENTA = "cochera-cuenta";
const esAvisoDeCochera = (aviso: AvisoEnVivo) => aviso.tipo === "cochera";

function useRecargar(...claves: string[]) {
  const cliente = useQueryClient();
  return () => [COCHERA, CUENTA, ...claves].forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] }));
}

/** Configuración, libres y vehículos adentro, al día con cada ingreso y salida de cualquier garitero. */
export function useCochera() {
  useRecargarConAvisos([COCHERA], esAvisoDeCochera);
  return useQuery({ queryKey: [COCHERA], queryFn: () => pedirApi("/api/cochera", { esquema: esquemaCochera }) });
}

export function useConfigurarCochera() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (datos: ConfiguracionCochera) => pedirApi("/api/cochera", { metodo: "PUT", cuerpo: datos, esquema: esquemaCochera }), onSuccess: recargar });
}

export function useIngresarVehiculo() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (ingreso: NuevoIngreso) => pedirApi("/api/cochera/ingresos", { metodo: "POST", cuerpo: ingreso, esquema: esquemaEstadia }), onSuccess: recargar });
}

/** Tiempo y monto si sale ahora. */
export function useCuentaDeSalida(id: string, habilitado: boolean) {
  return useQuery({ queryKey: [CUENTA, id], queryFn: () => pedirApi(`/api/cochera/estadias/${id}/salida`, { esquema: esquemaCuentaCochera }), enabled: habilitado, staleTime: 0 });
}

/** La salida cobra en el turno de quien la registra: la caja también se pone al día. */
export function useDarSalida(id: string) {
  const recargar = useRecargar("caja-turno", "caja-movimientos");
  return useMutation({
    mutationFn: (salida: SalidaCochera) => pedirApi(`/api/cochera/estadias/${id}/salida`, { metodo: "POST", cuerpo: salida, esquema: esquemaSalidaRegistrada }),
    onSuccess: recargar,
  });
}
