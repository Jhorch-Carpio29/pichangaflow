import {
  ArrowLeftRight,
  BadgeCheck,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  CalendarRange,
  Car,
  ChartColumn,
  ClipboardList,
  Clock,
  CreditCard,
  History,
  Inbox,
  Landmark,
  LayoutDashboard,
  Lock,
  Map,
  MapPin,
  Package,
  PartyPopper,
  ReceiptText,
  ScanLine,
  ScrollText,
  ShieldCheck,
  ShoppingCart,
  Store,
  Ticket,
  UserCog,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const ROLES = ["admin-global", "admin-empresa", "cajero", "garitero", "cliente"] as const;

export type Rol = (typeof ROLES)[number];

export type OpcionMenu = { nombre: string; icono: LucideIcon; destino: string };

type GrupoMenu = { titulo: string; opciones: readonly OpcionMenu[] };

export type MenuRol = { nombreRol: string; grupos: readonly GrupoMenu[] };

/** Cada módulo nuevo agrega aquí sus opciones. La plantilla no se toca. */
export const MENUS: Record<Rol, MenuRol> = {
  "admin-global": {
    nombreRol: "Admin Global",
    grupos: [
      {
        titulo: "Plataforma",
        opciones: [
          { nombre: "Panel global", icono: LayoutDashboard, destino: "/" },
          { nombre: "Empresas", icono: Building2, destino: "/empresas" },
          { nombre: "Planes y suscripciones", icono: CreditCard, destino: "/planes" },
        ],
      },
      {
        titulo: "Control",
        opciones: [
          { nombre: "Auditoría global", icono: ShieldCheck, destino: "/auditoria" },
          { nombre: "Base de conocimiento", icono: BookOpen, destino: "/conocimiento" },
        ],
      },
    ],
  },
  "admin-empresa": {
    nombreRol: "Admin de empresa",
    grupos: [
      {
        titulo: "General",
        opciones: [
          { nombre: "Dashboard", icono: LayoutDashboard, destino: "/panel" },
          { nombre: "Agenda del día", icono: CalendarDays, destino: "/panel/agenda" },
          { nombre: "Pagos por verificar", icono: BadgeCheck, destino: "/panel/pagos" },
          { nombre: "Reportes", icono: ChartColumn, destino: "/panel/reportes" },
          { nombre: "Clientes", icono: Users, destino: "/panel/clientes" },
          { nombre: "Cierres de caja", icono: ReceiptText, destino: "/panel/cierres" },
        ],
      },
      {
        titulo: "Eventos",
        opciones: [
          { nombre: "Calendario de eventos", icono: CalendarRange, destino: "/panel/eventos" },
          { nombre: "Solicitudes", icono: Inbox, destino: "/panel/eventos/solicitudes" },
          { nombre: "Escáner de entradas", icono: ScanLine, destino: "/panel/escaner" },
        ],
      },
      {
        titulo: "Caja y tienda",
        opciones: [
          { nombre: "Turno de caja", icono: Landmark, destino: "/panel/turno" },
          { nombre: "Nueva reserva", icono: CalendarPlus, destino: "/panel/reservas/nueva" },
          { nombre: "Tienda", icono: ShoppingCart, destino: "/panel/tienda" },
          { nombre: "Productos", icono: Package, destino: "/panel/productos" },
          { nombre: "Inventario", icono: Boxes, destino: "/panel/inventario" },
        ],
      },
      {
        titulo: "Complejo",
        opciones: [
          { nombre: "Mi complejo", icono: Store, destino: "/panel/complejo" },
          { nombre: "Canchas y plano", icono: Map, destino: "/panel/canchas" },
          { nombre: "Horarios y tarifas", icono: Clock, destino: "/panel/tarifas" },
          { nombre: "Feriados y bloqueos", icono: CalendarOff, destino: "/panel/bloqueos" },
          { nombre: "Personal", icono: UserCog, destino: "/panel/personal" },
          { nombre: "Políticas", icono: ScrollText, destino: "/panel/politicas" },
          { nombre: "Medios de pago", icono: Wallet, destino: "/panel/medios-de-pago" },
          { nombre: "Cochera", icono: Car, destino: "/panel/cochera" },
          { nombre: "Base de conocimiento", icono: BookOpen, destino: "/panel/conocimiento" },
        ],
      },
      {
        titulo: "Control",
        opciones: [{ nombre: "Auditoría", icono: ShieldCheck, destino: "/panel/auditoria" }],
      },
    ],
  },
  cajero: {
    nombreRol: "Cajero",
    grupos: [
      {
        titulo: "Atención",
        opciones: [
          { nombre: "Inicio", icono: LayoutDashboard, destino: "/panel" },
          { nombre: "Agenda del día", icono: CalendarDays, destino: "/panel/agenda" },
          { nombre: "Pagos por verificar", icono: BadgeCheck, destino: "/panel/pagos" },
          { nombre: "Nueva reserva", icono: CalendarPlus, destino: "/panel/reservas/nueva" },
          { nombre: "Eventos", icono: CalendarRange, destino: "/panel/eventos" },
        ],
      },
      {
        titulo: "Caja",
        opciones: [
          { nombre: "Tienda", icono: ShoppingCart, destino: "/panel/tienda" },
          { nombre: "Turno de caja", icono: Landmark, destino: "/panel/turno" },
          { nombre: "Movimientos", icono: ArrowLeftRight, destino: "/panel/movimientos" },
        ],
      },
    ],
  },
  garitero: {
    nombreRol: "Garitero",
    grupos: [
      {
        titulo: "Puerta",
        opciones: [
          { nombre: "Inicio", icono: LayoutDashboard, destino: "/panel" },
          { nombre: "Reservas de hoy", icono: ClipboardList, destino: "/panel/reservas-de-hoy" },
          { nombre: "Cochera", icono: Car, destino: "/panel/cochera" },
          { nombre: "Escáner de entradas", icono: ScanLine, destino: "/panel/escaner" },
        ],
      },
      {
        titulo: "Caja",
        opciones: [{ nombre: "Turno de caja", icono: Landmark, destino: "/panel/turno" }],
      },
    ],
  },
  cliente: {
    nombreRol: "Cliente",
    grupos: [
      {
        titulo: "Reservar",
        opciones: [
          { nombre: "Mi resumen", icono: LayoutDashboard, destino: "/cuenta" },
          { nombre: "Inicio del complejo", icono: MapPin, destino: "/" },
          { nombre: "Mis reservas", icono: CalendarCheck, destino: "/cuenta/reservas" },
        ],
      },
      {
        titulo: "Eventos",
        opciones: [
          { nombre: "Solicitar evento", icono: PartyPopper, destino: "/cuenta/eventos/solicitar" },
          { nombre: "Mis eventos", icono: Ticket, destino: "/cuenta/eventos" },
        ],
      },
      {
        titulo: "Mi cuenta",
        opciones: [
          { nombre: "Mi perfil", icono: UserRound, destino: "/cuenta/perfil" },
          { nombre: "Historial", icono: History, destino: "/cuenta/historial" },
          { nombre: "Privacidad", icono: Lock, destino: "/cuenta/privacidad" },
        ],
      },
    ],
  },
};

/** Devuelve la opción que corresponde a una ruta: la más específica entre las que coinciden. */
/** Inicios de cada panel: solo cuentan en su ruta exacta, no como prefijo de las demás. */
const RAICES = new Set(["/", "/panel", "/cuenta"]);

export function destinoActivo(menu: MenuRol, ruta: string): OpcionMenu | undefined {
  const coincide = ({ destino }: OpcionMenu) => ruta === destino || (!RAICES.has(destino) && ruta.startsWith(`${destino}/`));

  return menu.grupos
    .flatMap((grupo) => grupo.opciones)
    .filter(coincide)
    .sort((a, b) => b.destino.length - a.destino.length)[0];
}

type RolSesion = "admin_global" | "admin_empresa" | "cajero" | "garitero" | "cliente";

/** Qué menú usa cada rol que devuelve el back. */
export const MENU_DE_ROL: Record<RolSesion, Rol> = {
  admin_global: "admin-global",
  admin_empresa: "admin-empresa",
  cajero: "cajero",
  garitero: "garitero",
  cliente: "cliente",
};

/** Pantalla donde empieza cada rol después de ingresar. */
export const INICIO_DE_ROL: Record<RolSesion, string> = {
  admin_global: "/",
  admin_empresa: "/panel",
  cajero: "/panel",
  garitero: "/panel",
  cliente: "/cuenta",
};
