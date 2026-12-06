# Call CRM Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Role Isolation**: Only verified signed-in users (`request.auth != null && request.auth.token.email_verified == true`) can access CRM data.
2. **Staff Data Scoping**: A `STAFF` user can only `get`, `list`, `create`, and `update` `customers`, `calls`, `visits`, `followups`, and `deals` where `assignedStaffId == request.auth.uid` (or `staffId == request.auth.uid`). Staff cannot read or list another staff member's private records, and cannot delete CRM records.
3. **Admin Authority**: Only bootstrapped admin (`vnavidula@gmail.com`) or users with an `/admins/{uid}` document can manage `/staff`, `/settings`, `/whatsapp_templates`, `/audit_logs`, view all team records, or delete records.
4. **No Self-Assigned Roles**: Staff users cannot create or escalate their own role in `/staff/{uid}` or `/admins/{uid}`.
5. **Strict Schema & Boundary Checks**: Every document enforces `hasAll` + `hasOnly` key sets on create, `affectedKeys().hasOnly(...)` on update, string `.size()` limits, `isValidId(docId)` on single-doc operations, immutable `createdAt`, and server-enforced `request.time` timestamps.
6. **Immutable Audit Trail**: `/audit_logs` permits `create` only when `actorUid == request.auth.uid` and `createdAt == request.time`, and forbids `update` and `delete`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Admin Spoof**: `email == "vnavidula@gmail.com"`, `email_verified == false` -> DENIED.
2. **Staff Self-Promotion**: Staff creates `/admins/{uid}` or updates `/staff/{uid}` with `role: "ADMIN"` -> DENIED.
3. **Cross-Staff Customer Read/List**: Staff A queries `/customers` without `where('assignedStaffId', '==', uidA)` or reads Staff B's customer -> DENIED.
4. **Ghost Field Injection (Shadow Update)**: Client sends `extraAdminFlag: true` inside `/customers/{id}` -> DENIED by `hasOnly`.
5. **ID Poisoning**: Client writes `/customers/invalid id with spaces and 200 chars...` -> DENIED by `isValidId`.
6. **Timestamp Forgery**: Client sets `createdAt` to past/future timestamp instead of `request.time` -> DENIED.
7. **Immutable Field Tampering**: Client alters `createdAt` or `createdBy` during update -> DENIED.
8. **Staff Record Deletion**: Staff attempts `deleteDoc` on `/customers/{id}` or `/calls/{id}` -> DENIED.
9. **Audit Log Tampering**: Staff or Admin attempts `updateDoc` or `deleteDoc` on `/audit_logs/{id}` -> DENIED.
10. **Settings Hijack**: Staff attempts to overwrite `/settings/global` SIM labels -> DENIED.
11. **Oversized String DoW**: Client sends 5MB string in `remarks` -> DENIED by `.size() <= 1000`.
12. **Status Type Poisoning**: Client updates `callStatus` to boolean `true` or invalid string `"FakeStatus"` -> DENIED by enum list check.
