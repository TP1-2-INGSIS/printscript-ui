import { describe, it, expect } from 'vitest';
import { isOwner } from '../permissions';
import {
  DESCRIPTION_REQUIRED_MESSAGE,
  NAME_REQUIRED_MESSAGE,
  validateDescription,
  validateName,
} from '../validation';
import { toErrorInfo } from '../errors';
import { HttpError } from '../httpSnippetOperations';

describe('isOwner', () => {
  it('is true only for OWNER (or legacy snippets without role)', () => {
    expect(isOwner({ role: 'OWNER' })).toBe(true);
    expect(isOwner({ role: 'owner' })).toBe(true);
    expect(isOwner({})).toBe(true);
    expect(isOwner({ role: 'READ' })).toBe(false);
    expect(isOwner(undefined)).toBe(false);
    expect(isOwner(null)).toBe(false);
  });
});

describe('validation', () => {
  it('requires a non-blank description and name', () => {
    expect(validateDescription('')).toBe(DESCRIPTION_REQUIRED_MESSAGE);
    expect(validateDescription('   ')).toBe(DESCRIPTION_REQUIRED_MESSAGE);
    expect(validateDescription(null)).toBe(DESCRIPTION_REQUIRED_MESSAGE);
    expect(validateDescription(' ok ')).toBeNull();
    expect(validateName(undefined)).toBe(NAME_REQUIRED_MESSAGE);
    expect(validateName('n')).toBeNull();
  });
});

describe('toErrorInfo', () => {
  it('extracts details from HttpError, message from Error and falls back otherwise', () => {
    const details = [{ rule: 'r', message: 'm', line: 1, column: 2 }];
    expect(toErrorInfo(new HttpError(400, 'bad', 'X', details), 'f')).toEqual({
      message: 'bad',
      details,
    });
    expect(toErrorInfo(new HttpError(400, 'bad'), 'f')).toEqual({ message: 'bad', details: [] });
    expect(toErrorInfo(new Error('e'), 'f')).toEqual({ message: 'e', details: [] });
    expect(toErrorInfo('x', 'fallback')).toEqual({ message: 'fallback', details: [] });
  });
});
