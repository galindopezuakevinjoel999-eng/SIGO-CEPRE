import type { Role } from './types';

export interface NavItem {
  label: string;
  href: string;
  /** false: la sección se construye en un paso posterior de la fase 3. */
  ready: boolean;
}

/**
 * Menú del panel por rol. Cada rol ve solo lo que la API le permite
 * (policies de Laravel). ready: false se muestra como "Próximamente".
 */
export const NAVIGATION: Record<Role, NavItem[]> = {
  estudiante: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Mi perfil', href: '/panel/perfil', ready: false },
    { label: 'Mi inscripción', href: '/panel/inscripcion', ready: false },
    { label: 'Mis pagos', href: '/panel/pagos', ready: false },
    { label: 'Mi asistencia', href: '/panel/asistencia', ready: false },
    { label: 'Mis resultados', href: '/panel/resultados', ready: false },
  ],
  docente: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Mis horarios', href: '/panel/horarios', ready: false },
    { label: 'Asistencia', href: '/panel/asistencia', ready: false },
    { label: 'Materiales', href: '/panel/materiales', ready: false },
  ],
  coordinador: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Inscripciones', href: '/panel/inscripciones', ready: false },
    { label: 'Asistencia', href: '/panel/asistencia', ready: false },
    { label: 'Exámenes', href: '/panel/examenes', ready: false },
    { label: 'Reportes', href: '/panel/reportes', ready: false },
  ],
  admin: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Inscripciones', href: '/panel/inscripciones', ready: false },
    { label: 'Pagos', href: '/panel/pagos', ready: false },
    { label: 'Ciclos y vacantes', href: '/panel/ciclos', ready: false },
    { label: 'Horarios', href: '/panel/horarios', ready: false },
    { label: 'Exámenes', href: '/panel/examenes', ready: false },
    { label: 'Reportes', href: '/panel/reportes', ready: false },
    { label: 'Contenido público', href: '/panel/contenido', ready: false },
    { label: 'Usuarios', href: '/panel/usuarios', ready: false },
  ],
};
