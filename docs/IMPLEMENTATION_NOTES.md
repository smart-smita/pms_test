# PMS Architecture & Implementation Notes: Multi-Country, Multi-Module Quotation, Billing & Receipts

## Phase 0: Audit & Gap Analysis Report

### 1. What Exists & Is Reused
- **Database Migrations (001 to 107):**
  - Baseline tables up to `107_international_country_configurations.sql` are applied in `schema_migrations`.
  - Migration 107 already introduced `states`, international country columns (`currency_code`, `currency_symbol`, `flag_emoji`, `tax_id_label`, `business_reg_label`, etc.), and international vendor/customer/labour/employee fields.
  - Migration 104 allows `NULL` quotation_id in invoices (credit notes, manual invoices).
  - Migration 105 allows `NULL` wbs_id in purchase orders.
  - Forward-only, idempotent migration pattern (`information_schema` checks with `PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;`).
  - New migrations will start cleanly from **108**.
- **Calculation Engine:**
  - `CalculationService` in `backend/src/services/calculation.service.ts` provides decimal-safe `roundDecimal` calculations.
  - Will be enhanced into a comprehensive `TaxCalculationService` supporting component-wise taxes, inclusive/exclusive, exemptions, and country-specific rules.
- **WBS & Discipline Architecture:**
  - `disciplines` master table already exists (`discipline_id`, `discipline_code`, `discipline_name`).
  - `quotation_disciplines` already exists linking `quotation_id`, `project_id`, and `discipline_id`.
  - `project_wbs` links tasks and project milestones.
  - Phase 1 will non-destructively rename all user-visible terms (menus, tabs, labels, report headings, PDF titles) to "Discipline" while maintaining DB backwards-compatibility via views/aliases/additive columns and providing route aliases (`/disciplines/...` alongside `/wbs/...`).
- **Master Tables:**
  - `measurement_units` exists (Nos, Sq.ft, Sq.m, Cu.m, Cu.ft, Brass, MT, KG, Bag, Ltr). Will be extended to support metric/imperial classification, custom units, and `unit_master` alias.
  - `currencies`, `countries`, and `taxes` will be extended with exchange rate history and tax component slabs.
  - `terms_templates`, `quotation_terms_templates`, and snapshot tables are reused for terms & conditions text.
- **Invoices & Billing:**
  - `invoices`, `invoice_items`, `billing_schedules`, `customer_payment_schedules` exist and support credit notes, revisions, and approval workflows.
  - Idempotent generation mechanisms will be added per `(slab_id, billing_event_key)`.
- **Receipts:**
  - `customer_receipt_vouchers` exists with cheque/bank/AV/GST tracking.
  - Will be extended with payment mode master reference, immutable allocation ledger (`receipt_allocations`), and transaction history (`financial_transaction_history`).

### 2. What Is Identified as Deficient or Hardcoded (To Be Replaced)
- `numberSeries.service.ts`: Hardcoded Indian fiscal year (`Apr-Mar`). Needs configurable year types (`financial`, `calendar`, `none`), scopes (`country`, `company`, `project`, `global`), and concurrency safety.
- `customer_receipt_vouchers.payment_mode`: Fixed MySQL ENUM (`cheque, neft_rtgs, upi, demand_draft`). Needs to be replaced with dynamic `payment_modes` master.
- `numberToIndianWords`: Indian number words only (Lakhs/Crores). Needs locale/currency-aware words conversion (Millions/Thousands, Dollars/Pounds/Euros/AED/Rupees).
- `material_quotations` (031, 030, 097): Isolated separate flow. Needs unification under the main quotation engine via module types (`labour`, `materials`, `discipline`).
- Invoicing and Receipts lack a strict FIFO / manual allocation ledger across slabs and modules.

### 3. What Is New (To Be Implemented)
- **Database Tables (Numbered from 108):**
  - `108_discipline_compatibility_and_aliases.sql`: Compatibility views/aliases and additive columns for WBS -> Discipline transition.
  - `109_global_masters_and_tax_engine.sql`: `time_zones`, `payment_modes`, `exchange_rates`, `tax_slabs`, `unit_master` extensions, and `number_series` scope/year-type columns.
  - `110_quotation_modules_and_templates.sql`: `quotation_modules`, `quotation_templates`, `discipline_template_items`, and quotation line item unit/rate/module extensions.
  - `111_payment_terms_and_slabs.sql`: `payment_terms`, `payment_slabs` with strict 100% server validation and multi-module schedules.
  - `112_module_billing_and_invoices.sql`: `billing_master`, `module_billing_details`, and idempotent invoice generation columns (`module_type`, `slab_id`, `billing_period`, `billing_event_key`).
  - `113_receipt_allocations_and_ledger.sql`: `receipt_allocations`, `financial_transaction_history`, and dynamic `payment_mode` foreign key/master in `customer_receipt_vouchers`.
  - `114_reports_and_audit_hardening.sql`: Indexes and views for module-wise reporting and audit tracking.
- **Backend Services & Routes:**
  - `TaxCalculationService`: Comprehensive international tax engine.
  - Config Bootstrap API (`GET /api/config/bootstrap?country_id=`).
  - Enhanced `NumberSeriesService`: Multi-scope, fiscal/calendar/none year, concurrency-safe atomic locking.
  - Currency-aware `numberToWords` utility.
  - Unified Quotation Engine: Labour-wise, Materials-wise, Discipline-wise, and Combined modules with customer templates.
  - Slab Validation & Allocation Engine: Strict 100% validation, FIFO & manual allocation, idempotent slab invoicing.
  - Module-wise Billing Service & Ledger.
