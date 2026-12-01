import React, { useEffect, useRef, useState } from 'react';
import Editor from 'react-simple-code-editor';
import { highlight, languages } from 'prismjs';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/themes/prism-okaidia.css';
import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import {
  useDownloadSnippet,
  useFormatSnippet,
  useGetFileTypes,
  useGetSnippetById,
  useShareSnippet,
  useUpdateSnippetById,
  useUpdateSnippetFromFile,
} from '../utils/queries.tsx';
import { Bòx } from '../components/snippet-table/SnippetBox.tsx';
import {
  BugReport,
  Delete,
  Download,
  Edit,
  PlayArrow,
  Save,
  Share,
  StopRounded,
  Upload,
} from '@mui/icons-material';
import { ShareSnippetModal } from '../components/snippet-detail/ShareSnippetModal.tsx';
import { TestSnippetModal } from '../components/snippet-test/TestSnippetModal.tsx';
import { Snippet, validateUpdateFile } from '../utils/snippet.ts';
import { useSnackbarContext } from '../contexts/snackbarContext.tsx';
import { ExecutionStatus, SnippetExecution, SnippetExecutionHandle } from './SnippetExecution.tsx';
import ReadMoreIcon from '@mui/icons-material/ReadMore';
import { queryClient } from '../App.tsx';
import { DeleteConfirmationModal } from '../components/snippet-detail/DeleteConfirmationModal.tsx';
import { ErrorDetail, triggerBlobDownload } from '../utils/httpSnippetOperations.ts';
import { EditSnippetDetailsModal } from '../components/snippet-detail/EditSnippetDetailsModal.tsx';
import { isOwner } from '../utils/permissions.ts';
import { toErrorInfo } from '../utils/errors.ts';

type SnippetDetailProps = {
  id: string;
  handleCloseModal: () => void;
};

const DownloadMenuButton = ({ snippet }: { snippet?: Snippet }) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const { mutateAsync: download, isLoading } = useDownloadSnippet();

  if (!snippet) return null;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleDownload = async (formatted: boolean) => {
    handleClose();
    try {
      const { blob, filename } = await download({ id: snippet.id, formatted });
      triggerBlobDownload(blob, filename || `${snippet.name}.${snippet.extension}`);
    } catch {
      // Fallback: descarga local si el backend no está disponible
      const file = new Blob([snippet.content], { type: 'text/plain' });
      triggerBlobDownload(file, `${snippet.name}.${snippet.extension}`);
    }
  };

  return (
    <>
      <Tooltip title={'Download'}>
        <IconButton onClick={handleClick} disabled={isLoading}>
          {isLoading ? <CircularProgress size={20} /> : <Download />}
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose}>
        <MenuItem onClick={() => handleDownload(false)}>Download snippet</MenuItem>
        <MenuItem onClick={() => handleDownload(true)}>Download formatted snippet</MenuItem>
      </Menu>
    </>
  );
};

