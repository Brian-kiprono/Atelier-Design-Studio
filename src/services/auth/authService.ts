export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  isGuest: boolean;
}

export interface AuthProviderStatus {
  configured: boolean;
  provider: 'none' | 'supabase';
  requiredEnvVars: string[];
  message: string;
}

export interface AuthService {
  getStatus(): AuthProviderStatus;
  getCurrentUser(): AuthUser;
  signInWithEmail(email: string, password: string): Promise<AuthUser>;
  signUpWithEmail(email: string, password: string, displayName: string): Promise<AuthUser>;
  signOut(): Promise<void>;
}

const LOCAL_GUEST_USER: AuthUser = {
  id: 'local_designer',
  email: null,
  displayName: 'Local Workspace',
  isGuest: true,
};

function isSupabaseConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return Boolean(
    typeof url === 'string' &&
      url.startsWith('https://') &&
      typeof anonKey === 'string' &&
      anonKey.length > 10,
  );
}

export const authService: AuthService = {
  getStatus(): AuthProviderStatus {
    if (isSupabaseConfigured()) {
      return {
        configured: true,
        provider: 'supabase',
        requiredEnvVars: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'],
        message: 'Supabase authentication environment detected.',
      };
    }
    return {
      configured: false,
      provider: 'none',
      requiredEnvVars: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'],
      message:
        'Running in Local-First Mode. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable cloud accounts.',
    };
  },

  getCurrentUser(): AuthUser {
    return LOCAL_GUEST_USER;
  },

  async signInWithEmail(_email: string, _password: string): Promise<AuthUser> {
    throw new Error(
      'Cloud authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
    );
  },

  async signUpWithEmail(
    _email: string,
    _password: string,
    _displayName: string,
  ): Promise<AuthUser> {
    throw new Error(
      'Cloud authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
    );
  },

  async signOut(): Promise<void> {
    // Local guest session requires no remote sign-out
  },
};