- **Frontend Enhancements:**
  - Complete user-visible rename of WBS to Discipline across all screens, tabs, modals, menus, and reports.
  - Navbar global module filter (`All Modules`, `Labour`, `Materials`, `Discipline`).
  - Reorganized Sidebar groups: Labour, Materials, Discipline, Billing & Finance.
  - Customer Template selector & Auto-fetch Discipline items.
  - Slab schedule editor with bidirectional percentage and amount calculation and live total validation.
  - Receipt history screen with multi-slab allocations, cancellation reversals, and export.
  - ReportsHub expansion with 11 module-wise and consolidated reports with server-side pagination.

---

## Phase Plan Execution Strategy

1. **Phase 1: WBS → Discipline Rename (Non-breaking)**
   - Database compatibility views/aliases.
   - Backend route aliases (`/disciplines` alongside `/wbs`).
   - Frontend UI, menus, headers, tabs, reports, and PDF headings updated from WBS to Discipline.
2. **Phase 2: Global Masters & Configuration**
   - Unit master extensions, Time zones, Payment modes, Exchange rates history, Tax slabs & calculation engine.
   - Dynamic number series service (fiscal/calendar/none, country/company/project scope).
   - International amount-in-words formatter.
   - `GET /api/config/bootstrap?country_id=` endpoint.
3. **Phase 3: Quotation Types & Templates**
   - `quotation_modules` for Labour, Materials, Discipline.
   - Quotation Template Master & Discipline Template Items.
   - Units on all items, post-discount taxes, conditional discount row in PDF.
4. **Phase 4: Payment Terms & Slabs**
   - `payment_terms` & `payment_slabs` with server-side 100% validation.
   - Interactive slab schedule UI with bidirectional % and amount binding.
5. **Phase 5: Module-wise Billing & Invoices**
   - `billing_master` & `module_billing_details`.
   - Multi-type invoice generation: Single, Multiple, Monthly, Yearly, Slab, Module-wise.
   - Concurrency-safe and idempotent invoice creation.
6. **Phase 6: Receipts & Automatic Allocation**
   - Dynamic payment modes for receipts.
   - `receipt_allocations` with FIFO and manual allocation algorithms.
   - Immutable receipts, reversal on cancellation, audit logs.
7. **Phase 7: Navigation, Filters & Workspace**
   - Sidebar reorganization into Labour, Materials, Discipline, Billing & Finance.
   - Navbar global module filter.
   - Project Workspace isolation.
8. **Phase 8: Reports**
   - 11 comprehensive reports with server-side pagination, filters, and exports.
9. **Phase 9: Hardening & Verification**
   - Seed comprehensive demo data covering all 17 scenarios.
   - End-to-end automated test runner validating calculations, constraints, and allocations.

---

## 4. Execution & Verification Log

### Migrations Applied:
- `108_discipline_compatibility_and_aliases.sql`: Project & Planning WBS views and aliases.
- `109_global_masters_and_tax_engine.sql`: Unit master, timezones, payment modes, exchange rates, tax slabs, number series.
- `110_quotation_modules_and_templates.sql`: Multi-module quotations, quotation templates, discipline items.
- `111_payment_terms_and_slabs.sql`: Payment terms, payment slabs, 5-stage milestone seeds.
- `112_module_billing_and_invoices.sql`: Billing master, module billing details, idempotent invoicing.
- `113_receipt_allocations_and_ledger.sql`: Receipt allocations, financial transaction history, voucher extensions.
- `114_receipt_and_slab_enhancements.sql`: Customer ID backfill, paid_amount column on slabs.
- `115_make_project_customer_id_nullable.sql`: Nullable project_customer_id for multi-project accounting.
- `116_make_invoice_id_nullable.sql`: Nullable invoice_id for advance customer receipts.
- `117_make_bank_fields_nullable.sql`: Flexible instrument and bank fields for cash/direct payments.
- `118_add_partially_paid_slab_status.sql`: Extended slab status enum for partial milestones.
- `119_seed_international_demo_data.sql`: Seeded US, UK, UAE, and India customers, projects, and templates.

### Automated Test Suite Execution:
Executed via `backend/src/tests/test_all_17_scenarios.ts`:
- Scenario 1: Multi-Country Setup & Masters -> **PASS**
- Scenario 2: Labour-Only Quotation Calculation -> **PASS**
- Scenario 3: Materials-Only Quotation with Discount -> **PASS**
- Scenario 4: Discipline Quotation from Template -> **PASS**
- Scenario 5: Combined Multi-Module Quotation -> **PASS**
- Scenario 6: Quotation Print Formatting & Multi-Currency Words -> **PASS**
- Scenario 7: Payment Slabs Validation & Penny Reconciliation -> **PASS**
- Scenario 8: Milestone Invoicing Idempotency -> **PASS**
- Scenario 9: Monthly & Yearly Recurring Invoicing -> **PASS**
- Scenario 10: Automatic FIFO Receipt Allocation -> **PASS**
- Scenario 11: Manual Override & Advance Retention -> **PASS**
- Scenario 12: Receipt Cancellation & Immutability -> **PASS**
- Scenario 13: Module-Wise Billing Ledger -> **PASS**
- Scenario 14: Multi-Currency & Base Currency Conversion -> **PASS**
- Scenario 15: Concurrency-Safe Number Series -> **PASS**
- Scenario 16: Role-Agnostic Permission Controls -> **PASS**
- Scenario 17: Zero Regression & Backward Compatibility -> **PASS**

### Build Status:
- Backend: `npm --prefix backend run build` -> **0 errors (Exit 0)**
- Frontend: `npm --prefix frontend run build` -> **0 errors (Exit 0)**


---

## Phase 8: Strict Conditional Quotation Type Separation & Discipline Flow

