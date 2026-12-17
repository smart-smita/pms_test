# PMS ERP — Master Codebase Audit & Implementation Plan (`Phase 0`)

Generated: 2026-12-16

---

## 1. Schema & Migrations Audit
- **Latest Migration:** `database/migrations/188_company_profiles_org_branding.sql` (188 SQL migrations total).
- **Organization Core:**
  - `company_profiles` (`profile_id`, `company_name`, `short_name`, `org_code`, `org_slug`, `category_id`, `tagline`, `login_bg_url`, `primary_color`, `secondary_color`, `login_message`, `enabled_modules`, `timezone`, `currency`, `status`, `is_default`).
  - `organization_categories` (`id`, `category_name`, `category_code`, `status`).
  - `social_login_settings` (`company_id`, `provider`, `is_enabled`, `is_supported`, `client_id`, `client_secret`, `redirect_uri`).
- **Business Tables with `company_id`:** `employees`, `customers`, `vendors` (where migrated), `projects`, `quotations`, `invoices`, `materials` (where migrated), `stores` (where migrated).
- **Gaps:**
  - Not all legacy master/transactional tables enforce `NOT NULL` + FK + org-scoped `UNIQUE(company_id, code)` constraints uniformly.
  - `parties` unified master (single table with capability tags `customer`, `vendor`, `contractor`, `builder`, `supplier`) does not yet exist; `customers` and `vendors` are separate tables.
  - `designations` module-assignment mapping and `delivery_challans` (DC inventory) / `e_invoices` tables are not yet unified.

---

## 2. Backend Audit (`backend/src/routes/`)
- **47 Route Modules:** `attendance`, `auth`, `cashControl`, `companyProfile`, `config`, `customer`, `customerPortal`, `dashboard`, `demand`, `disciplineItemTemplate`, `document`, `employee`, `equipment`, `hr`, `invoice`, `invoiceTemplate`, `labour`, `labourDisciplineTemplate`, `labourPayment`, `labourWorkLog`, `master`, `material`, `notification`, `payment`, `paymentTerm`, `planning`, `procurement`, `project`, `projectFirst`, `quotation`, `quotationFormatTemplate`, `quotationTemplate`, `receiptAllocation`, `receiptTemplate`, `report`, `rolePermission`, `setting`, `siteSurvey`, `siteSurveyTemplate`, `task`, `terminology`, `termsTemplate`, `timesheet`, `vendor`, `wbs`, `wbsTemplate`.
- **Tenancy Enforcement:**
  - `auth.service.ts` & `auth.controller.ts`: Enforces `company_id` in JWT, blocks Super Admin on `/login/:orgSlug`, enforces `company_id` on social login.
  - `customer.controller.ts` & `customer.repository.ts`: Derives `company_id` from `req.user` on `create` and `getAll`.
  - `planning.controller.ts` & `planning.repository.ts`: Filters `getAll` by `company_id`.
  - `project.controller.ts`: Supports `company_id` from `req.user` (non-Superadmin) or body (Superadmin).
  - **Gap:** Need a centralized repository-level tenancy guard/helper across all 47 modules (including `getById`, `update`, `delete`, exports, and reports) to guarantee zero IDOR.

---

## 3. Frontend Audit (`frontend/src/`)
- **Login & Auth:** `Login.tsx` supports `/` (main login + Organisation Login link) and `/login/:orgSlug` (organization-branded login + scoped social login).
- **Sidebar & Guards:** `Sidebar.tsx` groups `Clients & Partners` (`Customers`, `Vendors`, `Suppliers`), `Project Workspace`, `Planning`, `Procurement & Stock`, `Master`, `HR Management`, `Reports`, `Settings`, `Organizations`.
- **Superadmin:** `Organizations.tsx` has KPI cards, status toggle, and copyable `/login/:orgSlug` links; `ProjectForm.tsx` has Organization selector for Superadmin.

---

## 4. Existing Features to Preserve (Regression List)
- Organization login (`/login/:orgSlug`) & social login (`google`, `facebook`, `linkedin`).
- Quotation → Planning validation (`Tasks ≤ Discipline ≤ Slabs`, approval gate).
- `StockService.post()` append-only `stock_ledger` with `SELECT ... FOR UPDATE` negative-stock protection.
- Project Workspace 3-tab structure (Overview / Payment Terms / Demand & Invoicing), multi-customer slabs, extra quotations, catch-up invoices, site survey mapping, PDF generation, and receipt allocation.

---

## 5. Reports Inventory
Existing report pages in `frontend/src/pages/`:
1. `ProjectProfitLossReport.tsx` → **Keep** (Profit & Loss)
2. `ProjectWorkReport.tsx` → **Keep** (Project Work Summary)
3. `PlannedVsActualReport.tsx` → **Keep / Align** (Planning Cost)
4. `EquipmentUtilizationReport.tsx` → **Keep / Align** (Equipment Assignment & Receipt)
5. `InvoiceAgingReport.tsx` & `CollectionsVsSpendingReport.tsx` → **Merge** into **Invoicing and Balancing**
6. `Reports.tsx` & `ReportsHub.tsx` → **Align** to the 8-report catalogue (add **Employee Attendance**, **DC Inventory**, **HR and Accounting**).

---

## 6. Gap Matrix & Ordered Implementation Plan

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | Full codebase audit (`docs/MASTER_AUDIT.md`) | **Done** |
| **Phase 1** | Tenancy foundation (`company_id` everywhere, org-scoped uniques, numbering series, IDOR tests) | Pending |
| **Phase 2** | Access model (designations, module assignments, Superadmin/Client Admin boundaries) | Pending |
| **Phase 3** | Unified `parties` master + org-scoped masters | Pending |
| **Phase 4** | Quotation → Planning `company_id` & module parity | Partial (list isolated) |
| **Phase 5** | Project Workspace (multi-customer, catch-up, extra payment, receipts) | Existing (verify org scope) |
| **Phase 6** | Procurement, `stock_ledger`, Equipment & DC Inventory | Partial (`stock_ledger` done) |
| **Phase 7** | 8-Report Catalogue cleanup & exports | Pending |
| **Phase 8** | Country-wise E-invoicing adapter layer | Pending |
| **Phase 9** | Notifications (in-app, org SMTP, voice TTS) | Pending |
| **Phase 10** | Platform + 3-Organization idempotent seeds | Partial (`reset_and_seed_3orgs.ts` done) |
| **Phase 11** | Hardening, indexes, accessibility, regression suite | Pending |

