"use client";

import { esquemaFicha, LIMITES_CHATBOT, type FichaGuardada } from "@pichangaflow/shared";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { Esqueleto } from "@/components/ui/esqueleto";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { CuerpoTarjeta, EncabezadoTarjeta, Tarjeta } from "@/components/ui/tarjeta";
import { useBorrarFicha, useFichas, useGuardarFicha } from "./api";

/** Crear o editar una ficha. */
function FormularioFicha({ ficha, alTerminar }: { ficha?: FichaGuardada; alTerminar: () => void }) {
  const guardar = useGuardarFicha();
  const [errores, setErrores] = useState<{ titulo?: string; texto?: string }>({});

  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const resultado = esquemaFicha.safeParse({ titulo: datos.get("titulo"), texto: datos.get("texto") });
    if (!resultado.success) {
      const campos = resultado.error.flatten().fieldErrors;
      setErrores({ titulo: campos.titulo?.[0], texto: campos.texto?.[0] });
      return;
    }
    setErrores({});
    guardar.mutate({ id: ficha?.id, ficha: resultado.data }, { onSuccess: alTerminar });
  }

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-4">
      <Campo name="titulo" etiqueta="Título o pregunta" placeholder="¿Tienen duchas?" defaultValue={ficha?.titulo} maxLength={100} error={errores.titulo} />
      <AreaTexto
        name="texto"
        etiqueta="Respuesta o información"
        placeholder="Sí, con agua caliente, junto a los vestuarios."
        defaultValue={ficha?.texto}
        maxLength={1500}
        rows={6}
        ayuda="Escribe datos concretos. El asistente los usa tal cual; no escribas datos de clientes."
        error={errores.texto}
      />
      {guardar.error && <Aviso tono="error" titulo={guardar.error.message} />}
      <div className="flex justify-end">
        <Boton type="submit" cargando={guardar.isPending}>
          Guardar
        </Boton>
      </div>
    </form>
  );
}

function EditarFicha({ ficha }: { ficha: FichaGuardada }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Dialogo
      titulo="Editar ficha"
      ancho="lg"
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="fantasma" tamano="icono" aria-label={`Editar ${ficha.titulo}`}>
          <Pencil />
        </Boton>
      }
    >
      <FormularioFicha ficha={ficha} alTerminar={() => setAbierto(false)} />
    </Dialogo>
  );
}

function BorrarFicha({ ficha }: { ficha: FichaGuardada }) {
  const borrar = useBorrarFicha();
  const [abierto, setAbierto] = useState(false);
  return (
    <Dialogo
      titulo="¿Borrar esta ficha?"
      descripcion={`"${ficha.titulo}" deja de usarse en el siguiente mensaje del asistente.`}
      abierto={abierto}
      alCambiarAbierto={setAbierto}
      disparador={
        <Boton variante="fantasma" tamano="icono" aria-label={`Borrar ${ficha.titulo}`}>
          <Trash2 />
        </Boton>
      }
    >
      {borrar.error && <Aviso tono="error" titulo={borrar.error.message} className="mb-4" />}
      <div className="flex justify-end gap-2">
        <Boton variante="secundario" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
        <Boton variante="peligro" cargando={borrar.isPending} onClick={() => borrar.mutate(ficha.id, { onSuccess: () => setAbierto(false) })}>
          Borrar
        </Boton>
      </div>
    </Dialogo>
  );
}

/** Base de conocimiento del chatbot (RF-CFG-12): preguntas frecuentes e información del complejo. */
export function PantallaConocimiento() {
  const fichas = useFichas();
  const [creando, setCreando] = useState(false);
  const total = fichas.data?.length ?? 0;
  const lleno = total >= LIMITES_CHATBOT.fichas;

  const nueva = (
    <Dialogo
      titulo="Nueva ficha"
      descripcion="Una pregunta frecuente o información que el asistente debe conocer."
      ancho="lg"
      abierto={creando}
      alCambiarAbierto={setCreando}
      disparador={
        <Boton disabled={lleno}>
          <Plus />
          Nueva ficha
        </Boton>
      }
    >
      <FormularioFicha alTerminar={() => setCreando(false)} />
    </Dialogo>
  );

  return (
    <div className="space-y-5">
      <Aviso titulo="El asistente ya conoce tu perfil, horarios, tarifas, políticas y disponibilidad.">
        Agrega aquí lo demás: preguntas frecuentes, promociones o reglas del complejo. Los cambios se usan desde el siguiente mensaje.
      </Aviso>

      <Tarjeta>
        <EncabezadoTarjeta titulo="Fichas del asistente" descripcion={`${total} de ${LIMITES_CHATBOT.fichas} fichas`} acciones={total > 0 ? nueva : undefined} />
        <CuerpoTarjeta>
          {fichas.error && <Aviso tono="error" titulo={fichas.error.message} />}
          {fichas.isPending && (
            <div className="space-y-3" aria-busy="true">
              <Esqueleto className="h-16" />
              <Esqueleto className="h-16" />
            </div>
          )}
          {fichas.data?.length === 0 && (
            <EstadoVacio icono={BookOpen} titulo="Aún no hay fichas" descripcion="Por ejemplo: ¿Tienen duchas? ¿Se puede llevar parrilla? ¿Hay promoción los martes?" accion={nueva} />
          )}
          {fichas.data && fichas.data.length > 0 && (
            <ul className="divide-y divide-borde" aria-label="Fichas">
              {fichas.data.map((ficha) => (
                <li key={ficha.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-texto">{ficha.titulo}</h3>
                    <p className="mt-0.5 line-clamp-3 text-sm whitespace-pre-line text-texto-suave">{ficha.texto}</p>
                  </div>
                  <EditarFicha ficha={ficha} />
                  <BorrarFicha ficha={ficha} />
                </li>
              ))}
            </ul>
          )}
          {lleno && <p className="mt-3 text-sm text-texto-suave">Llegaste al máximo de fichas. Borra o junta alguna para agregar otra.</p>}
        </CuerpoTarjeta>
      </Tarjeta>
    </div>
  );
}
