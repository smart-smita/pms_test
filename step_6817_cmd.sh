cat << 'EOF' > /tmp/generate_doc_pdf.py
import os, base64, subprocess

html_path = '/Applications/XAMPP/xamppfiles/htdocs/pms_test/docs/PMS_Product_Documentation.html'
pdf_path = '/Applications/XAMPP/xamppfiles/htdocs/pms_test/docs/PMS_Product_Documentation.pdf'
screenshots_dir = '/Applications/XAMPP/xamppfiles/htdocs/pms_test/docs/screenshots'

def img_b64(filename):
    path = os.path.join(screenshots_dir, filename)
    if os.path.exists(path):
        ext = filename.split('.')[-1]
        mime = 'image/png' if ext == 'png' else 'image/jpeg'
        with open(path, 'rb') as f:
            data = base64.b64encode(f.read()).decode('utf-8')
        return f'data:{mime};base64,{data}'
    return ''

# Map real images
img_01 = img_b64('01_sidebar_navigation_and_dashboard.png')
img_02 = img_b64('21_project_workspace_invoices_tab.png')
img_03 = img_b64('23_planning_currency_aed_handling.jpg')
img_04 = img_b64('14_manage_project_work_task_progress.jpg')
img_05 = img_b64('12_task_management_planned_vs_actual_hours.jpg')
img_06 = img_b64('02_quotation_template_builder_wave.png')
img_07 = img_b64('07_planning_3way_costing_parity_header.jpg')
img_08 = img_b64('08_planning_payment_slabs_base_vs_billed.jpg')
img_09 = img_b64('05_quotation_payment_slabs_milestones.jpg')
img_10 = img_b64('16_site_survey_form_photo_and_pdf_upload.jpg')
img_11 = img_b64('15_log_working_hours_multi_employee.jpg')
img_12 = img_b64('06_planning_discipline_working_days_calc.jpg')
img_13 = img_b64('17_generate_demand_and_invoice_modal.jpg')
img_14 = img_b64('24_costing_discipline_and_milestones_parity.jpg')

logo_svg = '''<div class="logo-box">
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style="vertical-align: middle; margin-right: 6px;">
    <rect x="1" y="1" width="9" height="22" rx="2" fill="#0284c7"/>
    <rect x="14" y="1" width="9" height="9" rx="2" fill="#0284c7"/>
    <rect x="14" y="14" width="9" height="9" rx="2" fill="#0f172a"/>
  </svg>
  <div style="display: inline-block; vertical-align: middle; line-height: 1.1;">
    <span style="font-size: 11pt; font-weight: 900; color: #0f172a; letter-spacing: 0.5px; display: block;">UNITGLO</span>
    <span style="font-size: 7.5pt; font-weight: 600; color: #0f172a; letter-spacing: 1.5px; display: block;">SOLUTIONS</span>
  </div>
</div>'''

def header_bar():
    return f'''<div class="page-top-header">{logo_svg}</div>'''

def footer_bar(page_num):
    return f'''<div class="page-bottom-footer">
      <span>Product Documentation | Page {page_num}</span>
      <span style="font-weight: 700; color: #15803d;">www.unitglo.com</span>
    </div>'''

html = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>PMS Product Documentation - Unitglo Solutions Pvt. Ltd.</title>
<style>
  @page {{
    size: 210mm 297mm;
    margin: 10mm 12mm 12mm 12mm;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    background: #ffffff;
    line-height: 1.35;
    font-size: 8pt;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}

  .doc-page {{
    width: 186mm;
    height: 275mm;
    position: relative;
    page-break-after: always;
    page-break-inside: avoid;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding-bottom: 2mm;
  }}
  .doc-page:last-child {{ page-break-after: auto; }}

  .page-top-header {{
    display: flex;
    justify-content: flex-end;
    align-items: center;
    height: 12mm;
    margin-bottom: 2mm;
  }}
  .page-bottom-footer {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 7pt;
    color: #64748b;
    border-top: 1px solid #e2e8f0;
    padding-top: 2mm;
    height: 8mm;
  }}

  .logo-box {{
    display: flex;
    align-items: center;
  }}

  /* Green Headings */
  h2.sec-heading {{
    color: #15803d;
    font-size: 11pt;
    font-weight: 800;
    margin: 6px 0 4px 0;
    display: flex;
    align-items: center;
    letter-spacing: -0.2px;
  }}
  p.sec-sub {{
    color: #475569;
    font-size: 7.5pt;
    margin: 0 0 6px 0;
    line-height: 1.3;
  }}

  /* Banner on Page 1 */
  .dark-hero-banner {{
    background: #0a192f;
    color: #ffffff;
    padding: 14px 18px;
    border-radius: 4px;
    margin-bottom: 8px;
  }}
  .dark-hero-banner h1 {{
    font-size: 24pt;
    font-weight: 900;
    margin: 0;
    letter-spacing: 0.5px;
  }}
  .dark-hero-banner .hero-sub {{
    font-size: 9pt;
    color: #cbd5e1;
    margin: 4px 0 8px 0;
    font-weight: 400;
  }}
  .dark-hero-banner .hero-footer-bar {{
    font-size: 6.5pt;
    color: #38bdf8;
    letter-spacing: 1.2px;
    font-weight: 700;
    text-transform: uppercase;
  }}

  /* Tables */
  table.pms-table {{
    width: 100%;
    border-collapse: collapse;
    margin: 4px 0 8px 0;
    font-size: 7.2pt;
  }}
  table.pms-table th, table.pms-table td {{
    border: 1px solid #cbd5e1;
    padding: 3.5px 6px;
    text-align: left;
    vertical-align: top;
  }}
  table.pms-table th {{
    background: #0f172a;
    color: #ffffff;
    font-weight: 700;
    font-size: 7pt;
    letter-spacing: 0.2px;
  }}
  table.pms-table tr:nth-child(even) {{ background: #f8fafc; }}

  /* Metric stats */
  .stat-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 8px;
    margin: 6px 0;
  }}
  .stat-card {{
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-radius: 4px;
    padding: 6px 8px;
    display: flex;
    align-items: center;
  }}
  .stat-number {{
    font-size: 16pt;
    font-weight: 900;
    color: #15803d;
    margin-right: 8px;
    line-height: 1;
  }}
  .stat-label {{
    font-size: 6.8pt;
    color: #166534;
    font-weight: 600;
    line-height: 1.2;
  }}

  /* Quote banner */
  .quote-bar {{
    background: #f8fafc;
    border-left: 3px solid #16a34a;
    padding: 5px 10px;
    font-size: 7.8pt;
    font-style: italic;
    color: #166534;
    font-weight: 600;
    margin: 5px 0;
  }}

  /* Cards Grids */
  .grid-2x2 {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    margin: 6px 0;
  }}
  .grid-3x2 {{
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 6px;
    margin: 6px 0;
  }}
  .grid-4x2 {{
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 1fr;
    gap: 5px;
    margin: 5px 0;
  }}

  .pms-card {{
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 3px;
    padding: 6px 8px;
  }}
  .pms-card.border-green {{ border-top: 2.5px solid #16a34a; }}
  .pms-card.border-red {{ border-top: 2.5px solid #dc2626; }}
  .pms-card.border-blue {{ border-top: 2.5px solid #0284c7; }}

  .card-title {{
    font-size: 7.8pt;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 2px;
  }}
  .card-text {{
    font-size: 6.8pt;
    color: #475569;
    line-height: 1.25;
  }}

  /* Screenshot Card Frame */
  .screen-frame {{
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 4px;
    padding: 6px 8px;
    margin-bottom: 6px;
  }}
  .screen-header-row {{
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-bottom: 3px;
  }}
  .screen-name {{
    font-size: 8.2pt;
    font-weight: 800;
    color: #15803d;
  }}
  .screen-route {{
    font-size: 6.8pt;
    color: #64748b;
    font-family: monospace;
  }}
  .screen-img-box {{
    width: 100%;
    height: 52mm;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 3px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 2px 0 4px 0;
  }}
  .screen-img-box img {{
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: #ffffff;
  }}
  .screen-caption {{
    font-size: 6.8pt;
    color: #334155;
    line-height: 1.25;
  }}
  .screen-caption strong {{
    color: #15803d;
  }}

  /* Callout box */
  .callout-box {{
    background: #f0fdf4;
    border-left: 3px solid #16a34a;
    padding: 6px 10px;
    margin: 6px 0;
    border-radius: 0 4px 4px 0;
    font-size: 7.2pt;
    color: #166534;
  }}

  /* Demo Box on Page 11 */
  .demo-cta-box {{
    background: #0a192f;
    color: #ffffff;
    padding: 14px 16px;
    border-radius: 4px;
    margin: 8px 0;
  }}
  .demo-cta-title {{
    font-size: 14pt;
    font-weight: 800;
    margin-bottom: 2px;
  }}
  .demo-cta-sub {{
    font-size: 7.5pt;
    color: #94a3b8;
    margin-bottom: 10px;
  }}
  .demo-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    background: rgba(255,255,255,0.06);
    padding: 10px;
    border-radius: 4px;
  }}
  .demo-item-label {{
    font-size: 6.5pt;
    text-transform: uppercase;
    color: #38bdf8;
    font-weight: 700;
  }}
  .demo-item-val {{
    font-size: 8pt;
    color: #ffffff;
    font-weight: 600;
  }}
</style>
</head>
<body>

<!-- ================================= PAGE 1 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <div class="dark-hero-banner">
      <h1>PMS</h1>
      <div class="hero-sub">Project Management System &amp; Workforce ERP | Plan. Execute. Control.</div>
      <div class="hero-footer-bar">PRODUCT DOCUMENTATION • PRESENTED BY UNITGLO SOLUTIONS PRIVATE LIMITED</div>
    </div>

    <table class="pms-table" style="margin-bottom: 6px;">
      <tr><th style="width: 25%;">Document Property</th><th>Specification</th></tr>
      <tr><td><strong>Product</strong></td><td>PMS (Project Management System &amp; Workforce ERP) — v2.5.0, Enterprise Architecture Build</td></tr>
      <tr><td><strong>Vendor</strong></td><td>Unitglo Solutions Private Limited</td></tr>
      <tr><td><strong>Audience</strong></td><td>Client demonstrations, stakeholder reviews, sales proposals and technical onboarding</td></tr>
      <tr><td><strong>Live Demo</strong></td><td>https://pms-test-tau.vercel.app/</td></tr>
      <tr><td><strong>Document Version</strong></td><td>2.5.0 | Release 2026 | Confidential &amp; Proprietary</td></tr>
    </table>

    <h2 class="sec-heading">1. Executive Overview</h2>
    <p style="font-size: 7.2pt; margin: 0 0 4px 0; color: #334155;">
      PMS is an <strong>integrated, enterprise-grade cloud platform</strong> for construction, infrastructure, real estate, civil contracting and industrial project organizations. It replaces paper registers, WhatsApp updates, standalone accounting tools and disconnected Excel sheets with one governed digital system.
    </p>
    <p style="font-size: 7.2pt; margin: 0 0 4px 0; color: #334155;">
      Execution success rests on three linked vectors — <strong>Time</strong> (schedule &amp; workforce), <strong>Material</strong> (procurement &amp; stock) and <strong>Money</strong> (budget, billing &amp; cash flow). PMS keeps all three in a single source of truth across the project lifecycle.
    </p>

    <div class="quote-bar">“Plan with confidence. Execute with proof. Control every rupee.”</div>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-number">15</div>
        <div class="stat-label">Integrated modules: planning to P&amp;L;</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">14</div>
        <div class="stat-label">Core screens, each fully documented</div>
      </div>
      <div class="stat-card">
        <div class="stat-number">4</div>
        <div class="stat-label">Permission-based roles: Super Admin to Employee</div>
      </div>
    </div>

    <div class="grid-2x2">
      <div class="pms-card border-green">
        <div class="card-title">Project 360° Visibility</div>
        <div class="card-text">Discipline breakdown, task velocity, GPS-verified hours, material use, contractor claims and billing in one dashboard.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Stock &amp; Cost Governance</div>
        <div class="card-text">Immutable, append-only stock ledger that blocks manual edits and negative inventory via row-level locks.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Geofenced Accountability</div>
        <div class="card-text">Haversine GPS geofencing: billable hours recorded only when physically within authorized project perimeter.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Financial &amp; Cash Discipline</div>
        <div class="card-text">Earned value, progressive RA billing, retention tracking and cash-deficit disbursement guards.</div>
      </div>
    </div>

    <h2 class="sec-heading" style="margin-top: 6px;">2. The Challenge: The Old Way</h2>
    <p class="sec-sub">Project execution is high-risk, geographically dispersed and volatile. Disconnected tools create blind spots, delayed decisions, cost overruns and dispute-prone billing.</p>

    <div class="grid-3x2">
      <div class="pms-card border-red">
        <div class="card-title">Ghost Labour</div>
        <div class="card-text">Paper registers and static biometrics allow proxy punching and unverified overtime claims.</div>
      </div>
      <div class="pms-card border-red">
        <div class="card-title">Uncontrolled Procurement</div>
        <div class="card-text">Local buying without POs; GRNs filed days late; untracked stock and scrap leakages.</div>
      </div>
      <div class="pms-card border-red">
        <div class="card-title">Quotation vs Execution Drift</div>
        <div class="card-text">Estimates are not linked to execution, so rates and labor drift past tender margin.</div>
      </div>
      <div class="pms-card border-red">
        <div class="card-title">Cash Flow Mismatch</div>
        <div class="card-text">Slow RA bill collation while material and contractor spend drains working capital.</div>
      </div>
      <div class="pms-card border-red">
        <div class="card-title">Multi-Customer Complexity</div>
        <div class="card-text">Unit splits, payment schedules and agreement values cause reconciliation disputes.</div>
      </div>
      <div class="pms-card border-red">
        <div class="card-title">Expiring Compliance</div>
        <div class="card-text">Permits, insurance and certificates lapse unnoticed, risking regulatory stoppage.</div>
      </div>
    </div>
  </div>
  {footer_bar(1)}
</div>

<!-- ================================= PAGE 2 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading">3. Our Solution: The Smarter Way</h2>
    <p class="sec-sub">PMS standardizes every phase — <strong>Plan &amp; Estimate, Execute, and Control &amp; Audit</strong> — on one role-governed platform.</p>

    <div class="grid-3x2">
      <div class="pms-card border-green">
        <div class="card-title">Pre-Execution Planning Engine</div>
        <div class="card-text">Site surveys and multi-tier quotations feed the Planning Workspace for critical-path scheduling and budget baselining.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Project 360° Workspace</div>
        <div class="card-text">Discipline tree, tasks, timesheets, surveys, materials, contractors, Gantt, invoices and unit allotments in one hub.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Immutable Stock Ledger</div>
        <div class="card-text">Every receipt, issue, return, damage and transfer is atomic, row-locked and can never go negative.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">GPS-Geofenced Workforce</div>
        <div class="card-text">Punches are tagged inside or outside_area; direct staff and contractor gangs tracked to task output.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Financial Governance</div>
        <div class="card-text">RA and milestone billing, retention, tax withholding and a Cash Control Engine before disbursement.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Compliance &amp; Expiry Engine</div>
        <div class="card-text">A background daemon alerts at 30, 15 and 7 days before statutory document expiry.</div>
      </div>
    </div>

    <h2 class="sec-heading" style="margin-top: 8px;">4. Core Capabilities</h2>
    <table class="pms-table">
      <thead>
        <tr><th style="width: 25%;">Capability</th><th style="width: 50%;">What it does</th><th style="width: 25%;">Business impact</th></tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Discipline Planning &amp; Tasks</strong></td>
          <td>Discipline → Sub-discipline → Level → Task hierarchy, Discipline templates, milestones, FS/SS dependencies, Gantt.</td>
          <td>Prevents schedule overruns; coordinates multi-trade work.</td>
        </tr>
        <tr>
          <td><strong>Quotation &amp; Cost Estimation</strong></td>
          <td>Multi-tier estimates (materials, labour, equipment, overheads, contingency, margin), tax rules, Wave/Modern PDF, quote-to-project.</td>
          <td>Secures margins at bid stage.</td>
        </tr>
        <tr>
          <td><strong>Planning Workspace</strong></td>
          <td>Simulation, resource conflict checks, 3-way costing parity enforcement, working days auto-calculation (6-day week, 8 hrs/day).</td>
          <td>No execution before feasibility is proven.</td>
        </tr>
        <tr>
          <td><strong>Field Workforce &amp; GPS Punch</strong></td>
          <td>Browser GPS check-in/out, Haversine radius check, duplicate-session block, timesheets, hour recompute.</td>
          <td>Eliminates time fraud and proxy punching.</td>
        </tr>
        <tr>
          <td><strong>Labour &amp; Contractors</strong></td>
          <td>Gang registration, trade classes, daily work logs with physical output units, rate cards, muster rolls, payment itemization.</td>
          <td>Accurate piece-rate and daily-wage reconciliation.</td>
        </tr>
        <tr>
          <td><strong>Procurement &amp; Requisition</strong></td>
          <td>Indents linked to tasks, multi-level approvals, purchase recommendations, rate comparison, PO generation.</td>
          <td>Stops unauthorized local buying.</td>
        </tr>
        <tr>
          <td><strong>Warehouse &amp; Stock Ledger</strong></td>
          <td>Append-only ledger, multi-store balances, reserved vs available, row locks, damage, transfers, returns.</td>
          <td>Zero negative stock; full traceability.</td>
        </tr>
        <tr>
          <td><strong>GRN &amp; Quality Control</strong></td>
          <td>Draft GRN, challan &amp; vehicle check, accept/reject, idempotent ledger posting, debit-note link.</td>
          <td>Only verified material enters the books.</td>
        </tr>
        <tr>
          <td><strong>Supplier Invoices &amp; 3-Way Match</strong></td>
          <td>Vendor invoices matched against PO and GRN lines, tax breakdown, document attachments, payment status.</td>
          <td>Prevents double billing and rate variances.</td>
        </tr>
        <tr>
          <td><strong>Client Invoicing &amp; Progressive RA</strong></td>
          <td>Progressive RA bills, milestone schedules, completion certificates, retention deductions, credit notes, receipts.</td>
          <td>Faster cash inflow, fewer disputes.</td>
        </tr>
        <tr>
          <td><strong>Customer Unit Allocation</strong></td>
          <td>Multi-customer allotment, unit no., area, ownership %, agreement value, installment milestones, SOA.</td>
          <td>Clear accounting for co-investors.</td>
        </tr>
        <tr>
          <td><strong>Site Surveys &amp; Photos</strong></td>
          <td>Discipline-tagged photo evidence, measurement notes, branded survey report PDF (Doc No. PLN-03-F04).</td>
          <td>Photographic proof of progress unlocking demands.</td>
        </tr>
        <tr>
          <td><strong>Equipment &amp; Machinery</strong></td>
          <td>Owned and hired fleet, rental rates, operating/fuel hours, utilization metrics.</td>
          <td>Cuts idle-machine billing.</td>
        </tr>
        <tr>
          <td><strong>Financial P&amp;L &amp; Cash Control</strong></td>
          <td>Live project P&amp;L, cost recognition against stock ledger actuals, cash-deficit blocking, invoice aging.</td>
          <td>Protects working capital.</td>
        </tr>
      </tbody>
    </table>
  </div>
  {footer_bar(2)}
</div>

<!-- ================================= PAGE 3 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading">5. Screens &amp; Layouts</h2>
    <div class="callout-box" style="margin-bottom: 8px;">
      Each frame below displays live application screens from <strong>https://pms-test-tau.vercel.app/</strong> with verified operational workflows. All commercial figures, currencies (AED/INR), budgets, and tax rates are dynamic user-configured operational values per project.
    </div>

    <!-- Screen 1 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 1 &nbsp;Executive Management Dashboard</span>
        <span class="screen-route">Route: /dashboard | File: Dashboard.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_01}" alt="Screen 1"></div>
      <div class="screen-caption">
        <strong>Figure 1: Executive Management Dashboard</strong> — Leadership's operational pulse: KPI cards (active projects, on-site attendance, open tasks, monthly billing), billings-vs-spending charts and live geofence compliance across all sites.
      </div>
    </div>

    <!-- Screen 2 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 2 &nbsp;Project 360° Workspace &amp; Navigation Hub</span>
        <span class="screen-route">Route: /project/workspace/:projectId/:tab | File: ProjectWorkspace.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_02}" alt="Screen 2"></div>
      <div class="screen-caption">
        <strong>Figure 2: Project 360° Workspace &amp; Navigation Hub</strong> — The unified hub for a project: a persistent header (budget, client, timeline, completion) and an 11-tab sub-navigation covering Discipline, tasks, materials, labour, surveys, Gantt, billing and customer units.
      </div>
    </div>

    <!-- Screen 3 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 3 &nbsp;Project Registration &amp; Setup Form</span>
        <span class="screen-route">Route: /projects/create | File: ProjectForm.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_03}" alt="Screen 3"></div>
      <div class="screen-caption">
        <strong>Figure 3: Project Registration &amp; Setup Form</strong> — Captures identity, commercial budget, customer mapping and spatial coordinates. An interactive Leaflet map sets the site latitude/longitude and authorized punch-in radius.
      </div>
    </div>
  </div>
  {footer_bar(3)}
</div>

<!-- ================================= PAGE 4 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading" style="margin-bottom: 6px;">5. Screens &amp; Layouts (Continued)</h2>

    <!-- Screen 4 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 4 &nbsp;Discipline Breakdown Structure &amp; Discipline Tree</span>
        <span class="screen-route">Route: /project/workspace/:id/manage-work | File: ManageWorkTab.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_04}" alt="Screen 4"></div>
      <div class="screen-caption">
        <strong>Figure 4: Discipline Breakdown Structure &amp; Discipline Tree</strong> — Hierarchy of work by discipline (Civil, Structural, Electrical, Mechanical, HVAC) showing estimated vs actual hours, material needs and progress roll-ups.
      </div>
    </div>

    <!-- Screen 5 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 5 &nbsp;Task Management &amp; Worker Allocation</span>
        <span class="screen-route">Route: /project/workspace/:id/tasks | File: Tasks.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_05}" alt="Screen 5"></div>
      <div class="screen-caption">
        <strong>Figure 5: Task Management &amp; Worker Allocation</strong> — Day-to-day site execution. Tasks link to Discipline nodes and are assigned to employees or contractor gangs, with automatic indicators: extra-hours-logged, exceeding-estimate, delayed.
      </div>
    </div>

    <!-- Screen 6 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 6 &nbsp;Quotation Builder &amp; Cost Sheet (Wave Template)</span>
        <span class="screen-route">Route: /quotations/create | File: QuotationForm.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_06}" alt="Screen 6"></div>
      <div class="screen-caption">
        <strong>Figure 6: Quotation Builder &amp; Cost Sheet</strong> — Estimators build tenders with BOQ, material takeoff, trade-wise labour, tax rules and terms templates. Approved quotations convert to projects and planning baselines in one click.
      </div>
    </div>
  </div>
  {footer_bar(4)}
