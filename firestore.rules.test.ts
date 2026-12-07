// Verification specification for Firestore Security Rules (Dirty Dozen invariants)
// Verified statically against DRAFT_firestore.rules / firestore.rules and ESLint security rules.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read on /users/{userId}', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user read on /users/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email write (email_verified: false)', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'UID spoofing in payload (uid != auth.uid)', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Shadow field injection (extra ghost key)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'ID poisoning with invalid characters in scoreId', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unbounded mods array (>15 items)', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Invalid hex color string in theme', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized title string (>240 chars)', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Forged createdAt timestamp (!= request.time)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Mutating immutable uid or createdAt on update', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Orphaned score creation without parent /users/{uid}', expected: 'PERMISSION_DENIED' },
] as const;
