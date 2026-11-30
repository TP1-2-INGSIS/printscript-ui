import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TabPanel } from './TabPanel';
import { TestCase } from '../../types/TestCase';

const getToken = vi.fn();
vi.mock('@auth0/auth0-react', () => ({
  useAuth0: () => ({ getAccessTokenSilently: getToken }),
}));

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static OPEN = 1;
  readyState = 1;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
  send() {}
  close() {}
  receive(msg: object) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

const test: TestCase = {
  id: 't1',
  name: 'my test',
  input: [],
  output: ['3'],
  lastStatus: 'PENDING',
};

describe('TabPanel', () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    getToken.mockReset().mockResolvedValue('tok');
    vi.stubGlobal('WebSocket', FakeWebSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the stored status and streams live output then the final result', async () => {
    const onTestFinished = vi.fn();
    render(
      <TabPanel
        index={0}
        value={0}
        snippetId="s1"
        test={test}
        setTestCase={vi.fn()}
        onTestFinished={onTestFinished}
      />,
    );
    expect(screen.getByTestId('test-status').textContent).toBe('Pending');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /test/i }));
    });
    expect(FakeWebSocket.instances[0].url).toContain('/snippets/s1/tests/t1/run');
    act(() => FakeWebSocket.instances[0].receive({ type: 'output', value: 'line one' }));
    expect(screen.getByTestId('test-live-output').textContent).toContain('line one');

    act(() =>
      FakeWebSocket.instances[0].receive({
        type: 'result',
        status: 'FAILED',
        expectedOutputs: ['3'],
        actualOutputs: ['line one'],
        error: { message: 'runtime boom', line: 2, column: 1 },
      }),
    );
    expect(screen.getByText('Fail')).toBeTruthy();
    expect(screen.getByText(/Line 2, Col 1: runtime boom/)).toBeTruthy();
    expect(screen.getByTestId('test-result').textContent).toContain('Expected output');
    expect(onTestFinished).toHaveBeenCalled();
  });

  it('shows an error when the server reports one', async () => {
    render(<TabPanel index={0} value={0} snippetId="s1" test={test} setTestCase={vi.fn()} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /test/i }));
    });
    act(() => FakeWebSocket.instances[0].receive({ type: 'error', message: 'runner down' }));
    expect(screen.getByText('runner down')).toBeTruthy();
  });

  it('shows why the last automatic run failed until the test is run again', async () => {
    const failed: TestCase = {
      ...test,
      lastStatus: 'FAILED',
      lastError: 'Tiempo de ejecución agotado (10 s)',
    };
    render(<TabPanel index={0} value={0} snippetId="s1" test={failed} setTestCase={vi.fn()} />);
    expect(screen.getByTestId('test-last-error').textContent).toBe(
      'Tiempo de ejecución agotado (10 s)',
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /test/i }));
    });
    expect(screen.queryByTestId('test-last-error')).toBeNull();
  });

  it('hides save/remove and disables fields when read only, but keeps Test', () => {
    render(
      <TabPanel
        index={0}
        value={0}
        snippetId="s1"
        test={test}
        readOnly
        setTestCase={vi.fn()}
        removeTestCase={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /remove/i })).toBeNull();
    expect((screen.getAllByRole('textbox')[0] as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /test/i })).toBeTruthy();
  });

  it('shows save/remove for owners', () => {
    render(
      <TabPanel
        index={0}
        value={0}
        snippetId="s1"
        test={test}
        setTestCase={vi.fn()}
        removeTestCase={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /save/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /remove/i })).toBeTruthy();
  });
});
