# PMS (Project Management System & Workforce ERP)
## Comprehensive Product Documentation & Enterprise Architecture Specification
**Plan with confidence. Execute with proof. Control every rupee.**  
*Presented by Unitglo Solutions Private Limited*  
*Document Version: 2.5.0 | Release: 2026 | Classification: Confidential & Enterprise Client-Ready*

---

## Document Control & Executive Summary

| Document Property | Specification |
|---|---|
| **Product Name** | PMS (Project Management System & Workforce ERP) |
| **System Version** | v2.5.0 (Enterprise Commercial Build) |
| **Vendor Organization** | Unitglo Solutions Private Limited |
| **Target Audience** | Executive Leadership, Project Directors, Commercial Managers, Site Engineers & Enterprise Clients |
| **Core Frameworks** | React.js 18.3 (TypeScript 5.5) + Node.js Express 4.19 (TypeScript) + MySQL (InnoDB utf8mb4) |
| **Live Web Demonstration** | [https://pms-test-tau.vercel.app/](https://pms-test-tau.vercel.app/) |
| **Corporate Office** | Sai Samarth Heights, Mohan Nagar, Chinchwad, Pune – 411019, Maharashtra, India |
| **Commercial Inquiries** | sales@unitglo.com | Phone: +91 73875 11539 / +91 80559 06166 |

---

## 1. Executive Overview

**PMS (Project Management System & Workforce ERP)** is an enterprise-grade cloud operating platform engineered from the ground up for **construction companies, civil contractors, infrastructure builders, MEP/HVAC contractors, industrial EPC firms, and real estate developers**. Developed by **Unitglo Solutions Private Limited**, PMS unifies traditionally disconnected field and head-office operations into a synchronized, transparent, and auditable digital ecosystem.

Commercial physical projects operate under constant volatility across three critical vectors:
1. **Time:** Master project schedule, Work Breakdown Structure (WBS), task velocity, worker headcounts, and field productivity.
2. **Material:** Requisitions, vendor purchase orders, quality control receiving (GRN), and atomic append-only inventory issuance.
3. **Money:** Pre-bid quotation costing, progressive Running Account (RA) billing, certified milestone demands, contractual retention, and project-level Profit & Loss (P&L).

PMS binds all three vectors into a single source of truth, ensuring that no task begins without an authorized baseline, no material moves without an immutable ledger entry, and no customer invoice is dispatched without verified photographic evidence.

```
       "Plan with confidence. Execute with proof. Control every rupee."
```

### Scale & Architecture Highlights
- **15 Integrated Functional Modules:** Spanning pre-bid site survey and multi-tier quotation to geofenced attendance, immutable stock ledger, and executive financial P&L.
- **26+ Production UI Workspaces:** High-productivity glass-card interface with dynamic light/dark theme adaptation.
- **Strict Role-Based Access Control (RBAC):** Capability-gated permissions supporting Super Admin, Admin, Manager, and Field Employee roles.
- **3-Way Costing Parity Engine:** Enforces mathematical parity across Discipline Budgets, Task Execution Budgets, and Milestone Payment Slabs.
- **Zero Negative Stock Guarantee:** Row-locked (`SELECT ... FOR UPDATE`) atomic transactions prevent inventory overdraws.
- **Haversine Geofenced Workforce Verification:** Validates field attendance within exact geodesic site boundaries, eliminating ghost labor.

---

## 2. Challenges / Problem Statement

Commercial construction and contracting projects face systemic operational inefficiencies arising from disconnected tools, paper muster rolls, and informal communication channels:

| Traditional Problem | Impact on Project Profitability | How PMS Solves It |
|---|---|---|
| **Ghost Workers & Proxy Punching** | Paper muster rolls and manual registers allow buddy clock-ins and unverified overtime claims, inflating labor cost by 10%–20%. | **Haversine GPS Attendance:** Mobile browser punch validates physical presence within authorized site centroid coordinates. |
| **Off-Book Material Purchasing** | Local site purchasing without approved Purchase Orders causes duplicate buying, price variations, and inventory leakage. | **Task-Linked Indents & POs:** Field requisitions require approval against task budgets before formal PO generation. |
| **Untracked Stock & In-Transit Scrap** | Fragmented stock registers and delayed GRNs result in phantom inventory, stockouts, and theft. | **Append-Only Stock Ledger:** Row-locked transactions (`qty_in`, `qty_out`) derive live on-hand balances without negative stock. |
| **Quotation vs. Execution Drift** | Commercial bids prepared in standalone spreadsheets drift from field task execution, eroding initial profit margins. | **Planning Parity Engine:** Locks 3-way equality: Discipline Budget = Tasks Budget = Payment Slabs Base Total. |
| **Delayed Progressive RA Billing** | Collation of Running Account (RA) bills takes weeks; clients dispute uncertified work, stalling payments. | **Photographic Survey Demands:** Progressive claims require certified site photos (Doc No. PLN-03-F04) before invoicing. |
| **Cash Outflows Exceeding Inflows** | Subcontractor advances and material payments drain working capital before client milestone collections clear. | **Cash-Deficit Blocking:** Automatically halts PO commitments and contractor advances if project collections lag. |
| **Lapsed Compliance & Safety Permits**| Expiring contractor policies, crane fitness certificates, and labor permits cause statutory penalties and work stoppages. | **Automated Compliance Schedulers:** Proactive notifications trigger 30, 15, and 7 days prior to expiry. |

---

## 3. Our Solution

PMS standardizes the entire commercial contracting lifecycle into a cohesive, sequence-driven digital operating model across three core phases:

```
┌───────────────────────────┐    ┌───────────────────────────┐    ┌───────────────────────────┐
│     1. PLAN & ESTIMATE    │───►│        2. EXECUTE         │───►│    3. CONTROL & AUDIT     │
│  • Photographic Surveys   │    │  • GPS Geofenced Punch    │    │  • Append-Only Ledger     │
│  • Multi-Tier BOQ Quotes  │    │  • Daily Gang Work Logs   │    │  • 3-Way Costing Parity   │
│  • Template Builder (Wave)│    │  • Material Indents & PO  │    │  • Progressive RA Bills   │
│  • Planning Parity Engine │    │  • QC Goods Receipt (GRN) │    │  • Live P&L & Cash Locks  │
└───────────────────────────┘    └───────────────────────────┘    └───────────────────────────┘
```

### The Three Operational Pillars of PMS:
1. **Pre-Execution Planning Engine:** Approved quotations cannot be executed immediately. They are transferred to a staging Planning Workspace where resource allocations, work calendars (6-day week, 8 hours/day), and 3-way costing parity are validated.
2. **Field Execution & Proof Capture:** Workers clock in using mobile browser GPS geofencing. Work logs record physical completed units (e.g. Sq. Mtr, Metric Tons), and completed tasks require certified photographic Site Survey attachments (e.g. Doc No. PLN-03-F04) before billing.
3. **Immutable Financial & Inventory Governance:** Inventory movements are permanently recorded in an append-only transaction ledger (`stock_ledger`). Purchase commitments and subcontractor disbursements are blocked whenever cumulative costs threaten cash collections.

---

## 4. Core Capabilities

| Capability | Functional Scope | Enterprise Value |
|---|---|---|
| **Project 360° Command Center** | Unified dashboard embedding Discipline, tasks, materials, labour, surveys, invoices, demands, equipment, and settings. | Complete visibility for project managers and directors. |
| **Multi-Tier Quotation Builder** | Discipline-specific BOQ, trade rates, profit markups, multi-currency (AED/INR/USD), and dynamic PDF templates (Wave, Modern). | Protects profit margins at bid submission; eliminates estimation errors. |
| **Planning Costing Parity** | Automated synchronization: Discipline Budget = Tasks Budget = Payment Slabs Base Total. | Prevents unbudgeted cost creep and eliminates invoice disputes. |
| **Haversine GPS Attendance** | Mobile browser punch evaluating geodesic distance against project centroid coordinates; duplicate punch guards. | Eliminates ghost labor, proxy punching, and unauthorized overtime claims. |
| **Contractor & Labour Hub** | Agency directory, trade classifications, skill rate cards, daily gang logs with physical output metrics, and muster rolls. | Transparent contractor piece-rate and daily-wage settlement. |
| **Task Requisition & Indents** | Field requisitions validated against remaining task budgets; multi-level approval workflows. | Prevents unauthorized local purchasing and off-budget spending. |
| **Append-Only Stock Ledger** | Atomically recorded transactions (`qty_in`, `qty_out`, `rate`), pessimistic row locks (`SELECT ... FOR UPDATE`), zero negative stock. | Total material traceability; eliminates inventory discrepancies. |
| **Idempotent GRN Receiving** | Challan and vehicle capture, accepted vs rejected counts, and idempotent posting to inventory. | Ensures only verified, inspected materials are accepted into company stores. |
| **Progressive RA & Demand Billing**| Demands raised against certified tasks; progressive RA billing with advance recovery and retention tracking. | Accelerates cash collections and streamlines client approvals. |
| **Photographic Site Surveys** | Discipline-tagged pre-bid and milestone photo inspections, measurement logs, and client sign-off PDFs. | Provides undeniable photographic proof of field progress. |
| **Fleet & Machinery Registry** | Owned vs hired fleet tracking, rental rate cards, daily fuel and operating hour logs, and equipment cost rollups. | Eliminates machinery idling and unwarranted equipment rental invoices. |
| **Project Profit & Loss (P&L)** | Real-time P&L comparing certified revenue against stock ledger consumption, timesheet labor, and contractor claims. | Protects operating profit margins and project working capital. |

---

## 5. Real-Time Screenshots & Screen Catalog

Every screenshot in this catalog is captured directly from active, running PMS application instances. No synthetic mockups or placeholders are used.

| Fig # | Screenshot Title | Verified Route | Component | Key Functionality & Role in Workflow | Image Reference |
|---|---|---|---|---|---|
| **Fig 1** | **Sidebar Navigation & Dashboard** | `/dashboard` | `Dashboard.tsx` | Portfolio KPIs (Active Projects, Geofenced Attendance, Tasks Velocity, Cash Billings), quick action triggers, and collapsible role-based navigation sidebar. Command center for executive oversight. | `docs/screenshots/screen_01_discipline_dashboard.jpg` |
| **Fig 2** | **Quotation Template Builder (Wave)** | `/masters/quotation-format-templates` | `QuotationFormatTemplates.tsx` | Visual drag-and-drop designer for corporate quotation templates. Configures company header, client meta, dynamic BOQ table, payment slabs, and terms for Wave/Modern layouts. | `docs/screenshots/screen_06_quotation_discipline_scope_boq.jpg` |
| **Fig 3** | **Quotation Template Preview** | `/masters/quotation-format-templates` | `QuotationTemplateBuilderModal.tsx` | Live interactive A4 preview showing wave header styling, brand colors, quotation meta, and turnkey discipline breakdowns before saving the corporate template. | `docs/screenshots/03_quotation_template_preview.jpg` |
| **Fig 4** | **Quotation Discipline Scope & BOQ** | `/quotations/create` | `QuotationForm.tsx` | Itemized BOQ grid detailing discipline scopes, work descriptions, quantities, units, and unit rates with automatic subtotal computation in chosen currency (AED/INR). | `docs/screenshots/screen_06_quotation_discipline_scope_boq.jpg` |
| **Fig 5** | **Quotation Payment Slabs Schedule** | `/quotations/create` | `QuotationForm.tsx` | Configures client milestone payment stages (Advance, Mobilization, Execution Slabs, Handover). Validates that milestone percentages sum to exactly 100.0%. | `docs/screenshots/screen_09_quotation_payment_slabs_milestones.jpg` |
| **Fig 6** | **Planning Working Days Calculation** | `/planning/workspace/:id` | `PlanningWorkspace.tsx` | Displays discipline baseline and current planned dates. Automatically computes working days and planned hours using a 6-day work week and 8 working hours/day formula. | `docs/screenshots/screen_12_planning_workspace_overview.jpg` |
| **Fig 7** | **Planning 3-Way Costing Parity Bar** | `/planning/workspace/:id` | `PlanningHeader.tsx` | Real-time parity monitor displaying Discipline Budget, Tasks Budget, Slabs Total, and live delta indicators. Provides 1-click [Sync Tasks] and [Sync Slabs] actions. | `docs/screenshots/screen_07_planning_3way_costing_parity.jpg` |
| **Fig 8** | **Planning Payment Slabs Breakdown** | `/planning/workspace/:id/slabs` | `PlanningPaymentSlabsTab.tsx` | Itemizes milestone percentages, Base Budgets (matching Discipline Budget), statutory taxes (5% VAT), discounts, and Billed Totals. Verifies 100% parity. | `docs/screenshots/screen_08_planning_payment_slabs_schedule.jpg` |
| **Fig 9** | **Planning Task Hours Allocation** | `/planning/workspace/:id/tasks` | `PlanningTasksTab.tsx` | Breaks down discipline scopes into individual execution tasks with planned work hours, allocated execution costs, and worker headcounts. | `docs/screenshots/09_planning_task_hours_and_amount_allocation.jpg` |
| **Fig 10**| **Planning Budget Variance Monitor** | `/planning/workspace/:id` | `PlanningWorkspace.tsx` | Highlights budget deltas between quotation baselines and detailed task plans, alerting commercial managers to resource shortfalls or cost escalations before approval. | `docs/screenshots/10_planning_workspace_budget_variance.jpg` |
| **Fig 11**| **Task Budget & Worker Rate Details**| `/planning/workspace/:id/tasks` | `PlanningTasksTab.tsx` | Details labor wage rates and piece-rate estimates allocated to specific task codes. Controls direct labor expenditure at the granular task level. | `docs/screenshots/11_task_budget_employee_rate_breakdown.jpg` |
| **Fig 12**| **Task Planned vs. Actual Hours** | `/project/workspace/:id/tasks` | `Tasks.tsx` | Live execution grid showing task codes, assigned employees, target completion dates, planned hours, actual logged hours, and task completion percentage. | `docs/screenshots/screen_05_task_management_grid.jpg` |
| **Fig 13**| **Edit Task Modal (Locked Fields)** | `/project/workspace/:id/tasks` | `Tasks.tsx` | Restricts field supervisors from altering critical structural attributes (Project, Discipline, Baseline Budget) while permitting updates to progress and descriptions. | `docs/screenshots/13_edit_task_modal_locked_fields.jpg` |
| **Fig 14**| **Manage Work & Discipline Discipline Tree**| `/project/workspace/:id/manage-work`| `ManageWorkTab.tsx` | Visual tree showing discipline nodes (WBS-01 Architectural, WBS-02 Structural, etc.), child task rollups, accumulated hours, and overall completion status. | `docs/screenshots/screen_04_discipline_scope_tree.jpg` |
| **Fig 15**| **Multi-Employee Working Hours Log** | `/project/workspace/:id/manage-work`| `ManageWorkTab.tsx` | Enables site supervisors to select multiple employees in a single screen, logging work dates, task references, and hours worked. Recalculates task progress. | `docs/screenshots/screen_11_log_working_hours_multi_employee.jpg` |
| **Fig 16**| **Site Survey Photo & PDF Upload** | `/project/workspace/:id/site-surveys` | `SiteSurveysTab.tsx` | Captures geocoded site survey photos, inspection notes, physical measurements, and generates certified survey PDFs (Doc No. PLN-03-F04) required for demands. | `docs/screenshots/screen_10_site_survey_inspection_modal.jpg` |
| **Fig 17**| **Generate Demand & Invoice Dialog** | `/project/workspace/:id/demands` | `WorkspaceTabs.tsx` | Initiates progressive billing for certified completed tasks (>= 100%). Applies quotation tax rules and calculates net receivable amounts. | `docs/screenshots/screen_13_customer_demand_site_survey.jpg` |
| **Fig 18**| **Discipline Quotation to Invoice Flow**| `/project/workspace/:id/demands` | `WorkspaceTabs.tsx` | Displays end-to-end traceability from initial quotation lines through milestone demands to progressive tax invoices and customer payment receipts. | `docs/screenshots/18_discipline_quotation_to_invoice_workflow.jpg` |
| **Fig 19**| **Progressive Invoice Generation** | `/invoices` | `Invoices.tsx` | Generates formal Running Account (RA) tax invoices with milestone references, tax breakdowns, retention deductions, and payment due dates. | `docs/screenshots/19_invoice_generation_modal.jpg` |
| **Fig 20**| **Invoices Listing & Aging Details** | `/invoices` | `Invoices.tsx` | Grid showing invoice numbers, customer names, billing dates, total amounts, retention withheld, and settlement statuses (Draft, Submitted, Settled). | `docs/screenshots/20_invoice_listing_and_details.jpg` |
| **Fig 21**| **Project Workspace Invoices Tab** | `/project/workspace/:id/invoices` | `WorkspaceTabs.tsx` | Scoped financial tab showing only invoices, demands, and receipts linked to the active project, isolating project cash flow from the global company ledger. | `docs/screenshots/screen_02_project_workspace_list.jpg` |
| **Fig 22**| **Project Invoices Settlement Status**| `/project/workspace/:id/invoices` | `WorkspaceTabs.tsx` | Real-time view of customer payment realization, showing cleared funds, outstanding balances, and days overdue for each milestone billing slab. | `docs/screenshots/22_project_invoices_settlement_status.jpg` |
| **Fig 23**| **Multi-Currency AED Support** | `/planning/workspace/:id` | `PlanningWorkspace.tsx` | Demonstrates international currency support (AED in UAE projects, INR in India), with consistent currency formatting and tax logic applied across submodules. | `docs/screenshots/screen_03_project_new_setup.jpg` |
| **Fig 24**| **Costing & Milestone Parity Audit** | `/reports/project-profit-loss` | `ProjectProfitLossReport.tsx` | Financial reconciliation report cross-matching certified project revenues against real stock ledger expenses, labor muster costs, and equipment rental expenses. | `docs/screenshots/screen_14_project_profit_loss_report.jpg` |
| **Fig 25**| **RBAC Roles & Permissions Matrix** | `/settings` | `Settings.tsx` | Administrative control panel for defining role permissions, restricting Manager/Admin/Employee access, and configuring organizational security policies. | `docs/screenshots/25_settings_rbac_permissions_management.jpg` |
| **Fig 26**| **Email & SMTP Configuration** | `/settings` (email tab) | `EmailConfigModal.tsx` | Configures SMTP server host, port, credentials, and custom email templates for direct customer dispatch of branded PDF quotations, demands, and tax invoices. | `docs/screenshots/26_email_and_smtp_configuration.jpg` |

---

## 6. How It Works: Complete Project Lifecycle Workflows

### Master Execution Flowchart

```mermaid
flowchart TD
    A["Tender & Site Survey"] --> B["Multi-Tier Quotation (Wave/Modern)"]
    B --> C["Pre-Execution Planning Workspace"]
    C --> D["3-Way Costing Parity Validation"]
    D --> E["Project 360 Launch & GPS Geofence"]
    E --> F["Task Assignment & Gang Allocation"]
    
    F --> G["Mobile GPS Attendance Punch"]
    F --> H["Material Indents & PO Issuance"]
    
    H --> I["Goods Receipt (GRN) & QC"]
    I --> J["Append-Only Stock Ledger (Row Locked)"]
    
    G --> K["Daily Gang Logs & Muster Rolls"]
    J --> L["Material Issue to Tasks"]
    
    K --> M["Task Execution & Physical Progress"]
    L --> M
    
    M --> N["Certified Photographic Site Survey"]
    N --> O["Progressive Customer Demands"]
    O --> P["Progressive RA Invoices & Tax Bills"]
    P --> Q["Customer Payment Realization"]
    Q --> R["Real-Time Project P&L & Financial Closeout"]
```

---

### Workflow A: Project Creation & Initial Setup
1. **Customer Linkage:** The project is anchored to an existing customer record or created fresh with billing address, GST/VAT number, and primary contacts.
2. **Project Master Configuration:** Project code, name, site address, commercial revenue budget, and target start/end dates are established.
3. **Interactive GPS Geofence Anchoring:** Using the embedded Leaflet GIS map, the site engineer sets the project centroid (latitude, longitude) and authorized punch radius (e.g. 150 meters).
4. **Team & Role Allocation:** Project managers, site engineers, and supervisors are assigned, establishing row-level data visibility.
5. **Workspace Initialization:** The **Project 360° Workspace** initializes, provisioning the 11 functional sub-tabs.

---

### Workflow B: Quotation & Costing Management
Quotations are organized into three dedicated modules to maintain rigorous commercial governance:
- **Discipline Quotations:** Multi-scope turnkey proposals (Architectural, Civil, Structural, MEP, HVAC).
- **Labour Quotations:** Trade-based manpower estimates, crew compositions, and hourly/daily rate cards.
- **Materials Quotations:** Itemized material takeoffs, bulk supply quantities, and vendor supply pricing.

**Key Quotation Features:**
- **Dynamic Template Builder:** Users create customized proposal layouts (Wave, Modern Geometric, Dual Card, Classic) with company logos, headers, signature blocks, and terms.
- **Payment Slabs Configuration:** Milestone billing percentages are defined at the quote stage (e.g. 20% Advance, 30% Milestone 1, 30% Milestone 2, 20% Handover). The system enforces that slab percentages total exactly 100.0%.
- **Branded PDF & Email Dispatch:** One-click generation of branded PDF proposals dispatched via configured SMTP mailers.

---

### Workflow C: Discipline Module Lifecycle (Quotation to Cash Realization)
The Discipline Module governs turnkey engineering disciplines:

```
┌───────────────────────┐
│ 1. DISCIPLINE QUOTE   │ BOQ scopes, unit rates, quantities, milestone payment terms.
└──────────┬────────────┘
           │ Approved
           ▼
┌───────────────────────┐
│ 2. PLANNING PARITY    │ Enforces: Discipline Budget == Tasks Budget == Slabs Base Total.
└──────────┬────────────┘ Calculates working days (6-day week, 8 hrs/day).
           │ Baseline Locked
           ▼
┌───────────────────────┐
│ 3. WBS & TASKS        │ Hierarchical WBS tree (WBS-01, WBS-02). Plan vs actual hours.
└──────────┬────────────┘ Multi-employee daily work logs. Locked discipline attributes.
           │ Tasks >= 100%
           ▼
┌───────────────────────┐
│ 4. SITE SURVEY QC     │ Geotagged photographic inspection upload (Doc No. PLN-03-F04).
└──────────┬────────────┘ Certified site measurements and client sign-off.
           │ Survey Certified
           ▼
┌───────────────────────┐
│ 5. DEMANDS & INVOICES │ Progressive customer demand note generated.
└──────────┬────────────┘ Progressive RA tax invoice issued with retention deductions.
           │ Funds Cleared
           ▼
┌───────────────────────┐
│ 6. CASH REALIZATION   │ Payment receipt issued. Project P&L recognizes net profit margin.
└───────────────────────┘
```

#### The 3-Way Costing Parity Mathematical Law:
Inside the Planning Workspace, the project cannot be launched unless the following equality holds:
$$\text{Discipline Budget} = \text{Tasks Execution Budget} = \text{Payment Slabs Base Total}$$

*Financial Itemization:*
- **Base Budget:** Pre-tax, pre-discount direct execution budget (e.g. AED 1,430,000.00).
- **Statutory Tax:** Itemized per slab (e.g. 5% UAE VAT = AED 10,000.00).
- **Contractual Discount:** Itemized per slab (e.g. -AED 1,500.00).
- **Billed Milestone Total:** $\text{Base} + \text{Tax} - \text{Discount} = \text{AED } 1,438,500.00$.

---

### Workflow D: Labour & Workforce Management
Governs direct labor and contractor gangs:
1. **Labour & Contractor Directory:** Registers workers, trade skill categories (Mason, Carpenter, Electrician, Helper), daily wage rates, and piece-rate cards.
2. **Haversine Geofenced Attendance:** Field workers punch in using mobile browsers. The server calculates geodesic distance via the Haversine equation:
   $$d = 2R \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)}\right)$$
   If $d > \text{authorized radius}$, the punch is rejected immediately.