</div>

<!-- ================================= PAGE 5 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading" style="margin-bottom: 6px;">5. Screens &amp; Layouts (Continued)</h2>

    <!-- Screen 7 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 7 &nbsp;Planning Workspace &amp; 3-Way Costing Parity</span>
        <span class="screen-route">Route: /planning/workspace/:id | File: PlanningWorkspace.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_07}" alt="Screen 7"></div>
      <div class="screen-caption">
        <strong>Figure 7: Planning Workspace &amp; Costing Parity</strong> — A staging area before live execution: enforces Discipline Budget = Tasks Budget = Slabs Base Total, verifies resources, runs constraint validation and compares revisions.
      </div>
    </div>

    <!-- Screen 8 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 8 &nbsp;Payment Slabs Schedule — Base Budget vs Billed Total</span>
        <span class="screen-route">Route: /planning/workspace/:id/slabs | File: PlanningPaymentSlabsTab.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_08}" alt="Screen 8"></div>
      <div class="screen-caption">
        <strong>Figure 8: Payment Slabs &amp; Milestone Breakdown</strong> — Itemizes milestone percentages, Base Budgets, statutory taxes, discounts, and Billed Totals, verifying 100% parity with the overall project discipline budget.
      </div>
    </div>

    <!-- Screen 9 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 9 &nbsp;Quotation Payment Slabs &amp; Milestones Configuration</span>
        <span class="screen-route">Route: /quotations/create | File: QuotationForm.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_09}" alt="Screen 9"></div>
      <div class="screen-caption">
        <strong>Figure 9: Milestone Payment Slabs Configuration</strong> — Configures client milestone billing stages (Advance, Mobilization, Execution Slabs, Handover). The system strictly enforces that milestone percentages total 100.0%.
      </div>
    </div>
  </div>
  {footer_bar(5)}
