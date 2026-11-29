import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddSnippetModal } from './AddSnippetModal';

vi.mock('../../App.tsx', () => ({ queryClient: { invalidateQueries: vi.fn() } }));

const createSnippet = vi.fn();
const state = vi.hoisted(() => ({ failWith: null as unknown }));
vi.mock('../../utils/queries.tsx', () => ({
  useCreateSnippet: () => ({
    mutateAsync: (...args: unknown[]) =>
      state.failWith ? Promise.reject(state.failWith) : createSnippet(...args),
    isLoading: false,
  }),
  useGetFileTypes: () => ({
    data: [{ language: 'printscript', extension: 'prs', versions: ['1.0', '1.1'] }],
  }),
}));

const fill = (id: string, value: string) =>
  fireEvent.change(document.getElementById(id) as HTMLInputElement, { target: { value } });

describe('AddSnippetModal description validation', () => {
  beforeEach(() => {
    state.failWith = null;
    createSnippet.mockReset().mockResolvedValue({});
  });

  const setup = () => {
    const onClose = vi.fn();
    render(
      <AddSnippetModal
        open
        onClose={onClose}
        defaultSnippet={{
          name: 'n',
          content: 'println(1);',
          language: 'printscript',
          extension: 'prs',
        }}
      />,
    );
    return onClose;
  };
  const saveButton = () => screen.getByRole('button', { name: /save snippet/i });

  it('disables saving while the description is blank', () => {
    setup();
    expect((saveButton() as HTMLButtonElement).disabled).toBe(true);
    fill('description', '   ');
    expect((saveButton() as HTMLButtonElement).disabled).toBe(true);
    expect(createSnippet).not.toHaveBeenCalled();
  });

  it('shows the required message after leaving the field empty', () => {
    setup();
    fireEvent.blur(document.getElementById('description') as HTMLInputElement);
    expect(screen.getByText('Description is required')).toBeTruthy();
  });

  it('submits the trimmed description', async () => {
    const onClose = setup();
    fill('description', '  my desc  ');
    expect((saveButton() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(saveButton());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(createSnippet.mock.calls[0][0].description).toBe('my desc');
  });

  it('shows validation errors returned by the backend with line and column', async () => {
    const { HttpError } = await import('../../utils/httpSnippetOperations');
    const error = new HttpError(422, 'Invalid snippet', 'X', [
      { rule: 'syntax', message: 'bad token', line: 1, column: 5 },
    ]);
    state.failWith = error;
    setup();
    fill('description', 'd');
    fireEvent.click(saveButton());
    expect(await screen.findByText('Invalid snippet')).toBeTruthy();
    expect(screen.getByText(/Line 1, Col 5: bad token/)).toBeTruthy();
  });
});
