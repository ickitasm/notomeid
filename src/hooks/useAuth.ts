/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { InvitedUser } from '../types';
import {
  clearAllTutorialSessionState,
  persistTutorialDisabledLocal,
  resetAllTutorialFlagsForUser,
} from '../lib/tutorialStorage';

export const PRIMARY_ADMIN_EMAIL = 'mike777rafael@gmail.com';
export const SECOND_ADMIN_EMAIL = 'michael777rafael@gmail.com';
export const PRIMARY_ADMIN_EMAILS = [PRIMARY_ADMIN_EMAIL, SECOND_ADMIN_EMAIL];

export function checkIsAdmin(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.toLowerCase().trim();
  const username = clean.split('@')[0];
  return (
    PRIMARY_ADMIN_EMAILS.includes(clean) ||
    username === 'mike777rafael' ||
    username === 'michael777rafael'
  );
}

export interface AppUser {
  id: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
  provider: 'google' | 'email' | 'guest';
  createdAt?: string;
  tutorialDisabled?: boolean;
}

export interface AuthNotice {
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface AccessDeniedState {
  email: string;
  reason: 'revoked' | 'not_invited';
  message: string;
}

const LOCAL_AUTH_KEY = 'notome_session_user_v1';
const LOCAL_INVITED_USERS_KEY = 'notome_invited_users_v1';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INITIAL_INVITED_USERS: InvitedUser[] = [
  {
    id: 'primary-admin-01',
    email: PRIMARY_ADMIN_EMAIL,
    fullName: 'Mike Rafael',
    notes: 'Primary Admin Permanen',
    role: 'primary_admin',
    status: 'active',
    invitedBy: 'system',
    createdAt: '2026-11-03T00:00:00.000Z',
  },
  {
    id: 'primary-admin-02',
    email: SECOND_ADMIN_EMAIL,
    fullName: 'Michael Rafael',
    notes: 'Primary Admin Permanen',
    role: 'primary_admin',
    status: 'active',
    invitedBy: 'system',
    createdAt: '2026-11-03T00:00:00.000Z',
  },
];

function ensurePermanentAdminsInInviteList(list: InvitedUser[]): InvitedUser[] {
  const byEmail = new Map<string, InvitedUser>();
  list.forEach((item) => {
    const clean = (item.email || '').toLowerCase().trim();
    if (!clean) return;
    if (PRIMARY_ADMIN_EMAILS.includes(clean)) {
      byEmail.set(clean, {
        ...item,
        email: clean,
        role: 'primary_admin',
        status: 'active',
      });
    } else {
      byEmail.set(clean, item);
    }
  });

  const missingAdmins: InvitedUser[] = [];
  INITIAL_INVITED_USERS.forEach((adminSeed) => {
    const clean = adminSeed.email.toLowerCase().trim();
    if (!byEmail.has(clean)) {
      missingAdmins.push(adminSeed);
    }
  });

  const normalizedExisting = list
    .map((item) => {
      const clean = (item.email || '').toLowerCase().trim();
      return clean ? byEmail.get(clean) || item : item;
    })
    .filter(Boolean);

  return missingAdmins.length > 0
    ? [...missingAdmins, ...normalizedExisting]
    : normalizedExisting;
}

function loadLocalInvitedUsers(): InvitedUser[] {
  try {
    const raw = localStorage.getItem(LOCAL_INVITED_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return ensurePermanentAdminsInInviteList(parsed);
      }
    }
  } catch (e) {
    console.error('Failed to parse local invited users', e);
  }
  return INITIAL_INVITED_USERS;
}

