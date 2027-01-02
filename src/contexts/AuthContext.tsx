import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import { syncUserProfile } from '../lib/firestoreService';
import {
  isTrustedOAuthOrigin,
  type AuthProvidersAvailability,
  type ThirdPartyOAuthUser,
} from '../lib/oauthOrigin';

export type LoginProviderId = 'google' | 'discord' | 'facebook';

interface AuthContextValue {
  user: User | null;
  authProvider: LoginProviderId | null;
  providers: AuthProvidersAvailability;
  providersLoaded: boolean;
  authReady: boolean;
  signingIn: boolean;
  signingInProvider: LoginProviderId | null;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signInWithOAuth: (provider: 'discord' | 'facebook') => Promise<User | null>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toUserLike(profile: ThirdPartyOAuthUser): User {
  const providerId = profile.provider === 'discord' ? 'discord.com' : 'facebook.com';
  return {
    uid: profile.uid,
    displayName: profile.displayName,
    email: profile.email || null,
    photoURL: profile.photoURL || null,
    emailVerified: Boolean(profile.email),
    isAnonymous: false,
    providerId,
    providerData: [
      {
        providerId,
        uid: profile.uid,
        displayName: profile.displayName,
        email: profile.email || null,
        phoneNumber: null,
        photoURL: profile.photoURL || null,
      },
    ],
  } as unknown as User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [oauthUser, setOauthUser] = useState<ThirdPartyOAuthUser | null>(null);
  const [providers, setProviders] = useState<AuthProvidersAvailability>({
    google: true,
    discord: false,
    facebook: false,
  });
  const [providersLoaded, setProvidersLoaded] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [oauthReady, setOauthReady] = useState(false);
  const [signingInProvider, setSigningInProvider] = useState<LoginProviderId | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pendingResolveRef = useRef<((u: User | null) => void) | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchOAuthStatus = useCallback(async (): Promise<ThirdPartyOAuthUser | null> => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        connected?: boolean;
        user?: ThirdPartyOAuthUser | null;
      };
      if (data.connected && data.user) {
        setOauthUser(data.user);
        return data.user;
      }
      setOauthUser(null);
      return null;
    } catch {
      return null;
    }
  }, []);

  // Load configured OAuth provider flags from server
  useEffect(() => {
    let active = true;
    fetch('/api/auth/providers', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AuthProvidersAvailability | null) => {
        if (!active || !data) return;
        setProviders({
          google: Boolean(data.google),
          discord: Boolean(data.discord),
          facebook: Boolean(data.facebook),
        });
      })
      .catch(() => {
        // Keep only Google visible if backend status endpoint is unreachable
      })
      .finally(() => {
        if (active) setProvidersLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Restore Firebase Auth session
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      setFirebaseReady(true);
      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
        } catch {
          // Profile sync failures are logged by handleFirestoreError.
        }
      }
    });
    return unsub;
  }, []);

  // Restore third-party OAuth session (Discord / Facebook)
  useEffect(() => {
    let active = true;
    void fetchOAuthStatus().finally(() => {
      if (active) setOauthReady(true);
    });
    return () => {
      active = false;
    };
  }, [fetchOAuthStatus]);

  // Listen for same-origin postMessage completion from the OAuth popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      const msgType = event.data?.type as string | undefined;
      if (msgType === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        void fetchOAuthStatus().then((profile) => {
          setSigningInProvider(null);
          setAuthError(null);
          const resolver = pendingResolveRef.current;
          pendingResolveRef.current = null;
          resolver?.(profile ? toUserLike(profile) : null);
        });
      } else if (msgType === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setSigningInProvider(null);
        setAuthError(event.data?.error || 'Authentication failed.');
        const resolver = pendingResolveRef.current;
        pendingResolveRef.current = null;
        resolver?.(null);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [fetchOAuthStatus, stopPolling]);

  async function signInWithGoogle(): Promise<User | null> {
    setSigningInProvider('google');
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to sign in with Google right now.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
      return null;
    } finally {
      setSigningInProvider(null);
    }
  }

  async function signInWithOAuth(provider: 'discord' | 'facebook'): Promise<User | null> {
    if (!providers[provider]) {
      setAuthError(`${provider === 'discord' ? 'Discord' : 'Facebook'} login is not configured.`);
      return null;
    }

    setSigningInProvider(provider);
    setAuthError(null);

    try {
      const response = await fetch(`/api/auth/url/${provider}`, {
        credentials: 'include',
      });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || 'Failed to start OAuth sign-in.');
      }

      const popup = window.open(payload.url, 'oauth_popup', 'width=600,height=720');
      if (!popup) {
        setSigningInProvider(null);
        setAuthError('Please allow popups for this site to sign in.');
        return null;
      }

      popupRef.current = popup;
      return await new Promise<User | null>((resolve) => {
        pendingResolveRef.current = resolve;
        stopPolling();
        pollTimerRef.current = window.setInterval(() => {
          if (!popup.closed) return;
          stopPolling();
          popupRef.current = null;
          void fetchOAuthStatus().then((profile) => {
            setSigningInProvider(null);
            const resolver = pendingResolveRef.current;
            pendingResolveRef.current = null;
            resolver?.(profile ? toUserLike(profile) : null);
          });
        }, 450);
      });
    } catch (err) {
      setSigningInProvider(null);
      setAuthError(
        err instanceof Error
          ? err.message
          : `Unable to sign in with ${provider === 'discord' ? 'Discord' : 'Facebook'} right now.`,
      );
      return null;
    }
  }

  async function logout(): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    if (firebaseUser) {
      tasks.push(signOut(auth));
    }
    if (oauthUser) {
      tasks.push(
        fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
        }).catch(() => {}),
      );
      setOauthUser(null);
    }
    await Promise.all(tasks);
  }

  const user = firebaseUser ?? (oauthUser ? toUserLike(oauthUser) : null);
  const authProvider: LoginProviderId | null = firebaseUser
    ? 'google'
    : oauthUser
      ? oauthUser.provider
      : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        authProvider,
        providers,
        providersLoaded,
        authReady: firebaseReady && oauthReady,
        signingIn: signingInProvider !== null,
        signingInProvider,
        authError,
        signInWithGoogle,
        signInWithOAuth,
        logout,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
