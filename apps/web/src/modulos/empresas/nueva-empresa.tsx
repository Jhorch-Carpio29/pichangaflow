"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boton } from "@/components/ui/boton";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useCrearEmpresa } from "./api";
import { FormularioCrearEmpresa } from "./formulario-empresa";

export function NuevaEmpresa() {
  const router = useRouter();
  const crear = useCrearEmpresa();

  return (
    <Tarjeta className="mx-auto max-w-xl">
      <EncabezadoTarjeta titulo="Nueva empresa" descripcion="Al guardar, preparamos su base de datos. Puede tardar unos segundos." />
      <CuerpoTarjeta>
        <FormularioCrearEmpresa
          enviando={crear.isPending}
          errorServidor={crear.error?.message}
          alEnviar={(datos) => crear.mutate(datos, { onSuccess: () => router.push("/empresas") })}
          accionesExtra={
            <Boton comoHijo variante="secundario">
              <Link href="/empresas">Cancelar</Link>
            </Boton>
          }
        />
      </CuerpoTarjeta>
    </Tarjeta>
  );
}
