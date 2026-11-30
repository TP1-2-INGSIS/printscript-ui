import { useEffect, useState } from 'react';
import { TestCase } from '../../types/TestCase.ts';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  TextField,
  Typography,
} from '@mui/material';
import { BugReport, Delete, Save } from '@mui/icons-material';
import { useStreamingTestRun } from '../../utils/useTestRun.ts';
import { TestStatusChip } from './TestStatusChip.tsx';

type TabPanelProps = {
  index: number;
  value: number;
  snippetId?: string;
  test?: TestCase;
  setTestCase: (test: Partial<TestCase>) => void;
  removeTestCase?: (testIndex: string) => void;
  readOnly?: boolean;
  onTestFinished?: () => void;
};

const OutputList = ({ lines }: { lines: string[] }) =>
  lines.length === 0 ? (
    <Typography variant="body2" color="text.secondary">
      (no output)
    </Typography>
  ) : (
    <Box component="pre" sx={{ m: 0, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
      {lines.join('\n')}
    </Box>
  );

export const TabPanel = ({
  value,
  index,
  snippetId,
  test: initialTest,
  setTestCase,
  removeTestCase,
  readOnly = false,
  onTestFinished,
}: TabPanelProps) => {
  const [testData, setTestData] = useState<Partial<TestCase> | undefined>(initialTest);

  const {
    run: runTest,
    status: runStatus,
    output: liveOutput,
    result: data,
    error: runError,
    isRunning: isTesting,
  } = useStreamingTestRun(onTestFinished);

  useEffect(() => {
    setTestData(initialTest);
  }, [initialTest]);

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`vertical-tabpanel-${index}`}
      aria-labelledby={`vertical-tab-${index}`}
      style={{ width: '100%', height: '100%' }}
    >
      {value === index && (
        <Box sx={{ px: 3 }} display="flex" flexDirection="column" gap={2}>
          <Box display="flex" flexDirection="column" gap={1}>
            <Typography fontWeight="bold">Name</Typography>
            <TextField
              size="small"
              value={testData?.name ?? ''}
              disabled={readOnly}
              onChange={(e) => setTestData({ ...testData, name: e.target.value })}
            />
          </Box>
          <Box display="flex" flexDirection="column" gap={1}>
            <Typography fontWeight="bold">Input</Typography>
            <Autocomplete
              multiple
              size="small"
              id="tags-filled"
              freeSolo
              value={testData?.input ?? []}
              disabled={readOnly}
              onChange={(_, value) => setTestData({ ...testData, input: value })}
              renderTags={(value: readonly string[], getTagProps) =>
                value.map((option: string, index: number) => (
                  <Chip variant="outlined" label={option} {...getTagProps({ index })} />
                ))
              }
              renderInput={(params) => <TextField {...params} />}
              options={[]}
            />
          </Box>
          <Box display="flex" flexDirection="column" gap={1}>
            <Typography fontWeight="bold">Output</Typography>
            <Autocomplete
              multiple
              size="small"
              id="tags-filled"
              freeSolo
              value={testData?.output ?? []}
              disabled={readOnly}
              onChange={(_, value) => setTestData({ ...testData, output: value })}
              renderTags={(value: readonly string[], getTagProps) =>
                value.map((option: string, index: number) => (
                  <Chip variant="outlined" label={option} {...getTagProps({ index })} />
                ))
              }
              renderInput={(params) => <TextField {...params} />}
              options={[]}
            />
          </Box>
          <Box display="flex" flexDirection="row" gap={1}>
            {!readOnly && testData?.id && removeTestCase && (
              <Button
                onClick={() => removeTestCase(testData?.id ?? '')}
                variant={'outlined'}
                color={'error'}
                startIcon={<Delete />}
              >
                Remove
              </Button>
            )}
            {!readOnly && (
              <Button
                disabled={!testData?.name}
                onClick={() => setTestCase(testData ?? {})}
                variant={'outlined'}
                startIcon={<Save />}
              >
                Save
              </Button>
            )}
            <Button
              disabled={isTesting || !testData?.id}
              onClick={() => runTest(snippetId, testData?.id)}
              variant={'contained'}
              startIcon={isTesting ? <CircularProgress size={16} color="inherit" /> : <BugReport />}
              disableElevation
            >
              Test
            </Button>
            {data ? (
              <Chip
                label={data.status === 'success' ? 'Pass' : 'Fail'}
                color={data.status === 'success' ? 'success' : 'error'}
              />
            ) : (
              <TestStatusChip status={testData?.lastStatus} />
            )}
          </Box>
          {runStatus !== 'idle' && (
            <Box display="flex" flexDirection="column" gap={1} data-testid="test-live-output">
              <Typography fontWeight="bold">Live output</Typography>
              <OutputList lines={liveOutput} />
            </Box>
          )}
          {!data &&
            runStatus === 'idle' &&
            testData?.lastStatus === 'FAILED' &&
            testData.lastError && (
              <Alert severity="error" data-testid="test-last-error">
                {testData.lastError}
              </Alert>
            )}
          {runError && <Alert severity="error">{runError}</Alert>}
          {data && (
            <Box display="flex" flexDirection="column" gap={1} data-testid="test-result">
              {data.error && (
                <Alert severity="error">
                  {data.error.line != null
                    ? `Line ${data.error.line}${data.error.column != null ? `, Col ${data.error.column}` : ''}: `
                    : ''}
                  {data.error.message}
                </Alert>
              )}
              <Typography fontWeight="bold">Expected output</Typography>
              <OutputList lines={data.expectedOutputs} />
              <Typography fontWeight="bold">Actual output</Typography>
              <OutputList lines={data.actualOutputs} />
            </Box>
          )}
        </Box>
      )}
    </div>
  );
};
