# Security Summary

**Reviewed Files**: 14  
**Issues Resolved**: 4 (plus external deployment & dependency follow-ups noted below)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Self-Assigned Role Guard | `src/auth/clientAuth.ts` | 144 | Signing in with an existing or unassigned user profile could fall back to a `'client_admin'` client state if the Firestore `role` field was missing or empty. | Medium | Fixed | `getOrProvisionUserProfile` now grants `'client_admin'` only when `data.role` is `'owner'`, `'admin'`, or `'client_admin'`, defaulting empty/unknown/new profiles to `'client_staff'` and empty `tenantId`. |
| Anonymous Repeat Submission | `src/utils/leadStorage.ts` | 444 | Repeat enquiries from anonymous visitors within 5 minutes triggered an update attempt against Firestore `/tenants/{tenantId}/leads`, which fails against member-only update rules. | Low | Fixed | Anonymous repeat enquiries (`!auth.currentUser && !options?.persistLeadToFirestore`) update local cache cleanly without sending unauthorized Firestore document updates. |
| Unsupported Apps Script Actions & Sheet Injection | `google-apps-script/Code.gs` | 510 | CRM actions (`updatePhone`, `deleteLead`, or unknown actions) were not explicitly routed, risking accidental fall-through to `createLead` or missed formula escaping. | Medium | Fixed | Added explicit `doPost` action routing for `updateStatus`, `addNote`, `scheduleFollowUp`, `logContact`, `updatePhone`, and `deleteLead`, fail-closed error on unknown actions, and formula-prefix sanitization + plain-text `@` phone formatting across writes; synced identically to `public/downloads/Code.gs`. |
| Tenant Guard & Rollback on CRM Mutations | `src/utils/leadStorage.ts` | 572 | CRM updates (`updateLeadStatus`, `addLeadNote`, `scheduleLeadFollowUp`, `logLeadContact`) could fall back to a default demo tenant ID and leave optimistic local changes even if Firestore rejected the write. | Medium | Fixed | Removed silent fallback tenant IDs so mutations fail closed when `tenantId` is blank, added `updateLeadPhone`, and rolled back optimistic local state whenever Firestore rejects a mutation. |
| Live Google Apps Script Deployment & Server Secrets | `google-apps-script/Code.gs` & `functions/api/sync-sheet.ts` | 370 | Local hardened `Code.gs` and Cloudflare `/api/sync-sheet` gateway code are up to date, while live Google Apps Script deployments and Cloudflare secret bindings are external runtime configs. | High | Needs Follow-Up | User must paste updated `Code.gs` into Google Apps Script, set `API_KEY` + `TARGET_CLIENT_ID` Script Properties, redeploy, and configure Cloudflare `ROOT_ADMIN_UID`, `FIRESTORE_DATABASE_ID`, and `APPSCRIPT_*` env vars. |
| Package Dependency Advisories (`npm audit --omit=dev`) | `package-lock.json` | — | Production audit reports 11 transitive/package advisories (1 moderate, 9 high, 1 critical), mainly around SheetJS (`xlsx` prototype pollution/ReDoS with no upstream npm fix) and Vite/dev tooling. | Medium | Needs Follow-Up | Documented in the final readiness report; avoid untrusted public `.xlsx` uploads until SheetJS is replaced or isolated, and update upgradable packages selectively during release maintenance. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Multi-Tenant Firestore Isolation & Rules | `firestore.rules` | Enforces signed-in tenant membership checks (`isTenantMember`), Root Admin Google-verified identity (`mail.nasiya@gmail.com` + `email_verified` + `google.com`), atomic `existsAfter()` slug validation, and public read scoping only to active published tenant websites. |
| Root Admin vs Provisioned Admin Separation | `src/auth/clientAuth.ts` | Separates `isRootAdmin` from provisioned `/admins/{uid}` (`isAdmin`) so only verified Root Admin manages client directory, tenant creation, and public URL slugs. |
| Server-Side Apps Script Proxy & Key Isolation | `functions/api/sync-sheet.ts` | Keeps Apps Script Web App URLs and `APPSCRIPT_KEY_<TENANT>` exclusively in Cloudflare runtime `env`, verifies Firebase ID tokens, validates tenant access / `ROOT_ADMIN_UID`, and strips internal credentials from responses. |
| Fail-Closed Hostname & Route Resolution | `src/config/appTarget.ts` | Ignores query-parameter client overrides (`?client=`) and `dev` target overrides in production builds; isolates `/crm/*` routes cleanly and rejects unmapped hosts or multi-segment unknown paths. |
| Spreadsheet Formula Injection & PII Protection | `google-apps-script/Code.gs` | Escapes dangerous leading `=`, `-`, `@`, and non-phone `+` strings with `'`, formats phone cells as plain text (`@`), verifies `API_KEY` and `TARGET_CLIENT_ID`, and hides stack traces in JSON responses. |
| Split Target Build Separation | `package.json` / `src/App.tsx` | `npm run build:landing` strips CRM UI modules (`StandaloneCrm`, `LeadPilotDashboard`, `SuperAdminClientDirectory`) from the generated landing JS bundle and excludes private server secrets from all client assets. |