3. **Daily Gang Logs:** Supervisors record crew headcounts, work hours, and physical output units (e.g. 50 Sq. Mtr plastering completed).
4. **Muster Sheets & Wage Vouchers:** The system calculates regular hours, overtime, and piece-rate pay, generating audited contractor payment vouchers.

---

### Workflow E: Materials Procurement & Immutable Stock Ledger
Ensures complete physical and financial control over project inventory:

```
┌───────────────────────┐
│ 1. TASK INDENT        │ Site engineer raises requisition linked to specific Discipline task.
└──────────┬────────────┘ Validated against remaining task material budget.
           │ Approved
           ▼
┌───────────────────────┐
│ 2. PURCHASE ORDER     │ PO generated comparing historical vendor rates.
└──────────┬────────────┘ Checked against project cash control threshold.
           │ Dispatched
           ▼
┌───────────────────────┐
│ 3. GOODS RECEIPT(GRN) │ Delivery challan and vehicle details logged at site gate.
└──────────┬────────────┘ Storekeeper records Accepted vs Rejected counts.
           │ Single-Action Post
           ▼
┌───────────────────────┐
│ 4. IMMUTABLE LEDGER   │ Atomically writes to `stock_ledger` inside database transaction.
└──────────┬────────────┘ Pessimistic row lock (`SELECT ... FOR UPDATE`). No negative stock.
           │ Balance Derived
           ▼
┌───────────────────────┐
│ 5. TASK MATERIAL ISSUE│ Material issued to task (`qty_out`). Consumed cost booked to task.
└──────────┬────────────┘ 3-Way invoice match validates Vendor Bill against PO & GRN.
           │ Settled
           ▼
┌───────────────────────┐
│ 6. SUPPLIER SETTLEMENT│ Supplier invoice paid. Material cost audited in project P&L.
└───────────────────────┘
```

