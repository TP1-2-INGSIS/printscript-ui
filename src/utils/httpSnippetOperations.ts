import { z } from 'zod';
import {
  ComplianceEnum,
  CreateSnippet,
  FormatStatus,
  PaginatedSnippets,
  Snippet,
  UpdateSnippet,
} from './snippet';
import { FormatSnippetParams, SnippetFilterOptions, SnippetOperations } from './snippetOperations';
import { PaginatedUsers } from './users';
import { TestCase } from '../types/TestCase';
import { TestCaseResult } from './queries';
import { FileType } from '../types/FileType';
import { Rule } from '../types/Rule';
import { parseTestStatus } from './pendingRefresh';

export type TokenProvider = () => Promise<string>;

export const BackendSnippetSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  language: z.string(),
  version: z.string().optional().default('1.1'),
  ownerId: z.string(),
  role: z.string().optional().default('OWNER'),
  lintStatus: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type BackendSnippetSummary = z.infer<typeof BackendSnippetSummarySchema>;

export const BackendSnippetDetailSchema = BackendSnippetSummarySchema.extend({
  content: z.string(),
  formatStatus: z.string().optional(),
  description: z.string().nullable().optional(),
  version: z.string().optional(),
  lintViolations: z
    .array(
      z.object({
        rule: z.string().optional().default('lint'),
        message: z.string().optional().default(''),
        line: z.number().nullable().optional(),
        column: z.number().nullable().optional(),
      }),
    )
    .nullable()
    .optional(),
  sharedWith: z.array(z.string()).nullable().optional(),
  createdAt: z.string().optional(),
});

export type BackendSnippetDetail = z.infer<typeof BackendSnippetDetailSchema>;

export const BackendSnippetPageSchema = z.object({
  items: z.array(BackendSnippetSummarySchema),
  page: z.number(),
  size: z.number(),
  total: z.number(),
});

export type BackendSnippetPage = z.infer<typeof BackendSnippetPageSchema>;

export const BackendLanguageInfoSchema = z.object({
  id: z.string(),
  versions: z.array(z.string()),
});

export type BackendLanguageInfo = z.infer<typeof BackendLanguageInfoSchema>;

export const BackendUserSummarySchema = z.object({
  id: z.string(),
  name: z.string().optional().default(''),
  email: z.string(),
});

export type BackendUserSummary = z.infer<typeof BackendUserSummarySchema>;

export const BackendRuleConfigResponseSchema = z.object({
  language: z.string(),
  kind: z.string(),
  isDefault: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()),
});

export type BackendRuleConfigResponse = z.infer<typeof BackendRuleConfigResponseSchema>;

export const BackendTestViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  inputs: z.array(z.string()).optional().default([]),
  expectedOutputs: z.array(z.string()).optional().default([]),
  lastStatus: z.string().optional().default('NOT_RUN'),
});

export type BackendTestView = z.infer<typeof BackendTestViewSchema>;

export const BackendTestRunResultSchema = z.object({
  testId: z.string(),
  status: z.string(),
  expectedOutputs: z.array(z.string()).optional().default([]),
  actualOutputs: z.array(z.string()).optional().default([]),
  error: z
    .object({
      rule: z.string().nullish(),
      message: z.string(),
      line: z.number().nullish(),
      column: z.number().nullish(),
    })
    .nullish(),
});

export type BackendTestRunResult = z.infer<typeof BackendTestRunResultSchema>;

const mapTestView = (view: BackendTestView): TestCase => ({
  id: view.id,
  name: view.name,
  input: view.inputs,
  output: view.expectedOutputs,
  lastStatus: parseTestStatus(view.lastStatus),
});

const mapLintStatus = (status?: string): ComplianceEnum => {
  switch (status?.toUpperCase()) {
    case 'COMPLIANT':
      return 'compliant';
    case 'NON_COMPLIANT':
    case 'NOT-COMPLIANT':
      return 'not-compliant';
    case 'FAILED':
      return 'failed';
    case 'PENDING':
      return 'pending';
    default:
      // Unknown or missing status must not map to 'pending': the UI polls while pending.
      return 'failed';
  }
};

