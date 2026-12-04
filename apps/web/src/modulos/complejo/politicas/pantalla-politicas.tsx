"use client";

import { useState, type FormEvent } from "react";
import { RotateCcw } from "lucide-react";
import { esquemaPoliticas, POLITICAS_POR_DEFECTO, type Politicas } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useGuardarPoliticas, usePoliticas } from "./api";

type Clave = keyof Politicas;

type Grupo = { titulo: string; descripcion: string; campos: { clave: Clave; etiqueta: string; unidad: string; ayuda: string }[] };

/** Cada política con su explicación: el admin entiende qué cambia sin leer un manual. */
const GRUPOS: Grupo[] = [
  {
    titulo: "Reservas",
    descripcion: "Cómo y con cuánto tiempo pueden reservar tus clientes.",
    campos: [
      { clave: "separacionMin", etiqueta: "Tiempo para pagar", unidad: "minutos", ayuda: "El turno queda separado mientras el cliente paga. Si no paga, se libera." },
      { clave: "avisoPagoMin", etiqueta: "Aviso de pago sin verificar", unidad: "minutos", ayuda: "Si el cajero no verifica un pago en este tiempo, se le avisa." },
      { clave: "anticipacionMinHoras", etiqueta: "Anticipación mínima", unidad: "horas", ayuda: "Con 0 se puede reservar hasta el inicio del turno." },
      { clave: "anticipacionMaxDias", etiqueta: "Anticipación máxima", unidad: "días", ayuda: "Hasta cuántos días adelante se puede reservar." },
    ],
  },
  {
    titulo: "Cancelaciones",
    descripcion: "Cuándo se devuelve el dinero si el cliente cancela.",
    campos: [{ clave: "cancelacionHoras", etiqueta: "Devolución hasta", unidad: "horas antes", ayuda: "Si cancela con menos tiempo, no se devuelve el pago." }],
  },
  {
    titulo: "Eventos",
    descripcion: "Alquiler del complejo por días: campeonatos, conciertos y celebraciones.",
    campos: [
      { clave: "adelantoEventoPct", etiqueta: "Adelanto", unidad: "%", ayuda: "Parte del total que se paga para confirmar el evento." },
      { clave: "plazoAdelantoDias", etiqueta: "Plazo para pagar el adelanto", unidad: "días", ayuda: "Si no paga a tiempo, la solicitud se cancela." },
    ],
  },
];

function FormularioPoliticas({ inicial }: { inicial: Politicas }) {
  const guardar = useGuardarPoliticas();
  const [valores, setValores] = useState<Record<Clave, string>>(() => Object.fromEntries(Object.entries(inicial).map(([clave, valor]) => [clave, String(valor)])) as Record<Clave, string>);
  const [errores, setErrores] = useState<Partial<Record<Clave, string>>>({});

  function cambiar(clave: Clave, valor: string) {
    guardar.reset();
    setValores((actuales) => ({ ...actuales, [clave]: valor }));
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const resultado = esquemaPoliticas.safeParse(valores);

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    guardar.mutate(resultado.data);
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
      {guardar.isSuccess && <Aviso tono="exito" titulo="Políticas guardadas" />}

      <div className="grid items-start gap-5 xl:grid-cols-2">
        {GRUPOS.map((grupo) => (
          <Tarjeta key={grupo.titulo} className={grupo.titulo === "Reservas" ? "xl:row-span-2" : undefined}>
            <EncabezadoTarjeta titulo={grupo.titulo} descripcion={grupo.descripcion} />
            <CuerpoTarjeta className="grid gap-4 sm:grid-cols-2">
              {grupo.campos.map((campo) => (
                <Campo
                  key={campo.clave}
                  etiqueta={`${campo.etiqueta} (${campo.unidad})`}
                  name={campo.clave}
                  type="number"
                  inputMode="numeric"
                  value={valores[campo.clave]}
                  onChange={(evento) => cambiar(campo.clave, evento.currentTarget.value)}
                  ayuda={campo.ayuda}
                  error={errores[campo.clave]}
                />
              ))}
            </CuerpoTarjeta>
          </Tarjeta>
        ))}
      </div>

      <div className="flex flex-wrap justify-between gap-2">
        <Boton
          variante="secundario"
          onClick={() => {
            guardar.reset();
            setErrores({});
            setValores(Object.fromEntries(Object.entries(POLITICAS_POR_DEFECTO).map(([clave, valor]) => [clave, String(valor)])) as Record<Clave, string>);
          }}
        >
          <RotateCcw />
          Usar los valores recomendados
        </Boton>
        <Boton type="submit" cargando={guardar.isPending}>
          Guardar políticas
        </Boton>
      </div>
    </form>
  );
}

/** "Políticas" (RF-CFG-09): tiempos y plazos que usarán las reservas, los pagos y los eventos. */
export function PantallaPoliticas() {
  const { data, error } = usePoliticas();

  if (error) return <Aviso tono="error" titulo={error.message} />;

  return (
    <div className="space-y-5">
      <p className="text-texto-suave">Reglas de tu complejo. Se aplican a las reservas nuevas; las ya hechas mantienen sus condiciones.</p>
      {data ? <FormularioPoliticas inicial={data} /> : <Esqueleto className="h-96" />}
    </div>
  );
}
