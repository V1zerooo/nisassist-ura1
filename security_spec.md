# Security Specification & Payload-First TDD (`NISAssist.URA`)

## 1. Data Invariants

1. **Request Isolation**: Students must never list, query, or enumerate the `/requests` collection from the client SDK. Tracking lookups occur strictly by exact `publicCode` through the server API.
2. **Server-Enforced Workflow**: Requests always start in `NEW` status with empty `moderatorReply` and `rejectionReason`. Direct client writes to `/requests` are denied. Only authenticated moderators via server routes may transition `NEW -> IN_PROGRESS`, `IN_PROGRESS -> RESOLVED`, or `IN_PROGRESS -> REJECTED` (with a mandatory non-empty `rejectionReason`).
3. **Immutable Audit Fields**: `publicCode` and `createdAt` never change after creation; `updatedAt` and `statusHistory` are stamped exclusively by the server.
4. **Rate-Limit Integrity**: `/rateLimits/{deviceHash}` is readable and writable only by the server within an atomic Firestore transaction before request creation, preventing concurrent bypass or client tampering.
5. **Credential Isolation**: `/adminConfig/{docId}` stores only salted `scrypt` password hashes and is completely inaccessible to client SDKs.

## 2. Adversarial "Dirty Dozen" Payloads (Must Return `PERMISSION_DENIED` from Firestore Client SDK)

1. **Blanket List Scrape**: Client calls `list` on `/requests` to dump all student feedback.
2. **Direct Unauthenticated Create**: Client creates `/requests/URA-1111-2222` bypassing server rate limiting.
3. **Status Shortcutting on Create**: Client submits a new request pre-set to `status: "RESOLVED"`.
4. **Ghost Field Injection**: Client creates a request containing an extra shadow field `isModeratorApproved: true`.
5. **Category Poisoning**: Client submits `category: "AdminOverride"` outside the 5 allowed categories.
6. **1MB Description Exhaustion**: Client sends a 50,000-character `description` exceeding the 1,000-character limit.
7. **ID Poisoning**: Client attempts to create `/requests/` with a 1.5KB malformed document ID.
8. **Student Status Tampering**: Client sends `update` on `/requests/{publicCode}` attempting to change `status` or `moderatorReply`.
9. **Client Timestamp Forgery**: Client attempts to set `createdAt` or `updatedAt` to a backdated timestamp.
10. **Rate-Limit Counter Reset**: Client attempts to `delete` or overwrite `/rateLimits/{deviceHash}` with `timestamps: []`.
11. **Admin Credential Read**: Client attempts `get` on `/adminConfig/moderator` to steal the password hash and salt.
12. **Admin Credential Overwrite**: Client attempts `set` on `/adminConfig/moderator` to replace the moderator password hash.
