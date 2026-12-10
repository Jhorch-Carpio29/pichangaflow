"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { esquemaCrearEmpresa, esquemaEditarEmpresa, type CrearEmpresa, type EmpresaResumen } from "@pichangaflow/shared";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { CampoRuc } from "@/modulos/externos/campos-documento";
import { Selector } from "@/components/ui/selector";
import type { z } from "zod";
import { useEditarEmpresa, usePlanes } from "./api";

const COLOR_INICIAL = "#00875a";

type Errores = Record<string, string | undefined>;

function erroresDe(error: z.ZodError): Errores {
  return Object.fromEntries(error.issues.map(({ path, message }) => [String(path[0]), message]));
}

type CamposProps = {
  valores?: Partial<EmpresaResumen>;
  conSubdominio: boolean;
  planId: string;
  alCambiarPlan: (planId: string) => void;
  errores: Errores;
};

function CamposEmpresa({ valores, conSubdominio, planId, alCambiarPlan, errores }: CamposProps) {
  const { data: planes = [] } = usePlanes();

  return (
    <div className="space-y-4">
      <Campo etiqueta="Nombre del complejo" name="nombre" defaultValue={valores?.nombre} error={errores.nombre} required />
      <CampoRuc name="ruc" defaultValue={valores?.ruc} rellenar={(empresa) => ({ nombre: empresa.razonSocial })} error={errores.ruc} ayuda="11 dígitos. Si el nombre está vacío, se llena con la razón social." required />
      {conSubdominio && (
        <Campo
          etiqueta="Subdominio"
          name="subdominio"
          error={errores.subdominio}
          ayuda="Será su dirección, por ejemplo: canchaslima.pichangaflow.online. No se puede cambiar después."
          required
        />
      )}
      <div>
        <Selector
          etiqueta="Plan"
          valor={planId}
          alCambiar={alCambiarPlan}
          opciones={planes.map((plan) => ({ valor: plan.id, nombre: plan.nombre }))}
        />
        {errores.planId && <p className="mt-1.5 text-xs text-error">{errores.planId}</p>}
      </div>
      <Campo
        etiqueta="Color de marca"
        name="colorMarca"
        type="color"
        defaultValue={valores?.colorMarca ?? COLOR_INICIAL}
        error={errores.colorMarca}
        ayuda="Debe ser oscuro para que el texto blanco se lea bien."
        className="w-20 p-1"
      />
    </div>
  );
}

type FormularioCrearProps = {
  enviando: boolean;
  errorServidor?: string;
  alEnviar: (datos: CrearEmpresa) => void;
  accionesExtra?: ReactNode;
};

export function FormularioCrearEmpresa({ enviando, errorServidor, alEnviar, accionesExtra }: FormularioCrearProps) {
  const [planId, setPlanId] = useState("");
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const resultado = esquemaCrearEmpresa.safeParse({ ...Object.fromEntries(new FormData(evento.currentTarget)), planId });

    if (!resultado.success) {
      setErrores(erroresDe(resultado.error));
      return;
    }

    setErrores({});
    alEnviar(resultado.data);
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {errorServidor && <Aviso tono="error" titulo={errorServidor} />}
      <CamposEmpresa conSubdominio planId={planId} alCambiarPlan={setPlanId} errores={errores} />
      <div className="flex flex-wrap justify-end gap-2">
        {accionesExtra}
        <Boton type="submit" cargando={enviando}>
          {enviando ? "Preparando su base…" : "Crear empresa"}
        </Boton>
      </div>
    </form>
  );
}

export function FormularioEditarEmpresa({ empresa }: { empresa: EmpresaResumen }) {
  const editar = useEditarEmpresa(empresa.id);
  const [planId, setPlanId] = useState(empresa.planId);
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const resultado = esquemaEditarEmpresa.safeParse({ ...Object.fromEntries(new FormData(evento.currentTarget)), planId });

    if (!resultado.success) {
      setErrores(erroresDe(resultado.error));
      return;
    }

    setErrores({});
    editar.mutate(resultado.data);
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {editar.error && <Aviso tono="error" titulo={editar.error.message} />}
      {editar.isSuccess && <Aviso tono="exito" titulo="Cambios guardados" />}
      <CamposEmpresa valores={empresa} conSubdominio={false} planId={planId} alCambiarPlan={setPlanId} errores={errores} />
      <div className="flex justify-end">
        <Boton type="submit" cargando={editar.isPending}>
          Guardar cambios
        </Boton>
      </div>
    </form>
  );
}
