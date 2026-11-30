# GSD Current Project State

> Tracked by GSD (Get Shit Done) Engine
> Project: Project Management System & Workforce ERP (PMS)
> Last Updated: 2026-11-27

## 1. Project Health & Baseline Status

- **Architecture Health:** Stable and active
- **Database Schema:** 147 versioned forward-only idempotent migrations
- **Frontend Build Status:** Operational (React 18 + Vite)
- **Backend API Status:** Operational (Express + MySQL2)
- **Active Governance Document:** `AGENTS.md` (Non-Negotiable Rules: Material & Procurement Module)

---

## 2. Active Milestones & Workstreams

| Milestone / Module | Status | Notes |
|---|---|---|
| **M1: Core ERP & Multi-Customer Architecture** | Completed | Multi-client allocation, Customer portal, and JWT RBAC verified. |
| **M2: Quotations & Advanced Letterheads** | Completed | Dynamic Wave templates, payment slabs, country configurations operational. |
| **M3: Progressive Demands & Invoicing** | Completed | RA billing, Tax calculations (GST/VAT), Customer Receipt Vouchers active. |
| **M4: Workforce Attendance & Site Survey QC** | Completed | GPS geofencing, photo uploads, and task completion logs active. |
| **M5: Material & Procurement Module** | In Progress (Phase 0 Complete) | Governed strictly by `AGENTS.md` rules. |

---

## 3. Active Constraints & Non-Negotiables (from `AGENTS.md`)

1. **Phase 0 Approval Gate:** Analysis first; wait for user approval before writing code.
2. **Reuse, Don't Duplicate:** Extend existing tables (`materials`, `vendors`, `purchase_orders`, `goods_receipt_notes`, `project_materials`, `invoice_items`).
3. **Single Stock Mechanism:** Single append-only `stock_ledger` via `StockService.post()`.
4. **Computed Stock:** Never store raw editable remaining stock; compute dynamically.
5. **No Negative Stock:** Strict `SELECT ... FOR UPDATE` row locking; HTTP 409 Conflict on overdraft.
6. **Idempotent Posting:** GRN `draft` -> `posted` transaction check prevents double posting.
7. **Forward-Only Migrations:** `database/migrations/NNN_*.sql`. No `DROP TABLE`. Convert MyISAM to InnoDB.
8. **Role-Agnostic RBAC:** Use permission codes (`purchase_orders`, `grn`, `stock`, `material_issue`).