const mapSummaryToSnippet = (summary: BackendSnippetSummary): Snippet => ({
  id: summary.id,
  name: summary.name,
  language: summary.language,
  extension: summary.language === 'printscript' ? 'prs' : summary.language,
  content: '',
  compliance: mapLintStatus(summary.lintStatus),
  author: summary.ownerId,
  role: summary.role,
});

/** formatStatus ausente (backend viejo) o desconocido se trata como DONE. */
export const mapFormatStatus = (raw?: string | null): FormatStatus => {
  switch (raw?.toUpperCase()) {
    case 'PENDING':
      return 'PENDING';
    case 'FAILED':
      return 'FAILED';
    default:
      return 'DONE';
  }
};

const mapDetailToSnippet = (detail: BackendSnippetDetail): Snippet => ({
  id: detail.id,
  name: detail.name,
  description: detail.description,
  version: detail.version,
  language: detail.language,
  extension: detail.language === 'printscript' ? 'prs' : detail.language,
  content: detail.content ?? '',
  compliance: mapLintStatus(detail.lintStatus),
  formatStatus: mapFormatStatus(detail.formatStatus),
  author: detail.ownerId,
  role: detail.role,
  lintViolations: (detail.lintViolations || []).map((v) => ({
    rule: v.rule || 'lint',
    message: v.message || '',
    line: v.line,
    column: v.column,
  })),
});

const mapConfigToRules = (config: Record<string, unknown>): Rule[] => {
  return Object.entries(config).map(([name, value], index) => {
    const isActive = value !== null && value !== undefined && value !== false;
    let ruleValue: string | number | null = null;

    if (typeof value === 'number') {
      ruleValue = value;
    } else if (typeof value === 'string') {
      ruleValue = value;
    } else if (typeof value === 'boolean') {
      ruleValue = null;
    } else if (value !== null && value !== undefined) {
      ruleValue = JSON.stringify(value);
    }

    return {
      id: String(index + 1),
      name,
      isActive,
      value: ruleValue,
    };
  });
};

const mapRulesToConfig = (rules: Rule[]): Record<string, unknown> => {
  const config: Record<string, unknown> = {};

  for (const rule of rules) {
    if (!rule.isActive) {
      config[rule.name] = false;
      continue;
    }

    if (rule.value === null || rule.value === undefined || rule.value === '') {
      config[rule.name] = true;
    } else if (typeof rule.value === 'number') {
      config[rule.name] = rule.value;
    } else if (!isNaN(Number(rule.value)) && !isNaN(parseFloat(String(rule.value)))) {
      config[rule.name] = Number(rule.value);
    } else {
      config[rule.name] = rule.value;
    }
  }

  return config;
};

export type ErrorDetail = {
  rule?: string;
  message?: string;
  line?: number | null;
  column?: number | null;
  field?: string;
};

export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: ErrorDetail[];

  constructor(status: number, message: string, code?: string, details?: ErrorDetail[]) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
};

export class HttpSnippetOperations implements SnippetOperations {
  private readonly baseUrl: string;
  private readonly tokenProvider?: TokenProvider;
  private activeSnippetId?: string;

  constructor(baseUrl: string, tokenProvider?: TokenProvider) {
    this.baseUrl = (baseUrl || 'http://localhost:8080/api').replace(/\/+$/, '');
    this.tokenProvider = tokenProvider;
  }

