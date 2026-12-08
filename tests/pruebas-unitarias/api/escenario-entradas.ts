import { abrirTurno } from "../../../apps/api/src/application/casos-de-uso/caja/turno";
import { generarEntradas } from "../../../apps/api/src/application/casos-de-uso/eventos/entradas";
import { cobrarEvento } from "../../../apps/api/src/application/casos-de-uso/eventos/pagos";
import { fijarTarifaCancha, registrarEvento } from "../../../apps/api/src/application/casos-de-uso/eventos/solicitudes";
import { usuarioDePrueba } from "./dobles";
import { AHORA, preparar } from "./escenario-reservas";

/** Un concierto de aforo 300 aprobado (S/ 400 un día); `confirmar` cobra el adelanto en caja. */
export async function conConcierto() {
  const base = await preparar();
  const admin = base.como(base.admin.usuario, "admin_empresa");
  const caja = base.como(base.cajero, "cajero");
  const garitero = usuarioDePrueba("puerta@ejemplo.pe", { hashClave: "hash:clave" });
  const duena = usuarioDePrueba("duena@ejemplo.pe", { hashClave: "hash:clave" });
  base.usuarios.push(garitero, duena);
  await base.deps.membresias.guardar({ usuarioId: garitero.id, empresaId: base.empresa.id, rol: "garitero" });
  await base.deps.membresias.guardar({ usuarioId: duena.id, empresaId: base.empresa.id, rol: "admin_empresa" });
  await fijarTarifaCancha(base.cancha.id, 40_000, admin, base.deps);
  const nuevo = (tipo: "concierto" | "campeonato") =>
    registrarEvento(
      {
        tipo,
        primerDia: tipo === "concierto" ? "2030-02-09" : "2030-02-16",
        ultimoDia: tipo === "concierto" ? "2030-02-09" : "2030-02-16",
        canchas: [base.cancha.id],
        asistentes: 300,
        aforo: tipo === "concierto" ? 300 : null,
        contacto: { nombre: "Ana Torres", celular: "987111222" },
        cliente: { tipo: "cuenta", correo: base.ana.correo },
      },
      admin,
      base.deps,
      AHORA,
    );
  const concierto = await nuevo("concierto");
  await abrirTurno(5_000, caja, base.deps, AHORA);
  const confirmar = (id = concierto.id) => cobrarEvento(id, { id: crypto.randomUUID(), monto: 40_000, medio: "yape", operacion: "000123" }, caja, base.deps);
  const generar = (tipos: { nombre: string; cantidad: number }[], id = crypto.randomUUID()) => generarEntradas(concierto.id, { id, tipos }, admin, base.deps);
  return { ...base, adminCtx: admin, caja, garitero, duena, gariteroCtx: base.como(garitero, "garitero"), concierto, nuevo, confirmar, generar };
}
