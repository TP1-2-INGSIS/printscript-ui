import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useStreamingTestRun } from '../useTestRun';

const getToken = vi.fn();
vi.mock('@auth0/auth0-react', () => ({
  useAuth0: () => ({ getAccessTokenSilently: getToken }),
}));

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static OPEN = 1;
  readyState = 1;
  closed = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
  send() {}
  close() {
    this.closed = true;
  }
  receive(msg: object) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

describe('useStreamingTestRun', () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    getToken.mockReset().mockResolvedValue('tok');
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('streams lines then exposes the final result and calls onFinished', async () => {
    const onFinished = vi.fn();
    const { result } = renderHook(() => useStreamingTestRun(onFinished));
    await act(async () => {
      await result.current.run('s1', 't1');
    });
    expect(result.current.status).toBe('running');
    expect(FakeWebSocket.instances[0].url).toContain('/snippets/s1/tests/t1/run?access_token=tok');
    expect(getToken).toHaveBeenCalledWith();
    act(() => FakeWebSocket.instances[0].receive({ type: 'output', value: 'one' }));
    act(() => FakeWebSocket.instances[0].receive({ type: 'output', value: 'two' }));
    expect(result.current.output).toEqual(['one', 'two']);
    act(() =>
      FakeWebSocket.instances[0].receive({
        type: 'result',
        status: 'FAILED',
        expectedOutputs: ['x'],
        actualOutputs: ['one', 'two'],
        error: { message: 'mismatch' },
      }),
    );
    expect(result.current.status).toBe('done');
    expect(result.current.result?.status).toBe('fail');
    expect(result.current.result?.error?.message).toBe('mismatch');
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('surfaces error messages and unexpected closes', async () => {
    const { result } = renderHook(() => useStreamingTestRun());
    await act(async () => {
      await result.current.run('s1', 't1');
    });
    act(() => FakeWebSocket.instances[0].receive({ type: 'error', message: 'infra' }));
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('infra');

    await act(async () => {
      await result.current.run('s1', 't1');
    });
    expect(result.current.error).toBeNull();
    act(() => FakeWebSocket.instances[1].onclose?.());
    expect(result.current.error).toBe('Connection closed before the test finished');
  });

  it('fails when the token cannot be obtained or the test is unsaved', async () => {
    getToken.mockRejectedValueOnce(new Error('no token'));
    const { result } = renderHook(() => useStreamingTestRun());
    await act(async () => {
      await result.current.run('s1', 't1');
    });
    expect(result.current.error).toBe('no token');
    await act(async () => {
      await result.current.run('s1', undefined);
    });
    expect(result.current.error).toBe('Save the test before running it');
    expect(result.current.isRunning).toBe(false);
  });

  it('cancel closes the socket and ignores later messages', async () => {
    const { result } = renderHook(() => useStreamingTestRun());
    await act(async () => {
      await result.current.run('s1', 't1');
    });
    const socket = FakeWebSocket.instances[0];
    const onmessage = socket.onmessage;
    act(() => result.current.cancel());
    expect(socket.closed).toBe(true);
    act(() => onmessage?.({ data: JSON.stringify({ type: 'output', value: 'late' }) }));
    expect(result.current.output).toEqual([]);
  });

  it('ignores a token that resolves after cancel, or fails after cancel', async () => {
    let resolveToken: (t: string) => void = () => {};
    getToken.mockReturnValueOnce(new Promise<string>((r) => (resolveToken = r)));
    const { result } = renderHook(() => useStreamingTestRun());
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.run('s1', 't1');
    });
    act(() => result.current.cancel());
    await act(async () => {
      resolveToken('tok');
      await pending;
    });
    expect(FakeWebSocket.instances).toHaveLength(0);

    let rejectToken: (e: Error) => void = () => {};
    getToken.mockReturnValueOnce(new Promise<string>((_, rej) => (rejectToken = rej)));
    act(() => {
      pending = result.current.run('s1', 't1');
    });
    act(() => result.current.cancel());
    await act(async () => {
      rejectToken(new Error('late'));
      await pending;
    });
    expect(result.current.error).toBeNull();
  });

  it('closes the socket on unmount', async () => {
    const { result, unmount } = renderHook(() => useStreamingTestRun());
    await act(async () => {
      await result.current.run('s1', 't1');
    });
    unmount();
    expect(FakeWebSocket.instances[0].closed).toBe(true);
  });
});
