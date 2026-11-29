import { Box, Divider, IconButton, Tab, Tabs, Typography } from '@mui/material';
import { ModalWrapper } from '../common/ModalWrapper.tsx';
import { SyntheticEvent, useState } from 'react';
import { AddRounded } from '@mui/icons-material';
import { useGetTestCases, usePostTestCase, useRemoveTestCase } from '../../utils/queries.tsx';
import { TabPanel } from './TabPanel.tsx';
import { TestStatusChip } from './TestStatusChip.tsx';
import { queryClient } from '../../App.tsx';

type TestSnippetModalProps = {
  open: boolean;
  readOnly?: boolean;
  onClose: () => void;
  snippetId?: string;
};

export const TestSnippetModal = ({
  open,
  onClose,
  snippetId,
  readOnly = false,
}: TestSnippetModalProps) => {
  const [value, setValue] = useState(0);

  const { data: testCases } = useGetTestCases(snippetId);
  const { mutateAsync: postTestCase } = usePostTestCase({
    onSuccess: () => {
      queryClient.invalidateQueries(['testCases', snippetId]);
      queryClient.invalidateQueries('testCases');
    },
  });
  const { mutateAsync: removeTestCase } = useRemoveTestCase({
    onSuccess: () => {
      queryClient.invalidateQueries(['testCases', snippetId]);
      queryClient.invalidateQueries('testCases');
    },
  });

  const refreshTests = () => queryClient.invalidateQueries(['testCases', snippetId]);

  const handleChange = (_: SyntheticEvent, newValue: number) => {
    setValue(newValue);
  };

  return (
    <ModalWrapper open={open} onClose={onClose}>
      <Typography variant={'h5'}>Test snippet</Typography>
      <Divider />
      <Box mt={2} display="flex">
        <Tabs
          orientation="vertical"
          variant="scrollable"
          value={value}
          onChange={handleChange}
          aria-label="Vertical tabs example"
          sx={{ borderRight: 1, borderColor: 'divider' }}
        >
          {testCases?.map((testCase, index) => (
            <Tab
              key={testCase.id || index}
              label={
                <Box display="flex" alignItems="center" gap={1}>
                  {testCase.name}
                  <TestStatusChip status={testCase.lastStatus} />
                </Box>
              }
            />
          ))}
          {!readOnly && (
            <IconButton disableRipple onClick={() => setValue(testCases?.length ?? 0)}>
              <AddRounded />
            </IconButton>
          )}
        </Tabs>
        {testCases?.map((testCase, index) => (
          <TabPanel
            key={testCase.id || index}
            index={index}
            value={value}
            test={testCase}
            snippetId={snippetId}
            readOnly={readOnly}
            onTestFinished={refreshTests}
            setTestCase={(tc) => postTestCase({ testCase: tc, snippetId })}
            removeTestCase={(id) => removeTestCase({ id, snippetId })}
          />
        ))}
        {!readOnly && (
          <TabPanel
            key="new-test-case"
            index={testCases?.length ?? 0}
            value={value}
            snippetId={snippetId}
            setTestCase={(tc) => {
              postTestCase({ testCase: tc, snippetId });
              setValue(0);
            }}
          />
        )}
      </Box>
    </ModalWrapper>
  );
};
