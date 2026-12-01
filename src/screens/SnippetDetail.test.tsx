import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SnippetDetail } from './SnippetDetail';
import { Snippet } from '../utils/snippet';
import { HttpError } from '../utils/httpSnippetOperations';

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

const createSnackbar = vi.fn();
vi.mock('../contexts/snackbarContext.tsx', () => ({
  useSnackbarContext: () => ({ active: [], createSnackbar }),
}));

let current: Snippet | undefined;
const uploadMock = vi.fn();
vi.mock('../utils/queries.tsx', () => {
  const mutation = () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isLoading: false });
  return {
    useGetSnippetById: () => ({ data: current, isLoading: false }),
    useShareSnippet: mutation,
    useFormatSnippet: mutation,
    useUpdateSnippetById: mutation,
    useUpdateSnippetFromFile: () => ({ mutateAsync: uploadMock, isLoading: false }),
    useGetFileTypes: () => ({
      data: [
        { language: 'printscript', extension: 'prs' },
        { language: 'java', extension: 'java' },
      ],
    }),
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
    expect(screen.queryByLabelText('Update from file')).toBeNull();
    expect(screen.queryByTestId('update-file-input')).toBeNull();
  });
});

describe('SnippetDetail update from file', () => {
  const pick = (file: File) => {
    render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    fireEvent.change(screen.getByTestId('update-file-input'), { target: { files: [file] } });
  };

  beforeEach(() => {
    current = snippetWith('OWNER');
    createSnackbar.mockReset();
    uploadMock.mockReset();
  });

  it('offers the action to the owner', () => {
    render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.getByLabelText('Update from file')).toBeTruthy();
  });

  it('uploads a file with a matching language and notifies success', async () => {
    uploadMock.mockResolvedValue({});
    const file = new File(['println(2);'], 'new.prs');
    pick(file);
    await waitFor(() => expect(uploadMock).toHaveBeenCalledWith({ id: 's1', file }));
    await waitFor(() => expect(createSnackbar).toHaveBeenCalledWith('success', expect.any(String)));
  });

  it('rejects an unsupported extension without calling the backend', () => {
    pick(new File(['x'], 'notes.xyz'));
    expect(uploadMock).not.toHaveBeenCalled();
    expect(createSnackbar).toHaveBeenCalledWith('error', 'File type xyz not supported');
  });

  it('rejects a file whose language differs from the snippet language', () => {
    pick(new File(['class A {}'], 'A.java'));
    expect(uploadMock).not.toHaveBeenCalled();
    expect(createSnackbar).toHaveBeenCalledWith('error', expect.stringContaining('does not match'));
  });

  it('shows the 422 validation errors with line and column', async () => {
    uploadMock.mockRejectedValue(
      new HttpError(422, 'Snippet is not valid', 'INVALID_SNIPPET', [
        { rule: 'syntax', message: 'Unexpected token', line: 3, column: 7 },
      ]),
    );
    pick(new File(['bad'], 'bad.prs'));
    expect(await screen.findByText('Snippet is not valid')).toBeTruthy();
    expect(screen.getByText(/Line 3, Col 7: Unexpected token/)).toBeTruthy();
    expect(createSnackbar).not.toHaveBeenCalled();
  });
});

describe('SnippetDetail refresh after automatic format', () => {
  const editor = () => screen.getByRole('textbox') as HTMLTextAreaElement;
  const formatted = (overrides: Partial<Snippet> = {}): Snippet => ({
    ...snippetWith('OWNER'),
    content: 'println( 1 );',
    ...overrides,
  });

  beforeEach(() => {
    current = snippetWith('OWNER');
    createSnackbar.mockReset();
  });

  it('replaces the editor content when there are no unsaved changes', () => {
    const { rerender } = render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(editor().value).toBe('println(1);');
    current = formatted();
    rerender(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(editor().value).toBe('println( 1 );');
    expect(createSnackbar).not.toHaveBeenCalled();
  });

  it('keeps unsaved changes and notifies when the server content changes', () => {
    const { rerender } = render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    fireEvent.change(editor(), { target: { value: 'println(99);' } });
    current = formatted();
    rerender(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(editor().value).toBe('println(99);');
    expect(createSnackbar).toHaveBeenCalledWith('info', expect.stringContaining('sin guardar'));
    const save = screen.getByTestId('SaveIcon').closest('button') as HTMLButtonElement;
    expect(save.disabled).toBe(false);
  });

  it('does not clobber local edits when only the status changes', () => {
    const { rerender } = render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    fireEvent.change(editor(), { target: { value: 'println(99);' } });
    current = { ...snippetWith('OWNER'), compliance: 'pending' };
    rerender(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(editor().value).toBe('println(99);');
    expect(createSnackbar).not.toHaveBeenCalled();
  });

  it('disables Save again once the server content equals the editor', () => {
    const { rerender } = render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    fireEvent.change(editor(), { target: { value: 'println( 1 );' } });
    const save = () => screen.getByTestId('SaveIcon').closest('button') as HTMLButtonElement;
    expect(save().disabled).toBe(false);
    current = formatted();
    rerender(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(save().disabled).toBe(true);
    expect(createSnackbar).not.toHaveBeenCalled();
  });

  it('shows a formatting indicator only while formatStatus is PENDING', () => {
    current = formatted({ formatStatus: 'PENDING' });
    const { rerender } = render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.getByTestId('format-pending')).toBeTruthy();
    act(() => {
      current = formatted({ formatStatus: 'DONE' });
    });
    rerender(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.queryByTestId('format-pending')).toBeNull();
  });

  it('shows a warning when automatic formatting FAILED', () => {
    current = formatted({ formatStatus: 'FAILED' });
    render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.getByTestId('format-failed')).toBeTruthy();
    expect(screen.queryByTestId('format-pending')).toBeNull();
  });

  it('treats a missing formatStatus as done', () => {
    render(<SnippetDetail id="s1" handleCloseModal={vi.fn()} />);
    expect(screen.queryByTestId('format-pending')).toBeNull();
  });
});
