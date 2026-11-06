# PMS (Project Management System) — Complete Product Documentation
**Enterprise Project Management, Workforce Tracking, Procurement & Financial Control Platform**  
*Presented by Unitglo Solutions Private Limited*  
*Document Version: 2.4.0 | Classification: Confidential & Proprietary | Release: 2026*

---

## Document Control & Executive Summary

| Document Property | Specification |
|---|---|
| **Product Name** | PMS (Project Management System & Workforce ERP) |
| **System Version** | v2.4.0 (Enterprise Architecture Build) |
| **Vendor Organization** | Unitglo Solutions Private Limited |
| **Document Target** | Client Demonstrations, Stakeholder Reviews, Sales Proposals & Technical Onboarding |
| **Primary Architectural Framework** | React.js 18 (TypeScript) + Node.js Express (TypeScript) + MySQL (InnoDB) |
| **Classification** | Enterprise Business Architecture & Technical Specification |

---

## 1. Executive Overview

The **PMS (Project Management System)** is an integrated, enterprise-grade cloud platform engineered specifically for **construction, infrastructure development, real estate, civil contracting, and industrial project-based organizations**. Designed and developed by **Unitglo Solutions Private Limited**, the PMS platform transforms traditionally fragmented, paper-reliant, and reactive field operations into a cohesive, data-driven, and highly governed digital ecosystem.

### 1.1 Business Purpose & Objectives
In complex physical projects, execution success hinges on three tightly interlinked vectors: **Time (Schedule & Workforce)**, **Material (Procurement & Stock)**, and **Money (Budget, Billing & Cash Flow)**. Historically, contracting and project firms deploy disjointed point solutions—such as standalone accounting software, biometric or manual site attendance registers, unmonitored WhatsApp updates, and disconnected Excel estimation sheets. This separation causes pervasive data blind spots, delayed decision-making, cost overruns, and dispute-prone billing.

PMS eliminates operational silos by establishing a **single source of truth** across the entire project lifecycle:

```
[ Business Opportunity & Site Survey ]
                 │
                 ▼
     [ Multi-Tier Quotation & Cost Sheet ]
                 │
                 ▼
      [ Pre-Execution Planning Workspace ]
                 │
                 ▼
       [ Active Project Workspace (360°) ]
    ┌────────────┼────────────┬────────────┐
    ▼            ▼            ▼            ▼
[ WBS & Tasks ] [ Workforce ] [ Procurement ] [ Client Billing ]
  - Milestones    - GPS Punch   - Indents / PO  - Milestone / RA
  - Disciplines   - Contractors - GRN Posting   - Cash Control
  - Gantt Chart   - Work Logs   - Stock Ledger  - P&L Realization
```

### 1.2 Core Philosophy & Architecture
- **Complete Project 360° Visibility:** Seamlessly aggregates Work Breakdown Structures (WBS), task velocity, GPS-verified workforce hours, material consumption, contractor claims, and milestone-based customer invoicing into a unified operational dashboard.
- **Strict Stock & Cost Ledger Governance:** Implements an immutable, append-only double-entry stock ledger (`stock_ledger`) preventing unauthorized manual edits or negative inventory balances.
- **Geofenced Workforce Accountability:** Employs Haversine-calculated GPS geofencing to ensure direct employees and contractors can only log billable site hours when physically within authorized project coordinates.
- **Financial & Cash Discipline:** Protects project margins through real-time earned value analysis, automated RA (Running Account) billing schedules, retention tracking, and cash-deficit disbursement guards.

---

## 2. Challenges / Problem Statement

Project-based contracting and infrastructure execution operate in high-risk, geographically dispersed, and volatile environments. Companies face recurring operational bottlenecks that directly erode profitability:

```
       COMMON CONSTRUCTION & PROJECT-MANAGEMENT BOTTLENECKS
┌─────────────────────────────────┬─────────────────────────────────┐
│     OPERATIONAL CHALLENGES      │       FINANCIAL LEAKAGES        │
├─────────────────────────────────┼─────────────────────────────────┤
│ • "Ghost" Workers & Proxy Punch │ • Uncontrolled Material Theft   │
│ • Unsynchronized Quotation Data │ • Double Payment to Contractors │
│ • Ad-hoc Untracked Site Orders  │ • Delayed RA Billing Cycles     │
│ • Schedule Slippages & Idle Time│ • Cash Deficits Before Advances │
└─────────────────────────────────┴─────────────────────────────────┘
```

### 2.1 The Critical Challenges Addressed

1. **Manual Attendance & Time Theft ("Ghost Labour"):**
   Traditional paper registers or static biometric machines at remote project sites are vulnerable to proxy attendance, unverified overtime claims, and inaccurate contractor headcounts. Managers struggle to reconcile contractor bills against actual physical presence.

2. **Uncontrolled Procurement & Negative Inventory:**
   Site engineers frequently purchase materials locally without formal requisitions or purchase order (PO) approvals. Goods Receipt Notes (GRNs) are filed days after delivery, leading to untracked stock, unexplained scrap, and untraceable material consumption.

3. **Quotation vs. Execution Drift:**
   Cost estimates prepared during the bidding phase are rarely linked to project execution. Once a project is awarded, site managers lack access to estimated line-item margins, resulting in procurement at higher rates and uncontrolled labor allocation.

4. **Cash Flow Mismatches & Delayed Invoicing:**
   Client billing in contracting requires complex Running Account (RA) bills, retention deductions, advance amortization, and verified measurement sheets. Delays in collating site measurements result in billing lag, while uncontrolled material and contractor disbursements deplete operating cash.

5. **Multi-Customer & Unit Allocation Complexities:**
   In joint development projects, commercial complexes, and residential towers, units are sold or transferred to multiple investors or buyers with customized payment schedules, sq. ft. splits, and agreement values. Tracking individual customer receivables across shared project WBS items leads to reconciliation errors.

6. **Fragmented Compliance & Expiring Documents:**
   Safety equipment certifications, contractor insurance policies, worker visa/residency cards, and vendor tax compliance documents expire unnoticed, exposing companies to severe regulatory penalties and project stoppage.

---

## 3. Our Solution

