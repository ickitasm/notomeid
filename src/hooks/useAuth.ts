/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { InvitedUser } from '../types';

export const PRIMARY_ADMIN_EMAIL = 'mike777rafael@gmail.com';
export const PRIMARY_ADMIN_EMAILS = [PRIMARY_ADMIN_EMAIL];

export function checkIsAdmin(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.toLowerCase().trim();
  const username = clean.split('@')[0];
  return clean === PRIMARY_ADMIN_EMAIL || username === 'mike777rafael';
}

export interface AppUser {
  id: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
  provider: 'google' | 'email' | 'guest';
  createdAt?: string;
}

export interface AuthNotice {
  type: 'success' | 'error' | 'info';
  message: string;
}

const LOCAL_AUTH_KEY = 'notome_session_user_v1';
const LOCAL_INVITED_USERS_KEY = 'notome_invited_users_v1';

const INITIAL_INVITED_USERS: InvitedUser[] = [
  {
    id: 'primary-admin-01',
    email: 'mike777rafael@gmail.com',
    fullName: 'Mike Rafael',
    notes: 'Primary Admin Permanen',
    role: 'primary_admin',
    status: 'active',
    invitedBy: 'system',
    createdAt: '2026-11-03T00:00:00.000Z',
  },
];

function loadLocalInvitedUsers(): InvitedUser[] {
  try {
    const raw = localStorage.getItem(LOCAL_INVITED_USERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const hasAdmin = parsed.some((u: InvitedUser) => u.role === 'primary_admin' && u.status === 'active');
        const result = hasAdmin ? parsed : [...INITIAL_INVITED_USERS, ...parsed];
        return result;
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
      } else if (data && data.length > 0) {
        const mapped: InvitedUser[] = data.map((d: any) => ({
          id: d.id,
          email: d.email,
          fullName: d.full_name ?? undefined,
          notes: d.notes ?? undefined,
          role: d.role === 'primary_admin' ? 'primary_admin' : 'member',
          status: d.status === 'revoked' ? 'revoked' : 'active',
          invitedBy: d.invited_by ?? undefined,
          createdAt: d.created_at,
          lastLoginAt: d.last_login_at ?? undefined,
        }));
        const hasAdmin = mapped.some((u) => u.role === 'primary_admin');
        const finalUsers = hasAdmin ? mapped : [...INITIAL_INVITED_USERS, ...mapped];
        setInvitedUsers(finalUsers);
        saveLocalInvitedUsers(finalUsers);
      } else {
        // Table exists but has 0 rows, maintain local members instead of clearing
        const local = loadLocalInvitedUsers();
        setInvitedUsers(local);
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

  // Check Whitelist status, primary_admin role, and update last_login_at when user changes
  useEffect(() => {
    if (!user) {
      verifiedSessionKeyRef.current = null;
      updateWhitelistStatus(null);
      setIsPrimaryAdmin(false);
      setCheckingWhitelist(false);
      lastLoginUpdatedKeyRef.current = null;
      return;
    }

    const cleanEmail = user.email.toLowerCase().trim();
    const loginSessionKey = `${user.id}:${cleanEmail}`;

    // Guest preview mode
    if (user.provider === 'guest') {
      verifiedSessionKeyRef.current = loginSessionKey;
      updateWhitelistStatus(true);
      setIsPrimaryAdmin(false);
      setCheckingWhitelist(false);
      return;
    }

    if (isSupabaseConfigured && supabase) {
      let isCancelled = false;
      const needsBlockingCheck =
        verifiedSessionKeyRef.current !== loginSessionKey || isWhitelistedRef.current === null;

      if (needsBlockingCheck) {
        setCheckingWhitelist(true);
      }

      (async () => {
        try {
          const { data, error: dbError } = await supabase
            .from('invited_users')
            .select('id, email, role, status')
            .ilike('email', cleanEmail)
            .eq('status', 'active')
            .maybeSingle();

          if (isCancelled) return;

          if (dbError) {
            console.warn('Whitelist query note (silent fallback):', dbError.message);
            if (!needsBlockingCheck && isWhitelistedRef.current === true) {
              return;
            }
            const local = loadLocalInvitedUsers();
            const found = local.find(
              (u) => u.email.toLowerCase().trim() === cleanEmail && u.status === 'active'
            );
            const allowed = Boolean(found);
            if (allowed) {
              verifiedSessionKeyRef.current = loginSessionKey;
            }
            updateWhitelistStatus(allowed);
            setIsPrimaryAdmin(Boolean(found && found.role === 'primary_admin'));
          } else if (data) {
            const adminFromDb = data.role === 'primary_admin';
            verifiedSessionKeyRef.current = loginSessionKey;
            updateWhitelistStatus(true);
            setIsPrimaryAdmin(adminFromDb);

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
              fetchInvitedUsers();
            }
          } else {
            verifiedSessionKeyRef.current = null;
            updateWhitelistStatus(false);
            setIsPrimaryAdmin(false);
          }
        } catch {
          if (isCancelled) return;
          if (!needsBlockingCheck && isWhitelistedRef.current === true) {
            return;
          }
          const local = loadLocalInvitedUsers();
          const found = local.find(
            (u) => u.email.toLowerCase().trim() === cleanEmail && u.status === 'active'
          );
          const allowed = Boolean(found);
          if (allowed) {
            verifiedSessionKeyRef.current = loginSessionKey;
          }
          updateWhitelistStatus(allowed);
          setIsPrimaryAdmin(Boolean(found && found.role === 'primary_admin'));
        } finally {
          if (!isCancelled) {
            setCheckingWhitelist(false);
          }
        }
      })();

      return () => {
        isCancelled = true;
      };
    } else {
      const local = loadLocalInvitedUsers();
      const found = local.find(
        (u) => u.email.toLowerCase().trim() === cleanEmail && u.status === 'active'
      );
      const isAdminLocal = found ? found.role === 'primary_admin' : checkIsAdmin(cleanEmail);
      const allowedLocal = Boolean(found) || checkIsAdmin(cleanEmail);
      if (allowedLocal) {
        verifiedSessionKeyRef.current = loginSessionKey;
      }
      updateWhitelistStatus(allowedLocal);
      setIsPrimaryAdmin(isAdminLocal);

      if (found && lastLoginUpdatedKeyRef.current !== loginSessionKey) {
        lastLoginUpdatedKeyRef.current = loginSessionKey;
        const nowIso = new Date().toISOString();
        const next = local.map((u) =>
          u.email.toLowerCase().trim() === cleanEmail ? { ...u, lastLoginAt: nowIso } : u
        );
        setInvitedUsers(next);
        saveLocalInvitedUsers(next);
      }

      setCheckingWhitelist(false);
    }
  }, [user, fetchInvitedUsers, updateWhitelistStatus]);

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
    });

    const isSameAppUser = (a: AppUser | null, b: AppUser): boolean =>
      Boolean(
        a &&
          a.id === b.id &&
          a.email.toLowerCase() === b.email.toLowerCase() &&
          a.fullName === b.fullName &&
          a.avatarUrl === b.avatarUrl &&
          a.provider === b.provider
      );

    // Check active session from Supabase
    supabase.auth.getSession().then(({ data: { session }, error: sessionError }) => {
      if (sessionError) {
        console.warn('Supabase getSession error:', sessionError);
      }
      if (session?.user) {
        const nextUser = toAppUser(session.user);
        setUser((prev) => {
          if (isSameAppUser(prev, nextUser)) return prev;
          localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(nextUser));
          return nextUser;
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

        // Silent background revalidation on TOKEN_REFRESHED when user is already loaded
        if (event === 'TOKEN_REFRESHED') {
          setUser((prev) => {
            if (!prev) {
              localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(nextUser));
              return nextUser;
            }
            if (isSameAppUser(prev, nextUser)) {
              return prev;
            }
            localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(nextUser));
            return nextUser;
          });
          return;
        }

        setUser((prev) => {
          if (isSameAppUser(prev, nextUser)) return prev;
          localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(nextUser));
          return nextUser;
        });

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
        setUser((prev) => {
          if (prev?.provider === 'guest') return prev;
          localStorage.removeItem(LOCAL_AUTH_KEY);
          return null;
        });
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [updateWhitelistStatus]);

  // 1. One-Click Sign In with Google
  const signInWithGoogle = useCallback(async () => {
    setError(null);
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
    const name = guestName?.trim() || 'Tamu / Offline';
    const guestUser: AppUser = {
      id: `usr-guest-${Date.now()}`,
      email: 'guest@notome.app',
      fullName: name,
      provider: 'guest',
      createdAt: new Date().toISOString(),
    };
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

      const newRecord: InvitedUser = {
        id: `inv-${Date.now()}`,
        email: cleanEmail,
        fullName: fullName?.trim() || '',
        notes: notes?.trim() || '',
        role: 'member',
        status: 'active',
        invitedBy: PRIMARY_ADMIN_EMAIL,
        createdAt: new Date().toISOString(),
      };

      // Optimistic state update
      setInvitedUsers((prev) => {
        const exists = prev.some((u) => u.email.toLowerCase() === cleanEmail);
        const next = exists
          ? prev.map((u) => (u.email.toLowerCase() === cleanEmail ? { ...u, status: 'active' as const } : u))
          : [newRecord, ...prev];
        saveLocalInvitedUsers(next);
        return next;
      });

      if (isSupabaseConfigured && supabase) {
        try {
          const { error: insertError } = await supabase.from('invited_users').upsert(
            {
              email: cleanEmail,
              full_name: fullName?.trim() || null,
              notes: notes?.trim() || null,
              role: 'member',
              status: 'active',
              invited_by: PRIMARY_ADMIN_EMAIL,
            },
            { onConflict: 'email' }
          );

          if (insertError) {
            console.warn('Supabase upsert invited_users note:', insertError.message);
          }
        } catch (err) {
          console.error('Supabase exception on addInvitedUser:', err);
        }
      }

      return { success: true };
    },
    []
  );

  // 6. Admin: Toggle/Update user status (active / revoked)
  const updateInvitedUserStatus = useCallback(
    async (id: string, newStatus: 'active' | 'revoked'): Promise<{ success: boolean; error?: string }> => {
      setInvitedUsers((prev) => {
        const next = prev.map((u) => (u.id === id ? { ...u, status: newStatus } : u));
        saveLocalInvitedUsers(next);
        return next;
      });

      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.from('invited_users').update({ status: newStatus }).eq('id', id);
        } catch (err) {
          console.error('Supabase update status error:', err);
        }
      }

      return { success: true };
    },
    []
  );

  // 7. Admin: Delete invited user
  const deleteInvitedUser = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      setInvitedUsers((prev) => {
        const next = prev.filter((u) => u.id !== id);
        saveLocalInvitedUsers(next);
        return next;
      });

      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.from('invited_users').delete().eq('id', id);
        } catch (err) {
          console.error('Supabase delete invited user error:', err);
        }
      }

      return { success: true };
    },
    []
  );

  // 8. Sign Out
  const signOut = useCallback(async () => {
    verifiedSessionKeyRef.current = null;
    updateWhitelistStatus(null);
    setUser(null);
    setIsPrimaryAdmin(false);
    setCheckingWhitelist(false);
    lastLoginUpdatedKeyRef.current = null;
    localStorage.removeItem(LOCAL_AUTH_KEY);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
  }, [updateWhitelistStatus]);

  return {
    user,
    loading,
    error,
    notice,
    clearNotice,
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
    isSupabaseConfigured,
  };
}
