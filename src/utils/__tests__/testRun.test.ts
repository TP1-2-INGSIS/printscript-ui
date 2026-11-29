import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { parseTestRunMessage, startTestRun } from '../testRun';

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static OPEN = 1;
  readyState = 1;
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  receive(msg: object | string) {
    this.onmessage?.({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) });
  }
}

describe('parseTestRunMessage', () => {
  it('parses output, error and result messages', () => {
    expect(parseTestRunMessage('{"type":"output","value":"hi"}')).toEqual({
      type: 'output',
      value: 'hi',
    });
    expect(parseTestRunMessage('{"type":"error","message":"boom"}')).toEqual({
      type: 'error',
      message: 'boom',
    });
    expect(
      parseTestRunMessage(
        JSON.stringify({
          type: 'result',
          testId: 't',
          status: 'FAILED',
          expectedOutputs: ['1'],
          actualOutputs: ['2', 5],
          error: { rule: 'r', message: 'bad', line: 3, column: 4 },
        }),
      ),
    ).toEqual({
      type: 'result',
      result: {
        status: 'fail',
        expectedOutputs: ['1'],
        actualOutputs: ['2'],
        error: { rule: 'r', message: 'bad', line: 3, column: 4 },
      },
    });
  });

  it('maps PASSED, null error and missing arrays', () => {
    expect(parseTestRunMessage('{"type":"result","status":"PASSED","error":null}')).toEqual({
      type: 'result',
      result: { status: 'success', expectedOutputs: [], actualOutputs: [], error: undefined },
    });
  });

  it('rejects invalid payloads', () => {
    expect(parseTestRunMessage(5)).toBeNull();
    expect(parseTestRunMessage('nope')).toBeNull();
    expect(parseTestRunMessage('null')).toBeNull();
    expect(parseTestRunMessage('{"type":"output"}')).toBeNull();
    expect(parseTestRunMessage('{"type":"error"}')).toBeNull();
    expect(parseTestRunMessage('{"type":"result"}')).toBeNull();
    expect(parseTestRunMessage('{"type":"other"}')).toBeNull();
  });
});

describe('startTestRun', () => {
  const handlers = () => ({ onOutput: vi.fn(), onResult: vi.fn(), onError: vi.fn() });
  const open = (h: ReturnType<typeof handlers>) => {
    const handle = startTestRun('http://localhost:8080/api', 's1', 't1', 'tok', h);
    return { handle, socket: FakeWebSocket.instances[0] };
  };

  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('connects to the test run url', () => {
    const { socket } = open(handlers());
    expect(socket.url).toBe('ws://localhost:8080/api/snippets/s1/tests/t1/run?access_token=tok');
  });

  it('streams outputs then reports the result once and closes', () => {
    const h = handlers();
    const { socket } = open(h);
    socket.receive({ type: 'output', value: 'a' });
    socket.receive({ type: 'output', value: 'b' });
    socket.receive('garbage');
    expect(h.onOutput.mock.calls).toEqual([['a'], ['b']]);
    socket.receive({
      type: 'result',
      status: 'PASSED',
      expectedOutputs: ['a'],
      actualOutputs: ['a'],
    });
    expect(h.onResult).toHaveBeenCalledTimes(1);
    expect(h.onResult.mock.calls[0][0].status).toBe('success');
    expect(socket.closed).toBe(true);
    socket.onclose?.();
    socket.receive({ type: 'output', value: 'late' });
    expect(h.onError).not.toHaveBeenCalled();
    expect(h.onOutput).toHaveBeenCalledTimes(2);
  });

  it('reports server error messages', () => {
    const h = handlers();
    const { socket } = open(h);
    socket.receive({ type: 'error', message: 'runner down' });
    socket.onclose?.();
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError).toHaveBeenCalledWith('runner down');
    expect(h.onResult).not.toHaveBeenCalled();
  });

  it('reports an unexpected close before the result', () => {
    const h = handlers();
    const { socket } = open(h);
    socket.onclose?.();
    expect(h.onError).toHaveBeenCalledWith('Connection closed before the test finished');
  });

  it('reports connection errors', () => {
    const h = handlers();
    const { socket } = open(h);
    socket.onerror?.();
    socket.onclose?.();
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError).toHaveBeenCalledWith('Connection error');
  });

  it('stop sends a stop message, closes and silences callbacks', () => {
    const h = handlers();
    const { handle, socket } = open(h);
    handle.stop();
    expect(socket.sent).toEqual(['{"type":"stop"}']);
    expect(socket.closed).toBe(true);
    expect(socket.onclose).toBeNull();
    expect(h.onError).not.toHaveBeenCalled();
  });

  it('stop on a socket that is not open does not send', () => {
    const { handle, socket } = open(handlers());
    socket.readyState = 0;
    handle.stop();
    expect(socket.sent).toEqual([]);
  });
});