The **PMS Platform** delivers a robust, integrated, role-governed solution engineered from the ground up to solve construction and project delivery challenges. Built on a modular yet deeply interconnected architecture, PMS standardizes every phase of project execution:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PMS INTEGRATED SOLUTION                           │
├──────────────────────┬──────────────────────┬───────────────────────────────┤
│    PLAN & ESTIMATE   │       EXECUTE        │        CONTROL & AUDIT        │
├──────────────────────┼──────────────────────┼───────────────────────────────┤
│ • Site Inspection    │ • 360° Project Hub   │ • Append-Only Stock Ledger    │
│ • Multi-Tier Quotes  │ • WBS & Task Gantt   │ • Zero-Negative Inventory     │
│ • Cost Estimation    │ • GPS Geofenced Work │ • 3-Way Invoice Matching      │
│ • Planning Workspace │ • Subcontractor Logs │ • Cash Deficit Overrides      │
│ • Schedule Baselines │ • Field Photographic │ • Audited P&L Realization     │
│   & Dependency Check │   Inspection Evidence│ • Real-time Invoice Aging     │
└──────────────────────┴──────────────────────┴───────────────────────────────┘
```

### 3.1 Integrated Solution Pillars

1. **Pre-Execution Planning & Estimation Engine:**
   Bridges pre-sales with operations. Site surveys capture field measurements and photographic evidence. Multi-tier quotation workflows feed directly into the **Planning Workspace**, enabling critical path scheduling, resource constraint validation, and budget baselining before ground-breaking.

2. **Project 360° Workspace & Dynamic WBS:**
   Consolidates all project aspects—WBS levels, tasks, timesheets, site surveys, materials, contractor allocations, Gantt timelines, invoices, and customer allotment units—into a unified workspace interface.

3. **Immutable Double-Entry Stock Ledger:**
   Replaces editable stock counters with an immutable, append-only `stock_ledger` driven by `StockService.post()`. Every material movement—receipt (`grn_receipt`), issue to task (`issue`), direct consumption (`consumption`), return (`return`), damage (`damage`), or transfer (`transfer_out` / `transfer_in`)—is atomic, transaction-locked (`SELECT ... FOR UPDATE`), and prevented from driving inventory negative.

4. **GPS-Geofenced Workforce & Labour Management:**
   Enforces spatial integrity using the Haversine formula. Field workers punch in through mobile web browsers; the system calculates exact distance from the project's registered coordinate radius and automatically tags punches as `inside` or `outside_area`. Direct employees and contractor gangs are tracked down to task and output-unit completion.

5. **Financial Governance & Cash-Deficit Control:**
   Integrates progressive RA billing, milestone billing schedules, automated retention and tax withholding, and progressive client payment tracking. A dedicated **Cash Control Engine** calculates net project liquidity before approving vendor disbursements, preventing cash bleed.

6. **Automated Compliance & Document Expiry Engine:**
   A background daemon runs continuous audits of entity documents (worker passports, safety permits, insurance policies, machine fitness certificates) and alerts management at 30, 15, and 7-day intervals before expiration.

---

## 4. Core Capabilities

The platform delivers an extensive suite of enterprise capabilities, verified directly from the active codebase and database schema:

| Capability Area | Core Implemented Features | Business Impact |
|---|---|---|
| **Project Planning & WBS** | Hierarchical Work Breakdown Structure (Discipline → Sub-discipline → Level → Task), WBS Templates, Milestone definition, Dependency links (FS, SS, FF, SF), Gantt Chart visualization. | Eliminates project schedule overruns and coordinates multi-trade execution on site. |
| **Quotation & Cost Estimation** | Multi-tier cost estimation (Materials, Labour, Equipment, Overheads, Contingency, Profit Margin), terms templates, GST/Tax computation, PDF generation, email dispatch, Quotation-to-Project conversion. | Secures project profit margins at the bidding stage and enforces budget baselines. |
| **Planning Workspace** | Pre-execution simulation, resource conflict checks, dependency validation, quotation-to-planning diff sync, revision histories, draft/submit/approve/reject governance. | Prevents site execution before resource feasibility and budget compliance are verified. |
| **Field Workforce & GPS Punch** | Browser-based GPS check-in/check-out, Haversine distance geofencing, radius validation, duplicate session prevention, timesheet creation, hours recomputation, and productivity tagging. | Completely eliminates time fraud, proxy punching, and unverified overtime claims. |
| **Labour & Contractor Tracking** | Contractor gang registration, direct labour profiles, trade classification, daily work logs with output-unit tracking, daily rate cards, muster rolls, and payment itemization. | Enables accurate piece-rate and daily-wage billing reconciliation for subcontractor gangs. |
| **Procurement & Requisition** | Material indents (requisitions), multi-level approval workflows, automated purchase recommendations, vendor rate comparison, and formal Purchase Order (PO) generation. | Standardizes site ordering and prevents unauthorized local buying at inflated prices. |
| **Warehouse & Stock Ledger** | Append-only `stock_ledger`, multi-store inventory balances, reserve vs. available stock, atomic row-level locks, damage recording, warehouse transfers, and return notes. | Guarantees zero negative stock, 100% material traceability, and immediate theft detection. |
| **Goods Receipt & Quality Control** | Draft GRN creation, challan & vehicle verification, inspection acceptance vs. rejection tracking, idempotent stock ledger posting, and debit note linkage. | Ensures only verified, undamaged materials enter the company's financial books. |
| **Supplier Invoices & 3-Way Match** | Vendor invoice registration against PO and GRN lines, tax breakdown, PDF preview and generation, automated supplier email dispatch, and payment status tracking. | Prevents double-billing and ensures financial audit compliance with suppliers. |
| **Client Invoicing & Billing** | Progressive Running Account (RA) bills, milestone billing schedules, work completion certificates, retention money tracking, credit notes, and revision handling. | Accelerates cash inflows, shortens billing turnaround times, and minimizes client disputes. |
| **Customer Unit Allocation** | Multi-customer allotment per project, unit numbers, sq. ft. area, ownership percentage, agreement value, transfer workflows, and Customer Statement of Account (SOA). | Provides clear accounting for real estate projects with multiple co-investors and buyers. |
| **Site Surveys & Photos** | Pre-construction and inspection surveys, discipline-tagged photographic evidence, measurement notes, PDF generation, and automated stakeholder email updates. | Establishes undeniable photographic proof of site conditions and milestone progress. |
| **Equipment & Machinery** | Register owned and hired machinery (cranes, excavators, generators), record rental rates, track daily operating/fuel hours, and generate equipment utilization metrics. | Optimizes costly heavy equipment deployment and prevents idle machinery billing. |
| **Financial P&L & Cash Control** | Real-time project profit & loss, recognized cost analysis, cash-deficit disbursement blocking, collections vs. spending analysis, and invoice aging matrices. | Protects working capital and gives executive management real-time financial oversight. |

---

## 5. Real-Time Screenshots & Screen Layouts

The PMS user interface is designed with a modern, responsive, high-contrast glassmorphic design system utilizing custom CSS tokens, intuitive iconographies, data tables with pagination, and interactive tabs.

Below are the primary implemented screens of the PMS platform with detailed structural UI representations and functional breakdowns:

---

### Screen 1: Executive Management Dashboard
*Route: `/dashboard` | File: `frontend/src/pages/Dashboard.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [PMS ERP: GPS & Workforce]      [Search...]        [Alerts (3)]  [Suraj (Admin) ▼]    │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Dashboard Overview                                                  [ + Quick Action ] │
│ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌────────────────────────┐ │
│ │ Active Projects │ │ Today Attendance│ │ Open Tasks      │ │ Monthly Billing Total  │ │
│ │       18        │ │   142 / 160     │ │      47         │ │     ₹ 4,82,50,000      │ │
│ └─────────────────┘ └─────────────────┘ └─────────────────┘ └────────────────────────┘ │
│                                                                                        │
│ ┌──────────────────────────────────────────┐ ┌───────────────────────────────────────┐ │
│ │ Project Financial Velocity (Recharts)    │ │ Attendance Health (Geofenced Status)  │ │
│ │   [Area Chart: Billings vs Spending]     │ │   Inside Geofence: 138 (97%)          │ │
│ │   Jan   Feb   Mar   Apr   May   Jun      │ │   Outside Area:      4 (3%)           │ │
│ └──────────────────────────────────────────┘ └───────────────────────────────────────┘ │
│                                                                                        │
│ ┌────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Live Project Portfolio Status                                                      │ │
│ │ Project Code │ Name           │ Manager    │ Progress │ Budget       │ Status      │ │
│ │ PRJ-2026-01  │ Chakan Hub Ph2 │ R. Sharma  │ [82%]    │ ₹ 8.50 Cr    │ In Progress │ │
│ │ PRJ-2026-04  │ Alpha Towers   │ A. Verma   │ [45%]    │ ₹ 14.20 Cr   │ In Progress │ │
│ └────────────────────────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Executive Management Dashboard provides leadership with a high-level operational pulse. It displays top-level KPI cards (Total Active Projects, On-Site Workforce Attendance, Open Tasks, and Monthly Billing Total). Interactive Recharts visual representations track financial inflows vs. disbursements over time, while real-time attendance widgets show geofence compliance rates across all distributed construction sites.