  setActiveSnippetId(snippetId?: string) {
    this.activeSnippetId = snippetId;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
    schema?: z.ZodSchema<T>,
  ): Promise<T> {
    const cleanBase =
      this.baseUrl && this.baseUrl !== 'undefined' ? this.baseUrl : 'http://localhost:8080/api';
    const url = cleanBase + (path.startsWith('/') ? path : '/' + path);
    const headers = new Headers(options.headers || {});

    if (this.tokenProvider) {
      const token = await this.tokenProvider();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    // FormData: the browser sets multipart/form-data with its boundary; never force a Content-Type.
    if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`;
      let errorCode: string | undefined;
      let errorDetails: ErrorDetail[] | undefined;
      try {
        const errorBody = await response.json();
        if (errorBody && typeof errorBody === 'object') {
          if ('message' in errorBody && typeof errorBody.message === 'string') {
            errorMessage = errorBody.message;
          } else if ('error' in errorBody && typeof errorBody.error === 'string') {
            errorMessage = errorBody.error;
          }
          if ('code' in errorBody && typeof errorBody.code === 'string') {
            errorCode = errorBody.code;
          } else if ('error' in errorBody && typeof errorBody.error === 'string') {
            errorCode = errorBody.error;
          }
          if ('details' in errorBody && Array.isArray(errorBody.details)) {
            errorDetails = errorBody.details as ErrorDetail[];
          }
        }
      } catch {
        // Ignora falla de parsing del body si no es JSON
      }
      throw new HttpError(response.status, errorMessage, errorCode, errorDetails);
    }

    if (response.status === 204) {
      return undefined as unknown as T;
    }

    let rawData: unknown;
    if (response.status === 202) {
      // 202 Accepted: el backend procesa en segundo plano; el body es opcional.
      const text = await response.text();
      try {
        rawData = text ? JSON.parse(text) : undefined;
      } catch {
        rawData = undefined;
      }
      if (!schema || rawData === undefined) {
        return rawData as T;
      }
    } else {
      rawData = await response.json();
    }

    if (schema) {
      const parseResult = schema.safeParse(rawData);
      if (!parseResult.success) {
        throw new Error(
          `Contract validation failed: Backend response does not match expected schema. Errors: ${JSON.stringify(
            parseResult.error.format(),
          )}`,
        );
      }
      return parseResult.data;
    }

    return rawData as T;
  }

  async listSnippetDescriptors(
    page: number = 0,
    pageSize: number = 10,
    filterOrName?: string | SnippetFilterOptions,
  ): Promise<PaginatedSnippets> {
    const query = new URLSearchParams({
      page: String(page),
      size: String(pageSize),
    });

    if (typeof filterOrName === 'string') {
      if (filterOrName) {
        query.set('name', filterOrName);
      }
    } else if (filterOrName) {
      if (filterOrName.name) query.set('name', filterOrName.name);
      if (filterOrName.relation && filterOrName.relation !== 'ALL') {
        query.set('relation', filterOrName.relation);
      }
      if (filterOrName.language) query.set('language', filterOrName.language);
      if (filterOrName.lintStatus) query.set('lintStatus', filterOrName.lintStatus);
      if (filterOrName.sort) query.set('sort', filterOrName.sort);
      if (filterOrName.order) query.set('order', filterOrName.order);
    }

    const data = await this.request<BackendSnippetPage>(
      `/snippets?${query.toString()}`,
      {
        method: 'GET',
      },
      BackendSnippetPageSchema,
    );

    return {
      page: data.page,
      page_size: data.size,
      count: data.total,
      snippets: (data.items || []).map(mapSummaryToSnippet),
    };
  }

  async getSnippetById(id: string): Promise<Snippet | undefined> {
    this.activeSnippetId = id;
    try {
      const detail = await this.request<BackendSnippetDetail>(
        `/snippets/${id}`,
        {
          method: 'GET',
        },
        BackendSnippetDetailSchema,
      );
      return mapDetailToSnippet(detail);
    } catch (error) {
      if (
        (error instanceof HttpError && error.status === 404) ||
        (error instanceof Error && error.message.includes('404'))
      ) {
        return undefined;
      }
      throw error;
    }
  }

  async createSnippet(createSnippet: CreateSnippet): Promise<Snippet> {
    const payload: Record<string, unknown> = {
      name: createSnippet.name,
      content: createSnippet.content,
      language: createSnippet.language || 'printscript',
      version: createSnippet.version || '1.1',
    };
    if (createSnippet.description !== undefined) {
      payload.description = createSnippet.description;
    }

    const detail = await this.request<BackendSnippetDetail>(
      '/snippets',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      BackendSnippetDetailSchema,
    );

    return mapDetailToSnippet(detail);
  }

  async updateSnippetById(id: string, updateSnippet: UpdateSnippet): Promise<Snippet> {
    const payload: Record<string, unknown> = {};
    if (updateSnippet.content !== undefined) payload.content = updateSnippet.content;
    if (updateSnippet.name !== undefined) payload.name = updateSnippet.name;
    if (updateSnippet.description !== undefined) payload.description = updateSnippet.description;
    if (updateSnippet.language !== undefined) payload.language = updateSnippet.language;
    if (updateSnippet.version !== undefined) payload.version = updateSnippet.version;

    const detail = await this.request<BackendSnippetDetail>(
      `/snippets/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      BackendSnippetDetailSchema,
    );

    return mapDetailToSnippet(detail);
  }

