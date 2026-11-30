# BoleSaathi AI Security Specification (Phase 0)

## 1. Data Invariants & Access Model

1. **Strict Multi-Tenant User Isolation**: Every collection and subcollection lives under `/users/{userId}` where `userId == request.auth.uid`. Cross-user `get`, `list`, `create`, `update`, and `delete` operations are unconditionally denied.
2. **No Plain-Text Credentials**: Authentication is handled exclusively by Firebase Auth. Passwords or credential secrets are never stored in Firestore documents.
3. **PII Split Collection**: User PII (`fullName`, `phone`, `email`) lives strictly in `/users/{userId}/private/profile` with `allow list: if false` and `allow get, create, update, delete: if isOwner(userId)`.
4. **Master Gate Parent Existence**: Subcollections (`/customers`, `/transactions`, `/products`, `/expenses`, `/notifications`, `/settings`, `/workspaces`) require an authenticated owner and valid parent ownership (`exists(/databases/$(database)/documents/users/$(userId))` or atomic batch creation `existsAfter(...)`).
5. **Strict Key Allowlists & Immutable Ownership**: Every document enforces `data.keys().hasAll(...) && data.keys().hasOnly(...)` and verifies `incoming().userId == request.auth.uid` (and `incoming().userId == existing().userId` on updates).
6. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on update; `updatedAt` must equal `request.time` on creation and update.
7. **Orphan Prevention on Transactions**: If a `ShopTransaction` carries a non-empty `customerId`, the referenced `/users/{userId}/customers/{customerId}` document must exist (`exists(...)` or `existsAfter(...)`).
8. **Bounded Arrays & Strings**: Every string field has strict `.size()` bounds and IDs match `^[a-zA-Z0-9_\-]+$` up to 128 chars. `lineItems` on transactions are bounded to `<= 25`; workspace collections are bounded to `<= 200`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Cross-UID Customer Read (User B reads User A's customer)**: `getDoc('/users/<userA>/customers/BS-CUST-001')` signed in as User B.
2. **Cross-UID Customer List Scrape (User B lists User A's customers)**: `getDocs('/users/<userA>/customers')` signed in as User B.
3. **Cross-UID Private PII Read (User B reads User A's PII)**: `getDoc('/users/<userA>/private/profile')` signed in as User B.
4. **Cross-UID Customer Injection (User B writes into User A's subcollection)**: `setDoc('/users/<userA>/customers/BS-CUST-999', { id: 'BS-CUST-999', userId: '<userB>', ... })`.
5. **Identity Spoofing in Own Subcollection (User A sets `userId: <userB>` inside own customer doc)**: `setDoc('/users/<userA>/customers/BS-CUST-001', { id: 'BS-CUST-001', userId: '<userB>', ... })`.
6. **Shadow Ghost Field Injection**: `setDoc('/users/<userA>/customers/BS-CUST-001', { ..., isAdmin: true })` containing undeclared field `isAdmin`.
7. **ID Poisoning (1.5KB junk document ID)**: `setDoc('/users/<userA>/customers/' + 'A'.repeat(1500), ...)`.
8. **Path-vs-Field ID Mismatch**: `setDoc('/users/<userA>/customers/BS-CUST-001', { id: 'BS-CUST-999', ... })`.
9. **Client Timestamp Forgery**: `setDoc('/users/<userA>/transactions/TXN-1', { ..., createdAt: Timestamp(1999-01-01) })` bypassing `request.time`.
10. **Immortal Field Mutation (`createdAt` / `userId` altered on update)**: `updateDoc('/users/<userA>/customers/BS-CUST-001', { createdAt: request.time, userId: '<userB>' })`.
11. **Value Poisoning (Negative amount or oversized 100KB name string)**: `setDoc('/users/<userA>/transactions/TXN-2', { ..., amount: -500 })`.
12. **Terminal State Violation on Delivered API Notification**: Attempting to mutate `status` or `transactionId` once a notification has `status == 'sent_via_api'`.
