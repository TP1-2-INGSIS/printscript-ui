import { TestStatus } from '../utils/pendingRefresh.ts';

export type TestCase = {
  id: string;
  name: string;
  input?: string[];
  output?: string[];
  lastStatus?: TestStatus;
};
