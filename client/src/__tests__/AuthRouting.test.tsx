import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  getAuthCallbackError,
  getSafeRedirectPath,
  isPasswordRecoveryCallback,
} from '../utils/authRedirect';

const { mockUseAuth, mockUseModpack } = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockUseModpack: vi.fn(),
}));

vi.mock('../hooks/useAuth', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('../hooks/useModpack', () => ({
  useModpack: mockUseModpack,
}));

function buildAuthState(overrides: Record<string, unknown> = {}) {
  return {
    session: null,
    user: null,
    userId: 'user-1',
    displayName: 'Steve',
    email: 'steve@example.com',
    avatarUrl: '/MCMC.png',
    friendCode: 'MCMC-1234',
    isAuthenticated: false,
    isLoading: false,
    isPasswordRecovery: false,
    markAuthenticated: vi.fn(),
    signOut: vi.fn(),
    signInWithOAuth: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateProfile: vi.fn(),
    updateUserEmail: vi.fn(),
    updateUserPassword: vi.fn(),
    deleteAccount: vi.fn(),
    ...overrides,
  };
}

function buildPackState() {
  return {
    modpacks: [],
    modpacksLoaded: true,
    friends: [],
    incomingFriendRequests: [],
    outgoingFriendRequests: [],
    invites: [],
    createNewModpack: vi.fn(),
    editModpackProject: vi.fn(),
    deleteModpackProject: vi.fn(),
    inviteContributor: vi.fn(),
    acceptInvite: vi.fn(),
    declineInvite: vi.fn(),
    sendFriendRequest: vi.fn(),
    acceptFriendRequest: vi.fn(),
    declineFriendRequest: vi.fn(),
    deleteFriend: vi.fn(),
    handleSearch: vi.fn(),
    updateLoader: vi.fn(),
    updateVersion: vi.fn(),
    setSelectedCategory: vi.fn(),
    setSelectedSource: vi.fn(),
    setSearchPage: vi.fn(),
    addModToTargetPack: vi.fn(),
  };
}

describe('authRedirect helpers', () => {
  it('returns "/" for missing, auth, callback, or unknown paths', () => {
    expect(getSafeRedirectPath(null)).toBe('/');
    expect(getSafeRedirectPath({ pathname: '/login' })).toBe('/');
    expect(getSafeRedirectPath({ pathname: '/auth/callback' })).toBe('/');
    expect(getSafeRedirectPath({ pathname: '/nonexistent-route' })).toBe('/');
    expect(getSafeRedirectPath({ pathname: '/modpack/' })).toBe('/');
  });

  it('preserves valid protected destinations and query/hash fragments', () => {
    expect(getSafeRedirectPath({ pathname: '/friends' })).toBe('/friends');
    expect(getSafeRedirectPath({ pathname: '/search', search: '?q=create' })).toBe(
      '/search?q=create'
    );
    expect(getSafeRedirectPath({ pathname: '/modpack/pack-123' })).toBe('/modpack/pack-123');
  });

  it('extracts callback errors and detects password recovery links', () => {
    expect(
      getAuthCallbackError('?error=access_denied&error_description=User+cancelled+login', '')
    ).toBe('User cancelled login');
    expect(getAuthCallbackError('', '#error=server_error')).toBe('server_error');
    expect(getAuthCallbackError('', '')).toBeNull();

    expect(isPasswordRecoveryCallback('?type=recovery', '')).toBe(true);
    expect(isPasswordRecoveryCallback('', '#access_token=abc&type=recovery')).toBe(true);
    expect(isPasswordRecoveryCallback('', '#access_token=abc')).toBe(false);
  });
});

describe('Post-login and /auth/callback routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseModpack.mockReturnValue(buildPackState());
  });

  it('shows loading state on /auth/callback while session is hydrating', () => {
    mockUseAuth.mockReturnValue(buildAuthState({ isLoading: true, isAuthenticated: false }));

    render(
      <MemoryRouter initialEntries={['/auth/callback#access_token=tok']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText(/completing sign-in/i)).toBeInTheDocument();
    expect(screen.queryByText(/404 — Page Not Found/i)).not.toBeInTheDocument();
  });

  it('redirects authenticated /auth/callback visitors to the modpack dashboard instead of 404', () => {
    mockUseAuth.mockReturnValue(buildAuthState({ isLoading: false, isAuthenticated: true }));

    render(
      <MemoryRouter initialEntries={['/auth/callback?code=pkce-code']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.queryByText(/404 — Page Not Found/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /modpacks/i })).toBeInTheDocument();
  });

  it('redirects authenticated password-recovery callbacks to /profile', () => {
    mockUseAuth.mockReturnValue(
      buildAuthState({ isLoading: false, isAuthenticated: true, isPasswordRecovery: true })
    );

    render(
      <MemoryRouter initialEntries={['/auth/callback#access_token=tok&type=recovery']}>
        <App />
      </MemoryRouter>
    );

    expect(screen.queryByText(/404 — Page Not Found/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /profile settings/i })).toBeInTheDocument();
  });

  it('redirects failed /auth/callback back to /login with the callback error message', () => {
    mockUseAuth.mockReturnValue(buildAuthState({ isLoading: false, isAuthenticated: false }));

    render(
      <MemoryRouter
        initialEntries={['/auth/callback?error=access_denied&error_description=Access+denied']}
      >
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /log in/i })).toBeInTheDocument();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
  });

  it('redirects authenticated /login users with invalid or callback `from` state to "/" instead of 404', () => {
    mockUseAuth.mockReturnValue(buildAuthState({ isLoading: false, isAuthenticated: true }));

    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/login', state: { from: { pathname: '/auth/callback' } } }]}
      >
        <App />
      </MemoryRouter>
    );

    expect(screen.queryByText(/404 — Page Not Found/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /modpacks/i })).toBeInTheDocument();
  });

  it('preserves valid protected `from` destination after login', () => {
    mockUseAuth.mockReturnValue(buildAuthState({ isLoading: false, isAuthenticated: true }));

    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/login', state: { from: { pathname: '/friends' } } }]}
      >
        <App />
      </MemoryRouter>
    );

    expect(screen.queryByText(/404 — Page Not Found/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /friends/i })).toBeInTheDocument();
  });
});
