import { Snippet } from './snippet.ts';

export const PENDING_REFRESH_MS = 3000;

type PendingLike = Pick<Snippet, 'compliance' | 'formatStatus'>;

export const isPending = (snippet?: Pick<Snippet, 'compliance' | 'formatStatus'> | null): boolean =>
  snippet?.compliance === 'pending' || snippet?.formatStatus === 'PENDING';

/** Intervalo de refetch: PENDING_REFRESH_MS mientras haya algun snippet pending; false si no. */
export const pendingRefetchInterval = (
  snippets?: PendingLike | PendingLike[] | null,
): number | false => {
  const list = Array.isArray(snippets) ? snippets : snippets ? [snippets] : [];
  return list.some(isPending) ? PENDING_REFRESH_MS : false;
};

type QueryLike = { state: { status: string } };

/** Igual que pendingRefetchInterval, pero nunca hace polling si la query esta en error. */
export const pendingRefetchIntervalUnlessError = (
  snippets: Parameters<typeof pendingRefetchInterval>[0],
  query: QueryLike,
): number | false => (query.state.status === 'error' ? false : pendingRefetchInterval(snippets));

/** Estado del ultimo run de un test (lastStatus del backend). */
export type TestStatus = 'NOT_RUN' | 'PENDING' | 'PASSED' | 'FAILED';

export const parseTestStatus = (raw?: string | null): TestStatus => {
  switch (raw?.toUpperCase()) {
    case 'PENDING':
      return 'PENDING';
    case 'PASSED':
      return 'PASSED';
    case 'FAILED':
      return 'FAILED';
    default:
      return 'NOT_RUN';
  }
};

/** Polling de tests: PENDING_REFRESH_MS mientras algun test este PENDING; false si no. */
export const pendingTestsRefetchInterval = (
  tests: { lastStatus?: TestStatus }[] | null | undefined,
  query?: QueryLike,
): number | false =>
  query?.state.status === 'error' || !tests?.some((t) => t.lastStatus === 'PENDING')
    ? false
    : PENDING_REFRESH_MS;
