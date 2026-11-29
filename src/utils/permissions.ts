import { Snippet } from './snippet.ts';

/** Solo el OWNER puede editar, borrar, compartir y gestionar tests; READ es solo lectura. */
export const isOwner = (snippet?: Pick<Snippet, 'role'> | null): boolean =>
  !!snippet && (snippet.role ?? 'OWNER').toUpperCase() === 'OWNER';
