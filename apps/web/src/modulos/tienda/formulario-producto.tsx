"use client";

import { useState, type FormEvent } from "react";
import { Beer, Candy, CupSoda, ImagePlus, Package, Popcorn, type LucideIcon } from "lucide-react";
import { CATEGORIAS_PRODUCTO, esquemaDatosProducto, esquemaNuevoProducto, leerSoles, type CategoriaProducto, type Producto } from "@pichangaflow/shared";
import { PASTILLA, type Color } from "@/components/graficos/paleta";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Selector } from "@/components/ui/selector";
import { BotonImagen } from "@/modulos/complejo/boton-imagen";
import { useCrearProducto, useEditarProducto, useSubirFotoProducto } from "./api";

/** Color e ícono de cada categoría: los mismos en tienda, productos e inventario. */
export const COLOR_CATEGORIA: Record<CategoriaProducto, Color> = { bebidas: "cian", snacks: "ambar", golosinas: "coral", cervezas: "violeta", otros: "verde" };
export const ICONO_CATEGORIA: Record<CategoriaProducto, LucideIcon> = { bebidas: CupSoda, snacks: Popcorn, golosinas: Candy, cervezas: Beer, otros: Package };

export const OPCIONES_CATEGORIA = Object.entries(CATEGORIAS_PRODUCTO).map(([valor, nombre]) => ({ valor, nombre }));

const MONTO_INVALIDO = "Escribe un monto válido, por ejemplo 2.50.";
const enSoles = (centimos: number) => (centimos / 100).toFixed(2);
const vacio = (texto: FormDataEntryValue | null) => String(texto ?? "").trim() === "";
/** Un campo vacío no es cero: así la validación pide el dato. */
const entero = (texto: FormDataEntryValue | null) => (vacio(texto) ? undefined : Number(texto));
/** Vacío: la validación pide el dato. Mal escrito: `null`, y se avisa que el monto no es válido. */
const soles = (texto: FormDataEntryValue | null) => (vacio(texto) ? undefined : leerSoles(String(texto)));

type Errores = Record<string, string | undefined>;

type FormularioProductoProps = {
  /** Sin producto, el formulario crea uno nuevo. */
  producto?: Producto;
  alTerminar: () => void;
};

/** Datos del producto (FR-014). El stock solo se pone al crear; luego cambia con entradas y ajustes. */
export function FormularioProducto({ producto, alTerminar }: FormularioProductoProps) {
  const crear = useCrearProducto();
  const editar = useEditarProducto(producto?.id ?? "");
  const guardar = producto ? editar : crear;
  const [categoria, setCategoria] = useState<CategoriaProducto>(producto?.categoria ?? "bebidas");
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = new FormData(evento.currentTarget);
    const precio = soles(formulario.get("precio"));
    const costo = soles(formulario.get("costo"));
    const datos = {
      nombre: formulario.get("nombre"),
      categoria,
      codigo: formulario.get("codigo"),
      precio,
      costo,
      stockMinimo: entero(formulario.get("stockMinimo")),
      stockInicial: entero(formulario.get("stockInicial")),
    };
    const resultado = producto ? esquemaDatosProducto.safeParse(datos) : esquemaNuevoProducto.safeParse(datos);

    const nuevos: Errores = resultado.success ? {} : Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message]));
    if (precio === null) nuevos.precio = MONTO_INVALIDO;
    if (costo === null) nuevos.costo = MONTO_INVALIDO;
    setErrores(nuevos);
    if (!resultado.success || Object.keys(nuevos).length > 0) return;

    if (producto) editar.mutate(resultado.data, { onSuccess: alTerminar });
    else crear.mutate(resultado.data as Parameters<typeof crear.mutate>[0], { onSuccess: alTerminar });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={enviar} noValidate className="space-y-4">
        {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
        <Campo etiqueta="Nombre" name="nombre" defaultValue={producto?.nombre} placeholder="Por ejemplo: Agua 625 ml" maxLength={80} error={errores.nombre} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Selector etiqueta="Categoría" valor={categoria} alCambiar={(valor) => setCategoria(valor as CategoriaProducto)} opciones={OPCIONES_CATEGORIA} />
          <Campo
            etiqueta="Código"
            name="codigo"
            defaultValue={producto?.codigo}
            ayuda="El de barras o uno tuyo."
            autoComplete="off"
            maxLength={32}
            error={errores.codigo}
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Precio de venta (S/)" name="precio" inputMode="decimal" defaultValue={producto && enSoles(producto.precio)} error={errores.precio} required />
          <Campo etiqueta="Costo (S/)" name="costo" inputMode="decimal" defaultValue={producto && enSoles(producto.costo)} error={errores.costo} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!producto && <Campo etiqueta="Stock inicial" name="stockInicial" type="number" inputMode="numeric" min={0} defaultValue={0} error={errores.stockInicial} required />}
          <Campo
            etiqueta="Stock mínimo"
            name="stockMinimo"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={producto?.stockMinimo ?? 0}
            ayuda="Avisa cuando quede esto o menos."
            error={errores.stockMinimo}
            required
          />
        </div>
        <div className="flex justify-end">
          <Boton type="submit" cargando={guardar.isPending}>
            {producto ? "Guardar cambios" : "Crear producto"}
          </Boton>
        </div>
      </form>

      {producto && <FotoDeProducto producto={producto} />}
    </div>
  );
}

function FotoDeProducto({ producto }: { producto: Producto }) {
  const subir = useSubirFotoProducto(producto.id);
  const url = subir.data?.url ?? producto.fotoUrl;

  return (
    <section className="space-y-3 border-t border-borde pt-5" aria-labelledby={`foto-${producto.id}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FotoProducto url={url} nombre={producto.nombre} categoria={producto.categoria} className="size-14" />
          <div>
            <h3 id={`foto-${producto.id}`} className="text-sm font-semibold text-texto">
              Foto del producto
            </h3>
            <p className="text-xs text-texto-suave">Opcional. Ayuda a encontrarlo rápido en la tienda.</p>
          </div>
        </div>
        <BotonImagen alElegir={(archivo) => subir.mutate(archivo)} cargando={subir.isPending}>
          {!subir.isPending && <ImagePlus />}
          {url ? "Cambiar" : "Subir foto"}
        </BotonImagen>
      </div>
      {subir.error && <Aviso tono="error" titulo={subir.error.message} />}
    </section>
  );
}

/** La foto del producto, o un ícono si no tiene. */
/** Foto del producto o, si no tiene, el ícono de su categoría sobre su color. */
export function FotoProducto({ url, nombre, categoria = "otros", className }: { url: string | null; nombre: string; categoria?: CategoriaProducto; className?: string }) {
  const Icono = ICONO_CATEGORIA[categoria];
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-control ${url ? "border border-borde bg-superficie-suave" : PASTILLA[COLOR_CATEGORIA[categoria]]} ${className ?? "size-10"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt={`Foto de ${nombre}`} loading="lazy" className="size-full object-cover" /> : <Icono className="size-1/2" aria-hidden="true" />}
    </span>
  );
}