#### Strict Stock Ledger Rules:
- **Single Append-Only Ledger:** All receipts, issues, returns, transfers, and damages write exclusively to `stock_ledger`.
- **Derived On-Hand Balances:** $\text{On-Hand Stock} = \sum(\text{qty\_in}) - \sum(\text{qty\_out})$ per material and store.
- **Zero In-Place Edits:** `UPDATE` and `DELETE` queries are prohibited on ledger tables. Corrections require reversing rows referencing `reversal_of_id`.
- **Negative Stock Prevention:** If $\text{Available} < \text{Requested}$, the transaction aborts with HTTP `409 Conflict`.

---

### Workflow F: Integrated Project Execution
In an active project, Discipline, Labour, and Materials interact in real time:
- **Discipline WBS Nodes** define the scope boundaries and billable milestones.
- **Tasks** track execution velocity, absorbing labor hours from gang logs and materials from store issue slips.
- **Cost Realization:** Actual project cost = $\text{Stock Ledger Consumption} + \text{Verified Labour Timesheets} + \text{Subcontractor Claims} + \text{Machinery Rentals}$.
- **Earned Value Management (EVM):** Compares Planned Value (PV), Earned Value (EV), and Actual Cost (AC) to compute Schedule Performance Index (SPI) and Cost Performance Index (CPI).

