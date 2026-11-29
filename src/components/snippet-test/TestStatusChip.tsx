import { Chip } from '@mui/material';
import { TestStatus } from '../../utils/pendingRefresh.ts';

const STATUS_LABEL: Record<TestStatus, string> = {
  NOT_RUN: 'Not run',
  PENDING: 'Pending',
  PASSED: 'Passed',
  FAILED: 'Failed',
};

const STATUS_COLOR: Record<TestStatus, 'default' | 'warning' | 'success' | 'error'> = {
  NOT_RUN: 'default',
  PENDING: 'warning',
  PASSED: 'success',
  FAILED: 'error',
};

export const TestStatusChip = ({ status = 'NOT_RUN' }: { status?: TestStatus }) => (
  <Chip
    size="small"
    data-testid="test-status"
    label={STATUS_LABEL[status]}
    color={STATUS_COLOR[status]}
    variant={status === 'NOT_RUN' ? 'outlined' : 'filled'}
  />
);
