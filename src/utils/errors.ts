import { ErrorDetail, HttpError } from './httpSnippetOperations.ts';

/** Normaliza un error de la API a mensaje + detalles (rule/line/column) para mostrar. */
export const toErrorInfo = (
  err: unknown,
  fallback: string,
): { message: string; details: ErrorDetail[] } => {
  if (err instanceof HttpError) {
    return { message: err.message, details: err.details ?? [] };
  }
  if (err instanceof Error) {
    return { message: err.message, details: [] };
  }
  return { message: fallback, details: [] };
};
