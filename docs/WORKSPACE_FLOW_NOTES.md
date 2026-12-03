# Project Workspace Flow — Audit & Gap Report

## 1. What Exists & Is Reused
- **Frontend Workspace Shell**: `ProjectWorkspace.tsx`, `WorkspaceHeader.tsx`, `WorkspaceTabs.tsx`, `ProjectListTab.tsx`, `ManageWorkTab.tsx`, `TaskManagementTab.tsx`, `SiteSurveyTab.tsx`, `TimesheetTab.tsx`, `InvoicesTab.tsx`, `CustomerAllotmentTab.tsx`, `DisciplineDemands.tsx`, `Receipts.tsx`.
- **Quotation & Planning Slabs**: `quotations`, `quotation_disciplines`, `payment_slabs` (already has `quotation_id`, `project_id`, `customer_id`, `project_customer_id`, `allocation_id`, `percentage`, `fixed_amount`, `calculated_amount`, `paid_amount`, `is_invoiced`, `status`), `PaymentTermService.validateAndCalculateSlabs` (<=100% / =100%), `PlanningRepository`.
- **Demands, Surveys, Invoices, Receipts**: `discipline_demands`, `DemandService` (`createSurveyCompletionDemand`, `approveDemand`, `generateInvoiceForDemand`), `site_surveys` + `site_survey_templates` (migration 149), `invoices` (with `slab_id`, `quotation_id`, `template_id`, `template_snapshot`), `receipt_allocations` + `ReceiptAllocationService`.

## 2. Gaps Addressed in This Redesign
1. **Tab Navigation & Deep-Linking**: Reorganize `WorkspaceTabs.tsx` and `ProjectWorkspace.tsx` to expose **Overview**, **1. Project-wise Quotations**, **2. Payment Terms (Milestones / Slabs)**, and **3. Demand & Customer Invoicing** alongside existing execution tabs, supporting `?tab=` deep-links and strict project isolation.
2. **Cumulative Completion Billing Engine**: Add backend `WorkspaceBillingService` computing `reported_%` (cost-weighted task progress) vs `certified_%` (verified site survey %), cumulative slab thresholds (`30/20/20/20/10` -> `30/50/70/90/100`), single-customer and multi-customer (`slab % * customer_agreed_amount`) calculations, `SELECT ... FOR UPDATE` + idempotency checks, and one-click `generate-eligible` / `from-slab`.
3. **Extra Quotations & Extra Invoices**: Add `is_extra`, `parent_quotation_id`, `extra_reason` on `quotations` and `invoices`, with `POST /quotations/:id/extra` and `POST /invoices/extra` so variation work bills independently without altering original completion %.
4. **Template Selection & Reversal**: Allow selecting `invoice_template_id` and `survey_template_id` when creating an invoice from a demand, and return the slab to `ready_to_bill` / `pending` with an audit event on invoice/demand cancellation.

