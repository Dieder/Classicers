# Tablehouse Security Specification

## 1. Data Invariants
1. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}` and readable only by `request.auth.uid == userId`. Public profiles (`/playerStats/{userId}`) and rooms (`/rooms/{roomId}`) contain no email or private PII.
2. **Verified Identity**: Every write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership**: `uid`, `ownerId`, `hostId`, `createdBy`, `gameType`, `id`, and `createdAt` can never change after creation.
4. **Server Timestamps**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. **Room Join Integrity**: A room can only transition from `waiting` to `playing` when `guestId == ''`, and only a user other than `hostId` can join as `guestId == request.auth.uid`.
6. **Terminal State Locking**: Once a room reaches `finished` or `abandoned`, gameplay state, winner, and status can never be rewritten (only `rematchRoomId` can be linked by participants).
7. **Action-Based Updates**: Every update branch restricts modified keys via `incoming().diff(existing()).affectedKeys().hasOnly(...)` and validates the full incoming entity via `isValid[Entity](incoming())`.
8. **Secret Code Protection**: `/rooms/{roomId}/secrets/mastermind` is readable only by its `createdBy` codemaker while the parent room is playing, and becomes readable to participants once the room status is `finished`.
9. **Path Variable Hardening**: Every single-document `get`, `create`, `update`, and `delete` rule validates document IDs with `isValidId(id)`.
10. **Strict Query Enforcement**: `allow list` rules on `/rooms` and `/matches` evaluate `resource.data` directly so client queries cannot scrape unauthorized records.

## 2. The Dirty Dozen Adversarial Payloads
1. **Cross-user PII read**: Signed-in user `bob` reads `/users/alice`. -> `PERMISSION_DENIED`
2. **Unverified email write**: Token with `email_verified: false` creates `/rooms/ABCD1234`. -> `PERMISSION_DENIED`
3. **Identity spoofing on create**: `bob` creates `/matches/m1` with `ownerId: "alice"`. -> `PERMISSION_DENIED`
4. **Shadow field injection**: `alice` creates `/playerStats/alice` with extra field `isAdmin: true`. -> `PERMISSION_DENIED`
5. **Client timestamp forgery**: `alice` creates `/rooms/ABCD1234` with `createdAt: "2020-01-01T00:00:00Z"`. -> `PERMISSION_DENIED`
6. **Self-join room exploit**: `host` tries to join own room by setting `guestId: hostUid`. -> `PERMISSION_DENIED`
7. **Third-party room hijack**: `mallory` sends move update to room between `alice` and `bob`. -> `PERMISSION_DENIED`
8. **Terminal state reopen**: `alice` updates a `finished` room back to `status: "playing"`. -> `PERMISSION_DENIED`
9. **Value poisoning on move**: `alice` updates `moveCount: "HACKED"` or `winReason` > 80 chars. -> `PERMISSION_DENIED`
10. **Mastermind secret peek**: Codebreaker `bob` reads `/rooms/MM123456/secrets/mastermind` while `status == "playing"`. -> `PERMISSION_DENIED`
11. **Invite room scraping**: Unauthenticated user lists `/rooms` without `visibility == 'public' && status == 'waiting'`. -> `PERMISSION_DENIED`
12. **Resource poisoning ID**: User attempts to create `/rooms/` with a 500-char ID containing invalid characters (`$../`). -> `PERMISSION_DENIED`

## 3. Test Plan
Verify all 12 payloads in `firestore.rules.test.ts` using `@firebase/rules-unit-testing` when a local Firestore emulator is available, and statically lint all rules using `@firebase/eslint-plugin-security-rules`.
