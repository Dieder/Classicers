import { X } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { LoginProviderId } from '../contexts/AuthContext';
import type { AuthProvidersAvailability } from '../lib/oauthOrigin';

interface SignInModalProps {
  open: boolean;
  reason?: string;
  signingIn: boolean;
  signingInProvider?: LoginProviderId | null;
  providers: AuthProvidersAvailability;
  authError: string | null;
  onSignInGoogle: () => void;
  onSignInOAuth: (provider: 'discord' | 'facebook') => void;
  onClose: () => void;
}

export function SignInModal({
  open,
  reason,
  signingIn,
  signingInProvider = null,
  providers,
  authError,
  onSignInGoogle,
  onSignInOAuth,
  onClose,
}: SignInModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  const hasAlternatives = providers.discord || providers.facebook;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#F9F7F2] border border-[#D4CEC1] rounded-2xl p-8 relative shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.signIn.closeAria}
          className="absolute top-5 right-5 p-2 rounded-lg text-[#5C6963] hover:text-[#17201C] hover:bg-[#ECE8DF] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2
          id="signin-modal-title"
          className="font-display text-2xl font-semibold text-[#17201C] mb-2"
        >
          {t.signIn.title}
        </h2>
        <p className="text-sm text-[#4D5A54] leading-relaxed mb-6">
          {reason || t.signIn.defaultReason}
        </p>

        {authError && (
          <div className="mb-5 p-3 rounded-lg bg-[#FBEFEE] border border-[#E5B8B5] text-xs text-[#8F2A24]">
            {authError}
          </div>
        )}

        <div className="space-y-3">
          {providers.google && (
            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#0F4C35] text-white text-sm font-medium hover:bg-[#0B3A28] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.28-.96 2.36-2.05 3.09v2.57h3.31c1.94-1.78 3.06-4.4 3.06-7.51 0-.6-.05-1.18-.15-1.74z"
                />
                <path
                  fill="#E5ECE8"
                  d="M12.17 21c2.77 0 5.1-.92 6.8-2.48l-3.31-2.57c-.92.62-2.1.99-3.49.99-2.68 0-4.96-1.81-5.77-4.24H2.98v2.66A10.22 10.22 0 0 0 12.17 21z"
                />
                <path
                  fill="#D1DDD6"
                  d="M6.4 12.7a6.12 6.12 0 0 1 0-3.9V6.14H2.98a10.23 10.23 0 0 0 0 9.22l3.42-2.66z"
                />
                <path
                  fill="#FFFFFF"
                  d="M12.17 4.56c1.51 0 2.86.52 3.93 1.54l2.94-2.94C17.26 1.5 14.94.5 12.17.5a10.22 10.22 0 0 0-9.19 5.64L6.4 8.8c.81-2.43 3.09-4.24 5.77-4.24z"
                />
              </svg>
              <span>
                {signingInProvider === 'google' ? t.signIn.connecting : t.signIn.continueGoogle}
              </span>
            </button>
          )}

          {providers.discord && (
            <button
              type="button"
              onClick={() => onSignInOAuth('discord')}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#5865F2] text-white text-sm font-medium hover:bg-[#4752C4] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
                />
              </svg>
              <span>
                {signingInProvider === 'discord' ? t.signIn.connecting : 'Continue with Discord'}
              </span>
            </button>
          )}

          {providers.facebook && (
            <button
              type="button"
              onClick={() => onSignInOAuth('facebook')}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#1877F2] text-white text-sm font-medium hover:bg-[#1465D0] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24h11.495v-9.294H9.691V11.08h3.129V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24h-1.918c-1.504 0-1.795.715-1.795 1.763v2.31h3.587l-.467 3.626h-3.12V24h6.116C23.407 24 24 23.407 24 22.676V1.325C24 .593 23.407 0 22.675 0z"
                />
              </svg>
              <span>
                {signingInProvider === 'facebook' ? t.signIn.connecting : 'Continue with Facebook'}
              </span>
            </button>
          )}
        </div>

        {hasAlternatives && (
          <p className="mt-3 text-[11px] text-center text-[#5C6963]">
            Use Google for cloud saves, multiplayer rooms, and leaderboards.
          </p>
        )}

        <p className="mt-4 text-xs text-center text-[#64706A]">
          {t.signIn.privacy}
        </p>
      </div>
    </div>
  );
}
