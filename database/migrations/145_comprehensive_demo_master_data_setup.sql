-- Migration 145: Comprehensive Master Data Setup with Duplicate Prevention
-- Description: Populates all core master entities with production-grade demo records
-- Ensures strict idempotency via WHERE NOT EXISTS and deduplicates existing duplicate entities.

-- ============================================================================
-- 1. Deduplicate Existing Entities & Deactivate Test Records
-- ============================================================================

-- Deactivate duplicate Phase6 Electrical discipline entries (preserve canonical ID 3232)
UPDATE disciplines 
SET status = 0 
WHERE discipline_id IN (3233, 3234, 3235) AND discipline_name = 'Phase6 Electrical';

-- Deactivate TEST dummy currency
UPDATE currencies 
SET status = 0 
WHERE currency_code = 'TEST';


-- ============================================================================
-- 2. Communities & Cities (+15 New Records)
-- ============================================================================

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Palm Jumeirah', 2, 'Dubai', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'palm jumeirah');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Dubai Hills Estate', 2, 'Dubai', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'dubai hills estate');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Mohammed Bin Rashid City', 2, 'Dubai', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'mohammed bin rashid city');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Al Reem Island', 2, 'Abu Dhabi', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'al reem island');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Saadiyat Island', 2, 'Abu Dhabi', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'saadiyat island');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Al Majaz', 2, 'Sharjah', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'al majaz');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Electronic City', 1, 'Karnataka', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'electronic city');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'HITEC City', 1, 'Telangana', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'hitec city');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Gachibowli', 1, 'Telangana', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'gachibowli');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'New Town', 1, 'West Bengal', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'new town');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Koramangala', 1, 'Karnataka', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'koramangala');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Powai', 1, 'Maharashtra', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'powai');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'King Abdullah Financial District', 3, 'Riyadh', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'king abdullah financial district');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Al Malqa', 3, 'Riyadh', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'al malqa');

INSERT INTO communities (community_name, country_id, state, status)
SELECT 'Canary Wharf', 8, 'Greater London', 1
WHERE NOT EXISTS (SELECT 1 FROM communities WHERE LOWER(TRIM(community_name)) = 'canary wharf');


-- ============================================================================
-- 3. Measurement Units (+5 New Units)
-- ============================================================================

INSERT INTO measurement_units (unit_code, unit_name, symbol, is_decimal_allowed, system_type, is_custom, status)
SELECT 'GRAM', 'Gram', 'g', 1, 'metric', 0, 'active'
WHERE NOT EXISTS (SELECT 1 FROM measurement_units WHERE LOWER(TRIM(unit_code)) = 'gram');

INSERT INTO measurement_units (unit_code, unit_name, symbol, is_decimal_allowed, system_type, is_custom, status)
SELECT 'CBM', 'Freight Cubic Metre', 'cbm', 1, 'metric', 0, 'active'
WHERE NOT EXISTS (SELECT 1 FROM measurement_units WHERE LOWER(TRIM(unit_code)) = 'cbm');

INSERT INTO measurement_units (unit_code, unit_name, symbol, is_decimal_allowed, system_type, is_custom, status)
SELECT 'TON', 'Short Ton (2000 lbs)', 'tn', 1, 'imperial', 0, 'active'
WHERE NOT EXISTS (SELECT 1 FROM measurement_units WHERE LOWER(TRIM(unit_code)) = 'ton');

INSERT INTO measurement_units (unit_code, unit_name, symbol, is_decimal_allowed, system_type, is_custom, status)
SELECT 'ROLL', 'Roll / Bundle', 'roll', 0, 'custom', 0, 'active'
WHERE NOT EXISTS (SELECT 1 FROM measurement_units WHERE LOWER(TRIM(unit_code)) = 'roll');

INSERT INTO measurement_units (unit_code, unit_name, symbol, is_decimal_allowed, system_type, is_custom, status)
SELECT 'SET', 'Set / Complete Assembly', 'set', 0, 'custom', 0, 'active'
WHERE NOT EXISTS (SELECT 1 FROM measurement_units WHERE LOWER(TRIM(unit_code)) = 'set');


-- ============================================================================
-- 4. Allocation Categories (+6 New Records)
-- ============================================================================

INSERT INTO allocation_categories (category_code, category_name, project_type_id, default_unit_id, description, status)
SELECT 'COMM-OFF', 'Commercial Corporate Offices', NULL, 2, 'Grade-A corporate office suites and business commercial units', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE LOWER(TRIM(category_code)) = 'comm-off');

