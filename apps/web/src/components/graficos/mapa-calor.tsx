type Celda = { diaSemana: number; hora: number; porcentaje: number; horasAbiertas: number; horasReservadas: number };

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DIAS_LARGOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

/** Mapa de calor como tabla accesible: cada celda muestra su porcentaje y el verde sube con la ocupación (sin bajar el contraste del texto). */
export function MapaCalor({ celdas }: { celdas: readonly Celda[] }) {
  const horas = [...new Set(celdas.map(({ hora }) => hora))].sort((a, b) => a - b);
  const valor = new Map(celdas.map((celda) => [`${celda.diaSemana}-${celda.hora}`, celda]));

  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Mapa de ocupación (desplazable)">
      <table className="w-full border-separate border-spacing-1 text-xs">
        <caption className="sr-only">Porcentaje de ocupación por día de la semana y hora</caption>
        <thead>
          <tr>
            <th scope="col" className="w-14 text-left font-medium text-texto-suave">
              Hora
            </th>
            {DIAS.map((dia, i) => (
              <th key={dia} scope="col" className="font-medium text-texto-suave">
                <abbr title={DIAS_LARGOS[i]} className="no-underline">
                  {dia}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {horas.map((hora) => (
            <tr key={hora}>
              <th scope="row" className="text-left font-medium text-texto-suave tabular-nums">
                {String(hora).padStart(2, "0")}:00
              </th>
              {DIAS.map((_, i) => {
                const celda = valor.get(`${i + 1}-${hora}`);
                if (!celda || celda.horasAbiertas === 0) return <td key={i} className="rounded bg-fondo text-center text-texto-suave" aria-label="Cerrado">·</td>;
                return (
                  <td
                    key={i}
                    title={`${DIAS_LARGOS[i]} ${String(hora).padStart(2, "0")}:00 · ${celda.porcentaje} % (${celda.horasReservadas} de ${celda.horasAbiertas} h)`}
                    className="rounded py-1.5 text-center font-medium text-texto tabular-nums"
                    style={{ backgroundColor: `color-mix(in srgb, ${celda.porcentaje >= 70 ? "var(--coral)" : celda.porcentaje >= 40 ? "var(--violeta)" : "var(--azul)"} ${Math.max(6, Math.round(celda.porcentaje * 0.5))}%, var(--superficie))` }}
                  >
                    {celda.porcentaje}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
