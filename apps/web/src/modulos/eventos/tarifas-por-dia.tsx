"use client";

import { useState, type FormEvent } from "react";
import { leerSoles, type TarifasEventos } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useFijarTarifaCancha, useFijarTarifaComplejo, useTarifasEventos } from "./api";

const COMPLEJO = "complejo";
const aTexto = (centimos: number | null) => (centimos === null ? "" : (centimos / 100).toFixed(2));

function FormularioTarifas({ tarifas }: { tarifas: TarifasEventos }) {
  const fijarCancha = useFijarTarifaCancha();
  const fijarComplejo = useFijarTarifaComplejo();
  const iniciales = Object.fromEntries([...tarifas.canchas.map(({ id, tarifaDia }) => [id, aTexto(tarifaDia)]), [COMPLEJO, aTexto(tarifas.complejo)]]) as Record<string, string>;
  const [valores, setValores] = useState(iniciales);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [estado, setEstado] = useState<"listo" | "guardando" | "guardado" | string>("listo");

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const leidos = Object.fromEntries(Object.entries(valores).map(([clave, texto]) => [clave, texto.trim() === "" ? null : leerSoles(texto)]));
    const conError = Object.entries(leidos).filter(([clave, valor]) => valores[clave]?.trim() !== "" && (valor === null || valor === 0));
    setErrores(Object.fromEntries(conError.map(([clave]) => [clave, "Escribe un monto mayor a cero, o déjalo vacío."])));
    if (conError.length > 0) return;

    setEstado("guardando");
    try {
      // Solo se guarda lo que cambió.
      for (const [clave, valor] of Object.entries(leidos)) {
        if (valores[clave] === iniciales[clave]) continue;
        if (clave === COMPLEJO) await fijarComplejo.mutateAsync(valor);
        else await fijarCancha.mutateAsync({ id: clave, tarifaDia: valor });
      }
      setEstado("guardado");
    } catch (error) {
      setEstado(error instanceof Error ? error.message : "No pudimos guardar las tarifas.");
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="space-y-4">
      {estado === "guardado" && <Aviso tono="exito" titulo="Tarifas por día guardadas" />}
      {!["listo", "guardando", "guardado"].includes(estado) && <Aviso tono="error" titulo={estado} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {tarifas.canchas.map((cancha) => (
          <Campo
            key={cancha.id}
            etiqueta={`${cancha.nombre} (S/ por día)`}
            name={`tarifa-${cancha.id}`}
            inputMode="decimal"
            placeholder="No se alquila por días"
            value={valores[cancha.id] ?? ""}
            onChange={(evento) => {
              setEstado("listo");
              setValores({ ...valores, [cancha.id]: evento.currentTarget.value });
            }}
            error={errores[cancha.id]}
          />
        ))}
        <Campo
          etiqueta="Complejo completo (S/ por día)"
          name="tarifa-complejo"
          inputMode="decimal"
          placeholder="No se alquila entero"
          value={valores[COMPLEJO] ?? ""}
          onChange={(evento) => {
            setEstado("listo");
            setValores({ ...valores, [COMPLEJO]: evento.currentTarget.value });
          }}
          error={errores[COMPLEJO]}
          ayuda="Para conciertos y eventos grandes: ocupa todas las canchas."
        />
      </div>
      <div className="flex justify-end">
        <Boton type="submit" cargando={estado === "guardando"}>
          Guardar tarifas por día
        </Boton>
      </div>
    </form>
  );
}

/** Tarifas del alquiler por días (RF-EVE-04): vacías, ese espacio no se ofrece para eventos. */
export function TarifasPorDia() {
  const { data, error } = useTarifasEventos();
  return (
    <Tarjeta>
      <EncabezadoTarjeta titulo="Alquiler por días" descripcion="Lo que cobras por un día completo en eventos: campeonatos, conciertos y celebraciones. Deja vacío lo que no alquilas por días." />
      <CuerpoTarjeta>
        {error && <Aviso tono="error" titulo={error.message} />}
        {data ? <FormularioTarifas key={JSON.stringify(data)} tarifas={data} /> : !error && <Esqueleto className="h-40" />}
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
