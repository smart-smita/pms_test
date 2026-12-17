# PMS Central Superadmin Hub — Architecture & Development Guide

> **Note:** This document is a blueprint for evolving the existing **PMS ERP** (`React 18 + Vite + TS`, `Node/Express + TS`, `MySQL`) into a **Central Superadmin Hub** with multi-tenant organization isolation, dedicated tenant databases, central RBAC, and automated multi-server deployment.

---

## 1. Current Codebase Baseline (What Already Exists)
- **Organization Registry:** `company_profiles` (`org_code`, `org_slug`, `status`, `category_id`, branding columns) + `Organizations.tsx` (Superadmin KPIs, activate/suspend, copyable `/login/:orgSlug`).
- **Tenancy & Numbering:** `backend/src/utils/tenancy.ts` (`resolveCompanyId`, `assertOrgOwnership`, `nextOrgDocumentNumber`) + `organization_numbering_series` + `organization_modules` (`189_tenancy_numbering_and_modules.sql`).
- **Access & Designations:** `designations` + `employee_module_assignments` (`190_designations_and_module_assignments.sql`) + `backend/src/services/accessControl.service.ts`.
- **Auth & Social SSO:** `backend/src/services/auth.service.ts` + `backend/src/services/socialAuth.service.ts` (Google, Facebook, LinkedIn OAuth 2.0 + PKCE, Superadmin blocked from `/login/:orgSlug`).
- **Migrations:** Forward-only SQL runner (`backend/src/utils/sqlMigrationRunner.ts`, `database/migrations/001`–`192`).

---

## 2. Target Two-Tier Architecture

1. **Central Hub Database (`pms_hub`):**
   - Stores: `hub_users` (Superadmin / Hub Operator / Hub Support), `organizations` registry, `tenant_databases` (encrypted DB host/name/user/password), `servers` registry, `deployments`, `migration_runs`, `hub_audit_logs`, and `sso_sessions`.
   - **Superadmin SSO:** Independent OAuth 2.0 / OIDC + MFA login at `/hub/login` (never dependent on any tenant DB).
2. **Tenant Databases (`pms_org001`, `pms_org012`, `pms_org016`, ...):**
   - Each organization gets its own isolated MySQL InnoDB database with least-privilege DB credentials.
   - Request middleware resolves `tenant_id` from JWT → fetches pooled connection from `TenantConnectionManager` → executes all `Route → Controller → Zod → Service → Repository` queries against that tenant's pool.

---

## 3. Recommended Development Order (10 Phases)

| Phase | Module | Key Deliverables |
|---|---|---|
| **1** | Central Hub & Superadmin SSO | Separate `/hub/*` routes, OIDC + MFA for Superadmin, `hub_audit_logs` |
| **2** | Organization Registry & Provisioning | 12-step automated provisioning (create record → provision DB → run migrations → seed defaults → create Client Admin → health check → activate) |
| **3** | Dynamic Tenant DB Pool Manager | `TenantConnectionManager` caching `mysql2` pools per `company_id` with encrypted credentials |
| **4** | Central & Organization RBAC | Hub roles (`Superadmin`, `Hub Operator`, `Hub Support`) + Org roles (`Client Admin`, `Manager`, `Employee`) + `AccessControlService` |
| **5** | Module Access & Org Config | `organization_modules` enforced in both API middleware and `Sidebar.tsx` |
| **6** | Multi-Server Registry | `servers` table, heartbeat/health checks, app & migration version tracking |
| **7** | CI/CD Code Deployment | GitHub Actions: `Push → Build → Test → Staging → Approval → Rolling Deploy → Health Check` |
| **8** | Central Migration Runner | Batch runner executing pending `database/migrations/*.sql` across all active tenant DBs with retry & rollback notes |
| **9** | Monitoring & Backups | Scheduled `mysqldump` per tenant DB, disk/pool/error alerts |
| **10** | 3-Org E2E Verification | Prove full isolation, provisioning, SSO, RBAC, and zero regression on Labour/Materials/Discipline/Billing |