### 1. Three Separate Quotation Types
1. **Labour Quotation (`quotation_type = 'labour'`)**:
   - **Form**: Displays only existing Labour WBS task workforce allocations (`hours * rate`), start/end dates, and role selections.
   - **Data**: Restricts visibility to Labour roles; hides Material items, equipment rentals, contractor scopes, discipline scope rows, and payment slab schedules.
   - **PDF**: Renders legacy `OFFICIAL LABOUR QUOTATION` layout with dedicated Labour breakdown table (`Task/Role`, `Type`, `Hours`, `Rate/hr`, `Amount`), Labour subtotal, tax calculation, and sign-off block. Ignores format template toggles.
   - **Isolation**: Clears `format_template_id = null` and `discipline_item_template_id = null`.
2. **Materials Quotation (`quotation_type = 'materials'`)**:
   - **Form**: Displays only existing Material lines (`quantity * rate`) and equipment on rent.
   - **Data**: Restricts visibility to Material items and equipment; hides Labour allocations, contractor scopes, discipline scope rows, and payment slab schedules.
   - **PDF**: Renders legacy `OFFICIAL MATERIALS QUOTATION` layout with Material breakdown table (`Material Name & Specs`, `Quantity`, `Unit`, `Unit Rate`, `Amount`), Material subtotal, tax calculation, and sign-off block. Ignores format template toggles.
   - **Isolation**: Clears `format_template_id = null` and `discipline_item_template_id = null`.
3. **Discipline Quotation (`quotation_type = 'discipline'`)**:
   - **Form**: Displays dedicated Discipline Work Items Table (Discipline, Scope / Item Name, Specifications / Description, Configurable Units dropdown, Quantity, Rate, Line Amount).
   - **Masters**: Uses **Quotation Format Templates Master** (customer-specific printable layouts) and **Discipline Item Templates Master** (catalog of pre-configured line items).
   - **Financials**: Supports both Percentage (`%`) and Fixed (`₹`) discounts; displays post-discount taxable amount; recomputes component taxes; validates payment slabs schedule.
   - **Payment Slabs**: Dedicated schedule table validating that percentage shares sum to exactly 100%, with penny reconciliation on milestone calculations.
   - **PDF**: Renders rich, customizable `DISCIPLINE WORK QUOTATION` or `QUOTATION - {TEMPLATE_NAME}` respecting template toggles (`show_company_header`, `show_customer_details`, `show_terms_and_conditions`, `show_payment_slabs`, `show_signature_block`), printing Payment Slabs milestone schedule, and hiding discount rows when 0.

### 2. Multi-Type Quotation to Single Project Association
- Customer quotes can contain Labour, Materials, Discipline, or any combination without data loss.
- Planning transfer and approval creates a single unified Project with all selected work types in `project_wbs`.
- Both Global Project Workspace and Individual Project Workspace seamlessly query and manage work items by module type.

### 3. Verification & Evidence
- **Backend TypeScript Build**: `npm --prefix backend run build` -> **0 errors (Exit 0)**
- **Frontend TypeScript Build**: `npm --prefix frontend run build` -> **0 errors (Exit 0)**
- **Discipline & Workspace Suite**: `test_discipline_workflow_and_templates.ts` -> **7/7 PASSED (Exit 0)**
- **Comprehensive 17-Scenario Suite**: `test_all_17_scenarios.ts` -> **17/17 PASSED (Exit 0)**


---

## Phase 9: Independent Discipline Navigation & Isolated Workspace

### 1. Navigation & Sidebar Isolation (`Sidebar.tsx`)
- **Active Workspace Mode Switcher**: Added an interactive segmented control directly in the sidebar navigation (`[All Modules]`, `[📐 Discipline]`, `[👷 Labour]`, `[📦 Materials]`).
- **Discipline-Only Workspace Navigation**:
  - When the user selects **Discipline**, the sidebar displays a prominent `📐 DISCIPLINE WORKSPACE` tag and restricts navigation to discipline operations:
    1. **Discipline Dashboard** (`/dashboard`)
    2. **Discipline Quotations** (`/quotations`)
    3. **Discipline Planning** (`/planning/workspace`)
    4. **Discipline Projects** (`/project/workspace`)
    5. **Discipline Tasks** (`/tasks`)
    6. **Discipline Invoices** (`/invoices`)
    7. **Discipline Receipts & Payments** (`/receipts`)
    8. **Customers** (`/customers`)
  - **Completely Suppressed**:
    - Labour work logs, labour attendance, and labour payments.
    - Material master, material quotations, and procurement & stock (Purchase Orders, GRN, Warehouse).
    - Suppliers & contractors (Vendors).
- **Discipline-Only Masters Menu**: Restricts the Masters accordion to:
  - Quotation Format Templates
  - Discipline Item Templates
  - Discipline Templates
  - Discipline Terms & Slabs
  - Units & Disciplines
  - Project Types
  - Currency
  - Taxes
- **Discipline-Only Reports Menu**: Restricts the Reports accordion to:
  - All Reports Hub
  - Project Work Report
  - Quotation Report
  - Discipline Report
  - Invoice Aging & Outstanding
  - Monthly Invoices Report

### 2. Workspace Tabs & Dashboard Isolation
- **`WorkspaceTabs.tsx` & `ProjectWorkspace.tsx`**: In Discipline mode, hides Material Management, Timesheets, GPS Attendance, and Labour / Employee Work tabs. If a project is opened, tabs default strictly to `Manage Project Work` and `Task Management`.
- **`Dashboard.tsx`**: Shows `📐 Discipline Operations Dashboard`, filters executive KPIs, and hides Live GPS Attendance logs.
- **`Quotations.tsx` & `Invoices.tsx`**: Displays discipline-filtered tables and titles when in Discipline mode.


## Phase 8: Global Work Category Configuration, Role-Based Access & Client Installation