---

### Workflow G: Customer Billing, Demands, Invoices & Receipts
1. **Certified Progress Trigger:** A task reaching $\ge 100\%$ completion unlocks the demand trigger.
2. **Photographic Survey Gating:** The site supervisor uploads geocoded inspection photos and signs the Site Survey Inspection Form (Doc No. PLN-03-F04).
3. **Discipline Demand Note:** A progressive demand is raised for the milestone amount, referencing the certified survey report.
4. **Running Account (RA) Tax Invoice:** Finance converts the demand into a progressive tax invoice, deducting mobilization advance recovery and contractual retention (e.g. 5%).
5. **Receipt & Settlement:** Customer payments are logged, clearing the invoice, updating receivables aging, and crediting the project bank balance.

---

### Workflow H: Project Reports & Financial Management
- **Real-Time Project P&L:** Compares certified revenues against stock ledger costs, timesheet labor, and overheads, displaying gross operating margin.
- **Planned vs. Actual Analysis:** Exposes schedule slippages, labor efficiency variances, and material consumption overruns.
- **Cash Deficit Enforcement:** The system automatically blocks supplier PO approvals and subcontractor advances if project cash collections fall below threshold limits.
- **Audit Logging:** Every login, GPS punch, PO approval, GRN post, stock issue, and invoice payment is recorded with actor ID, timestamp, and IP address in `audit_logs`.