INSERT INTO allocation_categories (category_code, category_name, project_type_id, default_unit_id, description, status)
SELECT 'RET-SHP', 'Retail & F&B Commercial Outlets', NULL, 2, 'High street retail shops, showroom bays, and F&B licensed units', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE LOWER(TRIM(category_code)) = 'ret-shp');

INSERT INTO allocation_categories (category_code, category_name, project_type_id, default_unit_id, description, status)
SELECT 'LUX-VIL', 'Luxury Signature Villas', NULL, 2, 'Independent signature residential villas with private landscape amenities', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE LOWER(TRIM(category_code)) = 'lux-vil');

INSERT INTO allocation_categories (category_code, category_name, project_type_id, default_unit_id, description, status)
SELECT 'PENT-HS', 'Super Luxury Penthouses', NULL, 2, 'Crown penthouse suites with panoramic views and bespoke terraces', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE LOWER(TRIM(category_code)) = 'pent-hs');

INSERT INTO allocation_categories (category_code, category_name, project_type_id, default_unit_id, description, status)
SELECT 'IND-WH', 'Industrial & Logistics Bays', NULL, 2, 'Heavy-load industrial storage sheds and cold-chain logistics bays', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE LOWER(TRIM(category_code)) = 'ind-wh');

INSERT INTO allocation_categories (category_code, category_name, project_type_id, default_unit_id, description, status)
SELECT 'STUDIO-APT', 'Studio & 1BHK Executive Suites', NULL, 1, 'Compact residential studio apartments and single-bedroom executive units', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE LOWER(TRIM(category_code)) = 'studio-apt');


-- ============================================================================
-- 5. Disciplines (+6 New Specialized Disciplines)
-- ============================================================================

INSERT INTO disciplines (discipline_code, discipline_name, description, status, sort_order)
SELECT 'DISC-FIRE-PROT', 'Fire Protection & Suppression Systems', 'Sprinklers, dry/wet risers, clean-agent gas suppression and smoke evacuation', 1, 11
WHERE NOT EXISTS (SELECT 1 FROM disciplines WHERE LOWER(TRIM(discipline_code)) = 'disc-fire-prot');

INSERT INTO disciplines (discipline_code, discipline_name, description, status, sort_order)
SELECT 'DISC-INT-FIT', 'Interior Fit-out & Architectural Joinery', 'Partitions, false ceilings, acoustic paneling, veneer woodwork and bespoke cabinetry', 1, 12
WHERE NOT EXISTS (SELECT 1 FROM disciplines WHERE LOWER(TRIM(discipline_code)) = 'disc-int-fit');

INSERT INTO disciplines (discipline_code, discipline_name, description, status, sort_order)
SELECT 'DISC-STR-STL', 'Structural Precast & Advanced Erection', 'Heavy structural steel framing, precast slab erection, trusses and shear connectors', 1, 13
WHERE NOT EXISTS (SELECT 1 FROM disciplines WHERE LOWER(TRIM(discipline_code)) = 'disc-str-stl');

INSERT INTO disciplines (discipline_code, discipline_name, description, status, sort_order)
SELECT 'DISC-LAND-EXT', 'Landscape & External Infrastructure', 'Hardscape pavers, asphalt roads, curb drainage, boundary walls and soft horticulture', 1, 14
WHERE NOT EXISTS (SELECT 1 FROM disciplines WHERE LOWER(TRIM(discipline_code)) = 'disc-land-ext');

INSERT INTO disciplines (discipline_code, discipline_name, description, status, sort_order)
SELECT 'DISC-WTR-PRF', 'Waterproofing & Thermal Insulation', 'Polymer basement tanking, podium membranes, polyurethane roof insulation and screed', 1, 15
WHERE NOT EXISTS (SELECT 1 FROM disciplines WHERE LOWER(TRIM(discipline_code)) = 'disc-wtr-prf');

INSERT INTO disciplines (discipline_code, discipline_name, description, status, sort_order)
SELECT 'DISC-GLZ-FAC', 'Glazing, Façade & Curtain Wall Systems', 'Unitized structural curtain walls, spider glazing, ACP cladding and thermal louvers', 1, 16
WHERE NOT EXISTS (SELECT 1 FROM disciplines WHERE LOWER(TRIM(discipline_code)) = 'disc-glz-fac');


