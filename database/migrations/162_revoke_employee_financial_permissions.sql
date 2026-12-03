-- Migration 162: Revoke legacy financial/report permissions from Employee/Field Staff roles
DELETE rp FROM role_permissions rp
JOIN roles r ON rp.role_id = r.role_id
JOIN permissions p ON rp.permission_id = p.id
WHERE LOWER(r.role_name) IN ('employee', 'site engineer', 'store keeper')
  AND p.permission_code IN (
    'reports_view', 'reports_export', 'report.view', 'report.export',
    'payments_view', 'payments_create', 'payments_update',
    'invoices_view', 'invoices_create', 'invoices_update', 'invoices_delete',
    'quotations_view', 'quotations_create', 'quotations_update', 'quotations_approve', 'quotations_delete',
    'demands_view', 'demands_create', 'demands_approve', 'demands_cancel'
  );