---

## PoC Verification

### 1. Client Profile Role Escalation Prevention (`getOrProvisionUserProfile`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Insecure Default Role Assignment |
| Impact | Medium |
| Affected File | `src/auth/clientAuth.ts:144` |
| Test Scenario | A signed-in user whose `/users/{uid}` Firestore document has `role: ""` or `role: "unassigned"` signs in and initializes `ClientUser`. |

#### How It Was Fixed
`getOrProvisionUserProfile` now strictly requires an explicit `'owner'`, `'admin'`, or `'client_admin'` role string to assign client-side `'client_admin'` UI permissions, while newly provisioned user records force `tenantId: ''` and `role: 'unassigned'` (mapped to `'client_staff'` in app state).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Firebase Auth returns a signed-in user to `getOrProvisionUserProfile(user)` | Function loads `/users/{user.uid}` from Firestore |
| 2 | Reaches role normalization check at `src/auth/clientAuth.ts:144-148` | `['owner', 'admin', 'client_admin'].includes(rawRole)` evaluates `false` for empty or `'unassigned'` values |
| 3 | Result assigned to `ClientUser` | **Handled Safely** (`role` becomes `'client_staff'` and unprovisioned users retain empty `tenantId`) |

---

### 2. Apps Script Fail-Closed Action Routing & Formula Escaping

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Action Validation / Spreadsheet Formula Injection |
| Impact | Medium |
| Affected File | `google-apps-script/Code.gs:510` |
| Test Scenario | A POST request arrives with `action: "unexpectedAction"` or a phone/name update containing `=HYPERLINK("http://example.com","click")` after valid `API_KEY` verification. |

#### How It Was Fixed
`doPost(e)` now explicitly switches over supported CRM actions (`updateStatus`, `addNote`, `scheduleFollowUp`, `logContact`, `updatePhone`, `deleteLead`), sanitizes updated text/phone fields via `sanitizeFormulaPrefix`, and returns an error immediately if an unknown non-`createLead` action is supplied.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Verified request enters `doPost(e)` at `google-apps-script/Code.gs:368` | API key, tenant (`TARGET_CLIENT_ID`), and payload fields are validated |
| 2 | Reaches explicit action check at `google-apps-script/Code.gs:510-638` | Known actions run targeted row updates with `sanitizeFormulaPrefix`; unknown actions hit the fail-closed `Unsupported CRM action` error return before `createLead` |
| 3 | Final result | **Handled Safely** (Unknown actions are rejected cleanly and formula prefixes are escaped) |

---

### 3. CRM Mutation Tenant Isolation & Firestore Failure Rollback

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Tenant Scope Validation & Unrolled Optimistic Cache |
| Impact | Medium |
| Affected File | `src/utils/leadStorage.ts:572` |
| Test Scenario | `updateLeadStatus('LP-1', 'Contacted', '')` or a Firestore-rejected `updateLeadPhone` call occurs without an active valid tenant ID or Firestore write permission. |

#### How It Was Fixed
CRM mutation helpers (`updateLeadStatus`, `addLeadNote`, `scheduleLeadFollowUp`, `updateLeadPhone`, `logLeadContact`, `deleteLead`) now require a non-empty normalized `tenantId` (removing default tenant fallbacks) and restore the previous `localStorage` entry if Firestore rejects the write.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Mutation invoked via `updateLeadStatus` / `updateLeadPhone` | `cleanTenant` checked at `src/utils/leadStorage.ts:573` & `824` |
| 2 | Empty tenant triggers immediate abort; valid tenant runs Firestore `updateDoc` inside `try/catch` (`lines 600-618` / `839-854`) | Permission error restores `previousLead` in local cache and returns `{ success: false }` |
| 3 | Final result | **Handled Safely** (No cross-tenant fallback mutations or stale false-success UI state) |
