"use client";

import { useDeferredValue, useState } from "react";
import { Package, Pencil, Plus } from "lucide-react";
import { CATEGORIAS_PRODUCTO, formatearSoles, type CategoriaProducto, type Producto } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Etiqueta } from "@/components/ui/etiqueta";
import { Selector } from "@/components/ui/selector";
import { Celda, Fila, FilaTitulos, Tabla, Titulo } from "@/components/ui/tabla";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useCambiarEstadoProducto, useProductos } from "./api";
import { PASTILLA } from "@/components/graficos/paleta";
import { COLOR_CATEGORIA, FormularioProducto, FotoProducto, OPCIONES_CATEGORIA } from "./formulario-producto";

const TODAS = "todas";
export const FILTRO_CATEGORIA = [{ valor: TODAS, nombre: "Todas las categorías" }, ...OPCIONES_CATEGORIA];
export const categoriaDe = (valor: string) => (valor === TODAS ? undefined : (valor as CategoriaProducto));

/** Agotado o en su mínimo (FR-019): lo mismo en productos, inventario y tienda. */
export function EstadoStock({ producto }: { producto: Pick<Producto, "stock" | "stockBajo"> }) {
  if (producto.stock === 0) return <Etiqueta tono="error">Agotado</Etiqueta>;
  if (producto.stockBajo) return <Etiqueta tono="aviso">Stock bajo</Etiqueta>;
  return null;
}

function EditarProducto({ producto }: { producto: Producto }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Dialogo
      titulo="Editar producto"
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="fantasma" tamano="sm" aria-label={`Editar ${producto.nombre}`}>
          <Pencil />
          Editar
        </Boton>
      }
    >
      <FormularioProducto producto={producto} alTerminar={() => setAbierto(false)} />
    </Dialogo>
  );
}

/** "Productos" (FR-014): el catálogo de la tienda con su foto, precio y stock. */
export function PantallaProductos() {
  const [categoria, setCategoria] = useState(TODAS);
  const [buscar, setBuscar] = useState("");
  const busqueda = useDeferredValue(buscar.trim());
  const { data: productos, error } = useProductos(categoriaDe(categoria), busqueda || undefined);
  const cambiarEstado = useCambiarEstadoProducto();
  const [creando, setCreando] = useState(false);
  const filtrando = categoria !== TODAS || busqueda !== "";

  return (
    <Tarjeta>
      <EncabezadoTarjeta
        titulo="Productos"
        descripcion="Lo que vendes en la tienda. Un producto desactivado deja de venderse, pero guarda su historial."
        acciones={
          <Dialogo
            titulo="Nuevo producto"
            descripcion="El stock inicial queda en el historial del producto."
            ancho="lg"
            abierto={creando}
            alCambiarAbierto={setCreando}
            disparador={
              <Boton>
                <Plus />
                Nuevo producto
              </Boton>
            }
          >
            <FormularioProducto alTerminar={() => setCreando(false)} />
          </Dialogo>
        }
      />
      <CuerpoTarjeta className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Campo etiqueta="Buscar" type="search" placeholder="Nombre o código" value={buscar} onChange={(evento) => setBuscar(evento.target.value)} />
        <Selector etiqueta="Categoría" valor={categoria} alCambiar={setCategoria} opciones={FILTRO_CATEGORIA} />
      </CuerpoTarjeta>
      {(error ?? cambiarEstado.error) && (
        <CuerpoTarjeta>
          <Aviso tono="error" titulo={(error ?? cambiarEstado.error)?.message ?? ""} />
        </CuerpoTarjeta>
      )}
      {!productos && !error && (
        <CuerpoTarjeta>
          <Esqueleto className="h-48" />
        </CuerpoTarjeta>
      )}
      {productos?.length === 0 && (
        <EstadoVacio
          icono={Package}
          titulo={filtrando ? "Ningún producto coincide" : "Aún no tienes productos"}
          descripcion={filtrando ? "Prueba con otro nombre, código o categoría." : "Crea tu primer producto para venderlo en la tienda."}
        />
      )}
      {productos && productos.length > 0 && (
        <Tabla etiqueta="Productos">
          <thead>
            <FilaTitulos>
              <Titulo>Producto</Titulo>
              <Titulo>Categoría</Titulo>
              <Titulo className="text-right">Precio</Titulo>
              <Titulo className="text-right">Stock</Titulo>
              <Titulo>Estado</Titulo>
              <Titulo>
                <span className="sr-only">Acciones</span>
              </Titulo>
            </FilaTitulos>
          </thead>
          <tbody>
            {productos.map((producto) => (
              <Fila key={producto.id} className={producto.activo ? undefined : "text-texto-suave"}>
                <Celda>
                  <div className="flex items-center gap-3">
                    <FotoProducto url={producto.fotoUrl} nombre={producto.nombre} categoria={producto.categoria} />
                    <div>
                      <p className="font-medium">{producto.nombre}</p>
                      <p className="text-xs text-texto-suave tabular-nums">{producto.codigo}</p>
                    </div>
                  </div>
                </Celda>
                <Celda>
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${PASTILLA[COLOR_CATEGORIA[producto.categoria]]}`}>{CATEGORIAS_PRODUCTO[producto.categoria]}</span>
                </Celda>
                <Celda className="text-right tabular-nums">{formatearSoles(producto.precio)}</Celda>
                <Celda className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <EstadoStock producto={producto} />
                    <span className="tabular-nums">{producto.stock}</span>
                  </div>
                </Celda>
                <Celda>{producto.activo ? <Etiqueta tono="exito">Activo</Etiqueta> : <Etiqueta>Desactivado</Etiqueta>}</Celda>
                <Celda>
                  <div className="flex justify-end gap-1">
                    <EditarProducto producto={producto} />
                    <Boton
                      variante="fantasma"
                      tamano="sm"
                      aria-label={`${producto.activo ? "Desactivar" : "Activar"} ${producto.nombre}`}
                      cargando={cambiarEstado.isPending && cambiarEstado.variables.id === producto.id}
                      onClick={() => cambiarEstado.mutate({ id: producto.id, activo: !producto.activo })}
                    >
                      {producto.activo ? "Desactivar" : "Activar"}
                    </Boton>
                  </div>
                </Celda>
              </Fila>
            ))}
          </tbody>
        </Tabla>
      )}
    </Tarjeta>
  );
}