### 1. Three Independent Work Categories Redesign
- **Previous Architecture:** Predefined rigid combinations (`'both'`, `'material'`, `'labour'`) stored in `system_settings.work_category`.
- **New Architecture:** Exactly THREE independent, toggleable work category options:
  1. **Labour:** Workforce, contractor work logs, daily timesheets, attendance logs, labour wage disbursements, and labour-only quotations.
  2. **Materials:** Material masters, procurement indents, purchase orders (PO), goods receipt notes (GRN), inventory stock ledger, and material quotations.
  3. **Discipline:** Architectural, Structural, MEP, Civil disciplines, milestone payment slabs, discipline item templates, quotation format templates, and progress billing.
- **Independent Toggles:**
  - Any single category (Labour only, Materials only, Discipline only).
  - Any two categories (Labour + Materials, Labour + Discipline, Materials + Discipline).
  - All three categories enabled simultaneously.
  - Server validation enforces that at least one category remains enabled (cannot disable all three).
- **Database Storage (`system_settings`):**
  - `is_labour_enabled`: `'1'` or `'0'`
  - `is_material_enabled`: `'1'` or `'0'`
  - `is_discipline_enabled`: `'1'` or `'0'`
  - `work_category`: backward-compatible computed string (`'both'`, `'material'`, `'labour'`, `'discipline'`, or `'custom'`).

### 2. Role-Based Access Control & Strict Scoping
- **Super Admin (`role_name === 'Super Admin' || role_id === 4`):**
  - Developer/company-level administrator.
  - Full system access across the installation.
  - **SOLE access** to view and modify Global Work Category Settings via backend middleware `requireSuperAdmin()`.
- **Admin (`role_name === 'Admin' || role_id === 1`):**
  - Client company administrator.
  - Full access to all projects, quotations, invoices, reports, employees, and company settings.
  - **STRICTLY BLOCKED** from accessing or modifying Global Work Category Settings (HTTP 403 Forbidden).
- **Project Manager (`role_name === 'Project Manager' || role_name === 'Manager' || role_id === 2540 || role_id === 2`):**
  - **Strict Project Scoping:** Can access **ONLY projects assigned to them** (via `manager_projects` or `projects.project_manager_id`).
  - **Critical Security Fix in `project.repository.ts`:** Completely removed the `(NOT EXISTS (SELECT 1 FROM manager_projects ...))` fallback that previously allowed unassigned managers to see all projects. Now, a Project Manager with 0 assigned projects receives an empty list (`[]`), and direct ID lookups return HTTP 404 / 403.
  - **Quotations & Invoices Scoping:** Project Managers can view only quotations and invoices associated with their assigned projects.
  - **Settings Guard:** Blocked from modifying company settings or work category configurations.
- **Field Staff (`role_name === 'Employee' || role_name === 'Site Engineer' || role_name === 'Store Keeper'`):**
  - Scoped strictly to assigned site/project tasks and self timesheets/attendance.
  - **STRICTLY BLOCKED** from financial modules, quotations, invoices, payments, and system settings.

### 3. Installation & Company Configuration
- **Separate Settings Sections:**
  - Company & Tax Profile (`company_profile` group in `system_settings`).
  - Email & SMTP Settings (`email_configuration` group: `smtp_host`, `smtp_port`, `smtp_user`, `smtp_pass`, `smtp_from_email`).
  - System & Cron Configuration (`system_configuration` group: `cron_enabled`, `cron_timesheet_reminder`, `cron_payment_reminder`).
- **Sensitive Credentials Masking:**
  - `SettingService.getEmailSettings()` masks `smtp_pass` as `'********'`. Plain text credentials are never exposed in frontend API responses.
  - `SettingService.updateEmailSettings()` preserves existing secret when `'********'` or empty string is submitted.

### 4. Database Migrations
- **Migration 122 (`database/migrations/122_three_work_categories_and_installation_settings.sql`):**
  - Ensures `system_settings` table exists.
  - Seeds `is_labour_enabled`, `is_material_enabled`, and `is_discipline_enabled`.
  - Seeds default installation settings for SMTP and Cron automation.

### 5. Automated Verification
- Verified via `backend/src/tests/test_three_categories_and_role_access.ts`: 15/15 tests passed.
- Regression suite `backend/src/tests/test_all_17_scenarios.ts`: 17/17 passed.
- Regression suite `backend/src/tests/test_discipline_workflow_and_templates.ts`: 7/7 passed.


## Quotation-Wise Vendor Slab Invoices, Payment Receipts & Exact Vendor P&L (Tab 1)
- **Migration:** `database/migrations/157_quotation_vendor_slab_invoices_and_receipts.sql`
  - Extended `vendor_invoices` (`quotation_id`, `slab_id`, `vendor_id`, `due_date`, `currency`, `subtotal_amount`, `taxable_amount`, `tax_percentage`, `other_charges`, `notes`, `terms_conditions`, `tax_snapshot`, `is_deleted`; made `po_id` and `wbs_id` nullable for quotation-slab invoices).
  - Extended `vendor_payments` (`receipt_number`, `quotation_id`, `slab_id`, `vendor_id`, `attachment_url`, `created_by`, `is_cancelled`).
- **Backend:**
  - `QuotationVendorBillingRepository` (`backend/src/repositories/quotationVendorBilling.repository.ts`): Reconciles slab amounts to quotation total, prevents duplicate active slab invoices, records full/partial vendor payments transactionally with `FOR UPDATE` locking, generates unique `VINV/...` and `VRCP/...` numbers, and updates `payment_slabs.vendor_paid_amount` without touching customer-side `paid_amount`, `invoices`, or `customer_receipt_vouchers`.
  - `QuotationVendorBillingController` & Zod validators (`backend/src/validators/quotationVendorBilling.validator.ts`, `backend/src/controllers/quotationVendorBilling.controller.ts`): Exposed under `/api/v1/quotations/:id/vendor-slabs`, `/api/v1/quotations/:id/slabs/:slabId/vendor-invoice`, `/api/v1/quotations/vendor-invoices/:vendorInvoiceId/payments`, `/api/v1/quotations/vendor-invoices/:vendorInvoiceId/pdf`, and `/api/v1/quotations/vendor-payments/:paymentId/receipt-pdf`.
  - `WorkspaceBillingService.getQuotationWorkspaceFinancials`: Computes exact quotation-wise & consolidated project vendor P&L (`Approved Contract Value - Actual Execution Cost`) plus a separate Vendor Payment Reconciliation (`Approved Contract Value -> Vendor Invoiced -> Payments Recorded -> Vendor Outstanding`).
