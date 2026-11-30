python3 -c "
import os, base64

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

# Images mapped to each screen
img_01 = img_b64('01_sidebar_navigation_and_dashboard.png')
img_02 = img_b64('21_project_workspace_invoices_tab.png') # Project Workspace
img_03 = img_b64('23_planning_currency_aed_handling.jpg') # Project setup/currency
img_04 = img_b64('14_manage_project_work_task_progress.jpg') # Discipline Tree
img_05 = img_b64('12_task_management_planned_vs_actual_hours.jpg') # Task management
img_06 = img_b64('02_quotation_template_builder_wave.png') # Quotation Builder
img_07 = img_b64('07_planning_3way_costing_parity_header.jpg') # Planning Workspace
img_08 = img_b64('08_planning_payment_slabs_base_vs_billed.jpg') # Stock/Parity
img_09 = img_b64('05_quotation_payment_slabs_milestones.jpg') # PO / Slabs
img_10 = img_b64('16_site_survey_form_photo_and_pdf_upload.jpg') # GRN / QC Survey
img_11 = img_b64('15_log_working_hours_multi_employee.jpg') # Labour / Gangs
img_12 = img_b64('21_mobile_gps_geofence_attendance.png') or img_b64('01_sidebar_navigation_and_dashboard.png') # Mobile Attendance
img_13 = img_b64('17_generate_demand_and_invoice_modal.jpg') # Progressive RA Invoicing
img_14 = img_b64('24_costing_discipline_and_milestones_parity.jpg') # Project P&L Report

# Unitglo Logo SVG
logo_svg = '''<svg width=\"140\" height=\"36\" viewBox=\"0 0 140 36\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">
  <rect x=\"0\" y=\"4\" width=\"12\" height=\"24\" rx=\"3\" fill=\"#0284c7\"/>
  <rect x=\"16\" y=\"4\" width=\"12\" height=\"12\" rx=\"3\" fill=\"#0284c7\"/>
  <rect x=\"16\" y=\"20\" width=\"12\" height=\"12\" rx=\"3\" fill=\"#0f172a\"/>
  <text x=\"34\" y=\"18\" font-family=\"-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif\" font-size=\"14\" font-weight=\"900\" fill=\"#0f172a\" letter-spacing=\"0.5\">UNITGLO</text>
  <text x=\"34\" y=\"30\" font-family=\"-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif\" font-size=\"10\" font-weight=\"600\" fill=\"#0f172a\" letter-spacing=\"1.5\">SOLUTIONS</text>
</svg>'''

print('Images and logo prepared.')
"