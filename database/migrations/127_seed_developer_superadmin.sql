-- Migration 127: Seed Developer Super Admin and Ensure Client Admin Separation
-- Super Admin (role_id 4) = Developer Company who develops/deploys the project and configures client module installations
-- Admin (role_id 1) = Company Client Administrator who manages company operations but cannot modify installation settings

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, status)
SELECT 'SUPERADMIN001', 'Developer Super Admin', 'superadmin@gap-tm.com', '$2b$10$EoXPgN7Z4OFpoLfyglsX7eRato2giwvLA6s3wM77l48URyXZG83/q', 4, 'Software Engineering', 0.00, 'active'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE employee_code = 'SUPERADMIN001');

UPDATE employees
SET role_id = 4, status = 'active', password_hash = '$2b$10$EoXPgN7Z4OFpoLfyglsX7eRato2giwvLA6s3wM77l48URyXZG83/q'
WHERE employee_code = 'SUPERADMIN001';

UPDATE employees
SET role_id = 1, name = 'Client Administrator'
WHERE employee_code = 'ADMIN001';