export const SnippetDetail = (props: SnippetDetailProps) => {
  const { id, handleCloseModal } = props;
  const [code, setCode] = useState('');
  const executionRef = useRef<SnippetExecutionHandle>(null);
  const [executionStatus, setExecutionStatus] = useState<ExecutionStatus>('idle');
  const isRunning = executionStatus === 'connecting' || executionStatus === 'running';
  const [shareModalOppened, setShareModalOppened] = useState(false);
  const [deleteConfirmationModalOpen, setDeleteConfirmationModalOpen] = useState(false);
  const [testModalOpened, setTestModalOpened] = useState(false);
  const [editDetailsOpened, setEditDetailsOpened] = useState(false);

  const [updateErrors, setUpdateErrors] = useState<ErrorDetail[]>([]);
  const [updateErrorMessage, setUpdateErrorMessage] = useState<string | null>(null);
  const [updateSuccess, setUpdateSuccess] = useState(false);

  const { data: snippet, isLoading } = useGetSnippetById(id);
  const { mutate: shareSnippet, isLoading: loadingShare } = useShareSnippet();
  const { mutateAsync: formatSnippet, isLoading: isFormatLoading } = useFormatSnippet();
  const { mutateAsync: updateSnippet, isLoading: isUpdateSnippetLoading } = useUpdateSnippetById({
    onSuccess: () => {
      setUpdateErrors([]);
      setUpdateErrorMessage(null);
      setUpdateSuccess(true);
      queryClient.invalidateQueries(['snippet', id]);
      queryClient.invalidateQueries('listSnippets');
      // Al cambiar el contenido, los tests quedan PENDING y corren en background.
      queryClient.invalidateQueries(['testCases', id]);
    },
  });
  const canManage = isOwner(snippet);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { createSnackbar } = useSnackbarContext();
  const { data: fileTypes } = useGetFileTypes();
  const { mutateAsync: updateFromFile, isLoading: isUploadLoading } = useUpdateSnippetFromFile();

  const handleUploadFile = async (target: HTMLInputElement) => {
    const file = target.files?.[0];
    target.value = '';
    if (!file || !snippet) return;
    setUpdateErrors([]);
    setUpdateErrorMessage(null);
    setUpdateSuccess(false);
    const invalid = validateUpdateFile(fileTypes ?? [], file.name, snippet.language);
    if (invalid) {
      createSnackbar('error', invalid);
      return;
    }
    try {
      await updateFromFile({ id, file });
      createSnackbar('success', 'Snippet updated from file');
    } catch (err: unknown) {
      const info = toErrorInfo(err, 'Failed to update snippet from file');
      setUpdateErrorMessage(info.message);
      setUpdateErrors(info.details);
    }
  };

  const handleSave = async () => {
    setUpdateErrors([]);
    setUpdateErrorMessage(null);
    setUpdateSuccess(false);
    try {
      await updateSnippet({ id, updateSnippet: { content: code } });
    } catch (err: unknown) {
      const info = toErrorInfo(err, 'Failed to save snippet changes');
      setUpdateErrorMessage(info.message);
      setUpdateErrors(info.details);
    }
  };

  // Contenido del servidor que el editor mostro por ultima vez; sirve para detectar
  // cambios sin guardar (code !== serverContentRef) cuando llega un contenido nuevo.
  const codeRef = useRef(code);
  codeRef.current = code;
  const snackbarRef = useRef(createSnackbar);
  snackbarRef.current = createSnackbar;
  const serverContentRef = useRef<{ id: string; content: string } | null>(null);

  useEffect(() => {
    if (snippet) {
      const prev = serverContentRef.current;
      serverContentRef.current = { id: snippet.id, content: snippet.content };
      if (!prev || prev.id !== snippet.id) {
        setCode(snippet.content);
      } else if (prev.content !== snippet.content) {
        const current = codeRef.current;
        if (current === prev.content) {
          setCode(snippet.content);
        } else if (current !== snippet.content) {
          snackbarRef.current(
            'info',
            'El snippet se formateó automáticamente. Tus cambios sin guardar se mantienen; si guardás, reemplazan la versión formateada.',
          );
        }
      }
    }
    setUpdateErrors([]);
    setUpdateErrorMessage(null);
    setUpdateSuccess(false);
  }, [snippet]);

  const handleFormat = async () => {
    if (!snippet) return;
    setUpdateErrors([]);
    setUpdateErrorMessage(null);
    setUpdateSuccess(false);
    try {
      const formatted = await formatSnippet({
        content: code,
        language: snippet.language,
        version: snippet.version,
      });
      setCode(formatted);
    } catch (err: unknown) {
      const info = toErrorInfo(err, 'Failed to format snippet');
      setUpdateErrorMessage(info.message);
      setUpdateErrors(info.details);
    }
  };

  async function handleShareSnippet(userId: string) {
    shareSnippet({ snippetId: id, userId });
  }

  return (
    <Box p={4} minWidth={'60vw'}>
      <Box width={'100%'} p={2} display={'flex'} justifyContent={'flex-end'}>
        <CloseIcon style={{ cursor: 'pointer' }} onClick={handleCloseModal} />
      </Box>
      {isLoading ? (
        <>
          <Typography fontWeight={'bold'} mb={2} variant="h4">
            Loading...
          </Typography>
          <CircularProgress />
        </>
      ) : (
        <>
          <Typography variant="h4" fontWeight={'bold'}>
            {snippet?.name ?? 'Snippet'}
          </Typography>
          {snippet?.description && (
            <Typography variant="body1" color="text.secondary" sx={{ mt: 0.5, mb: 1 }}>
              {snippet.description}
            </Typography>
          )}
          <Box display="flex" flexDirection="row" gap="8px" padding="8px">
            {canManage && (
              <Tooltip title={'Share'}>
                <IconButton onClick={() => setShareModalOppened(true)}>
                  <Share />
                </IconButton>
              </Tooltip>
            )}
            {canManage && (
              <Tooltip title={'Edit details'}>
                <IconButton aria-label="Edit details" onClick={() => setEditDetailsOpened(true)}>
                  <Edit />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={'Test'}>
              <IconButton onClick={() => setTestModalOpened(true)}>
                <BugReport />
              </IconButton>
            </Tooltip>
            <DownloadMenuButton snippet={snippet} />
            <Tooltip title={isRunning ? 'Stop run' : 'Run'}>
              <IconButton
                aria-label={isRunning ? 'Stop run' : 'Run'}
                data-testid="run-button"
                onClick={() =>
                  isRunning ? executionRef.current?.stop() : executionRef.current?.run()
                }
                disabled={!snippet}
              >
                {isRunning ? <StopRounded /> : <PlayArrow />}
              </IconButton>
            </Tooltip>
            {/* TODO: we can implement a live mode*/}
            <Tooltip title={'Format'}>
              <IconButton
                onClick={handleFormat}
                disabled={isFormatLoading || !snippet || !canManage}
              >
                <ReadMoreIcon />
              </IconButton>
            </Tooltip>
            {canManage && (
              <Tooltip title={'Update from file'}>
                <IconButton
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadLoading || !snippet}
                >
                  {isUploadLoading ? <CircularProgress size={20} /> : <Upload />}
                </IconButton>
              </Tooltip>
            )}
            {canManage && (
              <input
                ref={fileInputRef}
                data-testid="update-file-input"
                type="file"
                hidden
                onChange={(e) => handleUploadFile(e.target)}
              />
            )}
            <Tooltip title={'Save changes'}>
              <IconButton
                color={'primary'}
                onClick={handleSave}
                disabled={!canManage || isUpdateSnippetLoading || snippet?.content === code}
              >
                {isUpdateSnippetLoading ? <CircularProgress size={20} /> : <Save />}
              </IconButton>
            </Tooltip>
            {canManage && (
              <Tooltip title={'Delete'}>
                <IconButton onClick={() => setDeleteConfirmationModalOpen(true)}>
                  <Delete color={'error'} />
                </IconButton>
              </Tooltip>
            )}
          </Box>
          {updateErrorMessage && (
            <Alert severity="error" sx={{ mb: 2 }}>
              <Typography variant="subtitle2" fontWeight="bold">
                {updateErrorMessage}
              </Typography>
              {updateErrors.length > 0 && (
                <Box component="ul" sx={{ pl: 2, m: 0, mt: 0.5 }}>
                  {updateErrors.map((err, idx) => (
                    <Typography component="li" variant="body2" key={idx}>
                      {err.line != null && err.column != null
                        ? `Line ${err.line}, Col ${err.column}: `
                        : ''}
                      {err.message || err.rule || 'Syntax error'}
                    </Typography>
                  ))}
                </Box>
              )}
            </Alert>
          )}
          {updateSuccess && (
            <Alert severity="success" sx={{ mb: 2 }} onClose={() => setUpdateSuccess(false)}>
              Snippet changes saved successfully.
            </Alert>
          )}
          {snippet?.formatStatus === 'PENDING' && (
            <Alert
              severity="info"
              icon={<CircularProgress size={16} />}
              sx={{ mb: 2 }}
              data-testid="format-pending"
            >
              Formateando…
            </Alert>
          )}
          {snippet?.formatStatus === 'FAILED' && (
            <Alert severity="warning" sx={{ mb: 2 }} data-testid="format-failed">
              No se pudo formatear automáticamente con tus reglas.
            </Alert>
          )}
          {snippet?.lintViolations && snippet.lintViolations.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              <Typography variant="subtitle2" fontWeight="bold">
                Linting Violations ({snippet.lintViolations.length})
              </Typography>
              <Box component="ul" sx={{ pl: 2, m: 0, mt: 0.5 }}>
                {snippet.lintViolations.map((violation, idx) => (
                  <Typography component="li" variant="body2" key={idx}>
                    {violation.line != null && violation.column != null
                      ? `Line ${violation.line}, Col ${violation.column} [${violation.rule}]: `
                      : `[${violation.rule}]: `}
                    {violation.message}
                  </Typography>
                ))}
              </Box>
            </Alert>
          )}
          {snippet?.compliance === 'compliant' && (
            <Alert severity="success" sx={{ mb: 2 }}>
              Snippet complies with all linting rules.
            </Alert>
          )}
          <Box display={'flex'} gap={2}>
            <Bòx
              flex={1}
              height={'fit-content'}
              overflow={'none'}
              minHeight={'500px'}
              bgcolor={'black'}
              color={'white'}
              code={code}
            >
              <Editor
                value={code}
                padding={10}
                onValueChange={(code) => setCode(code)}
                readOnly={!canManage}
                highlight={(code) => highlight(code, languages.js, 'javascript')}
                maxLength={1000}
                style={{
                  minHeight: '500px',
                  fontFamily: 'monospace',
                  fontSize: 17,
                }}
              />
            </Bòx>
          </Box>
          <Box pt={1} flex={1} marginTop={2}>
            <Alert severity="info">Output</Alert>
            <SnippetExecution
              ref={executionRef}
              snippetId={id}
              onStatusChange={setExecutionStatus}
            />
          </Box>
        </>
      )}
      <ShareSnippetModal
        loading={loadingShare || isLoading}
        open={shareModalOppened}
        onClose={() => setShareModalOppened(false)}
        onShare={handleShareSnippet}
      />
      <TestSnippetModal
        open={testModalOpened}
        onClose={() => setTestModalOpened(false)}
        snippetId={snippet?.id}
        readOnly={!canManage}
      />
      <EditSnippetDetailsModal
        open={editDetailsOpened && canManage}
        onClose={() => setEditDetailsOpened(false)}
        snippet={snippet}
      />
      <DeleteConfirmationModal
        open={deleteConfirmationModalOpen}
        onClose={() => setDeleteConfirmationModalOpen(false)}
        id={snippet?.id ?? ''}
        setCloseDetails={handleCloseModal}
      />
    </Box>
  );
};