---

## 7. Platform Modules & Submodules Breakdown

| # | Primary Module | Submodules | Core Capabilities & Workflows | Deliverables / Outputs |
|---|---|---|---|---|
| **1** | **Project Management** | Project 360 Hub, Project Registry, Geofence Config | Project lifecycle oversight, GPS centroid anchoring, commercial parameters, budget limits. | Master project records, spatial geofence boundaries, portfolio KPI cards. |
| **2** | **Discipline & Scheduling** | Manage Work Tree, Task Grid, Milestone Tracker | Hierarchical breakdown (Discipline → Level → Task), milestone dates, worker allocations. | WBS tree hierarchy, task execution schedules, milestone alerts. |
| **3** | **Planning Workspace** | Costing Parity Engine, Resource Checker, Diff Sync | Pre-execution staging, 3-way costing parity enforcement, working days calculation. | Validated baseline records, synchronized budgets, revision logs. |
| **4** | **Quotation Management** | Quotation Builder, Format Templates, Cost Sheet | Multi-tier BOQs, trade rates, profit markups, Wave/Modern drag-and-drop PDF templates. | Branded quotation PDFs, pricing cost sheets, automated client emails. |
| **5** | **Workforce & Attendance**| Mobile GPS Punch, Haversine Engine, Timesheets | Mobile browser check-in/out, geodesic distance verification, duplicate punch guards. | Geofenced attendance logs, verified labor hours, overtime reports. |
| **6** | **Labour & Contractors** | Contractor Directory, Daily Gang Logs, Muster Rolls | Contractor registry, trade skill rates, physical output tracking, muster calculation. | Contractor payment vouchers, daily muster sheets, piece-rate summaries. |
| **7** | **Procurement & Stores** | Material Indents, PO Manager, Vendor Rate Cards | Requisition workflows, task budget checks, automated PO creation, rate comparisons. | Approved PO PDFs, purchase commitments, supplier history records. |
| **8** | **Stock Ledger & QC** | Append-Only Ledger, GRN Receiving, Issue Slips | Atomic row-locked writes, zero negative stock, multi-store balances, QC inspection. | Immutable stock ledger, verified GRNs, material issue slips. |
| **9** | **Supplier Invoicing** | Supplier Bills, 3-Way Match, Tax & Retention | Bill matching against PO and GRN lines, tax breakdowns, payment approvals. | Verified supplier invoices, payment authorizations, debit notes. |
| **10**| **Client Invoicing** | Progressive RA Bills, Milestone Slabs, Retention | Running Account billing, cumulative work calculations, advance recovery, tax invoices. | Progressive RA invoices, tax invoices, statements of account (SOA). |
| **11**| **Discipline Demands** | Demand Generator, Survey Verifier, Receipts | Progressive claims against certified completed tasks, photographic survey backing. | Customer demand notes, certified survey PDFs, formal payment receipts. |
| **12**| **Customer Units** | Unit Registry, Ownership Splits, Resale Logs | Multi-customer allotment, unit number, area, ownership %, payment milestone tracking. | Unit allotment register, customer SOAs, resale audit trails. |
| **13**| **Site Surveys & Media** | Survey Form, Photo Inspection, PDF Exporter | Geotagged photo uploads, inspection measurements, branded survey report PDFs. | Certified site survey reports (Doc No. PLN-03-F04), photo archives. |
| **14**| **Machinery & Fleet** | Equipment Register, Daily Usage Logs, Fuel Logs | Owned vs hired fleet tracking, rental rate cards, utilization analytics, maintenance. | Equipment utilization logs, fuel consumption logs, equipment cost allocations. |
| **15**| **Financial Reports Hub**| Project P&L, Planned vs Actual, Cash Flow & Aging | Real-time P&L analytics, cost recognition, cash deficit blocking, overdue invoice aging. | Executive P&L statements, variance reports, invoice aging schedules. |