  async updateSnippetFromFile(id: string, file: File): Promise<Snippet> {
    const form = new FormData();
    form.append('file', file, file.name);

    const detail = await this.request<BackendSnippetDetail>(
      `/snippets/${id}/upload`,
      {
        method: 'PUT',
        body: form,
      },
      BackendSnippetDetailSchema,
    );

    return mapDetailToSnippet(detail);
  }

  async deleteSnippet(id: string): Promise<string> {
    await this.request<void>(`/snippets/${id}`, {
      method: 'DELETE',
    });
    return id;
  }

  async downloadSnippet(
    id: string,
    formatted: boolean = false,
  ): Promise<{ blob: Blob; filename: string }> {
    const cleanBase =
      this.baseUrl && this.baseUrl !== 'undefined' ? this.baseUrl : 'http://localhost:8080/api';
    const url = `${cleanBase}/snippets/${id}/download?formatted=${formatted}`;
    const headers = new Headers();

    if (this.tokenProvider) {
      const token = await this.tokenProvider();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    const response = await fetch(url, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      let errorMessage = `Download failed with status ${response.status}`;
      try {
        const errorBody = await response.json();
        if (errorBody && typeof errorBody === 'object' && 'message' in errorBody) {
          errorMessage = String(errorBody.message);
        }
      } catch {
        // Ignora falla de parsing del body si no es JSON
      }
      throw new HttpError(response.status, errorMessage);
    }

    const disposition = response.headers.get('content-disposition');
    let filename = `snippet-${id}.txt`;
    if (disposition) {
      const match = disposition.match(/filename\*?=['"]?(?:UTF-\d['"]*)?([^;\r\n"']*)['"]?/i);
      if (match && match[1]) {
        filename = match[1].trim();
      }
    }

    const blob = await response.blob();
    return { blob, filename };
  }

  async getFileTypes(): Promise<FileType[]> {
    const languages = await this.request<BackendLanguageInfo[]>(
      '/languages',
      {
        method: 'GET',
      },
      z.array(BackendLanguageInfoSchema),
    );

    return languages.map((lang) => ({
      language: lang.id,
      extension: lang.id === 'printscript' ? 'prs' : lang.id,
      versions: lang.versions || [],
    }));
  }

  async getUserFriends(
    name: string = '',
    page: number = 1,
    pageSize: number = 10,
  ): Promise<PaginatedUsers> {
    const query = new URLSearchParams({
      search: name,
      limit: String(pageSize),
    });

    const users = await this.request<BackendUserSummary[]>(
      `/users?${query.toString()}`,
      {
        method: 'GET',
      },
      z.array(BackendUserSummarySchema),
    );

    return {
      page,
      page_size: pageSize,
      count: users.length,
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
      })),
    };
  }

  async shareSnippet(snippetId: string, userId: string): Promise<Snippet> {
    await this.request<void>(`/snippets/${snippetId}/share`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });

    const snippet = await this.getSnippetById(snippetId);
    if (!snippet) {
      throw new Error(`Snippet ${snippetId} not found after sharing`);
    }