-- ============================================================================
-- 6. Vendors / Suppliers (+8 Strategic Partners)
-- ============================================================================

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'VEND-ALFUTTAIM-01', 'Al Futtaim Building Materials LLC', 2, 'material', 'Tariq Mansoor', 'supplies@alfuttaim-materials.ae', '501234567', '+971', 'Dubai Festival City, Building 4', 'Dubai', 'Dubai', 'TRN', '100234567800003', 'Trade License', 'CN-1029384', 30, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'vend-alfuttaim-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'VEND-EMIRATES-01', 'Emirates Steel Arkan PJSC', 2, 'material', 'Khaled Al-Zaabi', 'sales@emiratessteel.com', '509876543', '+971', 'ICAD 1, Musaffah Industrial Zone', 'Abu Dhabi', 'Abu Dhabi', 'TRN', '100345678900003', 'Trade License', 'CN-8374621', 45, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'vend-emirates-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'VEND-SCHNEIDER-01', 'Schneider Electric Systems Pvt Ltd', 1, 'material', 'Anil Kulkarni', 'projects.india@se.com', '9820012345', '+91', 'Prestige Shantiniketan, Whitefield', 'Bengaluru', 'Karnataka', 'GSTIN', '29AABCS1429B1Z2', 'PAN', 'AABCS1429B', 30, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'vend-schneider-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'VEND-CAT-RENT-01', 'Al-Bahar Caterpillar Heavy Machinery Rentals', 2, 'equipment', 'Markus Weber', 'rentals@albahar.ae', '504567890', '+971', 'Sharjah Industrial Area 2', 'Sharjah', 'Sharjah', 'TRN', '100456789000003', 'Trade License', 'CN-5463721', 15, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'vend-cat-rent-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'VEND-LNT-FORM-01', 'Larsen & Toubro Formwork & Scaffolding Services', 1, 'equipment', 'Ramesh Iyer', 'formwork@lntecc.com', '9819922334', '+91', 'L&T House, Ballard Estate', 'Mumbai', 'Maharashtra', 'GSTIN', '27AAACL0140P1Z8', 'PAN', 'AAACL0140P', 30, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'vend-lnt-form-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'VEND-DANUBE-01', 'Danube Building Materials Group', 2, 'material', 'Rizwan Sajan', 'commercial@danubegroup.com', '503344556', '+971', 'Jebel Ali Industrial Area 1', 'Dubai', 'Dubai', 'TRN', '100567890100003', 'Trade License', 'CN-3847291', 30, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'vend-danube-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'CONT-VOLTAS-01', 'Voltas MEP & HVAC Engineering Contractors', 1, 'contractor', 'Sanjay Bhatt', 'mep.projects@voltas.com', '9821155667', '+91', 'Voltas House, Chinchpokli', 'Mumbai', 'Maharashtra', 'GSTIN', '27AAACV0333K1ZT', 'PAN', 'AAACV0333K', 30, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'cont-voltas-01');

INSERT INTO vendors (vendor_code, vendor_name, country_id, vendor_type, contact_person, email, phone, phone_country_code, address, city, state, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, payment_terms_days, status)
SELECT 'CONT-STERLING-01', 'Sterling & Wilson Electrical Turnkey Subcontractors', 1, 'contractor', 'Pradeep Nair', 'turnkey.sales@sterlingwilson.com', '9833344556', '+91', 'Universal Majestic, Chembur West', 'Mumbai', 'Maharashtra', 'GSTIN', '27AAACS8472E1Z5', 'PAN', 'AAACS8472E', 30, 'active'
WHERE NOT EXISTS (SELECT 1 FROM vendors WHERE LOWER(TRIM(vendor_code)) = 'cont-sterling-01');


