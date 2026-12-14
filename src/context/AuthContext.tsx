import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService, type PhoneVerificationDispatch, type SignupReferral } from '@/services/auth';
import { UNAUTHORIZED_EVENT, ApiError } from '@/lib/api';
import { TOKEN_STORAGE_KEY, isMobileApp } from '@/lib/platform';

export type UserRole = 'admin' | 'staff' | 'customer';

export interface User {
  _id: string;
  id?: string;
  email: string;
  name: string;
  phone?: string;
  /** Item 1: verified via a WhatsApp/email OTP at signup (or a later re-verification). */
  phoneVerified?: boolean;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  /** Used for the daily WhatsApp birthday-wish cron (year is ignored). */
  dateOfBirth?: string;
  /** Used for the daily WhatsApp wedding-anniversary-wish cron. */
  anniversaryDate?: string;
  /** This customer's own code to share (KV<id>); a /signup?ref=<code> link carries it. */
  referralCode?: string;
  /** Mobile of the customer who referred this one. */
  referredByPhone?: string | null;
  isAdmin?: boolean;
  role?: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

/** Derive a normalised role from the User object returned by the API. */
export const getUserRole = (user: User): UserRole => {
  if (user.role) return user.role;
  if (user.isAdmin) return 'admin';
  return 'customer';
};

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  /** Throws the ApiError on failure so the caller can show the server's message. */
  login: (email: string, password: string) => Promise<void>;
  loginWithOtp: (phone: string, code: string) => Promise<boolean>;
  signup: (
    email: string,
    password: string,
    name: string,
    phone: string,
    stallEvent?: boolean,
    referral?: SignupReferral,
  ) => Promise<{ success: boolean; error?: string; promoCoupon?: string; phoneVerification?: PhoneVerificationDispatch }>;
  /** Item 1: (re)send the mobile-verification code — used right after signup, and from Profile
   * if the customer dismissed the dialog or the first code expired. */
  requestPhoneVerification: () => Promise<PhoneVerificationDispatch | null>;
  verifyPhoneOtp: (code: string) => Promise<boolean>;
  logout: () => void;
  updateProfile: (data: Partial<User>) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const normalizeUser = (user: User): User => ({
  ...user,
  id: user.id || user._id,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('kv-silver-user');
    return saved ? normalizeUser(JSON.parse(saved)) : null;
  });

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const silentLogout = () => {
      setUser(null);
      localStorage.removeItem('kv-silver-user');
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    };

    const initAuth = async () => {
      // Migration cleanup: earlier builds wrote the JWT to localStorage on every
      // platform. Web never reads it (cookie-based), so a stray token there is
      // pure XSS exposure with no functional purpose — purge it on web sessions.
      if (!isMobileApp()) localStorage.removeItem(TOKEN_STORAGE_KEY);

      // Auth lives in an httpOnly cookie. If we have a previously-stored user, the
      // session likely exists — validate it via the cookie-authenticated /users/me.
      const savedUser = localStorage.getItem('kv-silver-user');
      if (savedUser) {
        try {
          const userData = await authService.getMe();
          const normalizedUser = normalizeUser(userData);
          setUser(normalizedUser);
          localStorage.setItem('kv-silver-user', JSON.stringify(normalizedUser));
        } catch (error) {
          console.error('Failed to fetch user profile', error);
          silentLogout();
        }
      }
      setIsLoading(false);
    };

    window.addEventListener(UNAUTHORIZED_EVENT, silentLogout);

    initAuth();

    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, silentLogout);
    };
  }, []);

  const login = async (email: string, password: string): Promise<void> => {
    // Web: server sets the httpOnly auth cookie and the token is unused — never
    // persist it to localStorage there, since JS-readable storage is an XSS target
    // and the cookie already carries the session. Mobile (Capacitor): the token is
    // persisted and sent as a Bearer header by the API layer, since the WebView
    // can't rely on the cookie.
    const { user, token } = await authService.login(email, password);
    const normalizedUser = normalizeUser(user);
    setUser(normalizedUser);
    localStorage.setItem('kv-silver-user', JSON.stringify(normalizedUser));
    if (token && isMobileApp()) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  };

  const signup = async (
    email: string,
    password: string,
    name: string,
    phone: string,
    stallEvent?: boolean,
    referral?: SignupReferral,
  ): Promise<{ success: boolean; error?: string; promoCoupon?: string; phoneVerification?: PhoneVerificationDispatch }> => {
    try {
      const { user, token, promoCoupon, phoneVerification } = await authService.signup(
        name,
        email,
        password,
        phone,
        stallEvent,
        referral,
      );
      const normalizedUser = normalizeUser(user);
      setUser(normalizedUser);
      localStorage.setItem('kv-silver-user', JSON.stringify(normalizedUser));
      if (token && isMobileApp()) localStorage.setItem(TOKEN_STORAGE_KEY, token);
      return { success: true, promoCoupon, phoneVerification };
    } catch (error) {
      console.error('Signup failed', error);
      // The API's message is user-facing (e.g. "An account with this email already exists").
      return { success: false, error: error instanceof ApiError ? error.message : undefined };
    }
  };

  const requestPhoneVerification = async (): Promise<PhoneVerificationDispatch | null> => {
    try {
      return await authService.requestPhoneVerification();
    } catch (error) {
      console.error('Requesting phone verification failed', error);
      return null;
    }
  };

  const verifyPhoneOtp = async (code: string): Promise<boolean> => {
    try {
      const { user } = await authService.verifyPhoneOtp(code);
      const normalizedUser = normalizeUser(user);
      setUser(normalizedUser);
      localStorage.setItem('kv-silver-user', JSON.stringify(normalizedUser));
      return true;
    } catch (error) {
      console.error('Phone verification failed', error);
      return false;
    }
  };

  const loginWithOtp = async (phone: string, code: string): Promise<boolean> => {
    try {
      const { user, token } = await authService.verifyOtp(phone, code);
      const normalizedUser = normalizeUser(user);
      setUser(normalizedUser);
      localStorage.setItem('kv-silver-user', JSON.stringify(normalizedUser));
      if (token && isMobileApp()) localStorage.setItem(TOKEN_STORAGE_KEY, token);
      return true;
    } catch (error) {
      console.error('OTP login failed', error);
      return false;
    }
  };

  const logout = () => {
    // Ask the server to clear the httpOnly cookie, then drop local state regardless.
    void authService.logout().catch((error) => {
      console.error('Logout request failed', error);
    });
    setUser(null);
    localStorage.removeItem('kv-silver-user');
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  };

  const updateProfile = async (data: Partial<User>) => {
    try {
      const updatedUser = await authService.updateProfile(data);
      const normalizedUser = normalizeUser(updatedUser);
      setUser(normalizedUser);
      localStorage.setItem('kv-silver-user', JSON.stringify(normalizedUser));
      return true;
    } catch (error) {
      console.error('Update profile failed', error);
      return false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        login,
        loginWithOtp,
        signup,
        requestPhoneVerification,
        verifyPhoneOtp,
        logout,
        updateProfile,
      }}
    >
      {!isLoading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
