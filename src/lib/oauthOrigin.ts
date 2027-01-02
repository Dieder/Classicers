export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export interface AuthProvidersAvailability {
  google: boolean;
  discord: boolean;
  facebook: boolean;
}

export interface ThirdPartyOAuthUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  provider: 'discord' | 'facebook';
}
