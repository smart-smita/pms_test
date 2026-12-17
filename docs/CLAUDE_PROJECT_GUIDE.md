# PMS ERP — Developer & AI Context Guide

## 1. Tech Stack & Repository Layout
- **Frontend:** React + TypeScript + Vite (`frontend/src/`)
  - Custom CSS + CSS variables (`--bg-primary`, `--bg-secondary`, `--text-primary`, `--text-secondary`, `--border-color`) supporting Light & Dark themes (do not rely on uncompiled Tailwind utility classes).
  - Core UI components: `DataTable`, `Modal`, `FormInput`, `FormSelect`, `SearchableSelect`, `ConfirmDeleteModal`, `Toast`.
- **Backend:** Node.js + Express + TypeScript (`backend/src/`)
  - Pattern: **Route → Controller → Zod Validator → Service → Repository** (`mysql2/promise` parameterized SQL via `dbPool`).
  - PDF generation: `PDFKit`; Email: `Nodemailer`.
- **Database:** MySQL (`gaptm` locally), forward-only idempotent SQL migrations in `database/migrations/NNN_*.sql` (latest: `192_dc_inventory_and_einvoice_scaffold.sql`).
  - Build copies migrations via `node scripts/copy_migrations.js` (`cd backend && npm run build`).
  - Run migrations via `cd backend && npm run db:migrate`.

---

## 2. Multi-Organization (Multi-Tenant) Architecture
- **Hierarchy:** `Super Admin` → `Organization (company_profiles)` → `Client Admin` → `Manager` → `Employee / Staff`
- **Tenancy Enforcement:**
  - `backend/src/utils/tenancy.ts`: `resolveCompanyId(user, requestedCompanyId?)`, `assertOrgOwnership()`, `nextOrgDocumentNumber()`.
  - Non-Superadmin users always have `company_id` derived from their authenticated JWT (`req.user.company_id`); never trust client-supplied `company_id`.
- **Login Flows:**
  - Main login (`/`): Super Admin + general staff + **Organisation Login (Employees & Staff)** prompt.
  - Organization login (`/login/:orgSlug`): Loads branding from `GET /api/v1/auth/organization/:slug`, blocks Super Admin, validates `status === 'active'` and employee `company_id`.
  - Social Login (`google`, `facebook`, `linkedin`): Per-organization OAuth 2.0 + PKCE (`backend/src/services/socialAuth.service.ts`), configured in **Settings → Social Login**.

---

## 3. Core Business Rules & Non-Negotiable Constraints
1. **One Stock Mechanism:** Append-only `stock_ledger` table + `StockService.post()` (`backend/src/services/stock.service.ts`). Never `UPDATE`/`DELETE` ledger rows; negative stock is prevented in-transaction via `SELECT ... FOR UPDATE` (returns HTTP `409 Conflict`).
2. **Quotation → Planning → Project Workspace:**
   - Planning validation: `Tasks ≤ Discipline ≤ Slabs`, approval gate (quotation approved + planning approved).
   - Project Workspace tabs: **Project Overview** (vendor-side costing, P&L, payments out), **Project Payment Terms** (slabs, multi-customer agreements, catch-up, extra payments), **Demand & Customer Invoicing** (site survey → demand → preview → PDF → receipt allocation).
3. **Parties & Access:**
   - Unified `parties` + `party_tags` (`191_parties_master.sql`) alongside legacy `customers` / `vendors`.
   - `designations` + `employee_module_assignments` (`190_designations_and_module_assignments.sql`) + `AccessControlService`.
   - `delivery_challans` + `e_invoice_logs` (`192_dc_inventory_and_einvoice_scaffold.sql`).

---

## 4. Key Files Reference
- **Docs & Audit:** `docs/MASTER_AUDIT.md`, `AGENTS.md`
- **Backend Core:** `backend/src/app.ts`, `backend/src/utils/tenancy.ts`, `backend/src/services/auth.service.ts`, `backend/src/services/socialAuth.service.ts`, `backend/src/services/stock.service.ts`, `backend/src/services/accessControl.service.ts`
- **Frontend Core:** `frontend/src/App.tsx`, `frontend/src/context/AuthContext.tsx`, `frontend/src/components/layout/Sidebar.tsx`, `frontend/src/pages/Login.tsx`, `frontend/src/pages/Organizations.tsx`, `frontend/src/pages/Settings.tsx`, `frontend/src/pages/ProjectForm.tsx`
- **Build & Verify Commands:**
  - Backend: `cd backend && npm run build && npm run db:migrate`
  - Frontend: `cd frontend && npm run build`