---

### Screen 2: Project 360° Workspace & Navigation Hub
*Route: `/project/workspace/:projectId/:tab` | File: `frontend/src/pages/ProjectWorkspace.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Project Workspace > PRJ-2026-01: Chakan Logistics Hub Phase 2          [ Edit Project ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Client: Pune Logistics Pvt Ltd | Budget: ₹ 8,50,00,000 | Progress: 82% | Status: ACTIVE │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [List] [Manage Work (WBS)] [Tasks] [Materials] [Labour Work] [Timesheets] [Attendance] │
│ [Site Surveys] [Gantt Chart] [Invoices] [Customer Allotments]                          │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│  [ Active Tab Content Displays Here Based on Selection ]                              │
│  - Dynamic context-aware actions                                                       │
│  - Deep linking via URL query params & browser history                                 │
│  - Real-time aggregation of task hours, material issues, and contractor logs           │
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Project 360° Workspace serves as the unified operational hub for any selected project. It incorporates a persistent project header showing budget, client details, timeline, and completion percentage, with a scrollable 11-tab sub-navigation interface granting instant access to WBS structures, tasks, materials, labor, surveys, Gantt charts, billing, and customer unit ownership.

---

### Screen 3: Project Registration & Setup Form
*Route: `/projects/create` or `/project/workspace/0/list` | File: `frontend/src/pages/ProjectForm.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Register New Project                                            [ Cancel ] [ Save Project ]
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 1. Basic Project Identity                                                              │
│ Project Code: [ PRJ-2026-08        ]   Project Name: [ Chakan Cold Storage Unit 4    ] │
│ Project Type: [ Industrial Warehouse ▼ ] Customer:     [ Pune Logistics & Warehousing ▼] │
│ Start Date:   [ 2026-11-15         ]   Target Date:  [ 2027-08-30                  ] │
│ Budget (₹):   [ 6,50,00,000        ]   Currency:     [ INR (₹)                     ▼] │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 2. Spatial Geolocation & Geofencing Coordinates                                       │
│ Site Address: [ Plot 45, Chakan Industrial Area, Phase II, Pune - 410501            ] │
│ Latitude:     [ 18.76060000        ]   Longitude:    [ 73.86360000                 ] │
│ Allowed Radius: [ 500 Meters       ]   [ Pick on Map (Interactive Leaflet Map) ]       │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 3. Initial WBS Allocations & Discipline Mapping                                        │
│ [x] Civil Works  [x] Structural Steel  [x] Electrical Infrastructure  [x] Fire Safety  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Project Registration screen captures core project attributes, commercial budgets, customer mapping, and spatial coordinates. An integrated Leaflet map allows administrators to pinpoint exact site GPS latitude and longitude coordinates and set the authorized punch-in radius (e.g., 500 meters) required by the mobile attendance engine.

---

