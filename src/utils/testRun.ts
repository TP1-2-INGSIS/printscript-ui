import { buildTestRunUrl } from './execution.ts';
import { TestCaseResult } from './queries.tsx';

export type TestRunMessage =
  | { type: 'output'; value: string }
  | { type: 'result'; result: TestCaseResult }
  | { type: 'error'; message: string };

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

const optionalNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Parses and validates a raw WebSocket payload of the test-run channel. Null when invalid. */
export const parseTestRunMessage = (raw: unknown): TestRunMessage | null => {
  if (typeof raw !== 'string') return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const msg = data as Record<string, unknown>;
  switch (msg.type) {
    case 'output':
      return typeof msg.value === 'string' ? { type: 'output', value: msg.value } : null;
    case 'error':
      return typeof msg.message === 'string' ? { type: 'error', message: msg.message } : null;
    case 'result': {
      if (typeof msg.status !== 'string') return null;
      const err = msg.error as Record<string, unknown> | null | undefined;
      return {
        type: 'result',
        result: {
          status: msg.status.toUpperCase() === 'PASSED' ? 'success' : 'fail',
          expectedOutputs: asStringArray(msg.expectedOutputs),
          actualOutputs: asStringArray(msg.actualOutputs),
          error:
            err && typeof err === 'object' && typeof err.message === 'string'
              ? {
                  message: err.message,
                  rule: typeof err.rule === 'string' ? err.rule : undefined,
                  line: optionalNumber(err.line),
                  column: optionalNumber(err.column),
                }
              : undefined,
        },
      };
    }
    default:
      return null;
  }
};

export type TestRunHandlers = {
  onOutput: (line: string) => void;
  onResult: (result: TestCaseResult) => void;
  onError: (message: string) => void;
};

export type TestRunHandle = { stop: () => void };

/**
 * Opens the test-run WebSocket and reports output lines as they arrive, then the final result.
 * Exactly one of onResult / onError is called, unless the run is stopped by the caller.
 */
export const startTestRun = (
  backendUrl: string,
  snippetId: string,
  testId: string,
  token: string,
  handlers: TestRunHandlers,
): TestRunHandle => {
  const socket = new WebSocket(buildTestRunUrl(backendUrl, snippetId, testId, token));
  let settled = false;

  const settle = (fn: () => void) => {
    if (settled) return;
    settled = true;
    fn();
  };

  socket.onmessage = (event) => {
    if (settled) return;
    const message = parseTestRunMessage(event.data);
    if (!message) return;
    switch (message.type) {
      case 'output':
        handlers.onOutput(message.value);
        break;
      case 'result':
        settle(() => handlers.onResult(message.result));
        socket.close();
        break;
      case 'error':
        settle(() => handlers.onError(message.message));
        socket.close();
        break;
    }
  };
  socket.onerror = () => settle(() => handlers.onError('Connection error'));
  socket.onclose = () =>
    settle(() => handlers.onError('Connection closed before the test finished'));

  return {
    stop: () => {
      settled = true;
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'stop' }));
      }
      socket.close();
    },
  };
};
