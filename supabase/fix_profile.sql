-- FIX: Insert Missing Profile
-- Bu komutu çalıştırarak 'profiles' tablosuna eksik olan kullanıcıyı ekleyin.
-- Böylece şirket eklerken Foreign Key hatası almayacaksınız.

INSERT INTO profiles (id, full_name, role)
VALUES ('e57f8987-2f0e-4aa3-ad3b-560eefcd44d5', 'Sistem Yöneticisi', 'consultant')
ON CONFLICT (id) DO NOTHING;

-- ŞİMDİ ŞİRKETLERİ EKLEYEBİLİRSİNİZ
INSERT INTO companies (name, sector, production_unit, consultant_id) VALUES
('Yeşil Enerji A.Ş.', 'Enerji', 'MWh', 'e57f8987-2f0e-4aa3-ad3b-560eefcd44d5'),
('EkoTekstil Ltd.', 'Tekstil', 'Adet', 'e57f8987-2f0e-4aa3-ad3b-560eefcd44d5'),
('Lojistik Plus', 'Taşımacılık', 'km', 'e57f8987-2f0e-4aa3-ad3b-560eefcd44d5');
