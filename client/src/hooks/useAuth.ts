import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { deleteAccountApi, syncUserToServer } from '../services/api';
import { isPasswordRecoveryCallback } from '../utils/authRedirect';

// Randomly generated fallback display name used when no user profile or email is available
const DEFAULT_FALLBACK_USER = `Crafter_${Math.floor(100 + Math.random() * 900)}`;

/**
 * Deterministically computes a 4-digit MCMC friend code (e.g., "MCMC-4821")
 * from a stable seed string such as the user's ID.
 */
function computeFriendCode(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const num = 1000 + (Math.abs(hash) % 9000);
  return `MCMC-${num}`;
}

/**
 * Custom React hook managing authentication state, user identity, and account actions.
 * Integrates with Supabase Auth (with a local fallback when unconfigured) and keeps
 * user profile details synchronized with the backend server.
 */
export function useAuth() {
  // Supabase session/user state and local fallback authentication flag
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [localAuthenticated, setLocalAuthenticated] = useState<boolean>(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? isPasswordRecoveryCallback(window.location.search, window.location.hash)
      : false
  );

  // Local overrides for profile fields updated during the current session
  const [customUsername, setCustomUsername] = useState<string>('');
  const [customEmail, setCustomEmail] = useState<string>('');
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string>('');

  // Only start in a loading state if Supabase is configured and needs to fetch an existing session
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(supabase));

  // Hydrate initial Supabase session and subscribe to subsequent auth state changes
  useEffect(() => {
    if (!supabase) {
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        setIsLoading(false);
      })
      .catch((err) => {
        console.warn('[Auth] Session fetch error:', err);
        if (isMounted) setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setIsPasswordRecovery(false);
      }
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  /**
   * Marks the session as authenticated locally (used as a fallback or immediately after login).
   */
  const markAuthenticated = useCallback(() => {
    setLocalAuthenticated(true);
  }, []);

  /**
   * Clears local profile overrides and signs the user out of Supabase Auth.
   */
  const signOut = useCallback(async () => {
    setLocalAuthenticated(false);
    setIsPasswordRecovery(false);
    setCustomUsername('');
    setCustomEmail('');
    setCustomAvatarUrl('');
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('[Auth] Error signing out:', error.message);
    }
  }, []);

  const signInWithOAuth = useCallback(async (provider: 'discord' | 'github' | 'google') => {
    if (!supabase) throw new Error('Supabase client not initialized');
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw error;
  }, []);

  const signInWithPassword = useCallback(async (emailInput: string, passwordInput: string) => {
    if (!supabase) throw new Error('Supabase client not initialized');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailInput,
      password: passwordInput,
    });
    if (error) throw error;
    return data;
  }, []);

  const signUp = useCallback(async (emailInput: string, passwordInput: string) => {
    if (!supabase) throw new Error('Supabase client not initialized');
    const { data, error } = await supabase.auth.signUp({
      email: emailInput,
      password: passwordInput,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) throw error;
    return data;
  }, []);

  const resetPasswordForEmail = useCallback(async (emailInput: string) => {
    if (!supabase) throw new Error('Supabase client not initialized');
    const { error } = await supabase.auth.resetPasswordForEmail(emailInput, {
      redirectTo: window.location.origin,
    });
    if (error) throw error;
  }, []);

  // Resolve display name from custom override, OAuth/Supabase metadata, email prefix, or fallback
  const displayName =
    customUsername.trim() ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.user_metadata?.user_name ||
    (user?.email ? user.email.split('@')[0] : null) ||
    DEFAULT_FALLBACK_USER;

  // Resolve avatar URL from custom override, OAuth/Supabase metadata, or default MCMC logo
  const avatarUrl =
    customAvatarUrl.trim() ||
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    '/MCMC.png';

  // Derived user identity fields
  const userId = user?.id || displayName;
  const email = customEmail.trim() || user?.email || 'crafter@mcmc.local';
  const friendCode = computeFriendCode(userId);
  const isAuthenticated = Boolean(user) || localAuthenticated;

  // Keep the backend server's user record in sync whenever authenticated identity changes
  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    void syncUserToServer({
      userId,
      username: displayName,
      friendCode,
      avatarUrl,
    });
  }, [isAuthenticated, userId, displayName, friendCode, avatarUrl]);

  /**
   * Updates the user's username and/or avatar URL locally, in Supabase user metadata,
   * and on the backend server.
   */
  const updateProfile = useCallback(
    async (updates: { username?: string; avatarUrl?: string }) => {
      const nextName = updates.username !== undefined ? updates.username : displayName;
      const nextAvatar = updates.avatarUrl !== undefined ? updates.avatarUrl : avatarUrl;
      if (updates.username !== undefined) setCustomUsername(updates.username);
      if (updates.avatarUrl !== undefined) setCustomAvatarUrl(updates.avatarUrl);
      if (supabase && user) {
        await supabase.auth.updateUser({
          data: {
            full_name: nextName,
            avatar_url: nextAvatar,
          },
        });
      }
      await syncUserToServer({
        userId,
        username: nextName,
        friendCode,
        avatarUrl: nextAvatar,
      });
    },
    [avatarUrl, displayName, friendCode, user, userId]
  );

  /**
   * Updates the user's email address locally and via Supabase Auth.
   */
  const updateUserEmail = useCallback(
    async (newEmail: string) => {
      setCustomEmail(newEmail);
      if (supabase && user) {
        const { error } = await supabase.auth.updateUser({ email: newEmail });
        if (error) throw error;
      }
    },
    [user]
  );

  /**
   * Updates the user's password via Supabase Auth.
   */
  const updateUserPassword = useCallback(
    async (newPassword: string) => {
      if (supabase && user) {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
      }
    },
    [user]
  );

  /**
   * Deletes the user's account data on the backend server and signs them out.
   */
  const deleteAccount = useCallback(async () => {
    try {
      await deleteAccountApi(userId);
    } catch (err) {
      console.warn('[Auth] Server account deletion warning:', err);
    }
    await signOut();
  }, [signOut, userId]);

  return {
    session,
    user,
    userId,
    displayName,
    email,
    avatarUrl,
    friendCode,
    isAuthenticated,
    isLoading,
    isPasswordRecovery,
    markAuthenticated,
    signOut,
    signInWithOAuth,
    signInWithPassword,
    signUp,
    resetPasswordForEmail,
    updateProfile,
    updateUserEmail,
    updateUserPassword,
    deleteAccount,
  };
}
