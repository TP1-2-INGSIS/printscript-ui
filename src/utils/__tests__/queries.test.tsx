import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from 'react-query';
import React from 'react';
import {
  useGetSnippets,
  useGetSnippetById,
  useGetTestCases,
  useUpdateSnippetFromFile,
} from '../queries';
import { HttpSnippetOperations } from '../httpSnippetOperations';
import { PENDING_REFRESH_MS, pendingRefetchIntervalUnlessError } from '../pendingRefresh';
import { Snippet } from '../snippet';

vi.mock('@auth0/auth0-react', () => ({
  useAuth0: () => ({ getAccessTokenSilently: vi.fn() }),
}));

const snip = (compliance: Snippet['compliance']) => ({ id: '1', compliance }) as Snippet;
const page = (compliance: Snippet['compliance']) => ({
  page: 0,
  page_size: 10,
  count: 1,
  snippets: [snip(compliance)],
});

const wrapperFor = (client: QueryClient) => {
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

const flush = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe('pending polling', () => {
  let client: QueryClient;
  beforeEach(() => {
    vi.useFakeTimers();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  afterEach(() => {
    client.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('list polls while pending and stops once none is pending', async () => {
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'listSnippetDescriptors')
      .mockResolvedValueOnce(page('pending') as never)
      .mockResolvedValue(page('compliant') as never);
    renderHook(() => useGetSnippets(0, 10), { wrapper: wrapperFor(client) });
    await flush(0);
    expect(spy).toHaveBeenCalledTimes(1);
    await flush(PENDING_REFRESH_MS);
    expect(spy).toHaveBeenCalledTimes(2);
    await flush(PENDING_REFRESH_MS * 3);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('list stops polling when the query errors', async () => {
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'listSnippetDescriptors')
      .mockResolvedValueOnce(page('pending') as never)
      .mockRejectedValue(new Error('boom'));
    renderHook(() => useGetSnippets(0, 10), { wrapper: wrapperFor(client) });
    await flush(0);
    await flush(PENDING_REFRESH_MS);
    expect(spy).toHaveBeenCalledTimes(2);
    await flush(PENDING_REFRESH_MS * 3);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('detail polls while pending and stops when compliant', async () => {
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'getSnippetById')
      .mockResolvedValueOnce(snip('pending'))
      .mockResolvedValue(snip('compliant'));
    renderHook(() => useGetSnippetById('1'), { wrapper: wrapperFor(client) });
    await flush(0);
    await flush(PENDING_REFRESH_MS);
    expect(spy).toHaveBeenCalledTimes(2);
    await flush(PENDING_REFRESH_MS * 3);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('detail polls while formatStatus is PENDING and stops when DONE', async () => {
    const withFormat = (formatStatus: Snippet['formatStatus']) =>
      ({ id: '1', compliance: 'compliant', formatStatus }) as Snippet;
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'getSnippetById')
      .mockResolvedValueOnce(withFormat('PENDING'))
      .mockResolvedValue(withFormat('DONE'));
    renderHook(() => useGetSnippetById('1'), { wrapper: wrapperFor(client) });
    await flush(0);
    await flush(PENDING_REFRESH_MS);
    expect(spy).toHaveBeenCalledTimes(2);
    await flush(PENDING_REFRESH_MS * 3);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('detail does not poll when formatStatus is absent', async () => {
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'getSnippetById')
      .mockResolvedValue(snip('compliant'));
    renderHook(() => useGetSnippetById('1'), { wrapper: wrapperFor(client) });
    await flush(0);
    await flush(PENDING_REFRESH_MS * 3);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('format polling also stops on error', () => {
    const s = { id: '1', compliance: 'compliant', formatStatus: 'PENDING' } as Snippet;
    expect(pendingRefetchIntervalUnlessError(s, { state: { status: 'error' } })).toBe(false);
    expect(pendingRefetchIntervalUnlessError(s, { state: { status: 'success' } })).toBe(
      PENDING_REFRESH_MS,
    );
  });

  it('test list polls while a test is PENDING and stops afterwards', async () => {
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'getTestCases')
      .mockResolvedValueOnce([{ id: 't', name: 't', lastStatus: 'PENDING' }])
      .mockResolvedValue([{ id: 't', name: 't', lastStatus: 'PASSED' }]);
    const { result } = renderHook(() => useGetTestCases('1'), { wrapper: wrapperFor(client) });
    await flush(0);
    expect(spy).toHaveBeenCalledTimes(1);
    await flush(PENDING_REFRESH_MS);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(result.current.data?.[0].lastStatus).toBe('PASSED');
    await flush(PENDING_REFRESH_MS * 3);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('decision helper returns false on error even if pending', () => {
    expect(
      pendingRefetchIntervalUnlessError([snip('pending')], { state: { status: 'error' } }),
    ).toBe(false);
    expect(
      pendingRefetchIntervalUnlessError([snip('pending')], { state: { status: 'success' } }),
    ).toBe(PENDING_REFRESH_MS);
  });
});

describe('useUpdateSnippetFromFile', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uploads the file and invalidates the snippet, the list and its tests', async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const spy = vi
      .spyOn(HttpSnippetOperations.prototype, 'updateSnippetFromFile')
      .mockResolvedValue({ id: 's1' } as Snippet);
    const file = new File(['println(1);'], 'a.prs');
    const { result } = renderHook(() => useUpdateSnippetFromFile(), {
      wrapper: wrapperFor(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ id: 's1', file });
    });

    expect(spy).toHaveBeenCalledWith('s1', file);
    expect(invalidate).toHaveBeenCalledWith(['snippet', 's1']);
    expect(invalidate).toHaveBeenCalledWith(['testCases', 's1']);
    expect(invalidate).toHaveBeenCalledWith('listSnippets');
    client.clear();
  });

  it('does not invalidate when the upload fails', async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    vi.spyOn(HttpSnippetOperations.prototype, 'updateSnippetFromFile').mockRejectedValue(
      new Error('boom'),
    );
    const { result } = renderHook(() => useUpdateSnippetFromFile(), {
      wrapper: wrapperFor(client),
    });

    await act(async () => {
      await expect(
        result.current.mutateAsync({ id: 's1', file: new File(['x'], 'a.prs') }),
      ).rejects.toThrow('boom');
    });

    expect(invalidate).not.toHaveBeenCalled();
    client.clear();
  });
});