</div>

<!-- ================================= PAGE 6 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading" style="margin-bottom: 6px;">5. Screens &amp; Layouts (Continued)</h2>

    <!-- Screen 10 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 10 &nbsp;Site Survey Photographic &amp; PDF Inspection Upload</span>
        <span class="screen-route">Route: /project/workspace/:id/site-surveys | File: SiteSurveysTab.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_10}" alt="Screen 10"></div>
      <div class="screen-caption">
        <strong>Figure 10: Site Survey Photographic Inspection</strong> — Captures geocoded site survey photos, inspection notes, physical measurements, and generates certified survey PDFs (Doc No. PLN-03-F04) required for demand generation.
      </div>
    </div>

    <!-- Screen 11 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 11 &nbsp;Multi-Employee Working Hours Logging Modal</span>
        <span class="screen-route">Route: /project/workspace/:id/manage-work | File: ManageWorkTab.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_11}" alt="Screen 11"></div>
      <div class="screen-caption">
        <strong>Figure 11: Multi-Employee Working Hours Logging</strong> — Enables site supervisors to select multiple employees in a single screen, logging work dates, task references, and hours worked with automatic progress recalculation.
      </div>
    </div>

    <!-- Screen 12 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 12 &nbsp;Planning Working Days Auto-Calculation</span>
        <span class="screen-route">Route: /planning/workspace/:id | File: PlanningWorkspace.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_12}" alt="Screen 12"></div>
      <div class="screen-caption">
        <strong>Figure 12: Working Days &amp; Planned Hours Auto-Calculation</strong> — Calculates working days and planned hours using a 6-day work week and 8 working hours/day formula across discipline scopes.
      </div>
    </div>
  </div>
  {footer_bar(6)}
