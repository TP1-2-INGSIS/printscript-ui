import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { buildMetadataUpdate, EditSnippetDetailsModal } from './EditSnippetDetailsModal';
import { Snippet } from '../../utils/snippet';
import { HttpError } from '../../utils/httpSnippetOperations';

vi.mock('../../App.tsx', () => ({ queryClient: { invalidateQueries: vi.fn() } }));

const updateSnippet = vi.fn();
const state = vi.hoisted(() => ({ failWith: null as unknown }));
vi.mock('../../utils/queries.tsx', () => ({
  useUpdateSnippetById: () => ({
    mutateAsync: (...args: unknown[]) =>
      state.failWith ? Promise.reject(state.failWith) : updateSnippet(...args),
    isLoading: false,
  }),
  useGetFileTypes: () => ({
    data: [{ language: 'printscript', extension: 'prs', versions: ['1.0', '1.1'] }],
  }),
}));

const snippet = {
  id: 's1',
  name: 'Old',
  description: 'Old desc',
  language: 'printscript',
  version: '1.1',
} as Snippet;

const fill = (id: string, value: string) =>
  fireEvent.change(document.getElementById(id) as HTMLInputElement, { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: /save details/i }));

describe('buildMetadataUpdate', () => {
  it('sends only changed fields', () => {
    expect(
      buildMetadataUpdate(snippet, {
        name: ' New ',
        description: 'Old desc',
        language: 'printscript',
        version: '1.0',
      }),
    ).toEqual({ name: 'New', version: '1.0' });
    expect(
      buildMetadataUpdate(snippet, {
        name: 'Old',
        description: 'x',
        language: 'other',
        version: '1.1',
      }),
    ).toEqual({ description: 'x', language: 'other' });
    expect(
      buildMetadataUpdate(
        { ...snippet, description: null },
        { name: 'Old', description: '', language: 'printscript', version: '1.1' },
      ),
    ).toEqual({});
  });
});

describe('EditSnippetDetailsModal', () => {
  beforeEach(() => {
    state.failWith = null;
    updateSnippet.mockReset().mockResolvedValue(snippet);
  });

  it('prefills, validates a blank description and does not submit', () => {
    const onClose = vi.fn();
    render(<EditSnippetDetailsModal open onClose={onClose} snippet={snippet} />);
    expect((document.getElementById('edit-name') as HTMLInputElement).value).toBe('Old');
    fill('edit-description', '  ');
    save();
    expect(screen.getByText('Description is required')).toBeTruthy();
    expect(updateSnippet).not.toHaveBeenCalled();
    fill('edit-name', '');
    save();
    expect(screen.getByText('Name is required')).toBeTruthy();
  });

  it('submits the changed metadata and closes', async () => {
    const onClose = vi.fn();
    render(<EditSnippetDetailsModal open onClose={onClose} snippet={snippet} />);
    fill('edit-name', 'New name');
    fill('edit-description', ' New desc ');
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(updateSnippet).toHaveBeenCalledWith({
      id: 's1',
      updateSnippet: { name: 'New name', description: 'New desc' },
    });
  });

  it('closes without calling the backend when nothing changed', async () => {
    const onClose = vi.fn();
    render(<EditSnippetDetailsModal open onClose={onClose} snippet={snippet} />);
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(updateSnippet).not.toHaveBeenCalled();
  });

  it('shows backend validation errors with line and column', async () => {
    const error = new HttpError(400, 'Invalid', 'X', [
      { rule: 'r', message: 'nope', line: 2, column: 3 },
    ]);
    state.failWith = error;
    const onClose = vi.fn();
    render(<EditSnippetDetailsModal open onClose={onClose} snippet={snippet} />);
    fill('edit-name', 'Changed');
    save();
    expect(await screen.findByText('Invalid')).toBeTruthy();
    expect(screen.getByText(/Line 2, Col 3: nope/)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
