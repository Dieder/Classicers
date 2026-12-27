import { X } from 'lucide-react';

interface SignInModalProps {
  open: boolean;
  reason?: string;
  signingIn: boolean;
  authError: string | null;
  onSignIn: () => void;
  onClose: () => void;
}

export function SignInModal({
  open,
  reason,
  signingIn,
  authError,
  onSignIn,
  onClose,
}: SignInModalProps) {
  if (!open) return null;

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
          aria-label="Close sign in dialog"
          className="absolute top-5 right-5 p-2 rounded-lg text-[#5C6963] hover:text-[#17201C] hover:bg-[#ECE8DF] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2
          id="signin-modal-title"
          className="font-display text-2xl font-semibold text-[#17201C] mb-2"
        >
          Sign in to take a seat
        </h2>
        <p className="text-sm text-[#4D5A54] leading-relaxed mb-6">
          {reason ||
            'Anyone can browse the parlor and read the rules. Sign in with Google to play against AI, host a table, invite friends, and track your wins.'}
        </p>

        {authError && (
          <div className="mb-5 p-3 rounded-lg bg-[#FBEFEE] border border-[#E5B8B5] text-xs text-[#8F2A24]">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={onSignIn}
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
          <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        <p className="mt-4 text-xs text-center text-[#64706A]">
          Your email stays private and is never shown to other players.
        </p>
      </div>
    </div>
  );
}