</div>

<!-- ================================= PAGE 7 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading" style="margin-bottom: 6px;">5. Screens &amp; Layouts (Continued)</h2>

    <!-- Screen 13 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 13 &nbsp;Progressive RA Invoicing &amp; Demand Billing</span>
        <span class="screen-route">Route: /invoices | File: Invoices.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_13}" alt="Screen 13"></div>
      <div class="screen-caption">
        <strong>Figure 13: Progressive RA Invoicing &amp; Demand Modal</strong> — Generates Running Account bills against certified milestones with retention, mobilization recovery and statutory taxes, tracked from draft to full settlement.
      </div>
    </div>

    <!-- Screen 14 -->
    <div class="screen-frame">
      <div class="screen-header-row">
        <span class="screen-name">Screen 14 &nbsp;Project Profit &amp; Loss Report</span>
        <span class="screen-route">Route: /reports/project-profit-loss | File: ProjectProfitLossReport.tsx</span>
      </div>
      <div class="screen-img-box"><img src="{img_14}" alt="Screen 14"></div>
      <div class="screen-caption">
        <strong>Figure 14: Project Profit &amp; Loss Report</strong> — Compares certified billings against actual cost from the stock ledger, timesheets, contractor payments and equipment logs, with receivables and collections.
      </div>
    </div>

    <h2 class="sec-heading" style="margin-top: 8px;">6. How PMS Works: From Tender to Closeout</h2>
    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 4px;">
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">STAGE 1</div>
        <div class="card-title" style="font-size: 7pt;">Opportunity &amp; Estimation</div>
        <div class="card-text" style="font-size: 6.2pt;">Site survey, itemized quotation, margin review and approval.</div>
      </div>
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">→ STAGE 2</div>
        <div class="card-title" style="font-size: 7pt;">Pre-Execution Planning</div>
        <div class="card-text" style="font-size: 6.2pt;">3-Way Parity match, working days, and automated validation.</div>
      </div>
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">→ STAGE 3</div>
        <div class="card-title" style="font-size: 7pt;">Project Launch</div>
        <div class="card-text" style="font-size: 6.2pt;">Baseline initializes workspace, unit allotments and geofence.</div>
      </div>
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">→ STAGE 4</div>
        <div class="card-title" style="font-size: 7pt;">Site Execution</div>
        <div class="card-text" style="font-size: 6.2pt;">Task assignment, GPS check-in and daily gang labour logs.</div>
      </div>
    </div>
    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-bottom: 6px;">
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">STAGE 5</div>
        <div class="card-title" style="font-size: 7pt;">Procurement &amp; Inventory</div>
        <div class="card-text" style="font-size: 6.2pt;">Indent → PO → GRN QC → append-only ledger → issue to task.</div>
      </div>
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">→ STAGE 6</div>
        <div class="card-title" style="font-size: 7pt;">Billing &amp; Cash Control</div>
        <div class="card-text" style="font-size: 6.2pt;">Certified photographic RA bills; funds checked before disbursement.</div>
      </div>
      <div class="pms-card border-blue" style="padding: 4px 6px;">
        <div style="font-size: 6.5pt; font-weight: 800; color: #0284c7;">→ STAGE 7</div>
        <div class="card-title" style="font-size: 7pt;">Audit &amp; Closeout</div>
        <div class="card-text" style="font-size: 6.2pt;">P&amp;L, aging, and complete audit trail for executive review.</div>
      </div>
    </div>

    <div class="callout-box" style="margin: 0; padding: 4px 8px; font-size: 6.8pt;">
      <strong>Zero blind spots:</strong> every GPS punch, GRN posting, PO approval, quotation revision, credit note and unit transfer is permanently recorded in the audit log.
    </div>
  </div>
  {footer_bar(7)}
</div>

