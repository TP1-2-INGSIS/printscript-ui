export const DESCRIPTION_REQUIRED_MESSAGE = 'Description is required';
export const NAME_REQUIRED_MESSAGE = 'Name is required';

export const validateDescription = (description?: string | null): string | null =>
  description && description.trim() ? null : DESCRIPTION_REQUIRED_MESSAGE;

export const validateName = (name?: string | null): string | null =>
  name && name.trim() ? null : NAME_REQUIRED_MESSAGE;
