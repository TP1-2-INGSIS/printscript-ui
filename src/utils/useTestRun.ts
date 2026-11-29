import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { BACKEND_URL } from './constants.ts';
import { TestCaseResult } from './queries.tsx';
import { startTestRun, TestRunHandle } from './testRun.ts';

export type TestRunStatus = 'idle' | 'connecting' | 'running' | 'done' | 'error';

/** Runs a test over WebSocket, exposing the output lines as they arrive and the final result. */
export const useStreamingTestRun = (onFinished?: () => void) => {
  const { getAccessTokenSilently } = useAuth0();
  const [status, setStatus] = useState<TestRunStatus>('idle');
  const [output, setOutput] = useState<string[]>([]);
  const [result, setResult] = useState<TestCaseResult | undefined>();
  const [error, setError] = useState<string | null>(null);
  const handleRef = useRef<TestRunHandle | null>(null);
  const runIdRef = useRef(0);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  const cancel = useCallback(() => {
    runIdRef.current++;
    handleRef.current?.stop();
    handleRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const run = useCallback(
    async (snippetId?: string, testId?: string) => {
      if (!snippetId || !testId) {
        setError('Save the test before running it');
        setStatus('error');
        return;
      }
      cancel();
      const id = runIdRef.current;
      setOutput([]);
      setResult(undefined);
      setError(null);
      setStatus('connecting');
      const current = () => id === runIdRef.current;
      try {
        const token = await getAccessTokenSilently();
        if (!current()) return;
        setStatus('running');
        handleRef.current = startTestRun(BACKEND_URL, snippetId, testId, token, {
          onOutput: (line) => setOutput((prev) => [...prev, line]),
          onResult: (r) => {
            setResult(r);
            setStatus('done');
            finishedRef.current?.();
          },
          onError: (message) => {
            setError(message);
            setStatus('error');
          },
        });
      } catch (e) {
        if (!current()) return;
        setError(e instanceof Error ? e.message : 'Could not start the test');
        setStatus('error');
      }
    },
    [cancel, getAccessTokenSilently],
  );

  return {
    run,
    cancel,
    status,
    output,
    result,
    error,
    isRunning: status === 'connecting' || status === 'running',
  };
};