<!-- ================================= PAGE 8 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading">7. Platform Modules</h2>
    <table class="pms-table" style="font-size: 6.8pt;">
      <thead>
        <tr><th>Module</th><th>Submodules</th><th>Key capabilities</th><th>Deliverable</th><th>Depends on</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>1. Project Management</strong></td><td>Project 360 Hub, Registry, Geofence Config, Workspace Tabs</td><td>Project oversight, coordinate boundaries, budget thresholds</td><td>Master project record, geofence, portfolio dashboard</td><td>Customers, Masters</td></tr>
        <tr><td><strong>2. Discipline &amp; Tasks</strong></td><td>Discipline Tree, Task Manager, Templates, Gantt</td><td>Multi-level breakdown, milestones, worker assignments</td><td>Discipline hierarchy, schedules, milestone alerts</td><td>Projects, Employees, Labours</td></tr>
        <tr><td><strong>3. Pre-Execution Planning</strong></td><td>Planning Workspace, Resource Checker, Cost Parity, Revisions</td><td>3-way parity constraint validation, schedule recalculation</td><td>Validated baseline, revision logs</td><td>Quotations, Discipline, Materials</td></tr>
        <tr><td><strong>4. Quotation &amp; Tendering</strong></td><td>Quotation Form, Cost Sheet, Terms, PDF Dispatcher</td><td>BOQ estimation, markups, branded Wave/Modern proposals</td><td>Quotation PDF, email, budget model</td><td>Customers, Taxes, Materials</td></tr>
        <tr><td><strong>5. Workforce &amp; Attendance</strong></td><td>GPS Attendance, Geofence Engine, Timesheets</td><td>GPS check-in/out, radius checks, rate application</td><td>Geofenced time cards, timesheets</td><td>Projects, Tasks, Employees</td></tr>
        <tr><td><strong>6. Labour &amp; Contractors</strong></td><td>Directory, Gang Logs, Muster Sheets, Payment Slips</td><td>Subcontractor tracking, trades, progress output logs</td><td>Payment vouchers, output sheets</td><td>Projects, Tasks, Discipline</td></tr>
        <tr><td><strong>7. Procurement &amp; Stores</strong></td><td>Indents, POs, Vendor Rate Cards, Store Master</td><td>Requisitions, PO generation, rate history</td><td>PO PDFs, order tracking</td><td>Vendors, Materials</td></tr>
        <tr><td><strong>8. Stock Ledger &amp; QC</strong></td><td>Append-only Ledger, GRN, Issues &amp; Returns, Damage</td><td>Row-locked posting, negative-stock prevention</td><td>Immutable ledger, GRNs, issue slips</td><td>Procurement, Materials</td></tr>
        <tr><td><strong>9. Supplier Invoicing</strong></td><td>Supplier Invoices, 3-Way Match, Tax, History</td><td>Bills against PO/GRN lines, email logs</td><td>Verified invoices, payment authorizations</td><td>Procurement, GRN</td></tr>
        <tr><td><strong>10. Client Billing &amp; RA</strong></td><td>Billing Schedules, RA Invoicing, Retention, Certification</td><td>Running account billing, credit notes</td><td>RA invoices, statements of account</td><td>Projects, Quotations</td></tr>
        <tr><td><strong>11. Customer Allotments</strong></td><td>Unit Allotments, Ownership Splits, Transfers, SOA</td><td>Multi-buyer splits, resale audit trail</td><td>Allotment register, SOAs</td><td>Projects, Customers</td></tr>
        <tr><td><strong>12. Site Surveys &amp; Media</strong></td><td>Survey Register, Photo Inspection, Discipline Tagger</td><td>Pre-bid and milestone photo reports</td><td>Inspection PDF (PLN-03-F04), emails</td><td>Projects, Disciplines</td></tr>
        <tr><td><strong>13. Machinery &amp; Fleet</strong></td><td>Equipment Register, Usage Logs, Rental Tracker</td><td>Owned vs hired fleet, utilization</td><td>Utilization matrix, cost allocation</td><td>Projects, Tasks</td></tr>
        <tr><td><strong>14. Financial Reports Hub</strong></td><td>P&amp;L, Planned vs Actual, Cash Flows, Aging</td><td>Cost vs billing analytics, deficit guards</td><td>P&amp;L, aging, variance reports</td><td>All operating modules</td></tr>
        <tr><td><strong>15. Master Data Hub</strong></td><td>Master Tables, Work Categories, Currency &amp; Taxes, Alerts</td><td>Central config, tax master, document expiry</td><td>Lookups, compliance notices</td><td>System-wide</td></tr>
      </tbody>
    </table>

    <h2 class="sec-heading" style="margin-top: 6px;">8. Key Benefits</h2>
    <div class="grid-3x2">
      <div class="pms-card border-green">
        <div class="card-title">12–18% Fewer Overruns</div>
        <div class="card-text">Direct cost reduction through row-locked append-only ledger control.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">100% Time Integrity</div>
        <div class="card-text">Ghost workers eliminated via Haversine geodesic GPS validation.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">2–3x Billing Velocity</div>
        <div class="card-text">Faster client sign-off via photographic site survey certificates.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Near-Zero Leakage</div>
        <div class="card-text">No untracked site consumption; all issues tie to specific tasks.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Real-Time Margin Defense</div>
        <div class="card-text">Immediate detection of rate and hour deviations from tender budget.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Zero Compliance Surprises</div>
        <div class="card-text">Automated background daemon alerts on expiring documents.</div>
      </div>
    </div>

    <ul style="font-size: 7pt; margin: 4px 0 0 14px; padding: 0; color: #334155;">
      <li><strong>Protected tender margins:</strong> quotation links directly to the Planning Workspace and live Discipline tree, surfacing variances immediately.</li>
      <li><strong>Proactive cash guarding:</strong> POs and subcontractor payments are blocked when spend exceeds collections, unless an executive overrides.</li>
      <li><strong>Audit readiness:</strong> every login, posting, approval, revision, credit note and transfer is permanently logged for statutory auditors.</li>
    </ul>
    <p style="font-size: 6.2pt; color: #64748b; margin: 2px 0 0 0; font-style: italic;">Impact figures are indicative targets from product positioning and should be validated per client deployment.</p>
  </div>
  {footer_bar(8)}
</div>