-- ============================================================================
-- 7. Materials Master (+20 Production-Grade Construction Materials)
-- ============================================================================

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-AGG-01', 'Coarse Aggregate 20mm Blue Metal', 'Aggregates', 'Hard crushed blue granite metal aggregate 20mm nominal size for structural concrete', 'MT', 1250.00, 1250.00, 1650.00, 'IS:383 Crushed Blue Metal', '25171010', 5.00, 50.00, 150.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-agg-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-SND-01', 'Manufactured River Sand (M-Sand)', 'Aggregates', 'Washed and graded manufactured sand Zone-II conforming to IS:383 for plaster and masonry', 'MT', 950.00, 950.00, 1300.00, 'Zone-II Washed M-Sand', '25051000', 5.00, 60.00, 180.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-snd-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-RMC-25', 'Ready Mix Concrete M25 Design Mix', 'Concrete', 'M25 grade ready mix design concrete mix with superplasticizers and slump 120mm', 'CUM', 4200.00, 4200.00, 5400.00, 'UltraTech RMC / ACC Concrete', '38245010', 18.00, 10.00, 30.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-rmc-25');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-RMC-30', 'Ready Mix Concrete M30 High Strength', 'Concrete', 'M30 grade high-performance design mix for columns, core walls and heavily loaded slabs', 'CUM', 4600.00, 4600.00, 5900.00, 'UltraTech Hyper-Crete M30', '38245010', 18.00, 10.00, 30.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-rmc-30');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-BRK-01', 'High Density Autoclaved Aerated Concrete (AAC) Blocks', 'Masonry', 'Lightweight thermal insulated AAC blocks 600x200x150mm Grade-1 conforming to IS:2185', 'CUM', 3100.00, 3100.00, 3950.00, 'Siporex / Magicrete AAC Grade-1', '68101110', 12.00, 20.00, 60.00, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-brk-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-RED-01', 'Kiln Burned Class-1 Red Clay Bricks', 'Masonry', 'Conventional kiln fired table moulded red bricks crushing strength minimum 10 N/sq.mm', 'NOS', 9.50, 9.50, 13.00, 'Class-1 Table Moulded Red Bricks', '69010010', 12.00, 1000.00, 3000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-red-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-CBL-01', 'FRLS 4-Core 16 sq.mm Armoured Copper Power Cable', 'Electrical', '1100V XLPE insulated aluminium/copper armoured power feeder cable flame retardant low smoke', 'RMT', 340.00, 340.00, 460.00, 'Havells / Polycab FRLS Heavy', '85444990', 18.00, 100.00, 300.00, 3, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-cbl-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-SWT-01', 'Modular Switch & Socket Assembly 16A', 'Electrical', '16A 3-pin modular shuttered switch socket with polycarbonate gang plate and indicator', 'NOS', 280.00, 280.00, 420.00, 'Schneider Vivace / Legrand Arteor', '85366910', 18.00, 50.00, 150.00, 3, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-swt-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-DB-01', '8-Way VTPN Double Door Distribution Board', 'Electrical', 'Vertical TPN distribution board IP43 enclosure with neutral link, earth bar and copper busbar', 'NOS', 3800.00, 3800.00, 5200.00, 'Schneider Acti9 / Havells QCO', '85371000', 18.00, 5.00, 15.00, 3, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-db-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-CON-01', 'Heavy Duty 25mm Rigid PVC Electrical Conduits', 'Electrical', 'Class MMS heavy mechanical stress rigid non-metallic electrical conduit pipes 25mm OD', 'RMT', 32.00, 32.00, 48.00, 'Supreme Precision / VIP Conduits', '39172190', 18.00, 200.00, 600.00, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-con-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-UPVC-01', 'UPVC Drainage Soil & Waste Pipes 110mm', 'Plumbing', 'Ring-fit rubber gasket soil, waste and rainwater drainage pipes 110mm Type-B conforming to IS:13592', 'RMT', 210.00, 210.00, 310.00, 'Supreme AquaLife / Astral Silencio', '39172310', 18.00, 50.00, 150.00, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-upvc-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-VALV-01', 'Brass Full-Bore Ball Valves 1.5-inch', 'Plumbing', 'Forged brass nickel-plated full bore ball valve with stainless steel lever handle PN25', 'NOS', 680.00, 680.00, 950.00, 'Zoloto / CIM Valves PN25', '84818020', 18.00, 15.00, 45.00, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-valv-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-WTR-01', 'Polymer-Modified Cementitious Waterproofing Coating', 'Waterproofing', 'Two-component elastomeric acrylic polymer waterproofing slurry coating for wet areas and tanks', 'KG', 145.00, 145.00, 210.00, 'Dr. Fixit Fastflex / Fosroc Brushbond', '32149000', 18.00, 100.00, 300.00, 5, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-wtr-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-ADH-01', 'High Polymer Tile Adhesive Type-2', 'Finishes', 'Ready-to-use modified dry polymer thin-bed tile adhesive for large vitrified tiles and marble', 'BAG', 480.00, 480.00, 680.00, 'Roff New Construction / Laticrete 300', '35069190', 18.00, 40.00, 120.00, 5, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-adh-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-GRNT-01', 'Jet Black Polished Granite Slabs 18mm', 'Finishes', 'First quality mirror-polished South Indian jet black granite slabs 18mm thick for countertops', 'SQFT', 165.00, 165.00, 240.00, 'Jet Black Premium Gangsaw Slabs', '68022310', 18.00, 200.00, 600.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-grnt-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-GYP-01', 'Gypsum Plaster Board 12.5mm Moisture Resistant', 'Interiors', 'Tapered edge moisture-resistant gypsum wallboard for suspended ceilings and drywall partitions', 'SQFT', 38.00, 38.00, 56.00, 'Saint-Gobain Gyproc Moisture Shield', '68091100', 18.00, 500.00, 1500.00, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-gyp-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-PLY-01', 'Marine Grade BWP Plywood 19mm IS:710', 'Interiors', 'Boiling water proof marine grade plywood manufactured with phenolic resin conforming to IS:710', 'SQFT', 115.00, 115.00, 160.00, 'CenturyPly Club Prime / Greenpanel', '44123300', 18.00, 300.00, 900.00, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-ply-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-EXT-01', 'Silicone Acrylic Weatherproof Exterior Emulsion', 'Paints', 'High-performance exterior architectural paint with dirt pick-up resistance and 10-year warranty', 'LTR', 390.00, 390.00, 560.00, 'Asian Paints Apex Ultima Protek', '32091000', 18.00, 50.00, 150.00, 5, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-ext-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-DUCT-01', 'Galvanized Iron (GI) Sheet 22 Gauge for HVAC Ducting', 'HVAC', 'Lock forming quality hot-dip continuous galvanized iron steel coils zinc coating 120 gsm', 'SQM', 520.00, 520.00, 740.00, 'Tata Steel / JSW Steel Galvano', '72104900', 18.00, 100.00, 300.00, 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-duct-01');