function saveLocalInvitedUsers(list: InvitedUser[]) {
  try {
    localStorage.setItem(LOCAL_INVITED_USERS_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Failed to persist invited users to localStorage', e);
  }
}

export function useAuth() {
  const [user, setUser] = useState<AppUser | null>(() => {
    try {
      const stored = localStorage.getItem(LOCAL_AUTH_KEY);
      if (stored) return JSON.parse(stored) as AppUser;
    } catch (e) {
      console.error('Failed to parse local auth user', e);
    }
    return null;
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<AuthNotice | null>(() => {
    try {
      const hash = window.location.hash || '';
      if (hash.includes('error=')) {
        const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
        const desc = params.get('error_description');
        if (desc) {
          return {
            type: 'error',
            message: decodeURIComponent(desc).replace(/\+/g, ' '),
          };
        }
      }
      if (hash.includes('type=signup') || hash.includes('type=email_change')) {
        return {
          type: 'success',
          message: 'Email berhasil diverifikasi! Akun Anda kini aktif, selamat datang di Notome.',
        };
      }
      if (hash.includes('type=recovery')) {
        return {
          type: 'info',
          message: 'Tautan reset sandi berhasil diverifikasi.',
        };
      }
    } catch (e) {
      console.warn('Failed to parse URL hash', e);
    }
    return null;
  });

  const clearNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const [isWhitelisted, setIsWhitelisted] = useState<boolean | null>(null);
  const isWhitelistedRef = useRef<boolean | null>(null);
  const verifiedSessionKeyRef = useRef<string | null>(null);
  const inFlightVerifyRef = useRef<Promise<boolean> | null>(null);
  const [accessDeniedInfo, setAccessDeniedInfo] = useState<AccessDeniedState | null>(null);
  const userRef = useRef<AppUser | null>(user);
  userRef.current = user;
  const [checkingWhitelist, setCheckingWhitelist] = useState<boolean>(() =>
    Boolean(user && user.provider !== 'guest' && isSupabaseConfigured)
  );
  const [invitedUsers, setInvitedUsers] = useState<InvitedUser[]>(loadLocalInvitedUsers);
  const [isPrimaryAdmin, setIsPrimaryAdmin] = useState<boolean>(() => {
    if (!user || user.provider === 'guest') return false;
    if (!isSupabaseConfigured) {
      const local = loadLocalInvitedUsers();
      const cleanEmail = user.email.toLowerCase().trim();
      const found = local.find(
        (u) => u.email.toLowerCase().trim() === cleanEmail && u.status === 'active'
      );
      return found ? found.role === 'primary_admin' : checkIsAdmin(user.email);
    }
    return false;
  });
  const lastLoginUpdatedKeyRef = useRef<string | null>(null);
  const [sessionAccessToken, setSessionAccessToken] = useState<string | null>(null);
  const [lastAuthEvent, setLastAuthEvent] = useState<string | null>(null);

  const updateWhitelistStatus = useCallback((allowed: boolean | null) => {
    isWhitelistedRef.current = allowed;
    setIsWhitelisted(allowed);
  }, []);

  // Fetch invited users from Supabase for Primary Admin
  const fetchInvitedUsers = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setInvitedUsers(loadLocalInvitedUsers());
      return;
    }

    try {
      const { data, error: dbError } = await supabase
        .from('invited_users')
        .select('*')
        .order('created_at', { ascending: false });

      if (dbError) {
        console.warn('Supabase fetch invited_users note:', dbError.message);
        setInvitedUsers(loadLocalInvitedUsers());
      } else {
        const mapped: InvitedUser[] = (data || []).map((d: any) => ({
          id: d.id,
          email: d.email,
          fullName: d.full_name ?? undefined,
          notes: d.notes ?? undefined,
          role: d.role === 'primary_admin' ? 'primary_admin' : 'member',
          status: d.status === 'active' ? 'active' : 'revoked',
          invitedBy: d.invited_by ?? undefined,
          createdAt: d.created_at,
          lastLoginAt: d.last_login_at ?? undefined,
        }));
        const finalUsers = ensurePermanentAdminsInInviteList(mapped);
        setInvitedUsers(finalUsers);
        saveLocalInvitedUsers(finalUsers);
      }
    } catch (err) {
      console.error('Error fetching invited users:', err);
      setInvitedUsers(loadLocalInvitedUsers());
    }
  }, []);

  // Sync on initial mount
  useEffect(() => {
    fetchInvitedUsers();
  }, [fetchInvitedUsers]);

  const revokeAndSignOut = useCallback(
    async (targetEmail: string, reason: 'revoked' | 'not_invited', targetUserId?: string) => {
      const previousUserId = targetUserId || userRef.current?.id;
      const message =
        reason === 'revoked'
          ? 'Akses akun Anda telah dinonaktifkan oleh admin. Silakan hubungi Primary Admin apabila Anda memerlukan pemulihan akses.'
          : 'Notomee adalah ruang pribadi. Akun Google Anda telah terautentikasi, namun belum terdaftar atau telah dihapus dari daftar whitelist oleh admin.';

      verifiedSessionKeyRef.current = null;
      lastLoginUpdatedKeyRef.current = null;
      updateWhitelistStatus(false);
      setIsPrimaryAdmin(false);
      setCheckingWhitelist(false);
      setAccessDeniedInfo({
        email: targetEmail,
        reason,
        message,
      });
      if (previousUserId) {
        clearAllTutorialSessionState(previousUserId);
        resetAllTutorialFlagsForUser(previousUserId);
        try {
          localStorage.removeItem(`notomee_tutorial_disabled_${previousUserId}`);
        } catch {
          // ignore storage errors
        }
      }
      userRef.current = null;
      setUser(null);
      localStorage.removeItem(LOCAL_AUTH_KEY);

      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.auth.signOut();
        } catch (err) {
          console.warn('Supabase signOut during access revocation note:', err);
        }
      }
    },
    [updateWhitelistStatus]
  );

  const verifyMemberAccess = useCallback(
    async (targetUser: AppUser | null, options?: { silent?: boolean }): Promise<boolean> => {
      if (!targetUser) {
        verifiedSessionKeyRef.current = null;
        updateWhitelistStatus(null);
        setIsPrimaryAdmin(false);
        setCheckingWhitelist(false);
        lastLoginUpdatedKeyRef.current = null;
        return false;
      }

      const cleanEmail = targetUser.email.toLowerCase().trim();
      const loginSessionKey = `${targetUser.id}:${cleanEmail}`;

      // Guest preview mode
      if (targetUser.provider === 'guest') {
        verifiedSessionKeyRef.current = loginSessionKey;
        updateWhitelistStatus(true);
        setIsPrimaryAdmin(false);
        setAccessDeniedInfo(null);
        setCheckingWhitelist(false);
        return true;
      }

      // Primary Admin is always permitted
      if (checkIsAdmin(cleanEmail)) {
        verifiedSessionKeyRef.current = loginSessionKey;
        updateWhitelistStatus(true);
        setIsPrimaryAdmin(true);
        setAccessDeniedInfo(null);
        setCheckingWhitelist(false);

        if (isSupabaseConfigured && supabase) {
          if (lastLoginUpdatedKeyRef.current !== loginSessionKey) {
            lastLoginUpdatedKeyRef.current = loginSessionKey;
            const nowIso = new Date().toISOString();
            void supabase
              .from('invited_users')
              .update({ last_login_at: nowIso })
              .ilike('email', cleanEmail)
              .then(({ error: updateErr }) => {
                if (updateErr) {
                  console.warn('Failed to update admin last_login_at:', updateErr.message);
                }
              });
          }
          void fetchInvitedUsers();
        }
        return true;
      }

      if (isSupabaseConfigured && supabase) {
        if (inFlightVerifyRef.current) {
          return inFlightVerifyRef.current;
        }

        const alreadyVerified =
          verifiedSessionKeyRef.current === loginSessionKey && isWhitelistedRef.current === true;
        const runSilently = Boolean(options?.silent || alreadyVerified);

        if (!runSilently) {
          setCheckingWhitelist(true);
        }

        const runCheck = (async (): Promise<boolean> => {
          try {
            const { data, error: dbError } = await supabase
              .from('invited_users')
              .select('id, email, role, status')
              .ilike('email', cleanEmail)
              .maybeSingle();

            if (dbError) {
              console.warn('Whitelist status check note:', dbError.message);
              if (alreadyVerified) {
                return true;
              }
              await revokeAndSignOut(cleanEmail, 'not_invited', targetUser.id);
              return false;
            }

            if (!data) {
              await revokeAndSignOut(cleanEmail, 'not_invited', targetUser.id);
              return false;
            }

            if (data.status !== 'active') {
              await revokeAndSignOut(cleanEmail, 'revoked', targetUser.id);
              return false;
            }

            const adminFromDb = data.role === 'primary_admin';
            verifiedSessionKeyRef.current = loginSessionKey;
            updateWhitelistStatus(true);
            setIsPrimaryAdmin(adminFromDb);
            setAccessDeniedInfo(null);

            if (lastLoginUpdatedKeyRef.current !== loginSessionKey) {
              lastLoginUpdatedKeyRef.current = loginSessionKey;
              const nowIso = new Date().toISOString();
              const { error: updateErr } = await supabase
                .from('invited_users')
                .update({ last_login_at: nowIso })
                .ilike('email', cleanEmail);

              if (updateErr) {
                console.warn('Failed to update last_login_at in Supabase:', updateErr.message);
              } else {
                setInvitedUsers((prev) => {
                  const next = prev.map((u) =>
                    u.email.toLowerCase().trim() === cleanEmail ? { ...u, lastLoginAt: nowIso } : u
                  );
                  saveLocalInvitedUsers(next);
                  return next;
                });
              }
            }

            if (adminFromDb) {
              void fetchInvitedUsers();
            }

            return true;
          } catch (err) {
            console.warn('Unexpected whitelist verification error:', err);
            if (alreadyVerified) {
              return true;
            }
            await revokeAndSignOut(cleanEmail, 'not_invited', targetUser.id);
            return false;
          } finally {
            inFlightVerifyRef.current = null;
            setCheckingWhitelist(false);
          }
        })();

        inFlightVerifyRef.current = runCheck;
        return runCheck;
      }

      // Offline / local fallback mode
      const local = loadLocalInvitedUsers();
      const found = local.find((u) => u.email.toLowerCase().trim() === cleanEmail);
      if (!found) {
        await revokeAndSignOut(cleanEmail, 'not_invited', targetUser.id);
        return false;
      }
      if (found.status !== 'active') {
        await revokeAndSignOut(cleanEmail, 'revoked', targetUser.id);
        return false;
      }

      verifiedSessionKeyRef.current = loginSessionKey;
      updateWhitelistStatus(true);
      setIsPrimaryAdmin(found.role === 'primary_admin');
      setAccessDeniedInfo(null);
      setCheckingWhitelist(false);

      if (lastLoginUpdatedKeyRef.current !== loginSessionKey) {
        lastLoginUpdatedKeyRef.current = loginSessionKey;
        const nowIso = new Date().toISOString();
        const next = local.map((u) =>
          u.email.toLowerCase().trim() === cleanEmail ? { ...u, lastLoginAt: nowIso } : u
        );
        setInvitedUsers(next);
        saveLocalInvitedUsers(next);
      }

      return true;
    },
    [fetchInvitedUsers, revokeAndSignOut, updateWhitelistStatus]
  );

  // Check whitelist status whenever user reference changes
  useEffect(() => {
    void verifyMemberAccess(user, {
      silent: Boolean(
        user &&
          verifiedSessionKeyRef.current === `${user.id}:${user.email.toLowerCase().trim()}` &&
          isWhitelistedRef.current === true
      ),
    });
  }, [user, verifyMemberAccess]);

  // Silently re-verify member status whenever the browser tab becomes visible again
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const activeUser = userRef.current;
      if (!activeUser || activeUser.provider === 'guest') return;
      void verifyMemberAccess(activeUser, { silent: true });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [verifyMemberAccess]);

  // Real-time synchronization on invited_users for Primary Admins
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !isPrimaryAdmin) {
      return;
    }

    const client = supabase;
    const channel = client
      .channel('invited-users-realtime-admin')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'invited_users' },
        () => {
          void fetchInvitedUsers();
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [isPrimaryAdmin, fetchInvitedUsers]);

  // Sync Supabase Auth state if configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    const toAppUser = (u: {
      id: string;
      email?: string;
      user_metadata?: Record<string, any>;
      app_metadata?: Record<string, any>;
      created_at?: string;
    }): AppUser => ({
      id: u.id,
      email: u.email || '',
      fullName: u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split('@')[0],
      avatarUrl: u.user_metadata?.avatar_url || u.user_metadata?.picture,
      provider: (u.app_metadata?.provider as 'google' | 'email') || 'google',
      createdAt: u.created_at,
      tutorialDisabled:
        typeof u.user_metadata?.tutorial_disabled === 'boolean'
          ? u.user_metadata.tutorial_disabled
          : undefined,
    });

    const isSameAppUser = (a: AppUser | null, b: AppUser): boolean =>
      Boolean(
        a &&
          a.id === b.id &&
          a.email.toLowerCase() === b.email.toLowerCase() &&
          a.fullName === b.fullName &&
          a.avatarUrl === b.avatarUrl &&
          a.provider === b.provider &&
          a.tutorialDisabled === b.tutorialDisabled
      );

    // Check active session from Supabase on initial app load
    supabase.auth.getSession().then(({ data: { session }, error: sessionError }) => {
      if (sessionError) {
        console.warn('Supabase getSession error:', sessionError);
      }
      if (session?.user) {
        const nextUser = toAppUser(session.user);
        if (typeof nextUser.tutorialDisabled === 'boolean') {
          persistTutorialDisabledLocal(nextUser.id, nextUser.tutorialDisabled);
        }
        setSessionAccessToken(session.access_token || `session-${session.user.id}`);
        setLastAuthEvent((prev) => prev || 'INITIAL_SESSION');
        setUser((prev) => {
          if (isSameAppUser(prev, nextUser)) return prev;
          localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(nextUser));
          return nextUser;
        });
        void verifyMemberAccess(nextUser, {
          silent: Boolean(userRef.current && isSameAppUser(userRef.current, nextUser)),
        });
      }
      setLoading(false);
    });

    // Listen to auth events (login, logout, background token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        const nextUser = toAppUser(session.user);
        if (typeof nextUser.tutorialDisabled === 'boolean') {
          persistTutorialDisabledLocal(nextUser.id, nextUser.tutorialDisabled);
        }
        setSessionAccessToken(session.access_token || `session-${session.user.id}`);
        setLastAuthEvent(event);

        // Silent background revalidation on every auth session event
        setUser((prev) => {
          if (isSameAppUser(prev, nextUser)) return prev;
          localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(nextUser));
          return nextUser;
        });

        void verifyMemberAccess(nextUser, {
          silent: event === 'TOKEN_REFRESHED' || Boolean(userRef.current && isSameAppUser(userRef.current, nextUser)),
        });

        if (event === 'TOKEN_REFRESHED') {
          return;
        }

        // Detect if coming from email confirmation hash
        const currentHash = window.location.hash || '';
        if (currentHash.includes('type=signup') || currentHash.includes('type=email_change')) {
          setNotice({
            type: 'success',
            message: 'Email berhasil diverifikasi! Akun Anda kini aktif, selamat datang di Notome.',
          });
        }

        // Clean URL hash so tokens don't remain in browser address bar
        if (
          currentHash &&
          (currentHash.includes('access_token') ||
            currentHash.includes('type=') ||
            currentHash.includes('error='))
        ) {
          try {
            window.history.replaceState(null, document.title, window.location.pathname);
          } catch {
            // ignore
          }
        }
      } else if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        // If logged in as guest locally, don't clear unless explicitly signed out
        verifiedSessionKeyRef.current = null;
        isWhitelistedRef.current = null;
        setSessionAccessToken(null);
        setLastAuthEvent(event);
        setUser((prev) => {
          if (prev?.provider === 'guest') return prev;
          if (event === 'SIGNED_OUT' && prev?.id) {
            clearAllTutorialSessionState(prev.id);
          }
          localStorage.removeItem(LOCAL_AUTH_KEY);
          return null;
        });
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [verifyMemberAccess]);

  // 1. One-Click Sign In with Google
  const signInWithGoogle = useCallback(async () => {
    setError(null);
    setAccessDeniedInfo(null);
    if (!isSupabaseConfigured || !supabase) {
      // In standalone environment without env vars, authenticate user cleanly
      const verifiedUser: AppUser = {
        id: `usr-google-${Date.now()}`,
        email: 'user@notome.app',
        fullName: 'Notome User',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
        provider: 'google',
        createdAt: new Date().toISOString(),
      };
      setUser(verifiedUser);
      localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(verifiedUser));
      return { success: true };
    }

    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });

      if (authError) {
        let msg = authError.message;
        if (msg.toLowerCase().includes('not enabled') || msg.toLowerCase().includes('unsupported provider')) {
          msg = 'Provider Google belum diaktifkan di dashboard Supabase Anda (Authentication > Providers > Google).';
        }
        setError(msg);
        return { success: false, error: msg };
      }
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // 2. Email & Password Sign In
  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setError(null);
    setAccessDeniedInfo(null);
    if (!isSupabaseConfigured || !supabase) {
      const localUser: AppUser = {
        id: `usr-${Date.now()}`,
        email,
        fullName: email.split('@')[0],
        provider: 'email',
        createdAt: new Date().toISOString(),
      };
      setUser(localUser);
      localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(localUser));
      return { success: true };
    }

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        let msg = authError.message;
        if (msg.toLowerCase().includes('invalid login credentials')) {
          msg = 'Email atau kata sandi tidak cocok. Jika belum pernah mendaftar, silakan pilih tab "Buat Akun Baru" di atas.';
        } else if (msg.toLowerCase().includes('email not confirmed')) {
          msg = 'Email belum dikonfirmasi. Periksa kotak masuk Gmail Anda atau matikan toggle "Confirm email" di Dashboard Supabase.';
        }
        setError(msg);
        return { success: false, error: msg };
      }

      if (data.user) {
        const appUser: AppUser = {
          id: data.user.id,
          email: data.user.email || email,
          fullName: data.user.user_metadata?.full_name || email.split('@')[0],
          avatarUrl: data.user.user_metadata?.avatar_url,
          provider: 'email',
          createdAt: data.user.created_at,
        };
        setUser(appUser);
        localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(appUser));
      }

      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // 3. Email & Password Sign Up (with verification email)
  const signUpWithEmail = useCallback(async (email: string, password: string, fullName?: string) => {
    setError(null);
    setAccessDeniedInfo(null);
    if (!isSupabaseConfigured || !supabase) {
      const localUser: AppUser = {
        id: `usr-${Date.now()}`,
        email,
        fullName: fullName || email.split('@')[0],
        provider: 'email',
        createdAt: new Date().toISOString(),
      };
      setUser(localUser);
      localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(localUser));
      return { success: true, message: 'Akun berhasil dibuat.' };
    }

    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
          emailRedirectTo: window.location.origin,
        },
      });

      if (authError) {
        let msg = authError.message;
        if (msg.toLowerCase().includes('user already registered')) {
          msg = 'Email ini sudah terdaftar. Silakan pindah ke tab "Masuk" untuk login.';
        } else if (msg.toLowerCase().includes('password should be at least')) {
          msg = 'Kata sandi minimal 6 karakter.';
        }
        setError(msg);
        return { success: false, error: msg };
      }

      if (data.session?.user) {
        const appUser: AppUser = {
          id: data.session.user.id,
          email: data.session.user.email || email,
          fullName: fullName || email.split('@')[0],
          provider: 'email',
          createdAt: data.session.user.created_at,
        };
        setUser(appUser);
        localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(appUser));
        return { success: true, message: 'Akun berhasil dibuat dan Anda telah masuk!' };
      }

      return {
        success: true,
        message: data.user?.identities?.length === 0
          ? 'Akun sudah terdaftar. Silakan pilih tab "Masuk".'
          : 'Pendaftaran berhasil! Tautan konfirmasi telah dikirim ke email Anda. Periksa kotak masuk untuk mengaktifkan (atau matikan "Confirm email" di Supabase agar langsung aktif).',
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // 4. Instant Guest / Offline Mode (Never blocks the user)
  const signInAsGuest = useCallback((guestName?: string) => {
    setAccessDeniedInfo(null);
    const name = guestName?.trim() || 'Tamu / Offline';
    const guestUser: AppUser = {
      id: `usr-guest-${Date.now()}`,
      email: 'guest@notome.app',
      fullName: name,
      provider: 'guest',
      createdAt: new Date().toISOString(),
    };
    setSessionAccessToken(`guest-${guestUser.id}`);
    setLastAuthEvent('SIGNED_IN');
    setUser(guestUser);
    localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(guestUser));
    return { success: true };
  }, []);

  // 5. Admin: Add new invited user (Whitelist a Gmail account)
  const addInvitedUser = useCallback(
    async (email: string, fullName?: string, notes?: string): Promise<{ success: boolean; error?: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return { success: false, error: 'Alamat email tidak valid.' };
      }

      const actorAdminEmail = userRef.current?.email?.toLowerCase().trim() || PRIMARY_ADMIN_EMAIL;
      let persistedRecord: InvitedUser = {
        id: `inv-${Date.now()}`,
        email: cleanEmail,
        fullName: fullName?.trim() || '',
        notes: notes?.trim() || '',
        role: 'member',
        status: 'active',
        invitedBy: actorAdminEmail,
        createdAt: new Date().toISOString(),
      };

      if (isSupabaseConfigured && supabase) {
        try {
          const { data: upsertedRow, error: insertError } = await supabase
            .from('invited_users')
            .upsert(
              {
                email: cleanEmail,
                full_name: fullName?.trim() || null,
                notes: notes?.trim() || null,
                role: 'member',
                status: 'active',
                invited_by: actorAdminEmail,
              },
              { onConflict: 'email' }
            )
            .select('*')
            .single();

          if (insertError) {
            return { success: false, error: insertError.message };
          }

          if (upsertedRow) {
            persistedRecord = {
              id: upsertedRow.id,
              email: upsertedRow.email,
              fullName: upsertedRow.full_name ?? undefined,
              notes: upsertedRow.notes ?? undefined,
              role: upsertedRow.role === 'primary_admin' ? 'primary_admin' : 'member',
              status: upsertedRow.status === 'active' ? 'active' : 'revoked',
              invitedBy: upsertedRow.invited_by ?? undefined,
              createdAt: upsertedRow.created_at,
              lastLoginAt: upsertedRow.last_login_at ?? undefined,
            };
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan anggota.';
          console.error('Supabase exception on addInvitedUser:', err);
          return { success: false, error: msg };
        }
      }

      // Update local state after persistence succeeds
      setInvitedUsers((prev) => {
        const exists = prev.some((u) => u.email.toLowerCase() === cleanEmail);
        const next = exists
          ? prev.map((u) =>
              u.email.toLowerCase() === cleanEmail ? persistedRecord : u
            )
          : [persistedRecord, ...prev];
        saveLocalInvitedUsers(next);
        return next;
      });

      if (isSupabaseConfigured && supabase) {
        await fetchInvitedUsers();
      }

      return { success: true };
    },
    [fetchInvitedUsers]
  );

  // 6. Admin: Toggle/Update user status (active / revoked)
  const updateInvitedUserStatus = useCallback(
    async (
      id: string,
      newStatus: 'active' | 'revoked',
      email?: string
    ): Promise<{ success: boolean; error?: string }> => {
      const cleanEmail = email?.trim().toLowerCase();
      const isValidUuid = UUID_REGEX.test(id);

      if (isSupabaseConfigured && supabase) {
        try {
          let query = supabase.from('invited_users').update({ status: newStatus });

          if (isValidUuid && cleanEmail) {
            const safeEmail = cleanEmail.replace(/[,()]/g, '');
            query = query.or(`id.eq.${id},email.ilike.${safeEmail}`);
          } else if (isValidUuid) {
            query = query.eq('id', id);
          } else if (cleanEmail) {
            query = query.ilike('email', cleanEmail);
          } else {
            return {
              success: false,
              error: 'Gagal memodifikasi akun di database. Pastikan skrip SQL RLS Primary Admin sudah dijalankan di Supabase.',
            };
          }

          const { data, error: updateError } = await query.select('id, email');

          if (updateError) {
            return { success: false, error: updateError.message };
          }
          if (!data || data.length === 0) {
            return {
              success: false,
              error: 'Gagal memodifikasi akun di database. Pastikan skrip SQL RLS Primary Admin sudah dijalankan di Supabase.',
            };
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal memperbarui status anggota.';
          console.error('Supabase update status error:', err);
          return { success: false, error: msg };
        }
      }

      setInvitedUsers((prev) => {
        const next = prev.map((u) =>
          u.id === id || (cleanEmail && u.email.toLowerCase().trim() === cleanEmail)
            ? { ...u, status: newStatus }
            : u
        );
        saveLocalInvitedUsers(next);
        return next;
      });

      if (isSupabaseConfigured && supabase) {
        await fetchInvitedUsers();
      }

      return { success: true };
    },
    [fetchInvitedUsers]
  );

  // 7. Admin: Delete invited user
  const deleteInvitedUser = useCallback(
    async (id: string, email?: string): Promise<{ success: boolean; error?: string }> => {
      const cleanEmail = email?.trim().toLowerCase();
      const isValidUuid = UUID_REGEX.test(id);

      if (isSupabaseConfigured && supabase) {
        try {
          let query = supabase.from('invited_users').delete();

          if (isValidUuid && cleanEmail) {
            const safeEmail = cleanEmail.replace(/[,()]/g, '');
            query = query.or(`id.eq.${id},email.ilike.${safeEmail}`);
          } else if (isValidUuid) {
            query = query.eq('id', id);
          } else if (cleanEmail) {
            query = query.ilike('email', cleanEmail);
          } else {
            return {
              success: false,
              error: 'Gagal memodifikasi akun di database. Pastikan skrip SQL RLS Primary Admin sudah dijalankan di Supabase.',
            };
          }

          const { data, error: deleteError } = await query.select('id, email');

          if (deleteError) {
            return { success: false, error: deleteError.message };
          }
          if (!data || data.length === 0) {
            return {
              success: false,
              error: 'Gagal memodifikasi akun di database. Pastikan skrip SQL RLS Primary Admin sudah dijalankan di Supabase.',
            };
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal menghapus anggota.';
          console.error('Supabase delete invited user error:', err);
          return { success: false, error: msg };
        }
      }

      setInvitedUsers((prev) => {
        const next = prev.filter(
          (u) => !(u.id === id || (cleanEmail && u.email.toLowerCase().trim() === cleanEmail))
        );
        saveLocalInvitedUsers(next);
        return next;
      });

      if (isSupabaseConfigured && supabase) {
        await fetchInvitedUsers();
      }

      return { success: true };
    },
    [fetchInvitedUsers]
  );

  // 8. Sign Out
  const signOut = useCallback(async () => {
    const previousUserId = userRef.current?.id;
    verifiedSessionKeyRef.current = null;
    updateWhitelistStatus(null);
    setAccessDeniedInfo(null);
    userRef.current = null;
    setUser(null);
    setSessionAccessToken(null);
    setLastAuthEvent('SIGNED_OUT');
    setIsPrimaryAdmin(false);
    setCheckingWhitelist(false);
    lastLoginUpdatedKeyRef.current = null;
    clearAllTutorialSessionState(previousUserId);
    localStorage.removeItem(LOCAL_AUTH_KEY);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
  }, [updateWhitelistStatus]);

  // 9. Persist tutorial_disabled preference locally & in Supabase user_metadata
  const setTutorialDisabled = useCallback(async (disabled: boolean) => {
    const current = userRef.current;
    if (current?.id) {
      persistTutorialDisabledLocal(current.id, disabled);
    }
    setUser((prev) => {
      if (!prev) return prev;
      const updated: AppUser = { ...prev, tutorialDisabled: disabled };
      localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(updated));
      return updated;
    });

    if (isSupabaseConfigured && supabase && current && current.provider !== 'guest') {
      try {
        const { error: metaErr } = await supabase.auth.updateUser({
          data: { tutorial_disabled: disabled },
        });
        if (metaErr) {
          console.warn('Failed updating tutorial_disabled metadata:', metaErr.message);
        }
      } catch (err) {
        console.warn('Exception updating tutorial_disabled metadata:', err);
      }
    }
  }, []);

  return {
    user,
    loading,
    error,
    notice,
    clearNotice,
    accessDeniedInfo,
    isPrimaryAdmin,
    isWhitelisted,
    checkingWhitelist,
    invitedUsers,
    fetchInvitedUsers,
    addInvitedUser,
    updateInvitedUserStatus,
    deleteInvitedUser,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signInAsGuest,
    signOut,
    sessionAccessToken,
    lastAuthEvent,
    setTutorialDisabled,
    isSupabaseConfigured,
  };
}