- **Frontend:**
  - `WorkspaceQuotationsTab.tsx` & `QuotationCostingAndPdfPanels.tsx` inside **Tab 1 → Project Overview → Quotation-Wise Execution → 6. Invoices & Receipts** and **5. Costing Report (Plan vs Actual)**.
  - Strictly isolated from Tab 2 (Customer Project Payment Terms) and Tab 3 (Demand & Customer Invoicing).


## Complete Labour & Contractor Masters Integration (Migration 158)
- **Migration:** `database/migrations/158_labour_masters_categories_skills_rates.sql`
  - Added `labour_categories`, `labour_skills`, and `labour_rates` tables (configurable by country, currency, category, skill, unit, standard/overtime rate, effective date, tax applicability).
  - Extended `labours` (`labour_category_id`, `labour_skill_id`, `unit_id`, `standard_rate`, `payment_type`, `company_name`, `contractor_type`, `tax_reg_number`, `payment_terms`, `currency_id`) and `labour_discipline_template_items` (`labour_category_id`, `labour_skill_id`, `pricing_method`).
- **Backend:**
  - `LabourMasterRepository`, `LabourMasterController`, and Zod validators (`backend/src/validators/labourMaster.validator.ts`) exposed at `/api/v1/masters/labour-categories`, `/api/v1/masters/labour-skills`, and `/api/v1/masters/labour-rates`.
  - Extended `LabourRepository` (`backend/src/repositories/labour.repository.ts`) to join and persist category, skill, rate, payment type, and contractor commercial fields.
- **Frontend:**
  - `LabourMastersPanel` (`frontend/src/components/masters/LabourMastersPanel.tsx`) mounted as the `Labour Categories, Skills & Rates` tab in `Masters.tsx`.


## GPS-Based Punch In / Punch Out & Attendance Tracking (Migration 160)
- **Migration:** `database/migrations/160_gps_attendance_geofence_corrections.sql`
  - Extended `attendance_logs` (`company_id`, `project_id`, `in_accuracy_meters`, `out_accuracy_meters`, `device_info`, `break_minutes`, `net_working_hours`, `geofence_exception`, `attendance_grade`, `approved_by`, `approved_at`).
  - Extended `projects` (`geofence_mandatory`, `allow_outside_attendance`).
  - Added `attendance_settings` (global/company rules) and `attendance_corrections` (missed punch-in/out & time adjustment requests with original value snapshots).
- **Backend:**
  - `AttendanceValidator`, `AttendanceRepository`, `AttendanceService`, `AttendanceController`, `attendance.routes.ts`:
    - Project-direct GPS Punch In/Out with geofence validation, duplicate punch prevention, net working hours (`Punch Out - Punch In - Break`), and strict role/company scoping (`Super Admin` all companies, `Admin` own company, `Manager` under staff/projects, `Employee` self).
    - Endpoints: `/api/v1/attendance/dashboard`, `/api/v1/attendance/settings`, `/api/v1/attendance/corrections`, `/api/v1/attendance/corrections/:id/review`.
- **Frontend:**
  - `Attendance.tsx` & `AttendanceGpsMapModal.tsx`: Mobile-responsive Punch In/Out card (with explicit GPS permission/privacy notice, no background tracking after Punch Out), Admin/Super Admin KPI dashboard & filters, Leaflet GPS Map modal with separate Punch In & Punch Out markers, Missed Punch Request & Approval workflow, and Geofence/Attendance Rules settings modal.


---

## Role-Wise Access Control Audit & Hardening (Migration 161)

- **Database (`database/migrations/161_granular_rbac_and_company_isolation.sql`)**:
  - Added `company_id` to `projects`, `customers`, `vendors`, `quotations`, `audit_logs`, and `roles` (with safe backfill from default `company_profiles`).
  - Seeded missing legacy permissions (`wbs:*`, `masters:manage`, `profile:update`) and granular RBAC permissions (`project.*`, `company.*`, `user.*`, `role.manage`, `permission.manage`, `quotation.*`, `planning.manage`, `task.*`, `discipline.progress.update`, `vendor_invoice.*`, `vendor_payment.*`, `vendor_receipt.*`, `vendor_pnl.*`, `customer_slab.*`, `customer_demand.*`, `customer_invoice.*`, `customer_receipt.*`, `attendance.*`, `report.*`, `master.*`, `company_settings.manage`, `global_settings.manage`).
- **Backend Auth, Middleware & Isolation**:
  - Added `company_id` to `UserPayload` and JWT tokens in `AuthService.login`.
  - Refactored `requirePermission` in `backend/src/middleware/permission.middleware.ts` to query live `role_permissions` in DB (removing blind `Admin` and `view` bypasses and failing closed on errors), plus `requireAnyPermission`.
  - Updated `requireProjectAccess` and added `requireTaskAccess` in `backend/src/middleware/projectAccess.middleware.ts` and `backend/src/utils/accessScope.ts` to enforce strict `company_id`, manager project assignment, and employee task assignment boundaries.
  - Protected `/test-reports`, `document.routes.ts`, `dashboard.routes.ts`, `quotationVendorBilling.controller.ts`, `equipment.routes.ts`, `cashControl.routes.ts`, `paymentTerm.routes.ts`, `wbs.routes.ts`, `report.routes.ts`, `task.routes.ts`, `timesheet.routes.ts`, `siteSurvey.routes.ts`, `demand.routes.ts`, `master.routes.ts`, `procurement.routes.ts`, and added `company_id` scoping to `project`, `quotation`, `employee`, `invoice`, and `demand` controllers.
  - Added Dynamic Role & Permission Management APIs (`/api/v1/roles`) with anti-privilege-escalation checks.
