# Security Specification — osu!PP Studio Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every `SavedScore` document under `/users/{userId}/scores/{scoreId}` belongs to an existing parent `/users/{userId}` workspace document and has `uid == request.auth.uid`.
3. No unauthenticated or unverified user can read, list, create, update, or delete any document.
4. `uid` and `createdAt` are immutable once created (`createdAt == request.time` on creation).
5. All hex colors, enums, string lengths, and `mods` array bounds (`size() <= 15`) are strictly validated in rules to prevent shadow fields and payload exhaustion.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/users/userA)` with `auth = null`.
2. **Cross-User Read**: `get(/users/userA)` with `auth.uid = 'userB'`.
3. **Unverified Email Write**: `setDoc(/users/userA, validWorkspace)` with `email_verified: false`.
4. **UID Spoofing on Create**: `setDoc(/users/userA, { ...validWorkspace, uid: 'userB' })` with `auth.uid = 'userA'`.
5. **Shadow Ghost Field Injection**: `setDoc(/users/userA, { ...validWorkspace, isAdmin: true })`.
6. **ID Poisoning**: `setDoc(/users/userA/scores/bad$id!with*invalid, validScore)`.
7. **Unbounded Mods Array**: `setDoc(/users/userA/scores/s1, { ...validScore, mods: [1..30] })`.
8. **Invalid Hex Color Poisoning**: `updateDoc(/users/userA, { 'theme.accent': 'javascript:alert(1)' })`.
9. **Oversized Title String (>240 chars)**: `setDoc(/users/userA/scores/s1, { ...validScore, title: 'x'.repeat(500) })`.
10. **Forged Client Timestamp**: `setDoc(/users/userA, { ...validWorkspace, createdAt: Timestamp(2020) })`.
11. **Mutating Immutable `createdAt` / `uid` on Update**: `updateDoc(/users/userA, { uid: 'userB', updatedAt: serverTimestamp() })`.
12. **Orphaned Score Write Without Parent Workspace**: `setDoc(/users/userC/scores/s1, validScore)` when `/users/userC` does not exist.
