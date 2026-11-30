import { Pagination } from './pagination.ts';
import { FileType } from '../types/FileType.ts';

export type ComplianceEnum = 'pending' | 'failed' | 'not-compliant' | 'compliant';

export type CreateSnippet = {
  name: string;
  content: string;
  language: string;
  extension: string;
  description?: string | null;
  version?: string;
};

export type CreateSnippetWithLang = CreateSnippet & { language: string };

export type UpdateSnippet = {
  content?: string;
  name?: string;
  language?: string;
  description?: string | null;
  version?: string;
};

export type LintViolation = {
  rule: string;
  message: string;
  line?: number | null;
  column?: number | null;
};

export type Snippet = CreateSnippet & {
  id: string;
  description?: string | null;
  version?: string;
  role?: string;
  lintViolations?: LintViolation[];
  /** Reason the last lint run failed (compliance 'failed'), if the backend sent one. */
  lintError?: string;
} & SnippetStatus;

type SnippetStatus = {
  compliance: ComplianceEnum;
  author: string;
};
export type PaginatedSnippets = Pagination & {
  snippets: Snippet[];
};

export const getFileLanguage = (fileTypes: FileType[], fileExt?: string) => {
  return fileExt && fileTypes?.find((x) => x.extension == fileExt);
};

/**
 * Validates a file picked to replace a snippet's content. Returns the error message to show,
 * or null when the file's extension maps to the snippet's language.
 */
export const validateUpdateFile = (
  fileTypes: FileType[],
  fileName: string,
  snippetLanguage: string,
): string | null => {
  const ext = fileName.includes('.') ? fileName.split('.').at(-1) : undefined;
  const fileType = getFileLanguage(fileTypes, ext);
  if (!fileType) {
    return `File type ${ext ?? '(no extension)'} not supported`;
  }
  if (fileType.language.toLowerCase() !== snippetLanguage.toLowerCase()) {
    return `File language (${fileType.language}) does not match the snippet language (${snippetLanguage})`;
  }
  return null;
};
