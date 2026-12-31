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
    { label: 'Mi perfil', href: '/panel/perfil', ready: true },
    { label: 'Mi inscripción', href: '/panel/inscripcion', ready: true },
    { label: 'Mis pagos', href: '/panel/pagos', ready: true },
    { label: 'Mi asistencia', href: '/panel/asistencia', ready: true },
    { label: 'Mis resultados', href: '/panel/resultados', ready: true },
  ],
  docente: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Mis horarios', href: '/panel/horarios', ready: false },
    { label: 'Pasar lista', href: '/panel/asistencia', ready: true },
    { label: 'Materiales', href: '/panel/materiales', ready: false },
  ],
  coordinador: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Inscripciones', href: '/panel/inscripciones', ready: true },
    { label: 'Pagos', href: '/panel/pagos', ready: true },
    { label: 'Asistencia', href: '/panel/asistencia', ready: true },
    { label: 'Exámenes', href: '/panel/examenes', ready: false },
    { label: 'Reportes', href: '/panel/reportes', ready: false },
  ],
  admin: [
    { label: 'Inicio', href: '/panel', ready: true },
    { label: 'Inscripciones', href: '/panel/inscripciones', ready: true },
    { label: 'Pagos', href: '/panel/pagos', ready: true },
    { label: 'Asistencia', href: '/panel/asistencia', ready: true },
    { label: 'Ciclos y vacantes', href: '/panel/ciclos', ready: false },
    { label: 'Horarios', href: '/panel/horarios', ready: false },
    { label: 'Exámenes', href: '/panel/examenes', ready: false },
    { label: 'Reportes', href: '/panel/reportes', ready: false },
    { label: 'Contenido público', href: '/panel/contenido', ready: false },
    { label: 'Usuarios', href: '/panel/usuarios', ready: false },
  ],
};
