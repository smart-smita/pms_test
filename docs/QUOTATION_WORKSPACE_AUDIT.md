# Quotation-Wise Project Workspace — Audit & Dependency Report

## 1. Existing Architecture & Reusable Components
- **Frontend Tabs Reused**:
  - `WorkspaceQuotationsTab.tsx` (Central Selected Quotation Workspace)
  - `TaskManagementTab.tsx` (`Tasks.tsx`), `GanttTab.tsx` (`GanttChartPage.tsx`)
  - `WorkspaceSlabsTab.tsx`, `WorkspaceBillingPipelineTab.tsx`
  - `SiteSurveyTab.tsx` (`SiteSurveys.tsx`), `CustomerAllotmentTab.tsx`, `MaterialTab.tsx`, `LabourWorkTab.tsx`, `InvoicesTab.tsx`
- **Backend Services Reused**:
  - `WorkspaceBillingService`, `QuotationRepository`, `ProjectRepository`, `SiteSurveyRepository`, `DemandService`, `InvoiceService`, `pdfGenerator.ts`, `CompanyProfileService`, `TerminologyService`.

## 2. Identified Gaps Addressed
1. **`site_surveys.quotation_id`**: Added in Migration 154 (`154_site_survey_quotation_link.sql`) with safe single-quotation backfill so survey-certified completion % is strictly scoped per quotation (`getProjectCompletionMetrics(projectId, customerId, quotationId)`).
2. **`ProjectRepository.getAll()`**: Enriched with `quotations_count`, `total_quotation_value`, `invoiced_amount`, `received_amount`, `outstanding_amount` for `ProjectListTab`.
3. **Quotation Financial & P&L Summary (`GET /api/v1/quotations/:id/workspace-financials`)**: Computes Quotation Amount, Discount, Tax, Grand Total, Planned Cost, Direct Labour/Employee Cost, Contractor Cost/Payables/Paid, Material Cost/Supplier Paid, Total Direct Cost, Completed Work Value, Demanded, Invoiced, Received, Outstanding, Unbilled, Gross Profit/Loss, plus quotation-scoped Surveys, Demands, Invoices, Receipts, and POs/GRNs.
4. **Central Quotation Workspace UI (`WorkspaceQuotationsTab.tsx`)**: Unified 11-section secondary navigation inside the selected quotation, including inline Quotation PDF preview (`blob:` iframe), module-aware Work Details (`discipline` / `labour` / `materials`), Task Management, Gantt Chart, Work Costing & P&L, Payment Slabs, Site Survey, Demands, Customer Invoices, Receipts, and History & Documents.