---

## 8. Key Quantified Business Benefits

```
┌───────────────────────┬───────────────────────┬───────────────────────┐
│  12–18% Cost Savings  │  100% Time Integrity  │ 2–3x Billing Velocity │
│ Reduced site leakage  │ Ghost workers blocked │ Automated RA bills    │
│ via immutable ledger. │ via GPS geofencing.   │ and fast client sign. │
├───────────────────────┼───────────────────────┼───────────────────────┤
│   Near-Zero Leakage   │ Real-Time Margin Def. │ Zero Compliance Lapses│
│ Every issue tied to   │ Variance alerts on    │ Proactive alerts on   │
│ specific Discipline tasks.   │ actual vs. budget.    │ expiring documents.   │
└───────────────────────┴───────────────────────┴───────────────────────┘
```

1. **Elimination of Ghost Labor:** Geofenced GPS attendance guarantees that workers can only clock in when physically within the authorized site perimeter.
2. **Zero Material Overdraws:** Pessimistic row locking on the append-only stock ledger mathematically prevents issuing materials exceeding actual physical stock.
3. **Protected Profit Margins:** The approved quotation serves as the immutable benchmark for the Planning Workspace, instantly flagging rate and quantity variances.
4. **Accelerated Cash Collections:** Progressive demands linked to certified photographic surveys eliminate client progress disputes, shortening payment release cycles.
5. **Cash-Deficit Protection:** Automatic blocking of supplier POs and contractor advances when project expenditures exceed collections safeguards organizational working capital.
6. **Regulatory Compliance:** Proactive 30, 15, and 7-day automated reminders prevent costly lapses in insurance, labor permits, and vehicle certifications.

