# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Identity & Authentication**: All reads and writes require Firebase Authentication (`request.auth != null`). All writes require verified email (`request.auth.token.email_verified == true`).
2. **Master Gate & Atomicity**: Every `/games/{gameId}/events/{eventId}` write MUST occur in the same `writeBatch` as an update to `/games/{gameId}` (`nextSeq` increments by 1, `existsAfter` / `getAfter` enforced in both directions). Events are strictly append-only (`update` and `delete` denied).
3. **Turn & Participant Integrity**: Only current participants (`request.auth.uid in participantUids`) can commit moves or rollbacks. In PvP mode, only the player whose `currentTurn` matches their assigned symbol (`X` or `O`) may commit a `MOVE` event.
4. **Immutable & Bounded Fields**: `hostUid`, `mode`, `aiDifficulty`, `joinCode`, and `createdAt` are immutable after creation. All strings have strict `.size()` bounds and regex guards.
5. **No PII Exposure & Zero Query Enumeration**: Emails/phones are never stored in `/games`, `/games/{gameId}/events`, or `/gameCodes`. `allow list` on `/games` and `/events` strictly checks `request.auth.uid in resource.data.participantUids`. `allow list` on `/gameCodes` is strictly `false`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on Game Create**: Payload includes `"isAdmin": true` -> `PERMISSION_DENIED` (`hasOnly` check).
2. **Email Spoofing / Unverified Token**: Request with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Host Impersonation**: Creating `/games/{id}` with `hostUid: "victim_uid"` -> `PERMISSION_DENIED`.
4. **Backdated Timestamp**: Creating `/games/{id}` with `createdAt` != `request.time` -> `PERMISSION_DENIED`.
5. **Orphaned Event Without Parent Batch Update**: Creating `/games/{id}/events/evt_1` without updating parent `/games/{id}` `nextSeq` -> `PERMISSION_DENIED` (`getAfter` check).
6. **Parent Update Without Event Document**: Updating `/games/{id}` `nextSeq` without creating `/games/{id}/events/evt_<seq>` -> `PERMISSION_DENIED` (`existsAfter` check).
7. **Event History Tampering**: Attempting `update` or `delete` on `/games/{id}/events/evt_1` -> `PERMISSION_DENIED`.
8. **Turn Stealing in PvP**: Player O attempting to submit a `MOVE` event when `currentTurn == 'X'` -> `PERMISSION_DENIED`.
9. **Move After Game Over**: Submitting a `MOVE` when parent `status == 'finished'` -> `PERMISSION_DENIED`.
10. **Archived Game Mutation**: Attempting any update when `status == 'archived'` -> `PERMISSION_DENIED`.
11. **Join Code Scraping**: Calling `list` on `/gameCodes` -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Oversized ID**: Writing `/games/<200-char-junk>` or `playerXName` > 80 chars -> `PERMISSION_DENIED`.
