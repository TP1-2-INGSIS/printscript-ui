import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SnippetDetail } from './SnippetDetail';
import { Snippet } from '../utils/snippet';

vi.mock('../App.tsx', () => ({ queryClient: { invalidateQueries: vi.fn() } }));
vi.mock('@auth0/auth0-react', () => ({
  useAuth0: () => ({ getAccessTokenSilently: vi.fn() }),
}));
vi.mock('../components/snippet-test/TestSnippetModal.tsx', () => ({
  TestSnippetModal: ({ readOnly }: { readOnly?: boolean }) => (
    <div data-testid="test-modal" data-readonly={String(!!readOnly)} />
  ),
}));
vi.mock('../components/snippet-detail/EditSnippetDetailsModal.tsx', () => ({
  EditSnippetDetailsModal: () => null,
}));
vi.mock('../components/snippet-detail/ShareSnippetModal.tsx', () => ({
  ShareSnippetModal: () => null,
}));
vi.mock('../components/snippet-detail/DeleteConfirmationModal.tsx', () => ({
  DeleteConfirmationModal: () => null,
}));
vi.mock('./SnippetExecution.tsx', () => ({ SnippetExecution: () => null }));

let current: Snippet | undefined;
vi.mock('../utils/queries.tsx', () => {
  const mutation = () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isLoading: false });
  return {
    useGetSnippetById: () => ({ data: current, isLoading: false }),
    useShareSnippet: mutation,
    useFormatSnippet: mutation,
    useUpdateSnippetById: mutation,
    useDownloadSnippet: mutation,
  };
});

const snippetWith = (role: string) =>
  ({
    id: 's1',
    name: 'Snip',
    language: 'printscript',
    extension: 'prs',
    content: 'println(1);',
    compliance: 'compliant',
    author: 'me',
    role,
  }) as Snippet;

describe('SnippetDetail role gating', () => {
  beforeEach(() => {
    current = undefined;
  });

  it('offers edit, share, delete and writable tests to the owner', () => {
    current = snippetWith('OWNER');
    render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.getByLabelText('Edit details')).toBeTruthy();
    expect(screen.getByTestId('ShareIcon')).toBeTruthy();
    expect(screen.getByTestId('DeleteIcon')).toBeTruthy();
    expect(screen.getByTestId('test-modal').getAttribute('data-readonly')).toBe('false');
  });

  it('hides edit, share and delete for read-only users but keeps run and test', () => {
    current = snippetWith('READ');
    render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.queryByLabelText('Edit details')).toBeNull();
    expect(screen.queryByTestId('ShareIcon')).toBeNull();
    expect(screen.queryByTestId('DeleteIcon')).toBeNull();
    expect(screen.getByTestId('run-button')).toBeTruthy();
    expect(screen.getByTestId('BugReportIcon')).toBeTruthy();
    expect(screen.getByTestId('test-modal').getAttribute('data-readonly')).toBe('true');
    const save = screen.getByTestId('SaveIcon').closest('button') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.getByRole('textbox').hasAttribute('readonly')).toBe(true);
  });
});
