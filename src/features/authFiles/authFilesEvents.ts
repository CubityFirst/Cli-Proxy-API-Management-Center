export const AUTH_FILES_CHANGED_EVENT = 'auth-files-changed';

export const notifyAuthFilesChanged = () => {
  window.dispatchEvent(new Event(AUTH_FILES_CHANGED_EVENT));
};

/** Router state key that asks the auth files page to show credentials needing sign-in. */
export const AUTH_FILES_FOCUS_STATE_KEY = 'authFilesFocus';

export type AuthFilesFocusState = {
  /** File names that need a fresh sign-in. */
  signIn: string[];
};

export const readAuthFilesFocusState = (state: unknown): AuthFilesFocusState | null => {
  if (!state || typeof state !== 'object') return null;
  const focus = (state as Record<string, unknown>)[AUTH_FILES_FOCUS_STATE_KEY];
  if (!focus || typeof focus !== 'object') return null;
  const signIn = (focus as Record<string, unknown>).signIn;
  if (!Array.isArray(signIn)) return null;
  return { signIn: signIn.filter((name): name is string => typeof name === 'string') };
};