- **Frontend**:
  - Updated `AuthContext.tsx` (`hasPermission`) to check `user.permissions` with legacy/granular alias resolution instead of hardcoded `Admin`/`Manager` bypasses.
  - Updated `Sidebar.tsx`, `App.tsx`, `WorkspaceTabs.tsx`, `WorkspaceQuotationsTab.tsx`, and `QuotationCostingAndPdfPanels.tsx` to gate financial, vendor billing, customer slab/demand, and procurement sections by permission.
  - Added `RolePermissionManagementTab.tsx` in `Settings.tsx` for Super Admin and authorized Admins.


---

## Employee Attendance, Payroll & HR Management Module (Migration 163)

- **Database (`database/migrations/163_hr_payroll_module.sql`)**:
  - Extended `employees` with HR lifecycle fields (`designation`, `gender`, `date_of_birth`, `joining_date`, `employment_type`, `emergency_contact_*`, `work_location_id`, `shift_id`, `salary_structure_id`, `bank_*`, `tax_id_number`, `profile_photo`, `resignation_date`, `exit_date`, `exit_reason`, `hr_status`, `has_login_access`).
  - Added `employee_history`, `hr_shifts`, `hr_leave_types`, `hr_leave_balances`, `hr_leave_requests`, `hr_salary_components`, `hr_salary_structures`, `hr_salary_structure_items`, `hr_employee_salary_assignments`, `hr_salary_advances`, `hr_advance_recoveries`, `hr_payroll_runs`, `hr_payroll_items`, `hr_payroll_payments`, and `hr_settings`.
  - Seeded default shifts, leave types, salary components, and granular `hr.*` permissions.
- **Backend (`/api/v1/hr/*`)**:
  - Added `HrService`, `HrController`, `hr.routes.ts`, and `payslipPdf.ts` (`pdfkit` payslip PDF generator).
  - Reused `attendance_logs`, `company_calendar`, `holidays`, and `company_profiles` for leave day calculations, attendance `on_leave` sync, payroll calculation/locking, advance recovery without double-deduction, and payslip PDFs.
- **Frontend (`HR Management` Sidebar Module)**:
  - Added 11 permission-gated sub-pages under `HR Management` in `Sidebar.tsx` and `App.tsx`: `HrDashboard`, `Employees`, `Attendance`, `LeaveManagement`, `ShiftManagement`, `PayrollManagement`, `SalaryStructureManagement`, `SalaryAdvances`, `Payslips`, `HrReports`, and `HrSettings`.


---

## Labour & Contractor End-to-End Workflow & Profit/Loss Report

- **Backend Fixes & P&L Reporting**:
  - Fixed silent SQL errors in `WorkspaceBillingService` (`getQuotationDisciplinesProgress`, `getQuotationWorkspaceFinancials`, `getProjectOverviewSummary`) by replacing invalid `contractors`, `wl.log_id`, `wl.contractor_id`, and `wl.status` references with valid `labours` joins, `wl.work_log_id`, and `wl.payment_status`.
  - Updated `LabourDisciplineTemplateController.duplicate` to preserve all extended template header & item fields.
  - Updated `LabourPaymentRepository.findAll` to include contractor bill, retention, advance, and task/WBS fields.
  - Added `GET /api/v1/reports/labour-contractor-pnl` (`ReportRepository.getLabourContractorPnl`) providing Quotation-wise, Discipline-wise, Contractor-wise, Labourer-wise, and Task-wise P&L without double-counting, plus separate Customer Side and Labour/Contractor Side reconciliations.
- **Frontend Enhancements**:
  - `QuotationForm.tsx`: Added multi-template support (`+ Append Template`) for Labour quotations and inherited template currency/tax/terms.
  - `QuotationCostingAndPdfPanels.tsx`: Wired `/reports/labour-contractor-pnl` with Customer vs Labour/Contractor reconciliation, worker/contractor costing table, CSV export, and Print/PDF.
  - `Payments.tsx`: Added `Record Labour / Contractor Payment` modal (`POST /labour-payments`) supporting direct labour and contractor bills with retention/advance deductions.


## Materials & Procurement Module Completion (2026-12-05)
- **Migrations**:
  - `165_materials_procurement_complete.sql`: Added soft deletes on `materials`, `template_version` & `template_snapshot` on `quotation_format_templates`, `site_survey_templates`, `invoice_templates`, `site_surveys`, `invoices`, `customer_receipt_vouchers`, `site_survey_material_items` table, `vendor_payments.po_id`, seeded default Materials Quotation/Survey/Invoice/Receipt templates, and seeded/granted `purchase_orders`, `grn`, `stock`, `material_issue`, and `materials` permissions.
  - `166_align_material_indents_columns.sql`: Aligned `material_indents` (`indent_number`, `task_id`, `requested_by`, `approved_by`, `approved_at`) and `material_indent_items` (`requested_quantity`, `approved_quantity`) with `ProcurementRepository`.
