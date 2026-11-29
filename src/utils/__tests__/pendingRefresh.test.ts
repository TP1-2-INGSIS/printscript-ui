import { describe, it, expect } from 'vitest';
import {
  parseTestStatus,
  pendingRefetchInterval,
  pendingTestsRefetchInterval,
  PENDING_REFRESH_MS,
} from '../pendingRefresh';

describe('pendingRefetchInterval', () => {
  it('polls while any snippet in the list is pending', () => {
    expect(pendingRefetchInterval([{ compliance: 'compliant' }, { compliance: 'pending' }])).toBe(
      PENDING_REFRESH_MS,
    );
  });
  it('stops when none is pending', () => {
    expect(pendingRefetchInterval([{ compliance: 'failed' }])).toBe(false);
    expect(pendingRefetchInterval([])).toBe(false);
  });
  it('handles a single snippet and missing data', () => {
    expect(pendingRefetchInterval({ compliance: 'pending' })).toBe(PENDING_REFRESH_MS);
    expect(pendingRefetchInterval({ compliance: 'compliant' })).toBe(false);
    expect(pendingRefetchInterval(undefined)).toBe(false);
    expect(pendingRefetchInterval(null)).toBe(false);
  });
});

describe('test status helpers', () => {
  it('parses statuses and defaults to NOT_RUN', () => {
    expect(parseTestStatus('passed')).toBe('PASSED');
    expect(parseTestStatus('FAILED')).toBe('FAILED');
    expect(parseTestStatus('PENDING')).toBe('PENDING');
    expect(parseTestStatus('???')).toBe('NOT_RUN');
    expect(parseTestStatus(undefined)).toBe('NOT_RUN');
  });
  it('polls only while some test is PENDING and not on error', () => {
    expect(pendingTestsRefetchInterval([{ lastStatus: 'PASSED' }, { lastStatus: 'PENDING' }])).toBe(
      PENDING_REFRESH_MS,
    );
    expect(pendingTestsRefetchInterval([{ lastStatus: 'PASSED' }])).toBe(false);
    expect(pendingTestsRefetchInterval(undefined)).toBe(false);
    expect(
      pendingTestsRefetchInterval([{ lastStatus: 'PENDING' }], { state: { status: 'error' } }),
    ).toBe(false);
  });
});
