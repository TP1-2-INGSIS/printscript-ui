import { TestStatus } from '../utils/pendingRefresh.ts';

export type TestCase = {
  id: string;
  name: string;
  input?: string[];
  output?: string[];
  lastStatus?: TestStatus;
  /** Reason the last run failed to execute (e.g. a timeout), if the backend sent one. */
  lastError?: string;
};
