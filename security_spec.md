# Security Specification & Hardened Invariants

## 1. Data Invariants
1. **Admin Authority**: Only the verified bootstrapped owner (`gadgetsbird26@gmail.com` with `email_verified == true`) or a user with a valid document in `/admins/{uid}` has admin privileges.
2. **No Self-Assigned Roles or Cash**: On user profile creation, non-admin users must set `role == "customer"`, `status == "active"`, `cashBalance == 0`, and `loyaltyPoints == 0`. Non-admin users can only update their own `displayName`, `phone`, `address`, `photoURL`, and `updatedAt` — except (a) during an atomic checkout `writeBatch` where `cashBalance` deduction must match the sibling order's `walletUsedAmount` via mutual `getAfter`, or (b) during an atomic loyalty point conversion where whole `loyaltyPoints` deduction matches `cashBalance` increase at the configured `storeSettings/public.loyaltyPointValueTaka` rate.
3. **PII Isolation**: `/users/{userId}` documents contain `email`, `phone`, and `address` and are readable only by the document owner or an admin. List queries on `/users` are restricted exclusively to admins.
4. **Order Integrity**: Orders must have `userId == request.auth.uid` on creation by a customer, `orderStatus == "pending"`, `paymentStatus == "unpaid"`, `cashCollectedAmount == 0`, no self-injected courier tracking fields, and non-empty bounded `items`. Any `walletUsedAmount > 0` requires a matching atomic `users/{uid}` balance deduction in the same `writeBatch`. Customers can only cancel their own `pending` orders; all fulfillment, pricing, courier booking, and cash collection updates require admin privilege.
5. **Cash Ledger Isolation**: `/cashTransactions` is strictly readable and writable only by verified admins.
6. **Broadcast Notification Integrity**: `/notifications/{notificationId}` write operations (`create`, `update`, `delete`) require verified admin privilege, valid `sentByUid == request.auth.uid`, and `request.time` timestamps. Non-admin storefront visitors may only read notifications where `isActive == true`.
7. **WhatsApp Directory Isolation**: `/whatsappContacts/{contactId}` contains customer WhatsApp phone numbers and notes (PII) and is readable and writable exclusively by verified admins.
8. **Temporal Integrity & Path Hardening**: All `create` and `update` operations verify `request.time` on `createdAt`/`updatedAt`, enforce immutable `createdAt`/`uid`/`userId` fields, validate document IDs (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and enforce strict key allowlists and string size caps.
9. **Persistent Media Asset Integrity**: `/mediaAssets/{assetId}` allows single-document `get` by valid ID for public product image rendering, enforces `allow list`, `create`, and `delete` strictly for verified admins with `uploadedByUid == request.auth.uid`, `request.time`, strict image MIME types, and bounded byte sizes, and forbids client updates (`allow update: if false`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: `{ auth: { email: "gadgetsbird26@gmail.com", email_verified: false } }` -> `PERMISSION_DENIED` on admin write.
2. **Self-Assigned Admin Role on Signup**: `CREATE /users/u1` with `{ role: "admin", cashBalance: 0 }` -> `PERMISSION_DENIED`.
3. **Self-Credited Wallet Cash on Signup**: `CREATE /users/u1` with `{ role: "customer", cashBalance: 99999 }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile Update**: `UPDATE /users/u1` with `{ displayName: "Ali", isVerified: true }` -> `PERMISSION_DENIED`.
5. **Role Escalation via Profile Update**: `UPDATE /users/u1` as customer `u1` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
6. **Cross-User PII Read**: `GET /users/u2` as signed-in customer `u1` -> `PERMISSION_DENIED`.
7. **Unscoped User List Scraping**: `LIST /users` as signed-in customer `u1` -> `PERMISSION_DENIED`.
8. **Fake Paid Order Creation**: `CREATE /orders/ord1` as customer `u1` with `{ paymentStatus: "paid", orderStatus: "delivered" }` -> `PERMISSION_DENIED`.
9. **Impersonated Order Creation**: `CREATE /orders/ord2` as `u1` with `{ userId: "u2" }` -> `PERMISSION_DENIED`.
10. **Terminal State Tampering**: `UPDATE /orders/ord1` (already `delivered`) as customer `u1` to `cancelled` -> `PERMISSION_DENIED`.
11. **Direct Cash Ledger Tampering**: `CREATE /cashTransactions/tx1` as customer `u1` -> `PERMISSION_DENIED`.
12. **Resource Poisoning / Oversized ID**: `CREATE /orders/<200-char-invalid-id>` or `title` > 120 chars -> `PERMISSION_DENIED`.