---

## 9. Role-Based Access Control (RBAC) & Security Governance

PMS enforces capability-based access control governed by backend middleware and mirrored across frontend navigation and action triggers.

### System Roles
- **Super Admin:** Global organizational governance; unrestricted authority across all modules, system configurations, user accounts, role permissions, and audit logs.
- **Admin:** Corporate operational oversight; access to all projects, commercial quotations, client billing, unit allotments, financial P&L, and budget override approvals. Restricted from system Settings.
- **Manager:** Site execution leadership; access restricted to assigned projects, Discipline tasks, labor gang logs, material indents, GRN drafting, and site surveys.
- **Employee:** Field contributor; access restricted strictly to allocated projects, assigned tasks, mobile GPS attendance punch, personal timesheets, and task-scoped reports.

### Role Permission Matrix

| Module / Operation | Permission Code | Super Admin | Admin | Manager | Employee |
|---|---|:---:|:---:|:---:|:---:|
| **Executive Dashboard** | `dashboard:view` | Full Portfolio | Full Portfolio | Assigned Projects | Scoped / Personal |
| **Project 360 Hub** | `projects:view` | All Projects | All Projects | Assigned Only | Assigned Only |
| | `projects:create` / `update` | Allowed | Allowed | Allowed | Restricted |
| | `projects:delete` | Allowed | Allowed | Restricted | Restricted |
| **Discipline & Tasks** | `tasks:view` | All Tasks | All Tasks | Assigned Projects | Assigned Tasks |
| | `tasks:create` / `update` | Allowed | Allowed | Allowed | Restricted |
| | `tasks:log_hours` | Allowed | Allowed | Allowed | Assigned Only |
| **Attendance** | `attendance:view` | All Sites | All Sites | Assigned Sites | Self Only |
| | `attendance:punch` | Allowed | Allowed | Allowed | Geofenced Only |
| **Quotations** | `quotations:view` / `create` | Allowed | Allowed | Allowed | Restricted |
| | `quotations:approve` | Allowed | Allowed | Restricted | Restricted |
| **Planning Workspace** | `planning:view` / `update` | Allowed | Allowed | Allowed | Restricted |
| | `planning:approve` (baseline) | Allowed | Allowed | Restricted | Restricted |
| **Procurement & POs** | `purchase_orders:view` | All POs | All POs | Assigned Only | Restricted |
| | `purchase_orders:approve` | Allowed | Allowed | Restricted | Restricted |
| **Goods Receipt (GRN)** | `grn:create` (draft) | Allowed | Allowed | Allowed | Restricted |
| | `grn:post` (stock ledger) | Allowed | Allowed | Authorized Only | Restricted |
| **Stock Ledger** | `stock:view` | All Stores | All Stores | Site Stores | Restricted |
| | `stock:adjust` / `reverse` | Allowed | Allowed | Restricted | Restricted |
| **Labour & Gangs** | `labours:manage` | Allowed | Allowed | Allowed | Restricted |
| | `labour_payments:create` | Allowed | Allowed | Restricted | Restricted |
| **Client Invoices** | `invoices:view` | All Invoices | All Invoices | Assigned Only | Restricted |
| | `invoices:create` / `approve` | Allowed | Allowed | Restricted | Restricted |
| **Discipline Demands** | `demands:view` / `create` | Allowed | Allowed | Allowed | Restricted |
| **Site Surveys** | `site_surveys:manage` | Allowed | Allowed | Allowed | Assigned Upload |
| **Project P&L Reports** | `reports:pnl` | Allowed | Allowed | Project Scope | Restricted |
| **System Settings** | `settings:manage` | Allowed | Restricted | Restricted | Restricted |

