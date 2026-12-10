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
import { useBorrarFicha, useFichas, useGuardarFicha, type RutaFichas } from "./api";

/** Crear o editar una ficha. */
function FormularioFicha({ ruta, ficha, alTerminar }: { ruta: RutaFichas; ficha?: FichaGuardada; alTerminar: () => void }) {
  const guardar = useGuardarFicha(ruta);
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

function EditarFicha({ ruta, ficha }: { ruta: RutaFichas; ficha: FichaGuardada }) {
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
      <FormularioFicha ruta={ruta} ficha={ficha} alTerminar={() => setAbierto(false)} />
    </Dialogo>
  );
}

function BorrarFicha({ ruta, ficha }: { ruta: RutaFichas; ficha: FichaGuardada }) {
  const borrar = useBorrarFicha(ruta);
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

const TEXTOS = {
  "/api/conocimiento": {
    aviso: "El asistente ya conoce tu perfil, horarios, tarifas, políticas y disponibilidad.",
    detalle: "Agrega aquí lo demás: preguntas frecuentes, promociones o reglas del complejo. Los cambios se usan desde el siguiente mensaje.",
    ejemplos: "Por ejemplo: ¿Tienen duchas? ¿Se puede llevar parrilla? ¿Hay promoción los martes?",
  },
  "/api/plataforma/conocimiento": {
    aviso: "Estas fichas las usa el asistente de todos los complejos.",
    detalle: "Escribe preguntas frecuentes de la plataforma: cómo crear la cuenta, recuperar la contraseña o pagar. Si un complejo dice otra cosa, manda lo del complejo.",
    ejemplos: "Por ejemplo: ¿Cómo creo mi cuenta? ¿Cómo recupero mi contraseña? ¿Cómo subo la captura del pago?",
  },
} as const;

/** Base de conocimiento del chatbot: la de un complejo (RF-CFG-12) o la general de la plataforma (RF-AG-10). */
export function PantallaConocimiento({ ruta = "/api/conocimiento" }: { ruta?: RutaFichas }) {
  const fichas = useFichas(ruta);
  const textos = TEXTOS[ruta];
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
      <FormularioFicha ruta={ruta} alTerminar={() => setCreando(false)} />
    </Dialogo>
  );

  return (
    <div className="space-y-5">
      <Aviso titulo={textos.aviso}>{textos.detalle}</Aviso>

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
            <EstadoVacio icono={BookOpen} titulo="Aún no hay fichas" descripcion={textos.ejemplos} accion={nueva} />
          )}
          {fichas.data && fichas.data.length > 0 && (
            <ul className="divide-y divide-borde" aria-label="Fichas">
              {fichas.data.map((ficha) => (
                <li key={ficha.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-texto">{ficha.titulo}</h3>
                    <p className="mt-0.5 line-clamp-3 text-sm whitespace-pre-line text-texto-suave">{ficha.texto}</p>
                  </div>
                  <EditarFicha ruta={ruta} ficha={ficha} />
                  <BorrarFicha ruta={ruta} ficha={ficha} />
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