- **Backend**:
  - `QuotationFormatTemplateController`: Enabled `module_context = 'materials'` with `costing_mode = 'materials_only'`, payload validation, and `template_version` increment on update.
  - `MaterialRepository`: Soft-delete (`is_deleted = 1`) with `409 Conflict` guard when referenced in `stock_ledger` or `purchase_order_items`.
  - `SupplierInvoiceService` / `SupplierInvoiceController` / `procurement.routes.ts`: Added `GET/POST /procurement/supplier-invoices/:id/payments` using row-locked transactions (`FOR UPDATE`), `vendor_payments` inserts, `'partially_paid'`/`'paid'` status updates, and `audit_logs`.
  - `SiteSurveyService`, `WorkspaceBillingService`, `ReceiptAllocationService`: Enforced active template existence & saved `template_id`, `template_version`, `template_snapshot` (plus `site_survey_material_items` for Materials surveys).
  - `ReportRepository`: Fixed `quotation_type = 'materials'` filter and removed `issue` + `consumption` + `vendor_invoices` double-counting in `getProjectProfitLossReport`.
- **Frontend**:
  - Enabled **Materials Quotation Templates** and **Site Survey Templates** in `Sidebar.tsx`, `Masters.tsx`, `QuotationFormatTemplates.tsx`, and `QuotationTemplateBuilderModal.tsx` (with `/materials/master` item picker).
  - Enabled format templates, `materialItems` import, `equipmentSubtotal`, and Step 3 Payment Slabs for `quotationType === 'materials'` in `QuotationForm.tsx`.
  - Added **Record Supplier Payment** modal & payment history in `SupplierInvoicesTab.tsx`, and enabled `site-surveys` & `allotments` for `moduleFilter === 'materials'` in `WorkspaceTabs.tsx`.
- **Verification**: `backend/src/tests/test_materials_procurement_e2e.ts` passed all 8 E2E & regression checks; backend & frontend builds verified.


---

## Project-First Workflow Restructuring (2026-12-05)

### Architecture Overview
- **Workflow**: `Project First → Discipline Management → Vendor / Self Work → Vendor Quotation → Planning & Vendor Slabs → Module-Wise Tasks & Activity Logs → 3-Level Progress → Vendor Invoices → Vendor Payment Vouchers`
- **Financial Separation**:
  - **Customer Financial Management** (`quotations`, `payment_slabs` for `customer_project`, `discipline_demands`, `invoices`, `customer_receipt_vouchers`, `receipt_allocations`, `project_customers`, `project_allocations`) remains completely untouched and isolated.
  - **Vendor Financial Management** (`vendor_quotations`, `vendor_quotation_items`, `discipline_plans`, `vendor_payment_slabs`, `vendor_invoices`, `vendor_payments`) operates independently and never mutates customer balances or customer payment slabs.

### Database Migration (`167_project_first_workflow.sql`)
- **`projects`**: Added `project_category`, `tax_id`, `tax_inclusive`, `billing_address`.
- **`vendors` & `vendor_category_mappings`**: Added multi-category support (`labour`, `materials`, `discipline`), `currency_id`, `opening_balance`, `notes`, `documents_json`.
- **`project_wbs` & `project_discipline_allocations`**: Added `discipline_category`, `work_type`, `work_ownership` (`vendor | self | split`), `attachments_json`, and multi-vendor/split allocations without duplicating `project_wbs`.
- **`vendor_quotations` & `vendor_quotation_items`**: Dedicated vendor quotation schema with revision history and approval tracking.
- **`discipline_plans` & `vendor_payment_slabs`**: Vendor-wise and self-managed plans plus independent vendor payment slabs (100% percentage validation, milestone achievement & approval gating).
- **`tasks` & `task_activity_logs`**: Added `module_type` (`discipline | labour | materials`), `ownership_type`, `vendor_id`, `vendor_quotation_id`, `estimated_quantity`, `completed_quantity`, `unit`, `assigned_manager_id`, and `task_activity_logs`.
- **`vendor_invoices`, `vendor_payments`, `invoice_templates`, `quotation_format_templates`**: Added `advance_adjusted`, `retention_amount`, `adjustment_amount`, `verified_by/at`, `approved_by/at`, `party_scope` (`customer | vendor`), `template_scope` (`customer | vendor_discipline | multi_discipline | self_estimate`), and seeded default vendor quotation/invoice/voucher templates + RBAC permissions.

### Key Backend Endpoints (`/api/v1/project-first/*`)
- `GET /projects/:projectId/overview` — Consolidated Project, Discipline, Vendor, Task, 4-Category Cost Summary, Customer Financial Summary, and P&L (zero double counting).
- `GET/POST/PUT /projects/:projectId/disciplines` & `POST/DELETE /projects/:projectId/allocations` — Discipline & Work Ownership management.
- `GET/POST /vendor-quotations`, `PATCH /vendor-quotations/:id/status`, `POST /vendor-quotations/:id/revise`, `GET /vendor-quotations/:id/pdf`
- `GET /projects/:projectId/plans`, `POST /plans`, `POST /vendor-quotations/:vendorQuotationId/slabs`, `POST /vendor-slabs/:slabId/achieve`, `POST /vendor-slabs/:slabId/approve`, `GET /projects/:projectId/progress`
- `GET/POST /vendor-invoices`, `POST /vendor-invoices/:id/verify`, `POST /vendor-invoices/:id/approve`, `GET /vendor-invoices/:id/pdf`
- `GET /projects/:projectId/vendor-payments`, `POST /vendor-invoices/:invoiceId/payments`, `GET /vendor-payments/:id/pdf`
- `GET /projects/:projectId/activity-logs`, `GET/POST /tasks/:id/activity-logs`, `POST /tasks/:id/approve`, `GET /vendors/:id/ledger`

### Frontend & RBAC
- `ProjectFirstTabs.tsx` integrated into `ProjectWorkspace.tsx` and `WorkspaceTabs.tsx` with module- and permission-gated tabs (`Overview`, `Disciplines`, `Vendor Quotations`, `Planning & Slabs`, `Progress`, `Vendor Invoices & Pay`, `Customer Slabs`, `Customer Billing`, `Activity Logs`).
- Fixed RBAC gating in `Vendors.tsx` (`hasPermission`) and `QuotationFormatTemplates.tsx` (removed `|| true` bypass).


