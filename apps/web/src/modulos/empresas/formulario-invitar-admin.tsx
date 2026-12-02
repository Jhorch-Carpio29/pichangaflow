"use client";

import { useState, type FormEvent } from "react";
import { esquemaInvitarAdmin, type InvitarAdmin } from "@pichangaflow/shared";
import { useMutation } from "@tanstack/react-query";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { pedirApi } from "@/lib/api";

type Errores = Record<string, string | undefined>;

export function FormularioInvitarAdmin({ empresaId }: { empresaId: string }) {
  const invitar = useMutation({
    mutationFn: (datos: InvitarAdmin) => pedirApi(`/api/empresas/${empresaId}/invitar-admin`, { metodo: "POST", cuerpo: datos }),
  });
  const [errores, setErrores] = useState<Errores>({});

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    const resultado = esquemaInvitarAdmin.safeParse(Object.fromEntries(new FormData(evento.currentTarget)));

    if (!resultado.success) {
      setErrores(Object.fromEntries(resultado.error.issues.map(({ path, message }) => [String(path[0]), message])));
      return;
    }

    setErrores({});
    invitar.mutate(resultado.data);
  }

  if (invitar.isSuccess) return <Aviso tono="exito" titulo="Invitación enviada" />;

  return (
    <form onSubmit={enviar} noValidate className="space-y-4">
      {invitar.error && <Aviso tono="error" titulo={invitar.error.message} />}
      <Campo etiqueta="Nombre del admin" name="nombre" error={errores.nombre} required />
      <Campo etiqueta="Correo del admin" name="correo" type="email" error={errores.correo} required />
      <div className="flex justify-end">
        <Boton type="submit" cargando={invitar.isPending}>
          Enviar invitación
        </Boton>
      </div>
    </form>
  );
}
