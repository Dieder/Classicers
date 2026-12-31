import type { User } from 'firebase/auth';

export const APP_ADMIN_EMAIL = 'dieder.timmerman@gmail.com';

export function isAppAdmin(user: User | null | undefined): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.trim().toLowerCase() === APP_ADMIN_EMAIL;
}
