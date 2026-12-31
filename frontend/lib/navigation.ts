import type { Role } from './types';

export interface NavItem {
  label: string;
  href: string;
  /** false: la sección aún no está disponible (se muestra como "Próximamente"). */
  ready: boolean;
}

/**
 * Menú del panel por rol. Cada rol ve solo lo que la API le permite
 * (policies de Laravel). ready: false se muestra como "Próximamente".
 */
export const NAVIGATION: Record<Role, NavItem[]> = {
  estudiante: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Mi perfil', href: '/panel/perfil', ready: true },
    { label: 'Mi inscripción', href: '/panel/inscripcion', ready: true },
    { label: 'Mis pagos', href: '/panel/pagos', ready: true },
    { label: 'Mi asistencia', href: '/panel/asistencia', ready: true },
    { label: 'Mis resultados', href: '/panel/resultados', ready: true },
    { label: 'Materiales', href: '/panel/materiales', ready: true },
  ],
  docente: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Mis horarios', href: '/panel/horarios', ready: true },
    { label: 'Pasar lista', href: '/panel/asistencia', ready: true },
    { label: 'Materiales', href: '/panel/materiales', ready: true },
  ],
  coordinador: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Inscripciones', href: '/panel/inscripciones', ready: true },
    { label: 'Pagos', href: '/panel/pagos', ready: true },
    { label: 'Asistencia', href: '/panel/asistencia', ready: true },
    { label: 'Exámenes', href: '/panel/examenes', ready: true },
    { label: 'Materiales', href: '/panel/materiales', ready: true },
    { label: 'Reportes', href: '/panel/reportes', ready: true },
  ],
  admin: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Inscripciones', href: '/panel/inscripciones', ready: true },
    { label: 'Pagos', href: '/panel/pagos', ready: true },
    { label: 'Asistencia', href: '/panel/asistencia', ready: true },
    { label: 'Ciclos y vacantes', href: '/panel/ciclos', ready: true },
    { label: 'Horarios', href: '/panel/horarios', ready: true },
    { label: 'Exámenes', href: '/panel/examenes', ready: true },
    { label: 'Materiales', href: '/panel/materiales', ready: true },
    { label: 'Reportes', href: '/panel/reportes', ready: true },
    { label: 'Contenido público', href: '/panel/contenido', ready: true },
    { label: 'Usuarios', href: '/panel/usuarios', ready: true },
  ],
};
