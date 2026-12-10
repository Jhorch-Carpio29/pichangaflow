"use client";

import { esRucValido } from "@pichangaflow/shared";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Campo } from "@/components/ui/campo";
import { useConsultaDni, useConsultaRuc } from "./api";

type PropsCampo = Omit<ComponentProps<typeof Campo>, "value" | "onChange" | "defaultValue" | "etiqueta"> & {
  etiqueta?: string;
  defaultValue?: string;
  /** `name` del campo del mismo formulario que se llena con lo encontrado, si está vacío. */
  rellenar: string;
};

/** Llena el campo hermano solo si está vacío: nunca pisa lo que la persona escribió. */
function rellenarSiVacio(entrada: HTMLInputElement | null, nombre: string, valor: string) {
  const campo = entrada?.form?.elements.namedItem(nombre);
  if (campo instanceof HTMLInputElement && !campo.value.trim()) campo.value = valor;
}

const soloDigitos = (valor: string) => valor.replace(/\D/g, "");

/**
 * DNI que autocompleta el nombre (RF-EXT-01). Consulta solo cuando la persona escribe los 8 dígitos;
 * si no llega, avisa que se escriba a mano y el formulario sigue igual (RNF-DIS-04).
 */
export function CampoDni({ etiqueta = "DNI", defaultValue = "", rellenar, ayuda, error, ...props }: PropsCampo) {
  const entrada = useRef<HTMLInputElement>(null);
  const [numero, setNumero] = useState(defaultValue);
  const [escrito, setEscrito] = useState(false);
  const consulta = useConsultaDni(numero, escrito);

  useEffect(() => {
    if (consulta.data) rellenarSiVacio(entrada.current, rellenar, consulta.data.nombreCompleto);
  }, [consulta.data, rellenar]);

  const estado = !escrito || numero.length !== 8 ? ayuda : consulta.isFetching ? "Buscando el nombre…" : consulta.data ? `${consulta.data.nombreCompleto}` : consulta.error ? consulta.error.message : ayuda;

  return (
    <Campo
      ref={entrada}
      etiqueta={etiqueta}
      inputMode="numeric"
      maxLength={8}
      autoComplete="off"
      value={numero}
      onChange={(evento) => {
        setNumero(soloDigitos(evento.target.value));
        setEscrito(true);
      }}
      ayuda={estado}
      error={error}
      {...props}
    />
  );
}

/** Estado del contribuyente; se marca si no está "ACTIVO · HABIDO". */
function estadoContribuyente(estado: string | null, condicion: string | null) {
  const texto = [estado, condicion].filter(Boolean).join(" · ");
  const enRegla = (!estado || estado.toUpperCase() === "ACTIVO") && (!condicion || condicion.toUpperCase() === "HABIDO");
  return enRegla ? texto : `Atención: ${texto}`;
}

/** RUC que autocompleta la razón social (RF-EXT-02). Revisa el dígito verificador antes de consultar. */
export function CampoRuc({ etiqueta = "RUC", defaultValue = "", rellenar, ayuda, error, ...props }: PropsCampo) {
  const entrada = useRef<HTMLInputElement>(null);
  const [numero, setNumero] = useState(defaultValue);
  const [escrito, setEscrito] = useState(false);
  const consulta = useConsultaRuc(numero, escrito);
  const invalido = escrito && numero.length === 11 && !esRucValido(numero);

  useEffect(() => {
    if (consulta.data) rellenarSiVacio(entrada.current, rellenar, consulta.data.razonSocial);
  }, [consulta.data, rellenar]);

  const estado =
    !escrito || numero.length !== 11 || invalido
      ? ayuda
      : consulta.isFetching
        ? "Buscando la razón social…"
        : consulta.data
          ? `${consulta.data.razonSocial}${consulta.data.estado || consulta.data.condicion ? ` · ${estadoContribuyente(consulta.data.estado, consulta.data.condicion)}` : ""}`
          : consulta.error
            ? consulta.error.message
            : ayuda;

  return (
    <Campo
      ref={entrada}
      etiqueta={etiqueta}
      inputMode="numeric"
      maxLength={11}
      autoComplete="off"
      value={numero}
      onChange={(evento) => {
        setNumero(soloDigitos(evento.target.value));
        setEscrito(true);
      }}
      ayuda={estado}
      error={error ?? (invalido ? "El RUC no es válido: revisa sus 11 dígitos." : undefined)}
      {...props}
    />
  );
}
