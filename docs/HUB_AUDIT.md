# PMS Central Superadmin Hub — Phase 0 Audit (`docs/HUB_AUDIT.md`)

Generated: 2026-12-16

---

## 1. Current Repository Baseline
- **Stack:** React 18 + Vite + TypeScript (`frontend/`), Node.js + Express + TypeScript (`backend/`), MySQL InnoDB (`gaptm` locally, 192 SQL migrations in `database/migrations/`).
- **Existing Auth & JWT:** `backend/src/services/auth.service.ts` + `backend/src/controllers/auth.controller.ts`. JWT `UserPayload` carries `employee_id`, `employee_code`, `role_id`, `role_name`, `company_id`, `permissions`.
- **Existing Tenancy & Access:**
  - `backend/src/utils/tenancy.ts`: `resolveCompanyId`, `assertOrgOwnership`, `nextOrgDocumentNumber`.
  - `backend/src/services/accessControl.service.ts`: `designations` + `employee_module_assignments` + `organization_modules` (`189`, `190`).
  - `backend/src/services/socialAuth.service.ts`: Per-organization OAuth 2.0 + PKCE (`google`, `facebook`, `linkedin`).
- **Existing Migration Runner:** `backend/src/utils/sqlMigrationRunner.ts` executes `backend/dist/database/migrations/*.sql` against the single `dbPool` (`backend/src/config/db.ts`).
- **Existing Global Pool Usage:** All repositories, services, and `sqlMigrationRunner.ts` import `dbPool` directly from `backend/src/config/db.ts`.

---

## 2. Gap Analysis for Central Superadmin Hub
1. **Central Hub Database (`pms_hub`):** Does not exist yet; `company_profiles` currently lives in the shared DB.
2. **Hub Auth & MFA (`/hub/auth/*`):** Super Admin currently logs in via `/api/v1/auth/login` against `employees`. Needs separate `hub_users`, OIDC + MFA, and `hub_audit_logs`.
3. **Tenant Connection Manager:** `dbPool` is a single static pool; needs `TenantConnectionManager` + `AsyncLocalStorage` (`getDb()`) supporting both `shared_legacy` and `dedicated` tenant DBs.
4. **Provisioning Orchestrator:** `Organizations.tsx` currently inserts a row into `company_profiles`; needs the 12-step resumable provisioning job (DB creation, least-privilege DB user, encrypted credentials, migrations, seeds, Client Admin invite, health check, activate).
5. **Server Registry, Deployments, Central Migration Runner & Backups:** No `servers`, `releases`, `deployments`, `migration_runs`, or `backups` tables/services exist yet.
6. **Four-Level Hierarchy (`Org Superadmin → Admin → Manager → Employee`):** `employees` needs `parent_user_id` + circular-reporting/escalation guards.

---

## 3. Ordered Implementation Plan
- **Phase 1:** Hub Foundation (`pms_hub` schema / hub tables, `/hub/*` routes, Hub RBAC, `hub_audit_logs`, `/hub/login` UI).
- **Phase 2:** Organisation Registry, 4-Level Hierarchy (`parent_user_id`) & Hub Shell UI.
- **Phase 3:** `TenantConnectionManager` (`shared_legacy` + `dedicated`) & `AsyncLocalStorage` request context.
- **Phase 4:** 12-Step Provisioning Orchestrator & Live Progress.
- **Phase 5:** Config Push-Sync, Connectivity Probe, Credential Rotation & Support Sessions.
- **Phase 6–12:** Module Enforcement, Server Registry, Central Migration Runner, CI/CD, Backups & 3-Org E2E Verification.

