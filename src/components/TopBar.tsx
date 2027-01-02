import { LogOut, Shield, User as UserIcon } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { useI18n } from '../i18n/LanguageContext';
import { isAppAdmin } from '../lib/admin';
import { LanguageSwitcher } from './LanguageSwitcher';

export type NavSection = 'games' | 'rooms' | 'leaderboard' | 'history' | 'admin';

interface TopBarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  user: User | null;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onBrandClick: () => void;
  hasAlternativeAuth?: boolean;
}

export function TopBar({
  activeSection,
  onNavigate,
  user,
  signingIn,
  onSignIn,
  onSignOut,
  onBrandClick,
  hasAlternativeAuth = false,
}: TopBarProps) {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const showAdmin = isAppAdmin(user);
  const links: { id: NavSection; label: string }[] = [
    { id: 'games', label: t.nav.games },
    { id: 'rooms', label: t.nav.rooms },
    { id: 'leaderboard', label: t.nav.leaderboard },
    { id: 'history', label: t.nav.history },
    ...(showAdmin ? [{ id: 'admin' as const, label: 'Admin' }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F4F2EC]/95 backdrop-blur-sm border-b border-[#DED9CD]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-11 flex items-center justify-between gap-3 sm:gap-6">
        <button
          type="button"
          onClick={onBrandClick}
          className="font-display text-lg font-semibold tracking-tight text-[#17201C] whitespace-nowrap shrink-0 hover:text-[#0F4C35] transition-colors cursor-pointer"
        >
          Classicers
        </button>

        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {links.map((link) => {
            const active = activeSection === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                className={`text-xs font-semibold whitespace-nowrap shrink-0 py-0.5 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0F4C35] border-[#0F4C35]'
                    : 'text-[#4D5A54] border-transparent hover:text-[#17201C] hover:border-[#C5BEB0]'
                }`}
              >
                {link.id === 'admin' && <Shield className="w-3.5 h-3.5 inline-block mr-1 -mt-0.5" />}
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <LanguageSwitcher />

          <div className="flex items-center shrink-0" ref={menuRef}>
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#D4CEC1] bg-white hover:border-[#0F4C35]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName ?? t.nav.playerFallback}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#0F4C35] text-white flex items-center justify-center">
                      <UserIcon className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <span className="hidden sm:inline text-sm font-medium text-[#17201C] max-w-[140px] truncate">
                    {user.displayName?.split(' ')[0] || t.nav.playerFallback}
                  </span>
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white border border-[#D4CEC1] rounded-xl shadow-lg p-2 z-50">
                    <div className="px-3 py-2 border-b border-[#ECE8DF] mb-1">
                      <p className="text-sm font-semibold text-[#17201C] truncate">
                        {user.displayName || t.nav.playerFallback}
                      </p>
                      <p className="text-xs text-[#64706A] truncate">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('history');
                      }}
                      className="w-full text-left px-3 py-2 text-sm text-[#17201C] hover:bg-[#F4F2EC] rounded-lg transition-colors cursor-pointer"
                    >
                      {t.nav.matchHistory}
                    </button>
                    {showAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('admin');
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#0F4C35] hover:bg-[#E9F3EE] rounded-lg transition-colors cursor-pointer"
                      >
                        <Shield className="w-4 h-4" />
                        Admin Controls
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#8F2A24] hover:bg-[#FBEFEE] rounded-lg transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      {t.nav.signOut}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="px-3 py-1 text-xs font-medium rounded-lg bg-[#0F4C35] text-white hover:bg-[#0B3A28] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? t.nav.signingIn : hasAlternativeAuth ? 'Sign in' : t.nav.signIn}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile compact nav row */}
      <div className="md:hidden border-t border-[#ECE8DF] px-3 py-1 flex items-center justify-between gap-1.5 overflow-x-auto">
        {links.map((link) => {
          const active = activeSection === link.id;
          return (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 px-2 py-1 rounded-md transition-colors ${
                active ? 'bg-[#0F4C35] text-white' : 'text-[#4D5A54]'
              }`}
            >
              {link.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
