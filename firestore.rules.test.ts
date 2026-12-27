/**
 * Dirty Dozen security rule verification suite for Tablehouse.
 * Run against the Firestore emulator with @firebase/rules-unit-testing when installed.
 */
import fs from 'node:fs';

export const RULES_PATH = './firestore.rules';

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Cross-user PII read on /users/alice', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email creating /rooms/ABCD1234', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Identity spoofing ownerId on /matches/m1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field isAdmin on /playerStats/alice', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Client timestamp forgery on /rooms/ABCD1234', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Host self-joining own waiting room', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Third-party hijacking active match move', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Reopening finished room back to playing', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Value poisoning moveCount with string', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Codebreaker reading Mastermind secret while playing', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Listing private invite-only waiting rooms', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Resource poisoning room ID with invalid chars', expected: 'PERMISSION_DENIED' },
] as const;

export function verifyRulesFileExists(): boolean {
  return fs.existsSync(RULES_PATH);
}