INSERT INTO materials (material_code, material_name, category, description, unit, rate, purchase_rate, billing_rate, brand_spec, hsn_sac_code, tax_percentage, min_stock_level, reorder_level, vendor_id, status)
SELECT 'MAT-SEAL-01', 'High Performance Structural Silicone Sealant', 'Façade', 'Neutral cure architectural silicone adhesive sealant for structural glazing and weather sealing', 'NOS', 310.00, 310.00, 450.00, 'Dow Corning 795 / Dowsil 995', '32141000', 18.00, 40.00, 120.00, 5, 'active'
WHERE NOT EXISTS (SELECT 1 FROM materials WHERE LOWER(TRIM(material_code)) = 'mat-seal-01');


-- ============================================================================
-- 8. Labour & Workforce (+12 Skilled Trades & Specialists)
-- ============================================================================

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Manzoor Ahmed', '+91 98700 11011', '+91', '1111-2222-3341', 'Aadhaar', '1111-2222-3341', 'direct_labour', 'employee', 130.00, 28000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11011' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3341');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Govind Rathore', '+91 98700 11012', '+91', '1111-2222-3342', 'Aadhaar', '1111-2222-3342', 'direct_labour', 'employee', 145.00, 32000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11012' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3342');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Satish Chander', '+91 98700 11013', '+91', '1111-2222-3343', 'Aadhaar', '1111-2222-3343', 'direct_labour', 'employee', 125.00, 27000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11013' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3343');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Iqbal Ansari', '+91 98700 11014', '+91', '1111-2222-3344', 'Aadhaar', '1111-2222-3344', 'direct_labour', 'employee', 135.00, 30000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11014' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3344');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Deepak Solanki', '+91 98700 11015', '+91', '1111-2222-3345', 'Aadhaar', '1111-2222-3345', 'contractor', 'contract', 140.00, 31000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11015' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3345');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Pankaj Mourya', '+91 98700 11016', '+91', '1111-2222-3346', 'Aadhaar', '1111-2222-3346', 'contractor', 'contract', 135.00, 29500.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11016' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3346');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Santosh Das', '+91 98700 11017', '+91', '1111-2222-3347', 'Aadhaar', '1111-2222-3347', 'contractor', 'contract', 160.00, 36000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11017' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3347');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Arif Sheikh', '+91 98700 11018', '+91', '1111-2222-3348', 'Aadhaar', '1111-2222-3348', 'contractor', 'contract', 150.00, 33000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11018' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3348');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Balram Gope', '+91 98700 11019', '+91', '1111-2222-3349', 'Aadhaar', '1111-2222-3349', 'direct_labour', 'employee', 115.00, 25000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11019' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3349');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Karamjit Singh', '+91 98700 11020', '+91', '1111-2222-3350', 'Aadhaar', '1111-2222-3350', 'direct_labour', 'employee', 175.00, 38000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11020' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3350');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Madan Lal', '+91 98700 11021', '+91', '1111-2222-3351', 'Aadhaar', '1111-2222-3351', 'direct_labour', 'temporary', 80.00, 17500.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11021' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3351');

INSERT INTO labours (name, contact_number, phone_country_code, aadhar_id, national_id_type, national_id_value, labour_type, labour_category, hourly_rate, monthly_salary, country_id, status)
SELECT 'Devendra Rawat', '+91 98700 11022', '+91', '1111-2222-3352', 'Aadhaar', '1111-2222-3352', 'direct_labour', 'employee', 155.00, 34000.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM labours WHERE LOWER(TRIM(contact_number)) = '+91 98700 11022' OR LOWER(TRIM(aadhar_id)) = '1111-2222-3352');


