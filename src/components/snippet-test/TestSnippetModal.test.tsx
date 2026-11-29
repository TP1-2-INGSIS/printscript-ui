import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TestSnippetModal } from './TestSnippetModal';
import { TestCase } from '../../types/TestCase';

vi.mock('../../App.tsx', () => ({ queryClient: { invalidateQueries: vi.fn() } }));
vi.mock('@auth0/auth0-react', () => ({
  useAuth0: () => ({ getAccessTokenSilently: vi.fn() }),
}));

const tests: TestCase[] = [
  { id: 'a', name: 'alpha', lastStatus: 'PASSED' },
  { id: 'b', name: 'beta', lastStatus: 'FAILED' },
  { id: 'c', name: 'gamma', lastStatus: 'NOT_RUN' },
  { id: 'd', name: 'delta', lastStatus: 'PENDING' },
];

vi.mock('../../utils/queries.tsx', () => ({
  useGetTestCases: () => ({ data: tests }),
  usePostTestCase: () => ({ mutateAsync: vi.fn() }),
  useRemoveTestCase: () => ({ mutateAsync: vi.fn() }),
}));

describe('TestSnippetModal', () => {
  it('lists every test with its status', () => {
    render(<TestSnippetModal open onClose={vi.fn()} snippetId="s1" />);
    const labels = screen.getAllByTestId('test-status').map((e) => e.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Passed', 'Failed', 'Not run', 'Pending']));
    expect(screen.getAllByRole('tab')).toHaveLength(4);
  });

  it('shows the add-test button only to owners', () => {
    const { unmount } = render(<TestSnippetModal open onClose={vi.fn()} snippetId="s1" />);
    expect(screen.getByTestId('AddRoundedIcon')).toBeTruthy();
    unmount();
    render(<TestSnippetModal open readOnly onClose={vi.fn()} snippetId="s1" />);
    expect(screen.queryByTestId('AddRoundedIcon')).toBeNull();
  });
});
