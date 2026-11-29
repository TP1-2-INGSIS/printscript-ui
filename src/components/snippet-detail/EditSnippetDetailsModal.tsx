import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  capitalize,
  CircularProgress,
  FormHelperText,
  Input,
  InputLabel,
  MenuItem,
  Select,
  SelectChangeEvent,
  Typography,
} from '@mui/material';
import { Save } from '@mui/icons-material';
import { ModalWrapper } from '../common/ModalWrapper.tsx';
import { Snippet, UpdateSnippet } from '../../utils/snippet.ts';
import { useGetFileTypes, useUpdateSnippetById } from '../../utils/queries.tsx';
import { queryClient } from '../../App.tsx';
import { ErrorDetail } from '../../utils/httpSnippetOperations.ts';
import { validateDescription, validateName } from '../../utils/validation.ts';
import { toErrorInfo } from '../../utils/errors.ts';

type Props = {
  open: boolean;
  onClose: () => void;
  snippet?: Snippet;
};

/** Builds the PUT payload with only the fields that changed. */
export const buildMetadataUpdate = (
  snippet: Pick<Snippet, 'name' | 'description' | 'language' | 'version'>,
  values: { name: string; description: string; language: string; version: string },
): UpdateSnippet => {
  const update: UpdateSnippet = {};
  if (values.name.trim() !== snippet.name) update.name = values.name.trim();
  if (values.description.trim() !== (snippet.description ?? '')) {
    update.description = values.description.trim();
  }
  if (values.language !== snippet.language) update.language = values.language;
  if (values.version && values.version !== snippet.version) update.version = values.version;
  return update;
};

export const EditSnippetDetailsModal = ({ open, onClose, snippet }: Props) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('');
  const [version, setVersion] = useState('');
  const [touched, setTouched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<ErrorDetail[]>([]);

  const { data: fileTypes } = useGetFileTypes();
  const { mutateAsync: updateSnippet, isLoading } = useUpdateSnippetById({
    onSuccess: () => {
      queryClient.invalidateQueries(['snippet', snippet?.id]);
      queryClient.invalidateQueries('listSnippets');
      queryClient.invalidateQueries(['testCases', snippet?.id]);
    },
  });

  useEffect(() => {
    if (open && snippet) {
      setName(snippet.name);
      setDescription(snippet.description ?? '');
      setLanguage(snippet.language);
      setVersion(snippet.version ?? '');
      setTouched(false);
      setErrorMessage(null);
      setErrors([]);
    }
  }, [open, snippet]);

  const versionsFor = (lang: string) => {
    const versions = fileTypes?.find((f) => f.language === lang)?.versions ?? [];
    return versions.length > 0 ? versions : ['1.1', '1.0'];
  };
  const availableVersions = versionsFor(language);
  const versionOptions =
    version && !availableVersions.includes(version)
      ? [...availableVersions, version]
      : availableVersions;
  const languageOptions = fileTypes?.some((f) => f.language === language)
    ? fileTypes
    : [...(fileTypes ?? []), { language, extension: language, versions: [] }];

  const nameError = validateName(name);
  const descriptionError = validateDescription(description);

  const handleLanguageChange = (next: string) => {
    setLanguage(next);
    const versions = versionsFor(next);
    if (!versions.includes(version)) setVersion(versions[versions.length - 1]);
  };

  const handleSave = async () => {
    setTouched(true);
    if (!snippet || nameError || descriptionError) return;
    setErrorMessage(null);
    setErrors([]);
    const update = buildMetadataUpdate(snippet, { name, description, language, version });
    if (Object.keys(update).length === 0) {
      onClose();
      return;
    }
    try {
      await updateSnippet({ id: snippet.id, updateSnippet: update });
      onClose();
    } catch (err: unknown) {
      const info = toErrorInfo(err, 'Failed to update snippet details');
      setErrorMessage(info.message);
      setErrors(info.details);
    }
  };

  return (
    <ModalWrapper open={open} onClose={onClose}>
      <Box sx={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
        <Typography variant="h5" component="h2" sx={{ display: 'flex', alignItems: 'center' }}>
          Edit details
        </Typography>
        <Button
          variant="contained"
          disableRipple
          sx={{ boxShadow: 0 }}
          disabled={isLoading || !snippet}
          onClick={handleSave}
        >
          <Box pr={1} display={'flex'} alignItems={'center'}>
            {isLoading ? <CircularProgress size={24} /> : <Save />}
          </Box>
          Save details
        </Button>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <InputLabel htmlFor="edit-name">Name</InputLabel>
        <Input
          id="edit-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={touched && !!nameError}
          sx={{ width: '50%' }}
        />
        {touched && nameError && <FormHelperText error>{nameError}</FormHelperText>}
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <InputLabel htmlFor="edit-description">Description</InputLabel>
        <Input
          id="edit-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => setTouched(true)}
          error={touched && !!descriptionError}
          placeholder="Brief snippet description (required)"
          sx={{ width: '70%' }}
        />
        {touched && descriptionError && <FormHelperText error>{descriptionError}</FormHelperText>}
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'row', gap: '16px' }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <InputLabel htmlFor="edit-language">Language</InputLabel>
          <Select
            id="edit-language"
            value={language}
            onChange={(e: SelectChangeEvent<string>) => handleLanguageChange(e.target.value)}
          >
            {languageOptions.map((x) => (
              <MenuItem key={x.language} value={x.language}>
                {capitalize(x.language)}
              </MenuItem>
            ))}
          </Select>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <InputLabel htmlFor="edit-version">Version</InputLabel>
          <Select
            id="edit-version"
            value={version}
            onChange={(e: SelectChangeEvent<string>) => setVersion(e.target.value)}
          >
            {versionOptions.map((v) => (
              <MenuItem key={v} value={v}>
                {v}
              </MenuItem>
            ))}
          </Select>
        </Box>
      </Box>
      {errorMessage && (
        <Alert severity="error" sx={{ mt: 1, mb: 1 }}>
          <Typography variant="subtitle2" fontWeight="bold">
            {errorMessage}
          </Typography>
          {errors.length > 0 && (
            <Box component="ul" sx={{ pl: 2, m: 0, mt: 0.5 }}>
              {errors.map((err, idx) => (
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
    </ModalWrapper>
  );
};