-- ============================================================================
-- 9. Equipment & Plant (+8 High Capacity Plant Records)
-- ============================================================================

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-RMC-01', 'Transit Concrete Mixer 6 CUM High Discharge', 'rented', 1, 'day', 3500.00, 450.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-rmc-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-BOM-01', 'Stationary Concrete Pump & 36M Hydraulic Placing Boom', 'rented', 1, 'day', 12000.00, 1500.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-bom-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-SCAF-01', 'Cuplock Steel Scaffolding & Heavy Staging Set 1000 SQM', 'own', NULL, 'day', 450.00, 60.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-scaf-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-GEN-01', 'Silent Acoustic Diesel Generator 125 kVA Prime Power', 'rented', 3, 'day', 2800.00, 350.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-gen-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-ROL-01', 'Soil & Asphalt Vibratory Compactor Roller 10 Ton', 'rented', 1, 'day', 4200.00, 525.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-rol-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-HST-01', 'Passenger & Material Twin Cage Construction Hoist 1.5 Ton', 'own', NULL, 'day', 2500.00, 320.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-hst-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-BAR-01', 'Automatic CNC Rebar Bending & Cutting Machine Workstation', 'own', NULL, 'day', 850.00, 110.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-bar-01');

INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, vendor_id, rental_rate_unit, rental_rate, internal_hourly_rate, status)
SELECT 'EQ-WELD-01', 'Mobile Diesel Engine-Driven Multi-Process Welder 400A', 'own', NULL, 'day', 650.00, 85.00, 'available'
WHERE NOT EXISTS (SELECT 1 FROM equipment_master WHERE LOWER(TRIM(equipment_code)) = 'eq-weld-01');


-- ============================================================================
-- 10. Stores & Warehouses (+5 Strategic Regional Logistics Hubs)
-- ============================================================================

INSERT INTO stores (store_code, store_name, project_id, location, is_active)
SELECT 'WH-DXB-CENTRAL', 'UAE Central Logistics Hub — Dubai South', NULL, 'Plot 402, Dubai Logistics City, DWC Dubai', 1
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE LOWER(TRIM(store_code)) = 'wh-dxb-central');

INSERT INTO stores (store_code, store_name, project_id, location, is_active)
SELECT 'WH-JAFZA-DEPOT', 'Jebel Ali Free Zone Bonded Yard & Storage', NULL, 'JAFZA North Gate 4, Warehouse 18, Dubai', 1
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE LOWER(TRIM(store_code)) = 'wh-jafza-depot');

INSERT INTO stores (store_code, store_name, project_id, location, is_active)
SELECT 'WH-NCR-NORTH', 'North Regional Construction Depot — Manesar', NULL, 'Sector 8, IMT Manesar, Gurugram NCR', 1
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE LOWER(TRIM(store_code)) = 'wh-ncr-north');

INSERT INTO stores (store_code, store_name, project_id, location, is_active)
SELECT 'WH-BLR-SOUTH', 'South Regional Central Depot — Peenya', NULL, 'Phase 2, Peenya Industrial Area, Bengaluru', 1
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE LOWER(TRIM(store_code)) = 'wh-blr-south');

INSERT INTO stores (store_code, store_name, project_id, location, is_active)
SELECT 'WH-HYD-CENTRAL', 'Telangana Regional Distribution Yard — Patancheru', NULL, 'IDA Patancheru, Outer Ring Road Exit 3, Hyderabad', 1
WHERE NOT EXISTS (SELECT 1 FROM stores WHERE LOWER(TRIM(store_code)) = 'wh-hyd-central');


