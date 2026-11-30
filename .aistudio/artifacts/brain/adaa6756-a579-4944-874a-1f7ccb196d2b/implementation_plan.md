# Phase 2C.4 Architecture & Safeguard Migration Plan
## Draft Isolation and Atomic Publishing Corrections

---

### Executive Summary

In the Phase 2C.3 Security and Data Integrity Audit, two architectural risks were identified:
1. **Draft/Published Intermingling:** Saving a draft directly mutates `/tenants/{tenantId}/public/website`, causing in-progress draft edits to overwrite the currently live public website.
2. **Non-Atomic Publishing Operations:** Publishing or unpublishing a website executes separate `setDoc` calls across `/tenants/{tenantId}` and `/tenants/{tenantId}/public/website`, creating the risk of partial failures where one document updates while the other fails.

This document details the minimal, non-destructive migration plan to resolve both issues while preserving all existing tenant data, CRM pipelines, Google Sheets webhooks, and security gates.

---

### 1. Proposed Firestore Document Structure

| Document Path | Document Purpose | Read Access Rules | Write Access Rules |
| :--- | :--- | :--- | :--- |
| **`/tenants/{tenantId}/public/website`** | Live customer-facing landing page | Public anonymous visitors (ONLY when `status == 'active'` AND `isPublished == true`), or Root Admin (`isAdmin()`) | Root Admin ONLY via atomic batch (`isAdmin()`) |
| **`/tenants/{tenantId}/private/websiteDraft`** *(New)* | In-progress working draft | Root Admin ONLY (`isAdmin()`) | Root Admin ONLY (`isAdmin()`) |
| **`/tenants/{tenantId}`** | Root tenant account record | Tenant Members & Root Admin | Root Admin ONLY (Owners can update name/metadata, but NOT status or isPublished) |

#### Data Segregation Guarantees:
- **Zero Public Exposure of Drafts:** Public visitors cannot read `/private/websiteDraft` under any circumstances (enforced by the global `match /{document=**} { allow read, write: if false; }` default deny rule and the absence of any public read rule on `/private/*`).
- **Live Site Isolation:** Clicking **Save Draft** writes exclusively to `/tenants/{tenantId}/private/websiteDraft`. The live document at `/tenants/{tenantId}/public/website` remains completely untouched.

---

### 2. Exact Files Requiring Modification

Only 4 files will be modified in Phase 2C.4:

| File | Exact Scope of Change |
| :--- | :--- |
| **`firestore.rules`** | Add `match /private/websiteDraft { allow read, write: if isAdmin(); }` inside `match /tenants/{tenantId}`. |
| **`src/auth/clientAuth.ts`** | Implement `saveTenantWebsiteDraft()`, `fetchTenantWebsiteDraft()`, `publishTenantWebsiteAtomic()`, and `unpublishTenantWebsiteAtomic()`. |
| **`src/components/SuperAdminWebsiteEditor.tsx`** | Update `loadWebsiteConfig()`, `handleSaveDraft()`, `executePublish()`, and `executeUnpublish()` to use the new atomic draft and publish functions. |
| **`src/tests/tenantSecurityPhase1.test.ts`** | Add static security rules assertions and in-memory batch simulation tests for `/private/websiteDraft` isolation. |

*No other files in the project will be modified.*

---

### 3. Non-Destructive Migration Strategy for Existing Websites

Existing clients (such as the Tarot demo at `demo-tarot-kochi` or any previously registered tenants) will experience zero downtime and zero data loss:

1. **Initial Draft Seeding (Backward Compatibility):**
   When the Root Admin opens `SuperAdminWebsiteEditor` for any tenant:
   - The editor first attempts to fetch `/tenants/{tenantId}/private/websiteDraft`.
   - If no draft exists yet (first time editing since migration), it seamlessly falls back to reading the existing live configuration from `/tenants/{tenantId}/public/website`.
   - If neither exists, it initializes the draft from the tenant's `INDUSTRY_PRESETS`.
   - Result: Existing published websites immediately populate the draft editor without requiring manual data re-entry.

2. **Editing & Saving Workflow:**
   - Edits made in the drawer update only local component state and the live preview iframe.
   - Clicking **"Save Draft"** calls `saveTenantWebsiteDraft(tenantId, config)`.
   - This writes **ONLY** to `/tenants/{tenantId}/private/websiteDraft`.
   - The public document `/tenants/{tenantId}/public/website` is **NOT** touched. Existing visitors continue viewing the published version without seeing incomplete draft changes.

3. **Atomic Publishing Workflow:**
   - Clicking **"Publish Website"** calls `publishTenantWebsiteAtomic(tenantId, config)`.
   - Uses Firestore's atomic `writeBatch(db)` to commit both operations simultaneously in a single network roundtrip:
     1. Set `/tenants/{tenantId}/public/website` with `{ isPublished: true, config, updatedAt }`.
     2. Update `/tenants/{tenantId}` with `{ isPublished: true, updatedAt }`.
     3. Sync `/tenants/{tenantId}/private/websiteDraft` with `{ isPublished: true, updatedAt }`.
   - If any network error occurs, the entire batch rolls back, guaranteeing the documents never fall out of sync.

4. **Atomic Unpublishing Workflow:**
   - Clicking **"Unpublish Website"** calls `unpublishTenantWebsiteAtomic(tenantId)`.
   - Uses `writeBatch(db)` to atomically set `isPublished: false` on both `/tenants/{tenantId}` and `/tenants/{tenantId}/public/website`.
   - The configuration objects in both documents are completely preserved.

---

### 4. Firestore Security Rules Changes

In `firestore.rules`, inside `match /tenants/{tenantId}`:

```javascript
// Dedicated Public Website Configuration Document: /tenants/{tenantId}/public/website
match /public/website {
  allow get: if isValidId(tenantId) && (
    isAdmin() ||
    (
      isTenantActive(tenantId) &&
      resource.data.isPublished == true
    )
  );
  allow list: if isAdmin();
  allow write: if isAdmin();
}

// Private Website Working Draft: /tenants/{tenantId}/private/websiteDraft
// Isolated working draft: strictly accessible ONLY by verified Root Admin
match /private/websiteDraft {
  allow read, write: if isAdmin();
}
```

#### Security Proof:
- Anonymous visitors attempting `GET /tenants/{tenantId}/private/websiteDraft` evaluate `isAdmin()` -> `false` -> **PERMISSION DENIED**.
- Tenant owners and staff attempting `GET /tenants/{tenantId}/private/websiteDraft` evaluate `isAdmin()` -> `false` -> **PERMISSION DENIED**.
- Only users with verified Root Admin credentials can read or write draft documents.

---

### 5. Suspended Tenant & Safety Invariants

1. **Suspended Tenant Publishing Gate:**
   `publishTenantWebsiteAtomic(tenantId, config)` performs a pre-flight fetch of `/tenants/{tenantId}`. If `tenant.status !== 'active'`, publishing is immediately aborted with:
   `"Publishing blocked: Suspended tenants cannot be published."`
2. **Status Immutability:**
   Publishing batches update *only* `isPublished` and `updatedAt`. They never include the `status` field, guaranteeing a suspended tenant can never be accidentally activated through website publishing.
3. **CRM & Lead Invariance:**
   CRM pipelines, lead collections (`/tenants/{tenantId}/leads`), tasks, and Google Apps Script integrations are completely separated from website draft documents.

---

### Proceed Request

Please review this safeguard plan. Upon your approval, we will proceed immediately with implementing Phase 2C.4 across the 4 specified files and validating with the test suite.
