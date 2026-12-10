"use client";

import { esRucValido, type Contribuyente, type PersonaConsultada } from "@pichangaflow/shared";
import { useEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Campo } from "@/components/ui/campo";
import { useConsultaDni, useConsultaRuc } from "./api";

/** Qué campo del formulario (por su `name`) se llena con qué dato encontrado. */
type Rellenos = Record<string, string | null>;

type PropsCampo<Dato> = Omit<ComponentProps<typeof Campo>, "value" | "onChange" | "defaultValue" | "etiqueta"> & {
  etiqueta?: string;
  defaultValue?: string;
  /** Los campos hermanos que se llenan con lo encontrado. */
  rellenar: (dato: Dato) => Rellenos;
  /** Para lo que no es un campo de texto (por ejemplo, un selector). */
  alEncontrar?: (dato: Dato) => void;
};

/**
 * Llena los campos hermanos que están vacíos o que llenó una consulta anterior:
 * con otro DNI se actualizan, pero nunca se pisa lo que la persona escribió a mano.
 */
function useRellenar<Dato>(entrada: RefObject<HTMLInputElement | null>, dato: Dato | undefined, rellenar: (dato: Dato) => Rellenos, alEncontrar?: (dato: Dato) => void) {
  const anteriores = useRef(new Map<string, string>());
  const ultimos = useRef({ rellenar, alEncontrar });
  // Las funciones cambian en cada render: se guarda la última sin volver a llenar por eso.
  useEffect(() => {
    ultimos.current = { rellenar, alEncontrar };
  });

  useEffect(() => {
    if (!dato) return;
    const formulario = entrada.current?.form;
    for (const [nombre, valor] of Object.entries(ultimos.current.rellenar(dato))) {
      const campo = formulario?.elements.namedItem(nombre);
      if (!(campo instanceof HTMLInputElement) || !valor) continue;
      const actual = campo.value.trim();
      if (actual === "" || actual === anteriores.current.get(nombre)) {
        campo.value = valor;
        anteriores.current.set(nombre, valor);
      }
    }
    ultimos.current.alEncontrar?.(dato);
  }, [dato, entrada]);
}

const soloDigitos = (valor: string) => valor.replace(/\D/g, "");

/**
 * DNI que autocompleta los datos de la persona (RF-EXT-01). Consulta solo cuando se escriben los 8 dígitos;
 * si no llega, avisa que se escriba a mano y el formulario sigue igual (RNF-DIS-04).
 * `completo` (registro de personal) pide también dirección, nacimiento y sexo.
 */
export function CampoDni({ etiqueta = "DNI", defaultValue = "", rellenar, alEncontrar, completo = false, ayuda, error, ...props }: PropsCampo<PersonaConsultada> & { completo?: boolean }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [numero, setNumero] = useState(defaultValue);
  const [escrito, setEscrito] = useState(false);
  const consulta = useConsultaDni(numero, escrito, completo);
  const listo = escrito && numero.length === 8;
  useRellenar(entrada, listo ? consulta.data : undefined, rellenar, alEncontrar);

  const estado = !listo ? ayuda : consulta.isFetching ? "Buscando en RENIEC…" : consulta.data ? `${consulta.data.nombreCompleto} · encontrado en ${consulta.data.fuente}` : consulta.error ? consulta.error.message : ayuda;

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
export function CampoRuc({ etiqueta = "RUC", defaultValue = "", rellenar, alEncontrar, ayuda, error, ...props }: PropsCampo<Contribuyente>) {
  const entrada = useRef<HTMLInputElement>(null);
  const [numero, setNumero] = useState(defaultValue);
  const [escrito, setEscrito] = useState(false);
  const consulta = useConsultaRuc(numero, escrito);
  const invalido = escrito && numero.length === 11 && !esRucValido(numero);
  const listo = escrito && numero.length === 11 && !invalido;
  useRellenar(entrada, listo ? consulta.data : undefined, rellenar, alEncontrar);

  const datos = consulta.data;
  const estado = !listo
    ? ayuda
    : consulta.isFetching
      ? "Buscando en SUNAT…"
      : datos
        ? [datos.razonSocial, datos.estado || datos.condicion ? estadoContribuyente(datos.estado, datos.condicion) : null, `encontrado en ${datos.fuente}`].filter(Boolean).join(" · ")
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
