# Security Specification — BHANGAMORA GP SPORTS (with Automatic Chest Number Generation)

## 1. Data Invariants
1. **Strict Level Isolation**: GP Level (`gp_submissions`, `gp_participants`, `gp_results`, `gp_chest_registry`, `chest_counters/gp`) and Circle Level (`circle_submissions`, `circle_participants`, `circle_results`, `circle_chest_registry`, `chest_counters/circle`) are strictly isolated.
2. **Monotonic Serial Chest Number Counters**: `chest_counters/{levelId}` only accepts `'gp'` or `'circle'`, starts at `1`, can only strictly increase (`incoming().lastAssigned > existing().lastAssigned`), and can never be deleted. Deleted participant Chest Numbers can never be reused.
3. **Permanent Unique Chest Registry**: `{level}_chest_registry/{registryId}` maps a deterministic normalized `(participantName, fatherName, schoolName)` key to an immutable integer `chestNo <= getAfter(chest_counters/{level}).data.lastAssigned`. Registry entries cannot be deleted, cannot have `chestNo` modified, and cannot be listed by non-admins.
4. **Immutable Participant Chest Numbers**: Every participant document MUST reference a valid `{level}_submissions/{submissionId}` and `{level}_chest_registry/{studentKey}` via `existsAfter`/`getAfter`, with `incoming().chestNo == registry.chestNo`. On update, `incoming().chestNo == existing().chestNo` is strictly enforced even when correcting name or father's name.
5. **Group A Yoga Exclusivity**: Group A participants selecting `'yoga'` cannot select any additional event (`events.size() == 1`).
6. **Verified Identity & Admin RBAC**: All writes require `request.auth.token.email_verified == true`. Admin access is restricted to the bootstrapped admin email (`altafmallick1985@gmail.com`) or an active `/admins/{uid}` record.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Counter Decrement / Reuse**: Updating `chest_counters/gp` with `lastAssigned <= existing().lastAssigned`.
2. **Counter Deletion**: Deleting `chest_counters/gp` to reset Chest Numbers back to 1.
3. **Invalid Counter Level**: Creating `chest_counters/district` outside `'gp' | 'circle'`.
4. **Manual Fake Chest Number**: Creating `gp_participants/{id}` with `chestNo: 999` without matching `gp_chest_registry/{studentKey}` and `chest_counters/gp`.
5. **Mutating Existing Chest Number**: Updating `gp_participants/{id}` to change `chestNo` during a name correction.
6. **Deleting Chest Registry Entry**: Deleting `gp_chest_registry/{id}` to free up a Chest Number for reuse.
7. **Non-Admin Listing Chest Registry**: Calling `list` on `gp_chest_registry` as a non-admin user.
8. **Shadow Field Injection**: Creating `gp_participants/{id}` with an extra ghost field (`isWinner: true`).
9. **Group A Yoga Rule Bypass**: Creating a Group A participant with `events: ['yoga', '75m']`.
10. **Unverified Admin Email Spoof**: Accessing admin routes with `email == 'altafmallick1985@gmail.com'` and `email_verified == false`.
11. **Duplicate Result Position**: Saving `gp_results/{id}` where `firstParticipantId == secondParticipantId`.
12. **Orphaned Participant Write**: Creating `gp_participants/{id}` referencing a nonexistent `submissionId`.
