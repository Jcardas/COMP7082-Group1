const KNOWN_PROTECTED_PATHS = new Set(['/', '/search', '/friends', '/profile']);

export interface RedirectLocationLike {
  pathname?: string;
  search?: string;
  hash?: string;
}

/**
 * Resolves a safe post-login redirect target from `location.state.from`.
 * Prevents redirecting into `/login`, `/auth/callback`, or unknown paths that would render a 404.
 */
export function getSafeRedirectPath(from?: RedirectLocationLike | null): string {
  const pathname = from?.pathname;
  if (!pathname) return '/';

  const isKnownRoute =
    KNOWN_PROTECTED_PATHS.has(pathname) || /^\/modpack\/[^/]+$/.test(pathname);
  if (!isKnownRoute) return '/';

  return `${pathname}${from?.search || ''}${from?.hash || ''}`;
}

/**
 * Extracts an OAuth / Supabase callback error message from URL query or hash parameters.
 */
export function getAuthCallbackError(search: string, hash: string): string | null {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  return (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error') ||
    null
  );
}

/**
 * Checks whether the current callback URL indicates a Supabase password recovery flow.
 */
export function isPasswordRecoveryCallback(search: string, hash: string): boolean {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  return searchParams.get('type') === 'recovery' || hashParams.get('type') === 'recovery';
}