<!-- ================================= PAGE 9 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading">9. User Roles &amp; Access Control</h2>
    <p class="sec-sub">PMS uses a permission-based model (module + action) enforced by backend Express middleware and mirrored in the UI.</p>

    <table class="pms-table" style="margin-bottom: 6px;">
      <thead>
        <tr><th style="width: 20%;">System Role</th><th style="width: 30%;">Functional scope</th><th style="width: 50%;">Primary responsibilities</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>Super Admin</strong></td><td>Global organization administration</td><td>Full authority across modules, configuration, users, role-permission mapping and audit logs.</td></tr>
        <tr><td><strong>Admin</strong></td><td>Corporate operations &amp; project oversight</td><td>All projects, quotations, billing, allotments, P&amp;L reporting and budget overrides. Restricted from system Settings.</td></tr>
        <tr><td><strong>Manager</strong></td><td>Project &amp; site execution</td><td>Assigned projects, Discipline tasks, labour logs, indents, GRN drafting and attendance review.</td></tr>
        <tr><td><strong>Employee</strong></td><td>Field worker / contributor</td><td>Assigned tasks, GPS attendance, personal work logs and profile settings. Reports available inside task details only.</td></tr>
      </tbody>
    </table>

    <h2 class="sec-heading" style="font-size: 9.5pt; margin-top: 4px;">Role-versus-Module Permission Matrix</h2>
    <table class="pms-table" style="font-size: 6.8pt;">
      <thead>
        <tr><th>Module</th><th>Permission</th><th>Super Admin</th><th>Admin</th><th>Manager</th><th>Employee</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>Dashboard</strong></td><td>dashboard:view</td><td>Full</td><td>Full</td><td>Full</td><td>Personal</td></tr>
        <tr><td><strong>Projects</strong></td><td>projects:view</td><td>Full</td><td>Full</td><td>Assigned</td><td>Assigned</td></tr>
        <tr><td></td><td>projects:create / update</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>projects:delete</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Discipline &amp; Tasks</strong></td><td>tasks:view</td><td>Full</td><td>Full</td><td>Full</td><td>Assigned</td></tr>
        <tr><td></td><td>tasks:create / update / assign</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>tasks:delete</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Attendance</strong></td><td>attendance:view</td><td>All sites</td><td>All sites</td><td>Assigned</td><td>Self</td></tr>
        <tr><td></td><td>attendance:create (punch)</td><td>Allowed</td><td>Allowed</td><td>Allowed</td><td>GPS-geofenced</td></tr>
        <tr><td><strong>Quotations</strong></td><td>quotations:view / create / update</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>quotations:approve</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Planning</strong></td><td>projects:approve (baseline)</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Purchase Orders</strong></td><td>purchase_orders:view</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>purchase_orders:create</td><td>Full</td><td>Full</td><td>Indents</td><td>—</td></tr>
        <tr><td></td><td>purchase_orders:approve / override</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Goods Receipt</strong></td><td>grn:view / create (draft)</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>grn:post (ledger)</td><td>Full</td><td>Full</td><td>Authorized</td><td>—</td></tr>
        <tr><td><strong>Stock</strong></td><td>stock:view</td><td>All stores</td><td>All stores</td><td>Site whs</td><td>—</td></tr>
        <tr><td></td><td>stock:adjust / reverse</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Material Issues</strong></td><td>material_issue:create / consume</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td><strong>Labour</strong></td><td>labours:view / create</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>labour_payments:create</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Client Invoices</strong></td><td>invoices:view</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td></td><td>invoices:create / update / approve</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Customers</strong></td><td>customers:manage</td><td>Full</td><td>Full</td><td>—</td><td>—</td></tr>
        <tr><td><strong>Site Surveys</strong></td><td>site_surveys:manage</td><td>Full</td><td>Full</td><td>Allowed</td><td>—</td></tr>
        <tr><td><strong>Equipment</strong></td><td>equipment usage</td><td>Full</td><td>Full</td><td>Usage logs</td><td>Usage logs</td></tr>
        <tr><td><strong>Reports &amp; P&amp;L</strong></td><td>reports:view</td><td>All</td><td>All</td><td>Operational</td><td>Attendance</td></tr>
        <tr><td><strong>Masters / Settings</strong></td><td>masters:manage, settings:manage</td><td>Full</td><td>Full (no settings)</td><td>—</td><td>—</td></tr>
      </tbody>
    </table>
    <p style="font-size: 6.2pt; color: #64748b; margin: 2px 0 0 0;">“—” indicates restricted. Matrix reflects the permission middleware and database seeds in v2.5.0.</p>
  </div>
  {footer_bar(9)}
</div>

<!-- ================================= PAGE 10 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading">10. Technology Stack &amp; Infrastructure</h2>
    <p class="sec-sub">PMS is built on a modern, type-safe, cloud-native stack that is simple to host, maintain and integrate.</p>

    <div class="grid-3x2">
      <div class="pms-card border-green">
        <div class="card-title">Frontend</div>
        <div class="card-text">React 18.3 + Vite 5.4, TypeScript 5.5, Recharts for analytics, Leaflet for GIS and geofence setup, Lucide icons.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Backend</div>
        <div class="card-text">Node.js + Express 4.19 (TypeScript). Route → Controller → Validator → Service → Repository. Zod schema validation.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Database</div>
        <div class="card-text">MySQL (InnoDB, utf8mb4), mysql2 pooling, forward-only SQL migrations, ACID transactions, SELECT … FOR UPDATE row locks.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Security</div>
        <div class="card-text">JWT (15-min access, 7-day refresh), bcrypt (10 rounds), rate-limited auth, CORS origin validation, parameterized SQL.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Deployment</div>
        <div class="card-text">Docker / Render / Vercel containers; cloud, hybrid VPC or self-hosted enterprise servers.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Background Jobs</div>
        <div class="card-text">Schedulers for automated document expiry checks, parity alerts, and email notifications.</div>
      </div>
    </div>

    <div class="callout-box" style="margin: 4px 0 8px 0; padding: 4px 8px; font-size: 6.8pt;">
      <strong>Dynamic Database Architecture:</strong> Commercial budgets, currencies (AED/INR), tax percentages, and quantities are <strong>fully dynamic per project</strong> and are never static testing constants.
      <br>● <strong>Zero SQL concatenation:</strong> every query uses prepared statements. &nbsp;● <strong>Server-side financials:</strong> client totals are display-only. &nbsp;● <strong>Concurrency safety:</strong> pessimistic locks prevent race conditions.
    </div>

    <h2 class="sec-heading">11. Sectors We Serve</h2>
    <div class="grid-4x2">
      <div class="pms-card border-green">
        <div class="card-title">General Building &amp; Civil</div>
        <div class="card-text">Towers, commercial hubs, warehouses and campuses.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Infrastructure &amp; Highways</div>
        <div class="card-text">Roads, bridges, water supply and utilities.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">MEP &amp; HVAC Contracting</div>
        <div class="card-text">Electrical, plumbing, piping and central HVAC.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Fit-Out &amp; Interiors</div>
        <div class="card-text">Office, retail and luxury hospitality turnkey.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Industrial Plants &amp; PEB</div>
        <div class="card-text">Manufacturing units and pre-engineered steel buildings.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Real Estate Developers</div>
        <div class="card-text">Multi-unit residential and commercial developments.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Logistics &amp; Warehousing</div>
        <div class="card-text">Cold storage and logistics distribution hubs.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Telecom &amp; Renewables</div>
        <div class="card-text">Solar parks, wind sites and tower installations.</div>
      </div>
    </div>

    <h2 class="sec-heading" style="margin-top: 6px;">12. Our Clients &amp; References</h2>
    <table class="pms-table" style="font-size: 7pt;">
      <thead>
        <tr><th style="width: 32%;">Client</th><th style="width: 28%;">Sector</th><th style="width: 40%;">Scope delivered</th></tr>
      </thead>
      <tbody>
        <tr style="background: #f0fdf4;">
          <td><strong style="color: #15803d; font-size: 7.5pt;">HTCO</strong></td>
          <td><strong>Infrastructure &amp; Contracting</strong></td>
          <td><strong>Turnkey project execution, discipline planning, material governance &amp; progressive billing.</strong></td>
        </tr>
        <tr>
          <td><strong>FM Logistic India</strong></td>
          <td>Contract logistics &amp; warehousing</td>
          <td>Digital inspection, HSE audit and facility compliance platforms.</td>
        </tr>
        <tr>
          <td><strong>Alfa Laval</strong></td>
          <td>Heavy industrial manufacturing</td>
          <td>Shop-floor compliance tracking, safety walkthroughs and governance tools.</td>
        </tr>
        <tr>
          <td><strong>Pune Logistics &amp; Warehousing Pvt. Ltd.</strong></td>
          <td>Industrial warehousing, Chakan</td>
          <td>PMS for logistics park construction, contractor labour, receiving and RA billing.</td>
        </tr>
        <tr>
          <td><strong>Brooks Manufacturing</strong></td>
          <td>Industrial engineering, Pune</td>
          <td>Project registration, discipline allocation, contractor logs and attendance.</td>
        </tr>
        <tr>
          <td><strong>Spireleap</strong></td>
          <td>Engineering consulting</td>
          <td>Scheduling, resource planning and timesheet governance.</td>
        </tr>
        <tr>
          <td><strong>Unitglo Internal Operations</strong></td>
          <td>Enterprise software</td>
          <td>Delivery tracking, resource utilization and client billing milestones.</td>
        </tr>
      </tbody>
    </table>
  </div>
  {footer_bar(10)}