### Screen 4: Work Breakdown Structure (WBS) & Discipline Tree
*Route: `/project/workspace/:id/manage-work` | File: `frontend/src/components/projects/tabs/ManageWorkTab.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Work Breakdown Structure (WBS)                           [ + Add Discipline / Node ]    │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Filter by Discipline: [ All Disciplines ▼ ]               Search WBS: [ Search...    ] │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Code     │ Description                       │ Est. Hours │ Actual Hours │ Progress    │
│ ▼ CIVIL  │ Civil & Foundation Engineering    │ 3,200 hrs  │ 2,850 hrs    │ [ 89% ]     │
│   ├─ 1.1 │ Substructure Excavation & PCC     │ 800 hrs    │ 810 hrs      │ [ 100% ]    │
│   ├─ 1.2 │ RCC Footing & Plinth Beams        │ 1,400 hrs  │ 1,320 hrs    │ [ 94% ]     │
│   └─ 1.3 │ Grade Slab & Retaining Walls      │ 1,000 hrs  │ 720 hrs      │ [ 72% ]     │
│ ▼ STEEL  │ Structural Steel Fabrication      │ 2,500 hrs  │ 1,900 hrs    │ [ 76% ]     │
│   ├─ 2.1 │ Primary Column Erection           │ 1,200 hrs  │ 1,150 hrs    │ [ 95% ]     │
│   └─ 2.2 │ Rafters & Roof Truss Installation │ 1,300 hrs  │ 750 hrs      │ [ 57% ]     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The WBS Management interface visualizes the hierarchy of work required for project execution. Structured by Engineering Disciplines (Civil, Structural, Electrical, Mechanical), each node reflects estimated versus actual labor hours, associated material requirements, and dynamic task completion roll-ups.

---

### Screen 5: Task Management & Worker Allocation
*Route: `/project/workspace/:id/tasks` | File: `frontend/src/pages/Tasks.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Task Management                                                   [ + Create New Task ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Filters: [ Status: In Progress ▼ ] [ WBS: Foundation ▼ ] [ Priority: High ▼ ]         │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Task Code  │ Task Name           │ Assigned Workers   │ Target Date │ Hours (Act/Est) ││
│ TSK-1042   │ Plinth Reinforcement│ R. Patil, S. Shinde│ 2026-11-20  │ 48 / 60 hrs    ││
│ TSK-1043   │ Shuttering Inspection│ K. Jadhav          │ 2026-11-18  │ 14 / 16 hrs    ││
│ TSK-1044   │ Concrete Pour M25   │ Gang #3 (Contractor)│ 2026-11-22 │ 0 / 80 hrs     ││
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [Quick Actions on Task]: [ View Details ] [ Log Hours ] [ Assign Labour ] [ Close Task ]│
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Task Management screen organizes day-to-day site execution. Tasks are linked directly to parent WBS nodes and assignable to individual employees or contractor labor gangs. The interface automatically calculates productivity indicators (`extra-hours-logged`, `exceeding-estimate`, `delayed`) based on real-time field log entries.

---

### Screen 6: Quotation Builder & Cost Sheet Estimation
*Route: `/quotations/create` or `/quotations/edit/:id` | File: `frontend/src/pages/QuotationForm.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Quotation Quot-2026-042: Pre-Engineering Building Scope            [ Download PDF ] [ Save ]
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Client: Pune Logistics Pvt Ltd | Project Type: Industrial | Validity: 30 Days          │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Tab 1: WBS & Line Items │ Tab 2: Materials │ Tab 3: Labour │ Tab 4: Terms │ Tab 5: Summary │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Item │ Discipline │ Scope Description       │ Qty │ Unit │ Unit Rate (₹) │ Amount (₹)   │
│ 1    │ Civil      │ Heavy Foundation PCC/RCC│ 450 │ Cum  │ 6,500.00      │ 29,25,000.00 │
│ 2    │ Steel      │ Pre-Engineered Truss    │ 120 │ MT   │ 85,000.00     │ 1,02,00,000.00│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Subtotal: ₹ 1,31,25,000.00  |  CGST (9%): ₹ 11,81,250.00  |  SGST (9%): ₹ 11,81,250.00  │
│ Gross Quotation Total: ₹ 1,54,87,500.00                                               │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Lifecycle Status: [ APPROVED ] -> [ Action: Convert to Active Project / Planning ]     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Quotation Builder allows commercial estimators to build comprehensive project tenders. It incorporates bill-of-quantities (BOQ), material takeoff calculations, trade-wise labor allowances, tax rules, and contractual terms templates. Approved quotations can be converted into active execution projects with a single click.

---

### Screen 7: Planning Workspace & Gantt Simulation
*Route: `/planning/workspace/:id` | File: `frontend/src/pages/PlanningWorkspace.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Planning Workspace: PLAN-2026-09 (Linked to Quotation #42)   [ Validate ] [ Submit Plan ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Status: DRAFT | Estimated Cost: ₹ 1.28 Cr | Quoted: ₹ 1.54 Cr | Projected Margin: 16.8%│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [Overview] [WBS Breakdown] [Task Scheduling] [Dependencies] [Labour] [Materials] [Gantt]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Interactive Gantt Chart Timeline:                                                      │
│ ┌────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Task Name           │ Nov 2026       │ Dec 2026       │ Jan 2027       │ Feb 2027  │ │
│ │ Site Clearing       │ [====]         │                │                │           │ │
│ │ Foundation Concrete │      [=======] │                │                │           │ │
│ │ Steel Erection (FS) │                │ [============] │                │           │ │
│ │ Roofing & Cladding  │                │                │      [=======] │           │ │
│ └────────────────────────────────────────────────────────────────────────────────────┘ │
│ Validation Results: [ OK ] No circular dependencies. 100% materials mapped to vendors. │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Planning Workspace provides a staging environment before committing to live site operations. Planners define Finish-to-Start (FS) and Start-to-Start (SS) task dependencies, verify equipment and labor availability, run automated constraint validations, and compare revisions against original quotation margins.

---

### Screen 8: Procurement Hub — Warehouse Stock & Immutable Ledger
*Route: `/procurement` (Stock Tab) | File: `frontend/src/pages/ProcurementHub.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Procurement & Inventory Hub                                       [ Store: Central Whs ▼]
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [ Stock Balances & Ledger ] [ Purchase Orders ] [ Goods Receipt (GRN) ] [ Issues & Return]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Search Material: [ Steel Rebar FE500 ▼ ]                  [ + Record Stock Adjustment ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Material Code │ Material Name   │ Store Name   │ On-Hand Qty │ Reserved │ Available Qty│
│ MAT-STL-01    │ Rebar 12mm TMT  │ Central Whs  │ 42.50 MT    │ 15.00 MT │ 27.50 MT     │
│ MAT-CEM-04    │ OPC 53 Cement   │ Central Whs  │ 1,200 Bags  │ 400 Bags │ 800 Bags     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Immutable Stock Ledger (Audit Trail):                                                 │
│ Ledger ID │ Txn Date   │ Txn Type    │ Ref Type │ Ref ID │ Qty In  │ Qty Out │ Balance │
│ LDG-891   │ 2026-11-04 │ grn_receipt │ GRN      │ #214   │ 20.0 MT │ -       │ 42.5 MT │
│ LDG-884   │ 2026-11-02 │ issue       │ Task     │ #1042  │ -       │ 5.0 MT  │ 22.5 MT │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Stock Ledger screen displays real-time on-hand, reserved, and available quantities across physical warehouses and job sites. The lower pane exposes the append-only `stock_ledger` audit trail, tracking every inward and outward transaction with associated rates and references.

---

### Screen 9: Purchase Order (PO) Management & Approvals
*Route: `/procurement` (PO Tab) | File: `frontend/src/pages/ProcurementHub.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Purchase Orders (PO) Register                                   [ + Raise Indent / PO ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Status Filter: [ All Statuses ▼ ]       Vendor: [ Jindal Steel & Power Ltd ▼ ]         │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PO Number   │ Date       │ Vendor Name            │ Amount (₹)   │ Status    │ Action  │
│ PO-2026-108 │ 2026-11-01 │ Jindal Steel & Power   │ 18,50,000.00 │ APPROVED  │ [ PDF ] │
│ PO-2026-109 │ 2026-11-03 │ UltraTech Cement Ltd   │ 4,20,000.00  │ SUBMITTED │ [Review]│
│ PO-2026-110 │ 2026-11-04 │ Finolex Cables Ltd     │ 2,15,000.00  │ DRAFT     │ [ Edit ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ PO Detail: Lines: 25 MT TMT Steel | Delivery Site: Chakan Hub | Payment Terms: 30 Days │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Purchase Order interface manages the acquisition cycle. It tracks PO numbers, associated suppliers, total order amounts, tax components, and approval lifecycles (`draft` → `submitted` → `approved` → `completed` or `cancelled`). Authorizers can download branded PO PDFs for vendor transmission.

---

### Screen 10: Goods Receipt Note (GRN) & Receiving QC
*Route: `/procurement` (GRN Tab) | File: `frontend/src/pages/ProcurementHub.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Goods Receipt Notes (GRN)                                         [ + New Inward GRN ] │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Linked PO: [ PO-2026-108 (Jindal Steel) ▼ ]   Challan / Inv No: [ CH-98421           ] │
│ Vehicle Reg No: [ MH-12-RN-4820           ]   Gate Entry Date:  [ 2026-11-04         ] │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Item Code   │ Description       │ PO Qty  │ Received │ Accepted │ Rejected │ Remarks   │
│ MAT-STL-01  │ Rebar 12mm TMT    │ 25.0 MT │ 25.0 MT  │ 24.2 MT  │ 0.8 MT   │ Bent ends │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Posting Gate: [ POST TO STOCK LEDGER (IDEMPOTENT) ]  Status: [ POSTED ]                │
│ *Note: Posting atomically writes 24.2 MT to Central Warehouse ledger and logs 0.8 debit.│
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Goods Receipt Note screen manages material intake at site gates. Storekeepers enter delivery vehicle details, challan numbers, and physical count verifications. The screen explicitly segregates received quantity from accepted and rejected quantities; clicking **Post to Stock Ledger** triggers an idempotent database transaction.

---

### Screen 11: Labour & Contractor Management
*Route: `/labours` or `/project/workspace/:id/labour-work` | File: `frontend/src/pages/Labours.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Contractor & Labour Master Directory                               [ + Register Labour ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Type Filter: [ Contractor Gangs ▼ ]  Project: [ Chakan Logistics Hub ▼ ]                │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Code     │ Contractor / Worker Name │ Trade Category   │ Headcount │ Daily Rate │ Status│
│ CON-001  │ Shri Ganesh Enterprises  │ Shuttering / RCC │ 18 Men    │ ₹ 850/day  │ ACTIVE│
│ CON-002  │ Om Sai Fabrication Works │ Structural Weld  │ 8 Men     │ ₹ 950/day  │ ACTIVE│
│ LAB-104  │ Rameshwar Yadav (Direct) │ Masonry Grade 1  │ 1 Worker  │ ₹ 750/day  │ ACTIVE│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [Selected Gang Work Log (Today)]: Task #1042 Plinth Beams | Hours: 144 | Units: 24 Sqm │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Labour module tracks direct workers and third-party contractor gangs. It captures contractor identities, trade specializations, sub-worker headcounts, and pre-negotiated rate cards. Daily work logs record both hours worked and output units produced for piece-rate compensation.

---

### Screen 12: Mobile GPS Geofenced Attendance Punch
*Route: `/attendance` | File: `frontend/src/pages/Attendance.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Mobile GPS Attendance Portal                          [ Employee: S. Patil (EMP004) ]  │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Select Assigned Task: [ TSK-1042: Plinth Reinforcement (PRJ-2026-01)                 ▼]│
│ Current Detected GPS: 18.760610, 73.863590 | Accuracy: 4.2m | Project Radius: 500m     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Geofence Verification Status:                                                          │
│ [ GREEN BADGE: INSIDE PROJECT BOUNDARY (Distance: 32 meters from site centroid) ]      │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│               [   PUNCH CHECK-IN (GPS VERIFIED)   ]                                    │
│               Session Started: 2026-11-04 08:31:12 AM                                  │
│                                                                                        │
│ Today's Hours Logged: 7.5 hrs  |  Location: Plot 45 Chakan Ind Area Phase II, Pune     │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
Designed for field workers and site engineers, this mobile-responsive screen fetches live device GPS coordinates via the browser's Geolocation API. It computes the Haversine distance from the active project's coordinates. If within the authorized radius, the user is permitted to punch in; duplicate open sessions are strictly blocked.

---

### Screen 13: Customer Monthly Billing & Progressive RA Invoicing
*Route: `/project/monthly-invoice` or `/invoices` | File: `frontend/src/pages/Invoices.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Progressive RA Invoice #INV-2026-018                            [ Print RA Bill ] [ PDF ]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Customer: Pune Logistics & Warehousing Pvt Ltd  |  Project: Chakan Hub Phase 2         │
│ Billing Schedule Period: Month 3 (October 2026) |  Agreement Value: ₹ 8,50,00,000.00   │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Item │ Description of Certified Milestone Work        │ Certified % │ Billed Amt (₹)   │
│ 1    │ Plinth Completion & Substructure Concrete      │ 100%        │ 45,00,000.00     │
│ 2    │ Structural Steel Columns & Girders (50% Prog)  │ 50%         │ 38,00,000.00     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Gross Certified Value:       ₹ 83,00,000.00                                            │
│ Less: Retention Money (5%):  ₹  4,15,000.00                                            │
│ Less: Mobilization Recovery: ₹  5,00,000.00                                            │
│ Net Taxable Subtotal:        ₹ 73,85,000.00                                            │
│ Add: GST (18%):              ₹ 13,29,300.00                                            │
│ Final Net Payable:           ₹ 87,14,300.00  |  Status: [ ISSUED / PARTIALLY PAID ]    │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Client Invoicing screen generates progressive Running Account (RA) bills against certified milestone completions. It handles standard construction deductions including retention money, advance mobilization recovery, and tax withholdings (GST/TDS), with status tracking from draft to full settlement.

---

### Screen 14: Reports Hub & Project Profit & Loss (P&L) Report
*Route: `/reports/project-profit-loss` | File: `frontend/src/pages/ProjectProfitLossReport.tsx`*

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Financial Reports > Project Profit & Loss Statement (P&L)          [ Export Excel ] [PDF]
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Project: [ PRJ-2026-01: Chakan Logistics Hub ▼ ]  Period: [ FY 2026-2027 Year-to-Date ▼]│
├────────────────────────────────────────────────────────────────────────────────────────┤
│ FINANCIAL REVENUE & COST BREAKDOWN (INR):                                              │
│ Total Billed Revenue (Certified RA Bills):                     ₹ 4,82,50,000.00        │
│ Less: Direct Execution Costs:                                                          │
│   • Materials Consumed (Stock Ledger Actuals): ₹ 2,12,40,000.00                        │
│   • Labour & Contractor Wages:                 ₹ 1,04,20,000.00                        │
│   • Equipment & Machinery Rental:              ₹   28,50,000.00                        │
│   • Subcontractor Services & Overheads:        ₹   18,20,000.00                        │
│ Total Project Execution Cost:                                  ₹ 3,63,30,000.00        │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ Gross Operating Margin:                                        ₹ 1,19,20,000.00 (24.7%)│
│ Net Cash Inflow (Collected to Date):                           ₹ 4,10,00,000.00        │
│ Outstanding Customer Receivables:                              ₹   72,50,000.00        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
**Screen Explanation:**  
The Project Profit & Loss Report calculates project profitability by comparing certified client billings directly against actual costs recorded in the system (material issues from the stock ledger, worker attendance timesheets, contractor payment slips, and equipment logs).

---

## 6. How It Works: Complete End-to-End Business Workflow

The PMS business flow maps directly to real-world construction and infrastructure delivery, ensuring seamless data exchange from initial tender to project closeout:

```mermaid
flowchart TD
    A["1. Site Survey & Client Tender"] --> B["2. Quotation & Cost Sheet"]
    B -->|Client Approval| C["3. Pre-Execution Planning Workspace"]
    C -->|Approved Baseline| D["4. Project 360 Workspace Creation"]
    
    D --> E1["Workforce & Tasks"]
    D --> E2["Procurement & Material"]
    D --> E3["Heavy Equipment"]
    
    E1 --> F1["GPS Attendance & Work Logs"]
    E2 --> F2["Indents & Approved POs"]
    F2 --> F3["Gate Delivery & GRN Posting"]
    F3 --> F4["Stock Ledger (Inward)"]
    F4 --> F5["Issue to Task / Consumption"]
    
    E3 --> F6["Daily Equipment Logs"]
    
    F1 & F5 & F6 --> G["5. Certified Milestone Work"]
    G --> H["6. Progressive Client RA Invoicing"]
    H --> I["7. Collections, Cash Flow & P&L Realization"]
```

### Detailed Workflow Stages

```
STAGE 1: OPPORTUNITY & ESTIMATION
• Site engineers conduct a pre-bid Site Survey, recording site constraints and photos.
• Commercial estimators generate a Quotation with itemized WBS line items, material takeoffs,
  labor allowances, and equipment requirements.
• Management reviews estimated margins on the dynamic Cost Sheet and approves the quote.

STAGE 2: PRE-EXECUTION PLANNING
• The approved quotation transitions into the Planning Workspace.
• Schedulers set task dependencies (FS, SS), assign work calendars, and allocate resources.
• An automated validation engine checks for circular dependencies and budget deficits.

STAGE 3: PROJECT LAUNCH & WORKSPACE INITIALIZATION
• The baseline plan initializes an active Project Workspace with dedicated WBS allocations.
• Customer unit allotments are configured with ownership percentages and payment stages.
• Geofence coordinates (latitude, longitude, radius) are registered for GPS attendance.

STAGE 4: SITE EXECUTION & WORKFORCE TRACKING
• Site supervisors assign tasks to direct employees and contractor labor gangs.
• Field workers perform browser-based GPS Check-In; Haversine verification validates site presence.
• Daily labor work logs capture progress units completed (sqm masonry, MT steel erected).

STAGE 5: PROCUREMENT, RECEIVING & INVENTORY GOVERNANCE
• Site engineers raise Material Indents against task budget limits.
• Procurement issues Purchase Orders (POs) based on system-recommended rates.
• At site delivery, a Goods Receipt Note (GRN) records physical, accepted, and rejected counts.
• Clicking "Post GRN" writes immutable rows to the stock_ledger, updating on-hand stock.
• Materials are issued to specific tasks via Material Issue notes, logging direct consumption.

STAGE 6: PROGRESSIVE CLIENT BILLING & CASH CONTROL
• Certified completed quantities generate progressive Running Account (RA) bills.
• Invoices apply contractual retention deductions, mobilization advances, and taxes.
• The Cash Control module checks available project funds before authorizing supplier disbursements.

STAGE 7: FINANCIAL AUDIT & PROJECT CLOSEOUT
• Real-time reports synthesize revenue, labor costs, material consumption, and equipment usage.
• Comprehensive P&L and invoice aging statements give executives complete financial clarity.
```

---

## 7. Platform Modules & Submodules Breakdown

The PMS platform is partitioned into specialized modules, each serving distinct business functions while sharing core data entities:

| Module Identifier | Primary Submodules | Key Implemented Capabilities | Inputs & Master Data | Business Output / Deliverable | Module Dependencies |
|---|---|---|---|---|---|
| **1. Project Management** | • Project 360 Hub<br>• Project Registry<br>• Geofence Config<br>• Workspace Tabs | Comprehensive project oversight, coordinate boundaries, commercial parameters, budget thresholds. | Customer ID, Project Type, Coordinates, Budget, Start/End Dates. | Master Project Record, Geofence Radius, Portfolio Dashboard. | Customers, Masters, Work Categories |
| **2. WBS & Task Scheduling** | • Dynamic WBS Tree<br>• Task Manager<br>• WBS Templates<br>• Gantt Engine | Multi-level breakdown (Discipline → Level → Task), milestone tracking, worker task assignments. | Disciplines, Hourly Estimates, Predecessors, Assigned Workers. | WBS Hierarchy, Task Schedules, Gantt Timeline, Milestone Alerts. | Projects, Employees, Labours |
| **3. Pre-Execution Planning** | • Planning Workspace<br>• Resource Checker<br>• Quotation Diff<br>• Revisions Engine | Staging environment, constraint validation, schedule recalculation, tender comparison. | Quotation ID, Trade Rates, Calendar Schedules, Task Links. | Validated Project Baseline, Revision Logs, Cost Variance Models. | Quotations, WBS, Materials, Labours |
| **4. Quotation & Tendering** | • Quotation Form<br>• Cost Sheet<br>• Terms Templates<br>• PDF Dispatcher | BOQ estimation, material & labor allowances, overhead/profit markups, branded proposals. | Customer Master, Item Rates, Tax Rates, Contract Terms. | Formal Quotation Proposal (PDF), Email Delivery, Budget Model. | Customers, Taxes, Materials, Terms |
| **5. Workforce & Attendance** | • GPS Attendance<br>• Geofence Engine<br>• Timesheet Logs<br>• Productivity Tag | Mobile GPS check-in/out, distance radius checks, working hour calculations, rate application. | Mobile GPS Fix, Task ID, Employee Code, Shift Schedules. | Geofenced Time Cards, Timesheets, Labour Hour Realizations. | Projects, Tasks, Employees |
| **6. Labour & Contractors** | • Labour Directory<br>• Gang Work Logs<br>• Muster Sheets<br>• Payment Slips | Direct worker & subcontractor tracking, trade classifications, daily progress log entries. | Contractor Profiles, Rate Cards, Trade Categories, Task Links. | Contractor Payment Vouchers, Output Log Sheets, Gang Attendance. | Projects, Tasks, WBS |
| **7. Procurement & Stores** | • Indent Requisitions<br>• Purchase Orders<br>• Vendor Rate Cards<br>• Store Master | Site requisitions, PO generation, recommendation overrides, supplier rate histories. | Material Master, Vendor Master, Indent Qty, Approved Rates. | Formal Purchase Orders (PDF), Order Tracking, Vendor Schedules. | Vendors, Materials, Projects |
| **8. Stock Ledger & QC** | • Append-Only Ledger<br>• Inward GRN<br>• Issues & Returns<br>• Damage Recording | Row-level locked stock posting, atomic negative stock prevention, QC rejection tracking. | PO ID, Vehicle No, Received Qty, Store ID, Target Task ID. | Immutable Stock Ledger, Inward GRNs, Material Issue Slips. | Procurement, Materials, Projects |
| **9. Supplier Invoicing** | • Supplier Invoices<br>• 3-Way Match<br>• Tax Computation<br>• Invoice History | Vendor bill recording against PO/GRN lines, invoice recalculation, supplier email logs. | Supplier Inv No, PO Lines, Accepted GRN Qty, Tax Rules. | Verified Supplier Invoices, Payment Authorizations, Audit Logs. | Procurement, GRN, Vendors |
| **10. Client Billing & RA** | • Billing Schedules<br>• RA Invoicing<br>• Retention Module<br>• Work Certification | Progressive running account billing, milestone certification, mobilization recovery, credit notes. | Certified Work Qty, Contract Value, Retention %, GST %. | Progressive RA Invoices, Payment Tracking, Statements of Account. | Projects, Quotations, Customers |
| **11. Customer Allotments** | • Unit Allotments<br>• Ownership Splits<br>• Transfer Engine<br>• Customer SOA | Unit allocation tracking, multi-buyer area/value splits, resale unit transfer audit trails. | Customer Master, Unit No, Agreement Value, Area (Sqft). | Customer Allotment Register, Unit Transfer Logs, Customer SOAs. | Projects, Customers, Invoices |
| **12. Site Surveys & Media** | • Survey Register<br>• Photo Inspection<br>• Discipline Tagger<br>• Survey Reports | Pre-bid and milestone photographic reporting, site measurements, automated client updates. | Site Coordinates, Photos, Discipline Tags, Findings Text. | Photographic Inspection Report (PDF), Stakeholder Emails. | Projects, Disciplines, Customers |
| **13. Machinery & Fleet** | • Equipment Register<br>• Usage Logging<br>• Operating Hours<br>• Rental Tracker | Owned vs hired fleet inventory, hourly/daily usage logs, operator tracking, utilization rates. | Machine Serial, Ownership Type, Rental Rate, Task ID. | Machinery Utilization Matrix, Equipment Cost Allocation. | Projects, Tasks |
| **14. Financial Reports Hub** | • P&L Statement<br>• Planned vs Actual<br>• Cash In/Outflows<br>• Invoice Aging | Multi-dimensional financial analytics, recognized cost vs billing, cash deficit guards. | Ledger Actuals, Timesheet Costs, Invoices, Payment Logs. | Executive P&L Reports, Aging Schedules, Variance Reports. | All Operating Modules |
| **15. Master Data Hub** | • Master Tables<br>• Work Categories<br>• Currency & Taxes<br>• Document Alerts | Central configuration of corporate entities, global settings, tax master, document expiries. | Admin Parameters, Document Scans, Currency Conversion Rates. | System Lookup Tables, Compliance Notifications, Global Policies. | System Wide |

---

## 8. Key Business Benefits

Implementing the PMS platform yields measurable operational and financial returns for project-driven enterprises:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          MEASURABLE BUSINESS IMPACT                         │
├─────────────────────────┬─────────────────────────┬─────────────────────────┤
│    REDUCED OVERRUNS     │      WORKFORCE TIME     │     BILLING VELOCITY    │
│         12 - 18%        │         100%            │         2 - 3x          │
│ Total cost reduction    │ Eradication of ghost    │ Faster RA bill          │
│ through ledger control  │ workers via GPS         │ certification & issue   │
├─────────────────────────┼─────────────────────────┼─────────────────────────┤
│    INVENTORY LEAKAGE    │     MARGIN DEFENSE      │    COMPLIANCE RISK      │
│         NEAR 0%         │        REAL-TIME        │         ZERO            │
│ Prevention of untracked │ Actual cost vs budget   │ Automatic 30-day alerts │
│ site consumption        │ variance tracking       │ on expiring documents   │
└─────────────────────────┴─────────────────────────┴─────────────────────────┘
```

### Strategic Value Drivers

1. **Eradication of Time Fraud & Unverified Overtime:**  
   By enforcing Haversine geofencing at project coordinates, field workers cannot punch in from home or off-site locations. Overtime and work hours are programmatically calculated from punch records, preventing inflated labor costs.

2. **Absolute Inventory Integrity & Zero Negative Stock:**  
   The append-only double-entry stock ledger eliminates manual inventory manipulation. Materials cannot be issued unless they exist in the verified warehouse balance. Damaged goods are tracked separately, eliminating unexplained scrap.

3. **Protection of Tender Profit Margins:**  
   The system directly links the initial approved Quotation to the Planning Workspace and active Project WBS. Site managers can instantly identify when actual procurement rates or labor hours deviate from estimated allowances.

4. **Accelerated Cash Inflow & Shortened RA Billing Cycles:**  
   Progressive Running Account billing automates retention money calculations, tax computations, and mobilization advance deductions against certified work milestones. Billing packages with measurement details are produced in minutes instead of weeks.

5. **Proactive Cash Deficit Guarding:**  
   The Cash Control module prevents site engineers from issuing purchase orders or releasing subcontractor disbursements if the project's cumulative spending exceeds collected customer receipts, requiring explicit executive override.

6. **Executive Audit Readiness:**  
   Every login, stock posting, purchase order approval, quotation revision, invoice credit note, and customer unit transfer is permanently recorded in the system audit log, ensuring complete compliance for management and statutory auditors.

---

## 9. Role-Based Access Control (RBAC)

The PMS platform implements a strict, role-agnostic, permission-based security model. System access is governed by granular permission records (`module` + `action`) evaluated by backend Express middleware and mirrored in the frontend UI.

### 9.1 Implemented User Roles

| System Role | Functional Scope | Primary Responsibilities |
|---|---|---|
| **Super Admin** | Global Organization Administration | Full administrative authority across all modules, configuration settings, user creation, role permission mapping, and system audit logs. |
| **Admin** | Corporate Operations & Project Oversight | Full operational authority over all projects, quotations, commercial billing, customer allotments, financial P&L reporting, and budget overrides. |
| **Manager** | Project & Site Execution | Scoped access to assigned projects, WBS task management, labor work logging, material indent creation, GRN drafting, and attendance review. |
| **Employee** | Field Worker & Individual Contributor | Self-service access restricted to personal assigned tasks, mobile GPS attendance check-in/out, personal work log submissions, and profile settings. |

### 9.2 Role-versus-Module Permission Matrix

The following matrix documents module access levels across system roles, verified from the backend permission middleware (`permission.middleware.ts`) and database permission seeds:

| Functional Module | Permission Identifier | Super Admin | Admin | Manager | Employee |
|---|---|:---:|:---:|:---:|:---:|
| **Dashboard** | `dashboard:view` | Full Access | Full Access | Full Access | Scoped Personal |
| **Projects** | `projects:view` | Full Access | Full Access | Scoped / Assigned | Assigned Only |
| | `projects:create` / `update` | Full Access | Full Access | Allowed | Restricted |
| | `projects:delete` | Full Access | Full Access | Restricted | Restricted |
| **WBS & Tasks** | `tasks:view` | Full Access | Full Access | Full Access | Assigned Only |
| | `tasks:create` / `update` | Full Access | Full Access | Allowed | Restricted |
| | `tasks:assign` | Full Access | Full Access | Allowed | Restricted |
| | `tasks:delete` | Full Access | Full Access | Restricted | Restricted |
| **Attendance** | `attendance:view` | All Sites | All Sites | Assigned Sites | Self Only |
| | `attendance:create` (Punch) | Allowed | Allowed | Allowed | GPS Geofenced |
| **Quotations & Tenders** | `quotations:view` | Full Access | Full Access | Allowed | Restricted |
| | `quotations:create` / `update` | Full Access | Full Access | Allowed | Restricted |
| | `quotations:approve` | Full Access | Full Access | Restricted | Restricted |
| **Planning Workspace** | `projects:view` / `update` | Full Access | Full Access | Allowed | Restricted |
| | `projects:approve` (Baseline)| Full Access | Full Access | Restricted | Restricted |
| **Procurement & PO** | `purchase_orders:view` | Full Access | Full Access | Allowed | Restricted |
| | `purchase_orders:create` | Full Access | Full Access | Allowed (Indents) | Restricted |
| | `purchase_orders:approve` | Full Access | Full Access | Restricted | Restricted |
| | `purchase_orders:override` | Full Access | Full Access | Restricted | Restricted |
| **Goods Receipt (GRN)** | `grn:view` | Full Access | Full Access | Allowed | Restricted |
| | `grn:create` (Draft) | Full Access | Full Access | Allowed | Restricted |
| | `grn:post` (Ledger Posting)| Full Access | Full Access | Allowed (Authorized)| Restricted |
| **Stock & Inventory** | `stock:view` | All Stores | All Stores | Assigned Site Whs | Restricted |
| | `stock:adjust` / `reverse` | Full Access | Full Access | Restricted (Audit) | Restricted |
| **Material Issues** | `material_issue:create` | Full Access | Full Access | Allowed | Restricted |
| | `material_issue:consume` | Full Access | Full Access | Allowed | Restricted |
| **Labour & Contractors**| `labours:view` / `create` | Full Access | Full Access | Allowed | Restricted |
| | `labour_payments:create` | Full Access | Full Access | Restricted | Restricted |
| **Client Invoices** | `invoices:view` | Full Access | Full Access | Allowed | Restricted |
| | `invoices:create` / `update` | Full Access | Full Access | Restricted | Restricted |
| | `invoices:approve` | Full Access | Full Access | Restricted | Restricted |
| **Customers & Allotments**| `customers:manage` | Full Access | Full Access | Restricted | Restricted |
| **Site Surveys** | `site_surveys:manage` | Full Access | Full Access | Allowed | Restricted |
| **Equipment Register** | `stock:adjust` | Full Access | Full Access | Usage Logs Only | Usage Logs Only |
| **Reports Hub & P&L** | `reports:view` | All Reports | All Reports | Operational Only | Attendance Only |
| **Master Management** | `masters:manage` | Full Access | Full Access | Restricted | Restricted |
| **Settings & Audit Logs**| `settings:manage` | Full Access | Full Access | Restricted | Restricted |

---

## 10. Technology Stack & Infrastructure

The PMS platform is built on modern, cloud-native technologies chosen for stability, performance, type safety, and maintainability:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           TECHNOLOGY ARCHITECTURE                           │
├─────────────────────────────────────────────────────────────────────────────┤
│  FRONTEND PRESENTATION LAYER                                                │
│  • React.js 18.3.1 (Single Page Application via Vite 5.3.1)                 │
│  • TypeScript 5.5.2 (End-to-end interface contracts & type safety)          │
│  • Lucide-React Icons 0.395.0 + Custom Glassmorphic Responsive CSS System   │
│  • Recharts 3.10.1 (Data analytics, P&L area charts, donut graphs)          │
│  • Leaflet 1.9.4 & React-Leaflet 4.2.1 (GIS mapping & geofence setup)       │
├─────────────────────────────────────────────────────────────────────────────┤
│  BACKEND REST API & APPLICATION LAYER                                       │
│  • Node.js Engine & Express.js 4.19.2 (Layered Architecture)                │
│  • TypeScript 5.5.2 (Compiled clean execution layer)                        │
│  • Layer Pattern: Route -> Controller -> Validator -> Service -> Repository │
│  • Zod 3.23.8 (Strict schema validation on incoming JSON payloads)          │
│  • JSON Web Tokens (jsonwebtoken 9.0.2) — 15m Access Token & 7d Refresh     │
│  • Bcrypt 5.1.1 (Salt rounds = 10 for enterprise password hashing)          │
│  • Express-Rate-Limit 7.3.1 (Brute-force protection on authentication)      │
├─────────────────────────────────────────────────────────────────────────────┤
│  DATABASE & PERSISTENCE LAYER                                               │
│  • MySQL Relational Engine (InnoDB storage engine, utf8mb4 charset)         │
│  • mysql2/promise 3.11.0 (High-throughput connection pooling)               │
│  • Versioned Forward-Only SQL Migrations (`database/migrations/NNN_*.sql`)  │
│  • ACID Database Transactions (`BEGIN`, `COMMIT`, `ROLLBACK`)               │
│  • Pessimistic Row-Level Locking (`SELECT ... FOR UPDATE`)                  │
├─────────────────────────────────────────────────────────────────────────────┤
│  HOSTING, DEPLOYMENT & EXTERNAL SERVICES                                    │
│  • Cloud-Ready Docker / Render / Vercel containerized deployment            │
│  • Cross-Origin Resource Sharing (CORS) with origin validation              │
│  • Background Schedulers for automated document expiry checking             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Architectural Verification Summary
- **Zero SQL String Concatenation:** Every repository query uses parameterized prepared statements (`?` bindings), eliminating SQL injection vectors.
- **Server-Side Financial Recomputations:** Client-side tax or subtotal calculations are treated as display-only; the backend independently recalculates all invoice line items, retention deductions, and taxes before saving.
- **High Concurrency Stock Safety:** Inventory operations run inside atomic transactions with pessimistic row locks to prevent race conditions during simultaneous site receipts and issues.

---

## 11. Sectors We Serve

The PMS platform is designed to serve a broad spectrum of project-based industries:

```
┌─────────────────────────────────┬─────────────────────────────────┐
│       PRIMARY INDUSTRIES        │       SPECIALIZED SECTORS       │
├─────────────────────────────────┼─────────────────────────────────┤
│ 1. General Building & Civil     │ 5. Industrial Plants & PEB      │
│    Commercial hubs, residential │    Manufacturing units, pre-    │
│    towers, warehouses & campuses│    engineered steel buildings   │
│ 2. Infrastructure & Highways    │ 6. Real Estate Developers       │
│    Roads, bridges, water supply │    Multi-unit residential and   │
│    and public utility projects  │    commercial developments      │
│ 3. MEP & HVAC Contracting       │ 7. Logistics & Warehousing Hubs │
│    Electrical distribution,     │    Cold storages, distribution  │
│    plumbing, piping and HVAC    │    centers, and fulfillment hubs│
│ 4. Fit-Out & Interior Turnkey   │ 8. Telecom & Renewable Energy   │
│    Corporate office interiors,  │    Solar parks, wind sites, and │
│    retail spaces & hospitality  │    cellular tower installations │
└─────────────────────────────────┴─────────────────────────────────┘
```

1. **General Building & Civil Contracting:**  
   Firms executing high-rise residential towers, commercial office parks, and educational campuses requiring discipline-based WBS structures, multi-tier subcontracting, and progressive RA billing.

2. **Industrial Plants & Pre-Engineered Buildings (PEB):**  
   Contractors managing structural steel fabrication, crane erection, and concrete slab construction with heavy equipment tracking and strict material quality control.

3. **Roads, Highways & Infrastructure:**  
   Linear infrastructure projects spanning wide geographical zones, benefiting from mobile GPS-geofenced attendance and multi-store warehouse tracking.

4. **MEP (Mechanical, Electrical & Plumbing) Contractors:**  
   Specialized engineering contractors tracking extensive bills of materials, cable drums, pipe fittings, certified labor rates, and milestone inspections.

5. **Real Estate Developers & Joint Ventures:**  
   Builders managing co-owned properties with unit allotments, percentage-based customer cost allocations, and customer statement-of-account (SOA) generation.

---

## 12. Our Clients & Project References

**Unitglo Solutions Private Limited** delivers enterprise software solutions to industry leaders across industrial manufacturing, international logistics, and infrastructure sectors. The PMS and associated audit/workforce platforms are validated through real-world commercial engagements:

| Client Organization | Industry Sector | Geographic Footprint | Scope of Solution Implemented |
|---|---|---|---|
| **FM Logistic India** | Contract Logistics & Multi-Site Warehousing | Pan-India Logistics Hubs | Deployed enterprise digital inspection, HSE safety audit platforms, and facility compliance management systems. |
| **Alfa Laval** | Heavy Industrial Manufacturing & Engineering | Global / India Operations | Implemented digital shop-floor compliance tracking, safety walkthroughs, and operational governance tools. |
| **Pune Logistics & Warehousing Pvt. Ltd.** | Industrial Warehousing Infrastructure | Chakan Industrial Zone, Pune | Deployed PMS for logistics park construction, contractor labor management, material receiving, and client RA billing. |
| **Brooks Manufacturing** | Industrial Engineering & Fabrication | Pune Industrial Belt | Implemented project registration, engineering discipline allocation, contractor work logging, and workforce attendance tracking. |
| **Spireleap** | Engineering Consulting & Project Contracting | Western India Operations | Integrated project scheduling, resource planning, and timesheet governance modules. |
| **Unitglo Internal Operations** | Enterprise Software & Cloud Engineering | Headquarters & Client Sites | Deployed PMS for software delivery tracking, digital asset planning, resource utilization, and client billing milestones. |

---

## 13. Why Choose Unitglo Solutions Pvt. Ltd.?

**Unitglo Solutions Private Limited** is an innovative enterprise software engineering and digital transformation company dedicated to building robust, high-availability software platforms that solve complex industrial and business challenges.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    WHY PARTNER WITH UNITGLO SOLUTIONS                       │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ Proven Industrial Track Record│ Trusted by multinational logistics giants   │
│                               │ (FM Logistic) and engineering conglomerates │
│                               │ (Alfa Laval) for critical operations.       │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ Domain-Specific Engineering   │ Software built from ground-level field      │
│                               │ insights—not generic, one-size-fits-all CRM │
│                               │ templates.                                  │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ Enterprise Security & Quality │ Rigorous coding standards: Zod validation,  │
│                               │ parameterized SQL, bcrypt, and JWT auth.    │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ Complete Source Transparency  │ Clean, modular, well-documented TypeScript   │
│                               │ codebase with versioned schema migrations.  │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ Flexible Cloud or On-Premise  │ Deploy on private cloud, hybrid VPC, or     │
│                               │ self-hosted enterprise servers with ease.   │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ Dedicated Implementation SLA  │ Direct engineering support, customized      │
│                               │ onboarding, and rapid enhancement cycles.   │
└───────────────────────────────┴─────────────────────────────────────────────┘
```

### 13.1 Technical Leadership & Customization Capabilities
- **Bespoke Enterprise Customization:**  
  Unitglo provides deep architectural customization, enabling firms to modify workflow stages, create custom tax structures, adapt specialized billing schedules, or integrate third-party ERP platforms (SAP, Oracle, Tally, Microsoft Dynamics).
- **Modern, Extensible Tech Stack:**  
  Built with standard React.js, Node.js, and MySQL—free from obscure proprietary runtimes—ensuring long-term maintainability and cost efficiency.
- **Dedicated Implementation & Training:**  
  Unitglo partners with client leadership throughout the onboarding journey, providing data migration support, site supervisor mobile training, and executive reporting setup.

---

### Corporate Contact & Demonstration Inquiries

For live product demonstrations, enterprise licensing, or technical architecture inquiries, please contact Unitglo Solutions Private Limited:

| Contact Channel | Details |
|---|---|
| **Corporate Entity** | Unitglo Solutions Private Limited |
| **Registered Office** | Sai Samarth Heights, Mohan Nagar, Chinchwad, Pune – 411019, Maharashtra, India |
| **Official Website** | [www.unitglo.com](https://www.unitglo.com) |
| **Sales & Enterprise Inquiries**| [sales@unitglo.com](mailto:sales@unitglo.com) |
| **Executive Contact** | Akash Kulkarni: `+91 73875 11539` \| `+91 80559 06166` |

---
*© 2026 Unitglo Solutions Private Limited. All rights reserved. No part of this document may be reproduced, distributed, or transmitted in any form without prior written permission.*

