"use client";

import {
  esquemaInventario,
  esquemaMovimientoInventario,
  esquemaProducto,
  esquemaProductos,
  esquemaVenta,
  type AvisoEnVivo,
  type CategoriaProducto,
  type DatosProducto,
  type NuevaVenta,
  type NuevoMovimientoInventario,
  type NuevoProducto,
} from "@pichangaflow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { pedirApi } from "@/lib/api";
import { useRecargarConAvisos } from "@/lib/en-vivo";
import { prepararImagen } from "@/modulos/complejo/subir-imagen";

const PRODUCTOS = "productos";
const INVENTARIO = "inventario";
const HISTORIAL = "inventario-historial";

const CLAVES_TIENDA = [PRODUCTOS, INVENTARIO, HISTORIAL] as const;
const esAvisoDeStock = (aviso: AvisoEnVivo) => aviso.tipo === "stock";

/** Cada cambio de catálogo o de stock pone al día productos, inventario e historial. */
function useRecargar() {
  const cliente = useQueryClient();
  return () => CLAVES_TIENDA.forEach((clave) => void cliente.invalidateQueries({ queryKey: [clave] }));
}

const consulta = (parametros: Record<string, string | undefined>) => {
  const texto = new URLSearchParams(Object.entries(parametros).filter((par): par is [string, string] => Boolean(par[1]))).toString();
  return texto ? `?${texto}` : "";
};

/** Productos por categoría y búsqueda, al día con lo que cambien otras pantallas (en vivo). */
export function useProductos(categoria?: CategoriaProducto, buscar?: string) {
  useRecargarConAvisos(CLAVES_TIENDA, esAvisoDeStock);
  return useQuery({
    queryKey: [PRODUCTOS, categoria ?? "", buscar ?? ""],
    queryFn: () => pedirApi(`/api/productos${consulta({ categoria, buscar })}`, { esquema: esquemaProductos }),
    // Mientras se escribe la búsqueda se siguen viendo los resultados anteriores.
    placeholderData: (anteriores) => anteriores,
  });
}

export function useInventario(categoria?: CategoriaProducto) {
  useRecargarConAvisos(CLAVES_TIENDA, esAvisoDeStock);
  return useQuery({
    queryKey: [INVENTARIO, categoria ?? ""],
    queryFn: () => pedirApi(`/api/inventario${consulta({ categoria })}`, { esquema: esquemaInventario }),
    placeholderData: (anterior) => anterior,
  });
}

export function useHistorialInventario(id: string | null) {
  return useQuery({
    queryKey: [HISTORIAL, id],
    queryFn: () => pedirApi(`/api/productos/${id}/movimientos`, { esquema: z.array(esquemaMovimientoInventario) }),
    enabled: id !== null,
  });
}

export function useCrearProducto() {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (datos: NuevoProducto) => pedirApi("/api/productos", { metodo: "POST", cuerpo: datos, esquema: esquemaProducto }), onSuccess: recargar });
}

export function useEditarProducto(id: string) {
  const recargar = useRecargar();
  return useMutation({ mutationFn: (datos: DatosProducto) => pedirApi(`/api/productos/${id}`, { metodo: "PUT", cuerpo: datos, esquema: esquemaProducto }), onSuccess: recargar });
}

export function useCambiarEstadoProducto() {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: ({ id, activo }: { id: string; activo: boolean }) => pedirApi(`/api/productos/${id}/estado`, { metodo: "PUT", cuerpo: { activo } }),
    onSuccess: recargar,
  });
}

export function useSubirFotoProducto(id: string) {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: async (archivo: File) => pedirApi(`/api/productos/${id}/foto`, { metodo: "PUT", archivo: await prepararImagen(archivo, 800), esquema: z.object({ url: z.string() }) }),
    onSuccess: recargar,
  });
}

export function useMoverInventario(id: string) {
  const recargar = useRecargar();
  return useMutation({
    mutationFn: (movimiento: NuevoMovimientoInventario) => pedirApi(`/api/productos/${id}/movimientos`, { metodo: "POST", cuerpo: movimiento, esquema: esquemaProducto }),
    onSuccess: recargar,
  });
}

/** El producto activo con ese código (lector, cámara o digitado). */
export const productoPorCodigo = (codigo: string) => pedirApi(`/api/productos/codigo/${encodeURIComponent(codigo)}`, { esquema: esquemaProducto });

export function useVender() {
  const recargar = useRecargar();
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (venta: NuevaVenta) => pedirApi("/api/ventas", { metodo: "POST", cuerpo: venta, esquema: esquemaVenta }),
    // Con éxito o sin stock, el stock mostrado se pone al día; el cobro entra al turno.
    onSettled: () => {
      recargar();
      void cliente.invalidateQueries({ queryKey: ["caja-turno"] });
    },
  });
}
