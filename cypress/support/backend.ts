import { installFakeWebSocket, WsHandler } from './fakeWebSocket';

/**
 * Backend stubs shared by the specs. The app is built with VITE_BACKEND_URL pointing to an
 * absolute URL (default http://localhost:8080/api) that nothing listens on: every call the
 * specs rely on is answered by cy.intercept.
 */
export const apiBase = (): string =>
  String(
    Cypress.env('BACKEND_URL') || Cypress.env('VITE_BACKEND_URL') || 'http://localhost:8080/api',
  ).replace(/\/+$/, '');

type RouteMatcher = { method: string; hostname: string; pathname: string };

export const route = (method: string, path: string): RouteMatcher => {
  const url = new URL(apiBase());
  return {
    method,
    hostname: url.hostname,
    pathname: url.pathname.replace(/\/+$/, '') + path,
  };
};

export const ME = 'auth0|e2e-user';

export type SnippetSummary = {
  id: string;
  name: string;
  language: string;
  version: string;
  ownerId: string;
  role: 'OWNER' | 'READ';
  lintStatus: string;
  updatedAt: string;
};

export type SnippetDetail = SnippetSummary & {
  content: string;
  formatStatus: 'PENDING' | 'DONE' | 'FAILED';
  description: string | null;
  lintViolations: { rule: string; message: string; line: number; column: number }[];
  sharedWith: string[];
  createdAt: string;
};

export const summary = (overrides: Partial<SnippetSummary> = {}): SnippetSummary => ({
  id: 's1',
  name: 'Cool Snippet',
  language: 'printscript',
  version: '1.1',
  ownerId: ME,
  role: 'OWNER',
  lintStatus: 'COMPLIANT',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

export const detail = (overrides: Partial<SnippetDetail> = {}): SnippetDetail => ({
  ...summary(),
  content: 'let a: number = 5;\nprintln(a);',
  formatStatus: 'DONE',
  description: 'Prints a number',
  lintViolations: [],
  sharedWith: [],
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

export const LANGUAGES = [
  { id: 'printscript', versions: ['1.0', '1.1'] },
  { id: 'java', versions: ['17'] },
];

export const page = (items: SnippetSummary[]) => ({
  items,
  page: 0,
  size: 10,
  total: items.length,
});

/**
 * Stubs the calls every screen makes (CORS preflight, languages, snippet list). Later
 * cy.intercept calls take precedence, so a spec can override any of them.
 * Aliases: @getLanguages, @listSnippets.
 */
export const stubBackend = (items: SnippetSummary[] = [summary()]) => {
  cy.intercept({ method: 'OPTIONS', url: `${apiBase()}/**` }, (req) => {
    req.reply({
      statusCode: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization,content-type',
        'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
    });
  });
  cy.intercept(route('GET', '/languages'), { body: LANGUAGES }).as('getLanguages');
  cy.intercept(route('GET', '/snippets'), (req) => req.reply({ body: page(items) })).as(
    'listSnippets',
  );
};

/** Stubs the detail endpoint (and an empty test list) of one snippet. Aliases: @getSnippet, @getTests. */
export const stubSnippet = (snippet: SnippetDetail = detail()) => {
  cy.intercept(route('GET', `/snippets/${snippet.id}`), { body: snippet }).as('getSnippet');
  cy.intercept(route('GET', `/snippets/${snippet.id}/tests`), { body: [] }).as('getTests');
};

/** Loads the home screen and opens the snippet in the detail drawer. */
export const openSnippet = (
  name = 'Cool Snippet',
  options: { ws?: WsHandler } = {},
): Cypress.Chainable => {
  cy.visit('/', {
    onBeforeLoad: (win) => {
      if (options.ws) installFakeWebSocket(win, options.ws);
    },
  });
  cy.wait('@listSnippets');
  cy.contains('[data-testid="snippet-row"]', name).click();
  return cy.wait('@getSnippet');
};

export const tab = (name: string) => cy.contains('[role="tab"]', name);

/** Retries until some request made to the aliased route has a URL containing `fragment`. */
export const expectRequestUrl = (alias: string, fragment: string) =>
  cy.get(`${alias}.all`).should((calls) => {
    const urls = (calls as unknown as { request: { url: string } }[]).map((c) => c.request.url);
    expect(
      urls.some((u) => u.includes(fragment)),
      `${fragment} in ${urls.join(', ')}`,
    ).to.eq(true);
  });