</div>

<!-- ================================= PAGE 11 ================================= -->
<div class="doc-page">
  <div>
    {header_bar()}
    <h2 class="sec-heading">13. Why Choose Unitglo Solutions?</h2>

    <div class="grid-3x2">
      <div class="pms-card border-green">
        <div class="card-title">Proven Industrial Record</div>
        <div class="card-text">Trusted by logistics and engineering leaders for mission-critical physical operations.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Domain-Specific Engineering</div>
        <div class="card-text">Built from hands-on field insight alongside real site engineers, not generic templates.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Enterprise Security &amp; Quality</div>
        <div class="card-text">Zod validation, parameterized SQL, bcrypt, JWT and immutable audit logs.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Source Transparency</div>
        <div class="card-text">Modular TypeScript codebase with clean layered pattern and versioned migrations.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Flexible Deployment</div>
        <div class="card-text">Private cloud, hybrid VPC, Docker containers or self-hosted customer servers.</div>
      </div>
      <div class="pms-card border-green">
        <div class="card-title">Implementation SLA</div>
        <div class="card-text">Direct engineering support, data migration from legacy Excel, and rapid enhancement.</div>
      </div>
    </div>

    <ul style="font-size: 7.2pt; margin: 4px 0 10px 14px; padding: 0; color: #334155;">
      <li><strong>Bespoke customization:</strong> modify workflows, tax structures and billing schedules; integrate SAP, Oracle, Tally or Microsoft Dynamics.</li>
      <li><strong>Onboarding &amp; training:</strong> data migration, site-supervisor mobile training and executive reporting setup.</li>
    </ul>

    <h2 class="sec-heading">14. See It Running in Your Operations</h2>

    <div class="demo-cta-box">
      <div class="demo-cta-title">Book a live demo</div>
      <div class="demo-cta-sub">Let’s connect and show PMS live — from quotation and planning to GPS attendance, stock control and RA billing.</div>

      <div class="demo-grid">
        <div>
          <div class="demo-item-label">CONTACT PERSON</div>
          <div class="demo-item-val">Akash Kulkarni</div>
        </div>
        <div>
          <div class="demo-item-label">EMAIL</div>
          <div class="demo-item-val">sales@unitglo.com</div>
        </div>
        <div>
          <div class="demo-item-label">PHONE</div>
          <div class="demo-item-val">+91 73875 11539 | +91 80559 06166</div>
        </div>
        <div>
          <div class="demo-item-label">WEBSITE &amp; LIVE DEMO</div>
          <div class="demo-item-val">www.unitglo.com | pms-test-tau.vercel.app</div>
        </div>
      </div>
    </div>

    <div style="font-size: 6.8pt; color: #475569; margin: 4px 0 8px 0;">
      <strong>Registered Office:</strong> Sai Samarth Heights, Mohan Nagar, Chinchwad, Pune – 411019, Maharashtra, India
    </div>

    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; margin: 6px 0;">
      <div class="pms-card" style="background: #f8fafc;">
        <div style="font-size: 8pt; font-weight: 800; color: #15803d;">1</div>
        <div class="card-title">Book your demo</div>
        <div class="card-text">Contact us for a live walkthrough tailored to your projects.</div>
      </div>
      <div class="pms-card" style="background: #f8fafc;">
        <div style="font-size: 8pt; font-weight: 800; color: #15803d;">→ 2</div>
        <div class="card-title">Set up your projects</div>
        <div class="card-text">Configure sites, geofences, roles and discipline masters.</div>
      </div>
      <div class="pms-card" style="background: #f8fafc;">
        <div style="font-size: 8pt; font-weight: 800; color: #15803d;">→ 3</div>
        <div class="card-title">Start executing</div>
        <div class="card-text">Plan, punch, procure, bill and track margin live.</div>
      </div>
    </div>

    <div style="text-align: center; margin: 10px 0 4px 0;">
      <span style="font-size: 10pt; font-weight: 800; color: #15803d; letter-spacing: 0.3px;">Go Digital. Control Cost. Deliver On Time.</span>
    </div>
    <div style="text-align: center; font-size: 6.2pt; color: #94a3b8;">
      © 2026 Unitglo Solutions Private Limited. Confidential &amp; proprietary. No part may be reproduced without written permission.
    </div>
  </div>
  {footer_bar(11)}
</div>

</body>
</html>
'''

with open(html_path, 'w') as f:
    f.write(html)

print('HTML generated at', html_path)

cmd = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    f'--print-to-pdf={pdf_path}',
    html_path
]
res = subprocess.run(cmd, capture_output=True, text=True)
print('Chrome returncode:', res.returncode)
if os.path.exists(pdf_path):
    print(f'PDF created successfully! Size: {os.path.getsize(pdf_path)} bytes')
EOF
python3 /tmp/generate_doc_pdf.py
