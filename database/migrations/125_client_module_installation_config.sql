-- Migration 125: Add client_module_configuration setting
INSERT INTO system_settings (setting_key, setting_value, setting_group, description, updated_by)
SELECT 'client_module_configuration', 'all_modules', 'project_configuration', 'Client Installation Module Configuration: labour_only, materials_only, discipline_only, all_modules', 1
WHERE NOT EXISTS (
    SELECT 1 FROM system_settings WHERE setting_key = 'client_module_configuration'
);

