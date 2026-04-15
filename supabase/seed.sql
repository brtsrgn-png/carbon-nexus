-- SAMPLE SEED DATA
-- Run this AFTER running schema.sql

-- Note: You need to replace 'YOUR_USER_ID_HERE' with your actual Supabase User ID (UUID)
-- You can find this in the Supabase Dashboard -> Authentication -> Users
-- OR, if you are logged in the app, you can see it in the console or local storage.

-- Is there a way to auto-get it? In SQL Editor, `auth.uid()` might work if you run it while authenticated,
-- BUT usually you run scripts as postgres/service_role.
-- Best approach for a demo script: Use a placeholder or just insert companies without consultant_id constraints for now if RLS allows (it usually doesn't).
-- ALTERNATIVE: We can clear RLS temporarily or insert with the user's specific ID.

-- Let's assume the user will replace the ID.

-- 1. Insert Emission Factors (Common for everyone)
INSERT INTO emission_factors (source_name, unit, factor_value, year, region, scope_type) VALUES
('Doğalgaz', 'm3', 2.0, 2024, 'TR', 'scope1'),
('Dizel (Araç)', 'lt', 2.68, 2024, 'TR', 'scope1'),
('Elektrik (Şebeke)', 'kWh', 0.44, 2024, 'TR', 'scope2'),
('Kağıt Atığı', 'kg', 1.1, 2024, 'TR', 'scope3'),
('Su Tüketimi', 'm3', 0.3, 2024, 'TR', 'scope3');

-- 2. Insert Sample Companies
-- IMPORTANT: Replace 'YOUR_CONSULTANT_ID' with your actual User UUID from Supabase Auth!
-- Example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'

-- If you want to test RLS properly, you must use your own ID.
-- For now, I will comment this out and ask you to run a modified version, 
-- or you can insert these rows manually in the Table Editor.

/*
INSERT INTO companies (name, sector, production_unit, consultant_id) VALUES
('Yeşil Enerji A.Ş.', 'Enerji', 'MWh', 'YOUR_CONSULTANT_ID'),
('EkoTekstil Ltd.', 'Tekstil', 'Adet', 'YOUR_CONSULTANT_ID'),
('Lojistik Plus', 'Taşımacılık', 'km', 'YOUR_CONSULTANT_ID');
*/

-- AUTOMATED TRICK for SQL Editor (If running as an authenticated user context, which depends on how you run it):
-- If you run this in Supabase SQL Editor, `auth.uid()` is null usually.
-- So please manually add companies via the App UI once you implement the "Add Company" feature,
-- OR use a dummy ID and disable RLS temporarily.

-- Let's stick to providing Emission Factors which are global.