---

### Dynamic Database Architecture Note
All commercial budgets, currencies (AED, INR, USD), tax percentages (e.g. 5% VAT, 18% GST), working calendar parameters, and line-item quantities shown are **fully dynamic user-configured operational values per project and contract**, and are never static testing constants or hardcoded schema fixtures.

## 10. Technology Stack & Enterprise Infrastructure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            FRONTEND ARCHITECTURE                            │
│  React.js 18.3 • Vite 5.4 • TypeScript 5.5 • Recharts Visualization         │
│  Leaflet GIS Maps • Lucide Icons • Glass-Card CSS Design System             │
├─────────────────────────────────────────────────────────────────────────────┤
│                             API & BACKEND LAYER                             │
│  Node.js + Express 4.19 (TypeScript 5.5)                                    │
│  Layered Pattern: Routes ──► Controllers ──► Validators ──► Services ──► Repo│
│  Zod Schema Validation • Centralized Error Handling • Winston Logging       │
├─────────────────────────────────────────────────────────────────────────────┤
│                          DATABASE & STORAGE ENGINE                          │
│  MySQL (InnoDB Engine, utf8mb4) • mysql2 Connection Pooling                 │
│  ACID Transactions • Row Locks (SELECT ... FOR UPDATE) • Versioned Migrations│
├─────────────────────────────────────────────────────────────────────────────┤
│                        SECURITY & DEPLOYMENT SPECS                          │
│  JWT Authentication (15-min access, 7-day refresh) • Bcrypt Password Hashing│
│  CORS Origin Whitelisting • Docker / Vercel Edge • Hybrid Cloud Deployment  │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Engineering Guarantees:
- **Zero Raw SQL Concatenation:** 100% of database queries use parameterized prepared statements.
- **Server-Side Financial Authority:** All invoice calculations, tax amounts, retention withholdings, and costing parities are computed exclusively by backend services.
- **Pessimistic Concurrency Control:** Inventory operations lock relevant rows during database transactions, mathematically preventing race conditions.
- **Forward-Only Idempotent Migrations:** Database schema updates run through automated migration runners checking `information_schema` before execution.

---

## 11. Sectors We Serve

- **General Building & Commercial Construction:** High-rise towers, IT parks, commercial complexes, institutional campuses, and residential townships.
- **Civil Infrastructure & Transportation:** National highways, bridges, flyovers, metro rail stations, and stormwater drainage systems.
- **MEP, HVAC & Turnkey Building Services:** Turnkey electrical substations, central chiller HVAC plants, firefighting piping, and plumbing networks.
- **Industrial Plants & Pre-Engineered Buildings (PEB):** Heavy manufacturing facilities, processing plants, logistics warehouses, and steel structures.
- **Interior Fit-Out & Architectural Contracting:** Luxury commercial interiors, hospitality spaces, corporate headquarters, and retail rollouts.
- **Real Estate Developers & Co-Investment Trusts:** Integrated townships with multi-customer unit allotments and milestone installment collections.
- **Renewable Energy & Utilities:** Solar PV power parks, wind turbine farm installations, and power transmission lines.

---

## 12. Our Clients & Project References

| Client Organization | Sector | Scope of Engagement |
|---|---|---|
| **HTCO** | Infrastructure & Turnkey Contracting | Turnkey project execution, discipline planning, material governance & progressive billing. |

---

## 13. Why Choose Unitglo Solutions Pvt. Ltd.?

1. **Engineered from Real Site Experience:** Built through deep collaboration with field supervisors, commercial estimators, and project directors, eliminating generic ERP bloat.
2. **Modular & Adaptable:** Deploy the complete turnkey suite or activate individual modules (Discipline Only, Labour Only, or Materials Only).
3. **Rigorous Financial & Inventory Controls:** Enforces 3-way costing parity and append-only stock ledgers to prevent margin erosion.
4. **Multi-Currency & Tax Ready:** Native support for UAE VAT (AED), Indian GST (INR), and international currencies (USD/EUR/GBP).
5. **Dedicated Deployment & Hands-On Training:** End-to-end implementation support, data migration from legacy spreadsheets, and on-site field supervisor onboarding.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            SCHEDULE A LIVE DEMO                             │
│                                                                             │
│   Contact Person: Akash Kulkarni                                            │
│   Email:          sales@unitglo.com                                         │
│   Phone / Mobile: +91 73875 11539 | +91 80559 06166                         │
│   Website:        www.unitglo.com                                           │
│   Live System:    https://pms-test-tau.vercel.app/                          │
│                                                                             │
│   Corporate Headquarters:                                                   │
│   Unitglo Solutions Private Limited                                         │
│   Sai Samarth Heights, Mohan Nagar, Chinchwad,                              │
│   Pune – 411019, Maharashtra, India                                         │
└─────────────────────────────────────────────────────────────────────────────┘
```

```
                     Go Digital. Control Cost. Deliver On Time.
```
*© 2026 Unitglo Solutions Private Limited. All rights reserved. Confidential & Client-Ready.*