-- ============================================================================
-- 11. Customers (+7 Enterprise Clients)
-- ============================================================================

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-DAMAC-01', 'Damac Properties PJSC', 'Ziad El Chaar', '502345678', '+971', 'commercial@damacgroup.com', 'accounts.payable@damacgroup.com', 2, 'Dubai', 'Dubai', 'P.O. Box 2195', 'TRN', '100678901200003', 'Trade License', 'CN-9081234', 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-damac-01');

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-ALDAR-01', 'Aldar Properties PJSC', 'Hamad Al-Hammadi', '503456789', '+971', 'procurement@aldar.com', 'invoices@aldar.com', 2, 'Abu Dhabi', 'Abu Dhabi', 'P.O. Box 51133', 'TRN', '100789012300003', 'Trade License', 'CN-7182934', 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-aldar-01');

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-SHAPOORJI-01', 'Shapoorji Pallonji Real Estate', 'Kyrus Mistry', '9820123456', '+91', 'commercial@shapoorji.com', 'vendor.invoices@shapoorji.com', 1, 'Maharashtra', 'Mumbai', '400001', 'GSTIN', '27AAACS4938J1ZX', 'PAN', 'AAACS4938J', 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-shapoorji-01');

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-BRIGADE-01', 'Brigade Enterprises Ltd', 'Pavitra Shankar', '9845012345', '+91', 'contracts@brigadegroup.com', 'finance.projects@brigadegroup.com', 1, 'Karnataka', 'Bengaluru', '560055', 'GSTIN', '29AAACB1402H1ZZ', 'PAN', 'AAACB1402H', 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-brigade-01');

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-OBEROI-01', 'Oberoi Realty Limited', 'Vikas Oberoi', '9821098765', '+91', 'commercial@oberoirealty.com', 'billing@oberoirealty.com', 1, 'Maharashtra', 'Mumbai', '400063', 'GSTIN', '27AAACO1293M1Z2', 'PAN', 'AAACO1293M', 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-oberoi-01');

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-LODHA-01', 'Macrotech Developers (Lodha Group)', 'Abhishek Lodha', '9820987654', '+91', 'procurement@lodhagroup.com', 'ap.finance@lodhagroup.com', 1, 'Maharashtra', 'Mumbai', '400013', 'GSTIN', '27AAACL8392K1Z9', 'PAN', 'AAACL8392K', 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-lodha-01');

INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value, currency_id, status)
SELECT 'CUST-NAKHEEL-01', 'Nakheel PJSC', 'Ali Rashid Lootah', '504567891', '+971', 'info@nakheel.com', 'vendorbills@nakheel.com', 2, 'Dubai', 'Dubai', 'P.O. Box 17777', 'TRN', '100890123400003', 'Trade License', 'CN-5291847', 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE LOWER(TRIM(customer_code)) = 'cust-nakheel-01');


-- ============================================================================
-- 12. Employees / HR Roles (+8 Key Project & Technical Personnel)
-- ============================================================================

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-PM-01', 'Amitav Ghosh', 'amitav.ghosh@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2540, 'Projects', 45.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'amitav.ghosh@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-SE-01', 'Kunal Deshmukh', 'kunal.deshmukh@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2541, 'Engineering', 35.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'kunal.deshmukh@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-MEP-01', 'Feroz Khan', 'feroz.khan@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2541, 'Quality', 38.00, 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'feroz.khan@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-QS-01', 'Sneha Sharma', 'sneha.sharma@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2, 'Engineering', 32.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'sneha.sharma@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-PROC-01', 'Manoj Tiwari', 'manoj.tiwari@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2542, 'Procurement', 30.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'manoj.tiwari@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-FIN-01', 'Ananya Roy', 'ananya.roy@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2543, 'Accounts', 40.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'ananya.roy@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-HSE-01', 'David D''Souza', 'david.dsouza@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 2, 'Operations', 36.00, 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'david.dsouza@azurebuildcon.com');

INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, country_id, status)
SELECT 'EMP-HR-01', 'Preeti Verma', 'preeti.verma@azurebuildcon.com', '$2b$10$UG/Anaf1mhsKt4/dkKpYXOJas9nuGkea7faiIucKXYlsnNlMk4ZS.', 3, 'HR', 28.00, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM employees WHERE LOWER(TRIM(email)) = 'preeti.verma@azurebuildcon.com');


-- ============================================================================
-- 13. Payment Terms (+4 Standard Industry Milestones)
-- ============================================================================

INSERT INTO payment_terms (term_name, description, customer_id, project_id, type, status)
SELECT 'Standard 7-Stage Residential Apartment Slabs', 'Booking (10%), Foundation (15%), Plinth (15%), Mid-Slab (20%), Top Slab (20%), Finishing (15%), Handover (5%)', NULL, NULL, 'slab', 'active'
WHERE NOT EXISTS (SELECT 1 FROM payment_terms WHERE LOWER(TRIM(term_name)) = 'standard 7-stage residential apartment slabs');

INSERT INTO payment_terms (term_name, description, customer_id, project_id, type, status)
SELECT 'Commercial 30-Day Certified Progress Claim', 'Progressive monthly valuation billed against approved site survey and completed work logs with 30-day net credit', NULL, NULL, 'monthly', 'active'
WHERE NOT EXISTS (SELECT 1 FROM payment_terms WHERE LOWER(TRIM(term_name)) = 'commercial 30-day certified progress claim');

INSERT INTO payment_terms (term_name, description, customer_id, project_id, type, status)
SELECT 'Turnkey Design-Build Milestone Slabs', 'Mobilization (10%), Sub-structure (25%), Super-structure (30%), Building Envelope (20%), Testing & Handover (15%)', NULL, NULL, 'slab', 'active'
WHERE NOT EXISTS (SELECT 1 FROM payment_terms WHERE LOWER(TRIM(term_name)) = 'turnkey design-build milestone slabs');

