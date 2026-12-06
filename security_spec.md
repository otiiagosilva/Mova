# MOVA Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `users`, `companies`, `bankAccounts`, `records`, and `goals` belongs to a single verified user (`request.auth.uid`) and cannot be read, listed, modified, or deleted by any other user.
2. **Verified Email Requirement**: All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Referential Integrity**: A `WorkRecord` cannot be created or updated with a `companyId` that does not exist in `/companies/{companyId}` or belongs to a different user.
4. **Integer-Cents Monetary Integrity**: All monetary fields (`grossAmountCents`, `transportExpenseCents`, `foodExpenseCents`, `otherExpenseCents`, `targetAmountCents`, `initialBalanceCents`) must be bounded integers (`is int`), preventing floating-point drift and unbounded numeric values.
5. **Immutable Audit Fields**: `ownerId`, `id`, and `createdAt` cannot be modified after document creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Zero Shadow Fields**: Every collection enforces strict `hasAll` and `hasOnly` allowlists on create and `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Create)**: Creating a `WorkRecord` with `ownerId: "victim-uid"` while authenticated as `"attacker-uid"` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Attempting to write `/users/{uid}` with `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection (Create)**: Creating a `Company` with an extra field `{ isAdmin: true }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (Update)**: Updating a `WorkRecord` with an extra field `{ verified: true }` -> `PERMISSION_DENIED`.
5. **Cross-Tenant Query Scraping (List)**: Executing a `list` query on `/records` without filtering `ownerId == request.auth.uid` -> `PERMISSION_DENIED`.
6. **PII Directory Enumeration (List Users)**: Executing a `list` query on `/users` -> `PERMISSION_DENIED`.
7. **Orphaned Company Reference**: Creating a `WorkRecord` referencing a non-existent `companyId: "nonexistent-co"` -> `PERMISSION_DENIED`.
8. **Cross-Tenant Company Hijack**: Creating a `WorkRecord` referencing a `companyId` owned by `"victim-uid"` -> `PERMISSION_DENIED`.
9. **Path Variable Poisoning**: Creating a document with a 300-character ID or invalid characters (`../evil`) -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Updating a `WorkRecord` to alter `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
11. **Value Type / Negative Money Poisoning**: Creating a `WorkRecord` with `grossAmountCents: -500` or `grossAmountCents: "1000"` or `notes` exceeding 500 characters -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating a `FinancialGoal` with a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