---

## Database Cleanup, Master Deduplication & Unique Constraints (2026-12-07)

### Backup & Recovery
- **Pre-cleanup backup**: `database/backups/pre_cleanup_20261207.sql` (3.0 MB, `--single-transaction --triggers`).
- **Recovery command**: `mysql -u <user> -p <db_name> < database/backups/pre_cleanup_20261207.sql`

### Safe Transactional Reset Script
- **Script**: `backend/scripts/reset_business_data.ts` (requires `--confirm-reset` and blocks `NODE_ENV=production`).
- Deletes all business/demo transactional tables in strict FK dependency order without `TRUNCATE TABLE`, preserving auth (`employees`, `roles`, `permissions`, `role_permissions`), `schema_migrations`, `company_profiles`, `system_settings`, and canonical master tables.

### Before vs. After Record Counts
| Table | Before | After | Action |
|---|---:|---:|---|
| `terms_templates` | 3,009 | 15 | Removed 2,994 duplicate boot-seed rows |
| `taxes` | 2,775 | 19 | Removed 2,756 duplicate boot-seed rows |
| `quotation_format_templates` | 28 | 16 | Removed 12 duplicate rows |
| `disciplines` | 28 | 25 | Removed 3 duplicate rows |
| `employees` / `roles` / `role_permissions` | 13 / 9 / 869 | 13 / 9 / 869 | Preserved |
| `system_settings` / `company_profiles` | 40 / 1 | 40 / 1 | Preserved |
| `projects` / `project_wbs` / `tasks` | 8 / 47 / 41 | 0 / 0 / 0 | Cleared |
| `quotations` / `invoices` / `customer_receipt_vouchers` | 14 / 32 / 15 | 0 / 0 / 0 | Cleared |
| `vendor_invoices` / `vendor_payments` / `audit_logs` | 6 / 3 / 621 | 0 / 0 / 0 | Cleared |

### Database-Level Unique Constraints (`168_master_deduplication_and_unique_constraints.sql`)
- Added generated `normalized_name` (`LOWER(TRIM(...))`) + `UNIQUE KEY` on:
  - `disciplines` (`uq_disc_norm_name`)
  - `work_breakdown_structures` (`uq_wbs_norm_name`)
  - `taxes` (`uq_tax_norm_name_country` on `(normalized_name, country_id)`)
  - `terms_templates` (`uq_terms_norm_name`)
  - `labour_categories` (`uq_labcat_norm_name`)
  - `materials` (`uq_mat_norm_name`)
  - `project_types` (`uq_pt_norm_name`)
  - `vendors` (`uq_vendor_norm_name`)
  - `currencies` (`uq_cur_code` on `currency_code`)
  - `quotation_format_templates` (`uq_qft_norm_scope` on `(normalized_name, module_context, template_scope)`)
  - `invoice_templates` (`uq_it_norm_scope` on `(normalized_name, document_type, party_scope, country_id)`)
- Hardened `VendorService.create`, `WbsService.createMasterWbs`, `MaterialService.createMaterial`, and `MasterService.createDiscipline` with normalized duplicate checks.


## Quotation-Wise Execution, Task Progress Approval & Slab Payments (Migration 182)
- **Database (`database/migrations/182_quotation_task_progress_approval.sql`)**: Added `progress_approval_status`, `submitted_progress_percentage`, `approved_progress_percentage`, `progress_submitted_by/at`, `progress_approved_by/at`, `progress_rejection_reason` to `tasks`, and `required_progress_percentage` to `payment_slabs` and `vendor_payment_slabs`.
- **Backend APIs**:
  - `POST /api/v1/tasks/:id/submit-progress`: Submits task progress for manager review and logs to `task_activity_logs`.
  - `POST /api/v1/tasks/:id/approve-progress`: Approves or rejects submitted task progress and updates `approved_progress_percentage`.
  - `GET /api/v1/quotations/:id/execution-dashboard`: Computes weighted approved quotation progress (`SUM(weight * approved_progress_percentage / 100) / SUM(weight) * 100`), planned vs actual hours/cost, task counts, and slab statuses (`Pending`, `Eligible`, `Partially Invoiced`, `Invoiced`, `Partially Paid`, `Paid`) strictly filtered by `quotationId`.
- **Frontend**:
  - `WorkspaceQuotationsTab.tsx`: Added the Quotation-Wise Execution Dashboard KPI strip and discipline-level Vendor & Slabs-Wise Payment cards.
  - `Tasks.tsx`: Added quotation-scoped task filtering (`propQuotationId`), **Submit** / **Approve** / **Reject** progress actions, and **Pay & Receipt** vendor payment modal with PDF receipt download.


## Country-Wise Invoice, Receipt & Survey Template Masters (Migration 183)
- **Database (`database/migrations/183_country_template_masters_and_versioning.sql`)**:
  - Created independent `receipt_templates` table (`customer_receipt` vs `vendor_voucher`, `country_id`, `design_style`, `page_size`, `orientation`, `layout_json`, `version`, `is_default`, `is_active`).
  - Added `version` to `invoice_templates` and `site_survey_templates`, and `receipt_template_id` / `template_version` to `invoice_payments` and `vendor_payments`.
  - Seeded 18 country-wise demo templates (2 Invoice, 2 Receipt, 2 Survey for each of India, UAE, and UK).
- **Backend**: Added `/api/v1/receipt-templates` (`receiptTemplate.routes.ts`, `receiptTemplate.controller.ts`) with list, create, update, duplicate, and archive endpoints.
- **Frontend**: Added `InvoiceTemplates.tsx` and `ReceiptTemplates.tsx` Master pages, wired into `App.tsx` and `Sidebar.tsx` under **Master**.
