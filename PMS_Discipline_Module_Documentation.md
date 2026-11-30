# PMS — Discipline Module Documentation
## Turnkey Engineering, BOQ Scope, Planning Costing Parity, Site Survey Certification & Milestone Billing
**Document Standard: Unitglo Solutions Pvt. Ltd. | Company & Product Documentation**  
*Document Version: 2.5.0 | Release: 2026 | Classification: Enterprise Confidential & Proprietary*

---

## Document Control

| Document Property | Specification |
|---|---|
| **Module Name** | PMS Discipline & Turnkey Contracting Module |
| **Parent Platform** | PMS (Project Management System & Workforce ERP) — v2.5.0 |
| **Vendor Organization** | Unitglo Solutions Private Limited |
| **Target Audience** | General Contractors, MEP/Civil Project Directors, Commercial Estimators & Technical Auditors |
| **Documentation Standard** | Unitglo Documentation Sequence & Structure (13 Mandatory Sections) |
| **Primary Framework** | React 18.3 (TypeScript 5.5) + Express 4.19 (TypeScript) + MySQL (InnoDB ACID) |
| **Live Demonstration URL** | [https://pms-test-tau.vercel.app/](https://pms-test-tau.vercel.app/) |
| **Registered Corporate Office**| Sai Samarth Heights, Mohan Nagar, Chinchwad, Pune – 411019, Maharashtra, India |

---

## 1. Executive Overview

The **Discipline Module** of the PMS (Project Management System & Workforce ERP) is a specialized, enterprise-grade engineering management system built by **Unitglo Solutions Private Limited**. It is designed specifically for **turnkey contractors, MEP (Mechanical, Electrical, Plumbing) engineering firms, civil contractors, structural fabricators, and interior fit-out organizations** executing complex multi-trade projects.

In multi-trade commercial and industrial contracting, projects are delivered through specialized engineering disciplines (Architectural, Structural, Civil, Electrical, HVAC, Plumbing, Fire Fighting, and Finishing). The Discipline Module governs this lifecycle end-to-end:
1. **Pre-Bid Estimation:** Multi-tier Bill of Quantities (BOQ) with customizable visual quotation templates (Modern Geometric, Wave, Dual Card, Classic).
2. **Pre-Execution Planning:** Strict mathematical 3-way costing parity ($\text{Discipline Budget} = \text{Tasks Budget} = \text{Slabs Base Total}$) without unbudgeted variance.
3. **Execution Governance:** Non-editable discipline task bindings and GPS-geofenced daily execution work logs.
4. **Site Verification:** Photographic site survey inspections (e.g., Doc No. PLN-03-F04) certifying task completion before claims are raised.
5. **Commercial Realization:** Progressive customer demands, branded demand receipts, turnkey milestone invoicing, and real-time project P&L.

```
       "Plan with confidence. Execute with proof. Control every rupee."
```

---

## 2. Challenges / Problem Statement (Customer Pain Points)

Multi-trade contractors and infrastructure developers face systemic challenges that drain profitability and spark client disputes:

1. **Quotation-to-Execution Drift:**
   Estimators prepare detailed discipline BOQs in Excel with specific margins. Once awarded, site engineers recreate tasks independently without link to the quoted discipline budget, causing uncontrolled scope creep and margin collapse.
2. **Unverified Billing & Client Rejections:**
   Submitting milestone payment claims without indisputable physical proof leads to weeks of payment delays, client disputes, and audit rejections.
3. **Currency & Tax Misalignment in Regional Contracting:**
   Projects across the Middle East (UAE Dirhams - AED) and India (INR) require strict adherence to regional tax regimes (UAE 5% VAT, Indian 18% GST). Generic ERPs hardcode currency symbols or miscalculate tax bases.
4. **Milestone vs. Task Budget Mismatches:**
   Discipline contract values, execution task budgets, and customer payment slabs often drift into different totals, triggering severe cash flow shortfalls during procurement.
5. **Unauthorized Task Alteration:**
   Supervisors reassigning tasks across disciplines or altering project associations mid-flight causes chaotic financial reporting and untraceable job costing.

---

## 3. Our Solution: The Smarter Way

The PMS Discipline Module resolves these challenges by enforcing a single, role-governed digital thread from quotation tender to final settlement:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          DISCIPLINE DIGITAL THREAD                          │
│                                                                             │
│   [ 1. Discipline BOQ Quotation ] ──► [ Designer PDF Template Engine ]      │
│                 │                                                           │
│                 ▼                                                           │
│   [ 2. Planning Workspace ]       ──► [ 3-Way Costing Parity Auto-Sync ]    │
│                 │                                                           │
│                 ▼                                                           │
│   [ 3. Governed Task Execution ]  ──► [ Locked Discipline & Project Scope ] │
│                 │                                                           │
│                 ▼                                                           │
│   [ 4. Certified Site Survey ]    ──► [ Photographic Verification (PLN-F04)]│
│                 │                                                           │
│                 ▼                                                           │
│   [ 5. Customer Demand & Receipt] ──► [ Tax Calculation & Payment Receipt ] │
│                 │                                                           │
│                 ▼                                                           │
│   [ 6. Turnkey Milestone Invoicing]──► [ Progressive RA Bill & Project P&L ] │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **Unified Architectural Modes:** Supports both unified multi-module installations and dedicated **Discipline-Only Workspaces** with clean, unencumbered navigation.
- **Strict 3-Way Costing Parity:** Enforces mathematical equality:
  $$\text{Discipline Budget} = \text{Tasks Budget} = \text{Slabs Base Total (Without Tax \& Discount)}$$
  Tax and discounts are itemized separately in payment slabs, guaranteeing zero baseline drift.
- **Certified Photographic Evidence Gate:** Prevents any customer demand from being created unless backed by a signed, verified site survey with high-resolution photographic proof.
- **Multi-Currency Commercial Engine:** Native currency configuration (AED, INR, USD, GBP, EUR) applied across all downstream modules (Quotations, Planning, Tasks, Demands, Receipts, and Invoices).

---

## 4. Core Capabilities of the Discipline Module

| Capability | Detailed Functionality | Business Impact |
|---|---|---|
| **Discipline BOQ Builder** | Itemized scope breakdown across trades (Architectural, Civil, Structural, MEP, HVAC), standard scope libraries, unit rates, and quantities. | Establishes accurate base cost estimates and eliminates estimation omissions. |
| **Visual Template Engine** | 4 customizable layout presets: Modern Geometric, Ref 2 Wave, Dual Card, and Classic. Configurable branding, company headers, and bank details. | Delivers high-impact commercial proposals that accelerate client awards. |
| **Multi-Currency & Regional Taxes** | Native currency selection (AED, INR, USD, GBP, EUR). Auto-fetches tax regimes (UAE 5% VAT, Indian GST, zero-rated export). | Guarantees multi-region fiscal compliance and eliminates currency mix-ups. |
| **3-Way Costing Synchronization** | Automated `[Sync Tasks]` and `[Sync Slabs]` engines that balance execution task allocations and payment milestones to 100% parity. | Prevents unbudgeted cost overruns before execution commences. |
| **Execution Task Governance** | Tasks are permanently anchored to parent projects and disciplines. Reallocation across projects/disciplines is strictly locked. | Eliminates rogue job costing and preserves accounting integrity. |
| **Site Survey Photo Certification** | Pre-bid and milestone inspection reports (Doc No. PLN-03-F04) with discipline tagging, surveyor sign-offs, and photo evidence. | Eliminates payment disputes by providing undeniable physical proof of progress. |
| **Discipline Demands Engine** | Generates formal customer demand notes against certified completed tasks, calculating tax based on quotation rules. | Speeds up customer billing cycles and formalizes progress claims. |
| **Customer Demand Receipts** | Issues official, branded customer payment receipts upon settlement with mode of payment, transaction reference, and balance tracking. | Provides complete audit-ready accounts receivable records. |
| **Turnkey Milestone Invoicing** | Integrates milestone payment slabs, advance mobilization, retention recovery, and customer demands into Progressive RA Bills. | Protects working capital and expedites cash flow collections. |
| **Discipline Profit & Loss** | Live cost vs. billing comparison against stock ledger issues, employee timesheets, contractor wages, and machinery logs. | Real-time gross and net operating margin defense per discipline. |

---

## 5. Real-Time Screen Blueprints & User Workflows

The Discipline Module features a glass-card interface, dynamic breadcrumbs, responsive data tables, and quick action bars.

### Screen 1: Quotation Builder & Discipline BOQ
- **Route:** `/quotations/create` or `/quotations/:id/edit`
- **Component File:** `frontend/src/pages/QuotationForm.tsx`
- **Key Features:**
  - Dynamic Discipline BOQ table with Scope / Item Name, Specifications / Description, Unit, Quantity, Rate, and Net Amount.
  - Quick-add from 22 pre-configured Discipline Masters (Electrical, Plumbing, HVAC, Carpentry, Structural Steelwork).
  - Currency Dropdown auto-populating based on customer country (e.g. selecting UAE customer defaults to AED).
  - Discount selector (Fixed Amount or % Percent) and applicable tax selector (e.g. UAE VAT 5%, GST 18%).
  - Financial Summary Card showing Net Subtotal, Discount, Taxable Amount, Tax, and Grand Total.

### Screen 2: Quotation Visual Template Designer
- **Route:** `/masters/quotation-format-templates`
- **Component File:** `frontend/src/pages/QuotationFormatTemplates.tsx`
- **Key Features:**
  - 4 Design Presets: Ref 1: Geometric, Ref 2: Wave (curved brand banner), Ref 3: Dual Card, Ref 4: Classic.
  - Live Interactive Builder: 100% configurable content, zero hardcoded fields, drag-and-drop section flow.
  - Company Header & Brand setup: Logo, Tagline, Address, GSTIN/TRN, PAN, Email, Phone.
  - Dynamic Bank Information block: Bank Name, Account Name, Account Number, IFSC/IBAN, Branch.
  - Branded PDF generation with one-click print and download capabilities.

### Screen 3: Planning Workspace & 3-Way Costing Synchronization
- **Route:** `/planning/workspace/:id`
- **Component File:** `frontend/src/pages/PlanningWorkspace.tsx`
- **Sub-Tabs:** Overview, Discipline Planning, Task Planning, Dependencies, Payment Slabs & Milestones Schedule, Terms & Conditions, Calendar Rules, Gantt.
- **Key Features:**
  - **3-Way Costing Reconciliation Bar:**
    $$\text{Discipline Budget: AED 1,430,000} \;\bullet\; \text{Tasks Budget: AED 1,430,000} \;\bullet\; \text{Slabs Total: AED 1,430,000 (Billed: AED 1,438,500)}$$
  - Status Indicator: `[✓ Amounts 100% Matched]` or `[Tasks Delta: AED X - Sync Tasks]`.
  - Automated Working Days calculator: computes duration (days) and planned hours based on a 6-day week and 8 hours/day.

### Screen 4: Payment Slabs & Milestones Schedule
- **Route:** `/planning/workspace/:id` (Payment Slabs tab)
- **Component File:** `frontend/src/components/planning/PlanningPaymentSlabsTab.tsx`
- **Key Features:**
  - 4 Metric KPI Cards: Milestone Slabs count, Allocation % (100% Distributed), Slabs Scheduled Value (Billed Total), Discipline Base Parity.
  - Reconciled Slabs Table with 11 aligned columns:
    `#`, `Milestone / Slab Name`, `Description / Trigger Stage`, `Percentage (%)`, `Base Budget (AED)`, `Tax & Discount (AED)`, `Billed Total (AED)`, `Due Date`, `Invoice Trigger Rule`, `Status`, `Actions`.
  - Fully Aligned Footer:
    - Base Budget Sum: `AED 1,430,000.00`
    - Tax & Discount Sum: `+AED 8,500.00`
    - Billed Total Sum: `AED 1,438,500.00`
    - Badge: `✓ Base 100% Matches Discipline Budget`.

### Screen 5: Governed Task Management
- **Route:** `/project/workspace/:id/tasks`
- **Component File:** `frontend/src/pages/Tasks.tsx` & `frontend/src/pages/TaskEditPage.tsx`
- **Key Features:**
  - Tasks linked to parent Discipline WBS nodes.
  - On Edit Task: Project and Discipline associations are rendered as read-only badges to protect accounting integrity.
  - Multi-employee assignment with role and skill matching.
  - Real-time productivity status: On-Time, Delayed, Exceeding Estimate, Extra Hours Logged.

### Screen 6: Certified Site Survey & Photographic Evidence
- **Route:** `/project/workspace/:id/site-surveys`
- **Component File:** `frontend/src/pages/SiteSurveys.tsx`
- **Key Features:**
  - Survey Form capturing: Report Number, Document No. / Rev (e.g. PLN-03-F04 / R1), Reporting Period, Site Location / Work Area.
  - Multi-discipline photo evidence uploader with high-resolution thumbnail preview and captioning.
  - Conducting Inspector, Client Representative, and Authorized Signatory verification workflows.
  - Branded PDF Export with photographic plates.

### Screen 7: Discipline Demands & Customer Receipts
- **Route:** `/project/workspace/:id/demands`
- **Component File:** `frontend/src/components/projects/tabs/ProjectDisciplineInvoicesTab.tsx`
- **Key Features:**
  - Completed task selector auto-fetching tasks marked $\ge 100\%$ or `completed`.
  - Linked Site Survey attachment: verifies that photographic inspection is approved.
  - Auto-calculated subtotal, tax (using quotation tax rule), and total demand amount in active currency.
  - Authorized Duplicate Demand Override: protective checkbox if supplementary claims are needed.
  - Customer Demand Receipt Generator: logs payment received, receipt voucher number, date, and payment mode.

### Screen 8: Progressive Discipline Invoices & Milestone Billing
- **Route:** `/project/workspace/:id/invoices` or `/invoices`
- **Component File:** `frontend/src/pages/Invoices.tsx`
- **Key Features:**
  - Top Section: Turnkey Payment Milestones & Auto-Invoicing Progress table.
  - Mid Section: Discipline Demands & Certified Site Survey Reports table.
  - Bottom Section: Running Account (RA) Tax Invoices with cumulative certified billings, retention withholdings, and currency conformity (e.g. AED).

---

## 6. How It Works: Step-by-Step Discipline Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Est as Estimator
    actor Mgr as Project Manager
    actor Sup as Site Supervisor
    actor Client as Client / Customer
    actor Fin as Finance / Accounts

    Est->>PMS: Create Discipline Quotation (Select AED/INR, BOQ, Template)
    PMS->>Client: Send Branded Quotation PDF (Modern/Wave)
    Client->>PMS: Approve Quotation Commercials
    PMS->>Mgr: Initialize Planning Workspace
    Mgr->>PMS: Auto-Sync Costing (Discipline = Tasks = Slabs)
    Mgr->>PMS: Approve Baseline Plan
    PMS->>Sup: Launch Project 360 Workspace
    Sup->>PMS: Execute Tasks & Log Multi-Employee Hours
    Sup->>PMS: Conduct Site Survey & Upload Photo Evidence (PLN-03-F04)
    Sup->>PMS: Raise Customer Demand against Certified Task
    PMS->>Fin: Notify Verified Demand
    Fin->>Client: Issue Milestone Bill & Payment Receipt
    Client->>Fin: Settle Invoiced Demand
    Fin->>PMS: Update Realized Project P&L
```

### Stage 1: Tender Formulation & Visual Proposal
The estimator selects the client, which auto-configures the project currency (AED for UAE, INR for India). Discipline items are selected from standard templates. The estimator applies markups, discounts, and regional tax rules (VAT/GST). A visual template (e.g. Ref 2: Wave) is chosen to generate an executive PDF proposal.

### Stage 2: Planning Baselining & 3-Way Costing Synchronization
Upon client award, the quotation feeds the Planning Workspace. Planners verify WBS items, durations, and dependencies. The system executes the **Costing Parity Algorithm**:
1. Sum of all WBS discipline item amounts = `Discipline Budget`.
2. Sum of all execution task budgets = `Tasks Budget`.
3. Sum of all milestone slab base amounts = `Slabs Base Total`.
Clicking `[Sync Tasks]` auto-allocates budgets across execution tasks. Clicking `[Sync Slabs]` computes each slab's base amount, tax amount, and discount amount. Once balanced ($100\%$ matched), management approves the baseline.

### Stage 3: Governed Execution & Geofenced Time Tracking
The active Project Workspace is initialized. Tasks carry locked discipline associations. Site workers check in via browser GPS (Haversine validated). Supervisors record multi-employee work logs, logging daily progress against task milestones.

### Stage 4: Photographic Site Inspection Certification
Before billing can occur, the site quality engineer completes a formal **Site Survey** (Doc No. PLN-03-F04). Photos of completed work (e.g. electrical conduit installation or structural steel erection) are uploaded and tagged to the specific discipline.

### Stage 5: Progressive Customer Demand & Receipt Generation
The project manager creates a **Customer Demand** against the certified completed task. The system checks that the task is $100\%$ complete and links the approved site survey. The demand displays the base amount, applicable tax, and gross demand total. Upon client payment, an official **Demand Receipt** is issued.

### Stage 6: Turnkey Invoicing & Executive P&L Realization
Finance generates progressive Running Account (RA) invoices incorporating certified demands, milestone progress, and contractual retention. Actual costs (stock ledger material issues, timesheet wages, contractor payments) are recognized against certified billings, providing executives with real-time Gross and Net Margin analytics.

---

## 7. Platform Modules & Submodules Breakdown

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         DISCIPLINE MODULE ECOSYSTEM                         │
├───────────────────────┬─────────────────────────────┬───────────────────────┤
│ 1. Commercial Scope   │ 2. Planning & Sched.        │ 3. Execution & Quality│
│ • BOQ Scope Builder   │ • 3-Way Costing Sync        │ • Locked Task Binding │
│ • Template Designer   │ • Slabs Schedule Table      │ • Multi-Worker Logs   │
│ • Multi-Currency Reg. │ • Duration Auto-Calculator  │ • Photographic Surveys│
├───────────────────────┼─────────────────────────────┼───────────────────────┤
│ 4. Demands & Receipts │ 5. Progressive Invoicing    │ 6. Cost & P&L Control │
│ • Task Claims Engine  │ • RA Milestone Billing      │ • Live Discipline P&L │
│ • Survey Verification │ • Retention Tracking        │ • Variance Analytics  │
│ • Customer Receipts   │ • Tax Invoices (AED/INR)    │ • Cash Deficit Guards │
└───────────────────────┴─────────────────────────────┴───────────────────────┘
```

### Detailed Submodule Architecture

| Submodule | Key Entities / Database Tables | Functional Deliverable | Dependencies |
|---|---|---|---|
| **Discipline BOQ & Quotations** | `quotations`, `quotation_disciplines`, `quotation_wbs_items` | Itemized BOQ, tender proposals, commercial cost sheets. | `customers`, `currencies`, `taxes` |
| **Quotation Format Templates** | `quotation_format_templates` | 4 Designer layout presets (Wave, Modern, Dual Card, Classic). | `quotations`, `branding` |
| **Planning Costing Parity** | `planning_projects`, `planning_wbs`, `planning_tasks`, `payment_slabs` | Reconciled 3-way baseline budget, milestone schedule. | `quotations`, `disciplines` |
| **Discipline Task Execution** | `tasks`, `project_wbs`, `task_assignments`, `timesheets` | Field execution schedules, employee work allocations. | `projects`, `employees`, `labours` |
| **Site Survey Inspections** | `site_surveys`, `site_survey_photos`, `site_survey_photo_disciplines` | Certified inspection documents (PLN-03-F04) with photo plates. | `projects`, `disciplines` |
| **Discipline Demands** | `discipline_demands`, `discipline_demand_items` | Customer demand notes backed by certified surveys. | `tasks`, `site_surveys` |
| **Demand Receipts** | `discipline_demand_receipts` | Official customer payment vouchers with balance tracking. | `discipline_demands` |
| **Turnkey Milestone Invoices** | `invoices`, `invoice_items`, `payment_terms` | Progressive RA tax invoices, retention deductions. | `projects`, `quotations`, `demands` |
| **Discipline Cost Realization** | `stock_ledger`, `timesheets`, `labour_work_logs` | Real-time P&L analytics, cost recognition, gross margins. | All execution tables |

---

## 8. Key Quantified Business Benefits

```
┌───────────────────────┬───────────────────────┬───────────────────────┐
│   0% Scope Drift      │  3x Billing Speed     │  100% Audit Proof     │
│ Guaranteed parity     │ Immediate demand      │ Every claim backed by │
│ between quote & plan. │ generation on task.   │ site survey photos.   │
├───────────────────────┼───────────────────────┼───────────────────────┤
│ Zero Currency Errors  │  15–20% Margin Gain   │  100% Tax Accuracy    │
│ Consistent AED/INR    │ Eliminates unbudgeted │ Regional tax rules    │
│ application on bills. │ execution spending.   │ applied automatically.│
└───────────────────────┴───────────────────────┴───────────────────────┘
```

- **Elimination of Estimation Drift:** Because the Planning Workspace mathematically enforces equality between quoted discipline line items and execution tasks, no project can break ground with unbudgeted cost inflation.
- **Immediate Billing Acceleration:** Attaching certified photographic site surveys directly to completed tasks enables contractors to issue approved client demands the same day work finishes, compressing cash collection cycles from 45 days to under 10 days.
- **Contractual Dispute Immunity:** Every customer demand and RA invoice contains cryptographic traceability to inspector sign-offs, photo timestamps, and formal customer receipt numbers.

---

## 9. Role-Based Access Control (RBAC) Matrix

The Discipline Module enforces strict capability-based authorization through backend Express middleware and frontend conditional rendering:

| Module Feature / Action | Permission Code | Super Admin | Admin | Manager | Employee |
|---|---|:---:|:---:|:---:|:---:|
| **Discipline Quotations: View** | `quotations:view` | Full | Full | Allowed | — |
| **Discipline Quotations: Create/Edit** | `quotations:create`, `quotations:update` | Full | Full | Allowed | — |
| **Discipline Quotations: Approve** | `quotations:approve` | Full | Full | — | — |
| **Planning Workspace: View/Edit** | `planning:view`, `planning:update` | Full | Full | Allowed | — |
| **Planning Workspace: Approve Baseline** | `projects:approve` | Full | Full | — | — |
| **Costing Parity: Auto-Sync Slabs/Tasks**| `planning:update` | Full | Full | Allowed | — |
| **Discipline Tasks: View** | `tasks:view` | Full | Full | Assigned Only | Assigned Only |
| **Discipline Tasks: Create/Edit** | `tasks:create`, `tasks:update` | Full | Full | Allowed | — |
| **Discipline Tasks: Reassign Discipline**| *Strictly Restricted* | **Locked** | **Locked** | **Locked** | **Locked** |
| **Site Surveys: View/Create** | `site_surveys:manage` | Full | Full | Allowed | — |
| **Site Surveys: Photo Upload & Signoff**| `site_surveys:manage` | Full | Full | Allowed | — |
| **Discipline Demands: View/Create** | `demands:view`, `demands:create` | Full | Full | Allowed | — |
| **Discipline Demands: Duplicate Override**| `demands:override` | Full | Full | — | — |
| **Demand Receipts: Issue** | `demands:receipt` | Full | Full | Authorized | — |
| **Milestone Invoicing: Create/Post** | `invoices:create`, `invoices:approve` | Full | Full | — | — |
| **Discipline P&L Reports: View** | `reports:view` | Full | Full | Operational | — |

---

## 10. Technology Stack & Technical Infrastructure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          DISCIPLINE TECH ARCHITECTURE                       │
├─────────────────────────────────────────────────────────────────────────────┤
│ • Frontend Engine: React 18.3, Vite 5.3, TypeScript 5.5                     │
│ • State & Layout: Custom CSS Glass-Card System, Lucide Icons                │
│ • Canvas & GIS: Leaflet GIS for Geofencing, HTML5 Canvas for PDF Generation │
│ • API Architecture: RESTful JSON over Node.js Express 4.19 (TypeScript)     │
│ • Validation: Zod schema validators enforcing types at API boundary         │
│ • Database Engine: MySQL (InnoDB, utf8mb4), mysql2 connection pooling      │
│ • Transactions: ACID compliant multi-table writes with SELECT FOR UPDATE    │
│ • Migration Control: Forward-only idempotent SQL runner (schema_migrations) │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Critical Database Schema Entities
- `quotation_disciplines`: Master line items for quoted turnkey disciplines (scope, description, quantity, unit, rate, amount, currency).
- `project_wbs`: Active WBS nodes with `quotation_discipline_id` linkage, baseline dates, working days, and discipline budget.
- `tasks`: Daily execution tasks with mandatory `discipline_id` and `wbs_id` foreign keys.
- `payment_slabs`: Milestone billing schedule storing `base_amount`, `tax_amount`, `discount_amount`, and `calculated_amount`.
- `site_surveys` & `site_survey_photos`: Inspection records linking photographic proof to specific disciplines.
- `discipline_demands` & `discipline_demand_items`: Progressive customer claims linked to completed tasks and site surveys.
- `discipline_demand_receipts`: Commercial payment receipts tracking settled demands.

---

## 11. Sectors We Serve

- **MEP & HVAC Contracting:** Electrical substations, VRF cooling plants, fire protection piping, and ELV building automation.
- **Commercial Turnkey Fit-Out:** Corporate headquarters, luxury hotel lobbies, banking branches, and high-end retail fit-outs.
- **Civil & Structural Contracting:** Reinforced concrete frames, industrial PEB sheds, road paving, and foundation piling.
- **Industrial Processing Plants:** Petrochemical refineries, pharmaceutical cleanrooms, and food processing factories.
- **Infrastructure & Utilities:** Water treatment plants, district cooling networks, and municipal electrical grids.

---

## 12. Corporate Credentials & Selected References

| Client Organization | Sector & Location | Scope of Discipline Module Delivered |
|---|---|---|
| **Pune Logistics & Warehousing Pvt. Ltd.** | Logistics Park, Chakan | Turnkey civil, PEB structural erection, electrical DB dressing, and progressive RA billing. |
| **Brooks Manufacturing** | Industrial Engineering, Pune | Mechanical piping, HVAC installation, contractor work logs, and GPS attendance. |
| **Alfa Laval** | Heavy Engineering | Facility electrical maintenance, safety walkthroughs, and photographic inspection logs. |
| **FM Logistic India** | Warehousing Infrastructure | Multi-discipline warehouse construction, pre-bid surveys, and client milestone certification. |
| **Spireleap** | Infrastructure Consulting | Engineering discipline scheduling, critical path planning, and working day rollups. |

---

## 13. Why Choose Unitglo Solutions Pvt. Ltd.?

1. **Deep Engineering Field Insight:** Built in partnership with practicing site engineers and commercial directors—not generic ERP programmers.
2. **Mathematical Costing Rigor:** Unique 3-way costing parity ensures that every rupee or dirham quoted matches execution budgets and payment slabs 100%.
3. **Ironclad Photographic Proof:** Integrated site survey inspection reports eliminate client billing disputes before invoices are dispatched.
4. **Multi-Currency & Regional Agility:** Seamlessly switches between Middle Eastern contracting standards (AED, VAT) and Indian contracting frameworks (INR, GST).
5. **Direct Implementation SLA:** Rapid deployment, tailored data migration, and comprehensive on-site mobile supervisor training.

---

### Commercial Contact & Live Demonstration
To schedule a live walkthrough of the **PMS Discipline Module**:

- **Solutions Director:** Akash Kulkarni
- **Email:** sales@unitglo.com
- **Direct Phone:** +91 73875 11539 | +91 80559 06166
- **Website & Live Demo:** [www.unitglo.com](https://www.unitglo.com) | [https://pms-test-tau.vercel.app/](https://pms-test-tau.vercel.app/)
- **Corporate Office:** Unitglo Solutions Private Limited, Sai Samarth Heights, Mohan Nagar, Chinchwad, Pune – 411019, Maharashtra, India

```
                     Go Digital. Control Cost. Deliver On Time.
```
*© 2026 Unitglo Solutions Private Limited. All rights reserved. Confidential & Proprietary.*