    return snippet;
  }

  async getFormatRules(): Promise<Rule[]> {
    const response = await this.request<BackendRuleConfigResponse>(
      '/rules/printscript/format',
      {
        method: 'GET',
      },
      BackendRuleConfigResponseSchema,
    );

    return mapConfigToRules(response.config || {});
  }

  async modifyFormatRule(newRules: Rule[]): Promise<Rule[]> {
    const config = mapRulesToConfig(newRules);

    await this.request<unknown>('/rules/printscript/format', {
      method: 'PUT',
      body: JSON.stringify({ config }),
    });

    return newRules;
  }

  async getLintingRules(): Promise<Rule[]> {
    const response = await this.request<BackendRuleConfigResponse>(
      '/rules/printscript/lint',
      {
        method: 'GET',
      },
      BackendRuleConfigResponseSchema,
    );

    return mapConfigToRules(response.config || {});
  }

  async modifyLintingRule(newRules: Rule[]): Promise<Rule[]> {
    const config = mapRulesToConfig(newRules);

    await this.request<unknown>('/rules/printscript/lint', {
      method: 'PUT',
      body: JSON.stringify({ config }),
    });

    return newRules;
  }

  async formatSnippet({ content, language, version }: FormatSnippetParams): Promise<string> {
    let resolvedVersion = version;
    if (!resolvedVersion) {
      const fileTypes = await this.getFileTypes();
      const versions = fileTypes.find((f) => f.language === language)?.versions ?? [];
      resolvedVersion = versions[versions.length - 1];
    }

    const response = await this.request<{ content: string }>(
      '/snippets/format',
      {
        method: 'POST',
        body: JSON.stringify({ content, language, version: resolvedVersion }),
      },
      z.object({ content: z.string() }),
    );

    return response.content;
  }

  async getTestCases(snippetId?: string): Promise<TestCase[]> {
    const targetId = snippetId || this.activeSnippetId;
    if (!targetId) {
      return [];
    }

    const views = await this.request<BackendTestView[]>(
      `/snippets/${targetId}/tests`,
      {
        method: 'GET',
      },
      z.array(BackendTestViewSchema),
    );

    return views.map(mapTestView);
  }

  async postTestCase(testCase: Partial<TestCase>, snippetId?: string): Promise<TestCase> {
    const targetId = snippetId || this.activeSnippetId;
    if (!targetId) {
      throw new Error('Cannot save test case without active snippetId');
    }

    const payload = {
      name: testCase.name ?? '',
      inputs: testCase.input ?? [],
      expectedOutputs: testCase.output ?? [],
    };

    if (testCase.id) {
      const view = await this.request<BackendTestView>(
        `/snippets/${targetId}/tests/${testCase.id}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
        BackendTestViewSchema,
      );

      return mapTestView(view);
    }

    const view = await this.request<BackendTestView>(
      `/snippets/${targetId}/tests`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      BackendTestViewSchema,
    );

    return mapTestView(view);
  }

  async removeTestCase(id: string, snippetId?: string): Promise<string> {
    const targetId = snippetId || this.activeSnippetId;
    if (!targetId) {
      throw new Error('Cannot remove test case without active snippetId');
    }

    await this.request<void>(`/snippets/${targetId}/tests/${id}`, {
      method: 'DELETE',
    });

    return id;
  }

  async testSnippet(testCase: Partial<TestCase>, snippetId?: string): Promise<TestCaseResult> {
    const targetId = snippetId || this.activeSnippetId;
    if (!targetId || !testCase.id) {
      return { status: 'fail', expectedOutputs: [], actualOutputs: [] };
    }

    const result = await this.request<BackendTestRunResult>(
      `/snippets/${targetId}/tests/${testCase.id}/run`,
      {
        method: 'POST',
      },
      BackendTestRunResultSchema,
    );

    return {
      status: result.status.toUpperCase() === 'PASSED' ? 'success' : 'fail',
      expectedOutputs: result.expectedOutputs,
      actualOutputs: result.actualOutputs,
      error: result.error
        ? {
            message: result.error.message,
            rule: result.error.rule ?? undefined,
            line: result.error.line ?? undefined,
            column: result.error.column ?? undefined,
          }
        : undefined,
    };
  }
}