INSERT INTO payment_terms (term_name, description, customer_id, project_id, type, status)
SELECT '90% Execution + 10% Defect Liability Retention', '90% progressive milestone releases upon work completion, 10% retained for 12 months Defect Liability Period release', NULL, NULL, 'slab', 'active'
WHERE NOT EXISTS (SELECT 1 FROM payment_terms WHERE LOWER(TRIM(term_name)) = '90% execution + 10% defect liability retention');


-- ============================================================================
-- 14. Company Calendars (+2 Regional Calendars) & Holidays (+8 Public Holidays)
-- ============================================================================

INSERT INTO company_calendar (calendar_name, project_id, working_days_json, working_hours_per_day, status)
SELECT 'UAE Construction Site Calendar 2026', NULL, '[1,2,3,4,5,6]', 8.00, 1
WHERE NOT EXISTS (SELECT 1 FROM company_calendar WHERE LOWER(TRIM(calendar_name)) = 'uae construction site calendar 2026');

INSERT INTO company_calendar (calendar_name, project_id, working_days_json, working_hours_per_day, status)
SELECT 'Indian Industrial Calendar 2026', NULL, '[1,2,3,4,5,6]', 8.00, 1
WHERE NOT EXISTS (SELECT 1 FROM company_calendar WHERE LOWER(TRIM(calendar_name)) = 'indian industrial calendar 2026');

-- Holidays for UAE Calendar (resolve dynamically by calendar_name)
INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-01-01', 'New Year''s Day', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'UAE Construction Site Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-01-01');

INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-03-20', 'Eid Al Fitr (Day 1)', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'UAE Construction Site Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-03-20');

INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-05-27', 'Arafat Day', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'UAE Construction Site Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-05-27');

INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-12-02', 'UAE National Day', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'UAE Construction Site Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-12-02');

-- Holidays for Indian Calendar (resolve dynamically by calendar_name)
INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-01-26', 'Republic Day', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'Indian Industrial Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-01-26');

INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-08-15', 'Independence Day', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'Indian Industrial Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-08-15');

INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-10-02', 'Mahatma Gandhi Jayanti', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'Indian Industrial Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-10-02');

INSERT INTO holidays (calendar_id, holiday_date, description, type)
SELECT c.id, '2026-11-08', 'Diwali Festival', 'public_holiday'
FROM company_calendar c
WHERE c.calendar_name = 'Indian Industrial Calendar 2026'
AND NOT EXISTS (SELECT 1 FROM holidays WHERE calendar_id = c.id AND holiday_date = '2026-11-08');


-- ============================================================================
-- 15. Invoice Templates (+4 Country-Specific Templates)
-- ============================================================================

INSERT INTO invoice_templates (template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format, is_default, is_active)
SELECT 'Saudi Arabia Tax Invoice (ZATCA Compliant)', 3, 'all', 3, 'tax_invoice', 'INV-SA', '{PREFIX}-{YYYY}-{SEQ}', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE LOWER(TRIM(template_name)) = 'saudi arabia tax invoice (zatca compliant)');

INSERT INTO invoice_templates (template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format, is_default, is_active)
SELECT 'Singapore GST Invoice (IRAS Standard)', 10, 'all', 471, 'tax_invoice', 'INV-SG', '{PREFIX}-{YYYY}-{SEQ}', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE LOWER(TRIM(template_name)) = 'singapore gst invoice (iras standard)');

INSERT INTO invoice_templates (template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format, is_default, is_active)
SELECT 'Germany EU VAT Invoice (Steuerberater)', 18, 'all', 277, 'tax_invoice', 'INV-DE', '{PREFIX}-{YYYY}-{SEQ}', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE LOWER(TRIM(template_name)) = 'germany eu vat invoice (steuerberater)');

INSERT INTO invoice_templates (template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format, is_default, is_active)
SELECT 'Australia Commercial Tax Invoice (ATO Compliant)', 11, 'all', 3, 'tax_invoice', 'INV-AU', '{PREFIX}-{YYYY}-{SEQ}', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE LOWER(TRIM(template_name)) = 'australia commercial tax invoice (ato compliant)');


-- ============================================================================
-- 16. Record Migration in schema_migrations
-- ============================================================================

INSERT INTO schema_migrations (version, applied_at)
SELECT '145_comprehensive_demo_master_data_setup.sql', NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM schema_migrations WHERE version = '145_comprehensive_demo_master_data_setup.sql'
);

