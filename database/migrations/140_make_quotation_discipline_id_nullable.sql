-- Migration 140: Make quotation_discipline_id nullable in quotation_wbs_labour and quotation_wbs_material
-- Allows pure labour/material quotation items without mandatory discipline parent

ALTER TABLE quotation_wbs_labour MODIFY COLUMN quotation_discipline_id INT(11) NULL;
ALTER TABLE quotation_wbs_material MODIFY COLUMN quotation_discipline_id INT(11) NULL;

