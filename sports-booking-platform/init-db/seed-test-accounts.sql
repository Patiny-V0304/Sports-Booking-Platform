-- Local development fixtures. Run manually after identity-service creates users.
-- Login password for NEW fixture accounts: SanNha@123456
-- This file is intentionally NOT mounted as a Docker initialization script.
-- BCrypt hash generated and verified with Spring BCryptPasswordEncoder(10).

BEGIN;

DO $seed$
DECLARE
    account RECORD;
    fixture_password_hash CONSTANT TEXT := '$2a$10$qYyPWGSJbFf/0osfDKxMReOh/Py7/9BNvy2yNCzbcNZuhRHrWRLrK';
BEGIN
    IF current_database() <> 'identity_db' THEN
        RAISE EXCEPTION 'Connect to identity_db before loading test accounts.';
    END IF;

    IF to_regclass('public.users') IS NULL THEN
        RAISE EXCEPTION 'public.users is missing. Start identity-service to create the local schema first.';
    END IF;

    -- Keep the original IDs 4–6 for player01–03. IDs 7–17 are already in use.
    CREATE TEMP TABLE sample_players ON COMMIT DROP AS
    SELECT ('10000000-0000-4000-8000-' || lpad(num::text, 12, '0'))::uuid AS id,
           '09' || lpad(num::text, 8, '0') AS phone,
           'player' || lpad(n::text, 2, '0') || '@sannha.test' AS email,
           full_name, score, sport, skill
    FROM (VALUES
        (1, 'Nguyễn Minh Anh', 100, 'BADMINTON', 'NEWBIE'),
        (2, 'Trần Hoàng Nam', 90, 'PICKLEBALL', 'INTERMEDIATE'),
        (3, 'Lê Thảo Linh', 70, 'TABLE_TENNIS', 'GOOD'),
        (4, 'Phạm Gia Huy', 93, 'BADMINTON', 'INTERMEDIATE'),
        (5, 'Võ Khánh Vy', 79, 'PICKLEBALL', 'EXCELLENT'),
        (6, 'Đặng Quốc Bảo', 96, 'TABLE_TENNIS', 'GOOD'),
        (7, 'Bùi Ngọc Hân', 82, 'BADMINTON', 'NEWBIE'),
        (8, 'Huỳnh Tuấn Kiệt', 99, 'BADMINTON', 'INTERMEDIATE'),
        (9, 'Trương Hải Yến', 85, 'PICKLEBALL', 'GOOD'),
        (10, 'Đỗ Công Minh', 71, 'PICKLEBALL', 'EXCELLENT'),
        (11, 'Phan Quỳnh Như', 88, 'PICKLEBALL', 'INTERMEDIATE'),
        (12, 'Vũ Anh Khoa', 74, 'PICKLEBALL', 'NEWBIE'),
        (13, 'Ngô Nhật Hạ', 91, 'BADMINTON', 'GOOD'),
        (14, 'Cao Đăng Khôi', 77, 'PICKLEBALL', 'INTERMEDIATE'),
        (15, 'Dương Ngọc Trâm', 94, 'TABLE_TENNIS', 'EXCELLENT'),
        (16, 'Nguyễn Thành Đạt', 80, 'BADMINTON', 'GOOD'),
        (17, 'Trần Hoài Thương', 97, 'PICKLEBALL', 'NEWBIE'),
        (18, 'Lê Đức Duy', 83, 'TABLE_TENNIS', 'INTERMEDIATE'),
        (19, 'Lý Thanh Tâm', 100, 'BADMINTON', 'GOOD'),
        (20, 'Mai Bảo Ngọc', 86, 'BADMINTON', 'EXCELLENT'),
        (21, 'Hồ Minh Quân', 72, 'PICKLEBALL', 'INTERMEDIATE'),
        (22, 'Tạ Phương Anh', 89, 'PICKLEBALL', 'NEWBIE'),
        (23, 'Đinh Trung Hiếu', 75, 'PICKLEBALL', 'NEWBIE'),
        (24, 'Lưu Thùy Dung', 92, 'PICKLEBALL', 'INTERMEDIATE'),
        (25, 'Đoàn Khải Hoàn', 78, 'BADMINTON', 'EXCELLENT'),
        (26, 'Nguyễn Như Ý', 95, 'PICKLEBALL', 'GOOD'),
        (27, 'Võ Hữu Phúc', 81, 'TABLE_TENNIS', 'NEWBIE'),
        (28, 'Phạm Kim Ngân', 98, 'BADMINTON', 'INTERMEDIATE'),
        (29, 'Hà Xuân Trường', 84, 'PICKLEBALL', 'GOOD'),
        (30, 'Bùi Thu Hà', 70, 'TABLE_TENNIS', 'EXCELLENT'),
        (31, 'Trần Nhật Minh', 87, 'BADMINTON', 'INTERMEDIATE'),
        (32, 'Lê Thanh Mai', 73, 'BADMINTON', 'NEWBIE'),
        (33, 'Đặng Hải Đăng', 90, 'PICKLEBALL', 'NEWBIE'),
        (34, 'Nguyễn Ngọc Ánh', 76, 'PICKLEBALL', 'INTERMEDIATE'),
        (35, 'Huỳnh Gia Bảo', 93, 'PICKLEBALL', 'GOOD'),
        (36, 'Đỗ Bích Ngọc', 79, 'PICKLEBALL', 'INTERMEDIATE'),
        (37, 'Phan Hồng Phúc', 96, 'BADMINTON', 'NEWBIE'),
        (38, 'Vũ Minh Châu', 82, 'PICKLEBALL', 'INTERMEDIATE'),
        (39, 'Trương Duy Anh', 99, 'TABLE_TENNIS', 'GOOD'),
        (40, 'Hồ Mỹ Duyên', 85, 'BADMINTON', 'EXCELLENT'),
        (41, 'Bùi Trọng Nghĩa', 71, 'PICKLEBALL', 'INTERMEDIATE'),
        (42, 'Đinh Cẩm Tú', 88, 'TABLE_TENNIS', 'NEWBIE'),
        (43, 'Trần Anh Tuấn', 74, 'BADMINTON', 'NEWBIE'),
        (44, 'Nguyễn Hà My', 91, 'BADMINTON', 'INTERMEDIATE'),
        (45, 'Phạm Quang Huy', 77, 'PICKLEBALL', 'GOOD'),
        (46, 'Lâm Diệu Linh', 94, 'PICKLEBALL', 'INTERMEDIATE'),
        (47, 'Võ Nguyên Khang', 80, 'PICKLEBALL', 'EXCELLENT'),
        (48, 'Đào Thiên Kim', 97, 'PICKLEBALL', 'GOOD'),
        (49, 'Nguyễn Tấn Phát', 83, 'BADMINTON', 'GOOD'),
        (50, 'Trần Ngọc Diệp', 100, 'PICKLEBALL', 'EXCELLENT')
    ) AS p(n, full_name, score, sport, skill)
    CROSS JOIN LATERAL (SELECT n + CASE WHEN n <= 3 THEN 3 ELSE 14 END AS num) AS ids;

    FOR account IN
        SELECT * FROM (VALUES
            ('10000000-0000-4000-8000-000000000001'::UUID, '0900000001', 'admin@sannha.test',    'Quản trị mẫu',         'ADMIN',            100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000002'::UUID, '0900000002', 'owner01@sannha.test',  'Chủ sân Kỳ Hòa',       'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000003'::UUID, '0900000003', 'owner02@sannha.test',  'Chủ sân 426',    'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000008'::UUID, '0900000008', 'owner03@sannha.test',  'Chủ sân Ông Địa',    'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000009'::UUID, '0900000009', 'owner04@sannha.test',  'Chủ sân Hoa Lư',       'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000010'::UUID, '0900000010', 'owner05@sannha.test',  'Chủ sân Phú Thọ',      'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000011'::UUID, '0900000011', 'owner06@sannha.test',  'Chủ sân Botanica',     'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000012'::UUID, '0900000012', 'owner07@sannha.test',  'Chủ sân Hùng Cường', 'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000013'::UUID, '0900000013', 'owner08@sannha.test',  'Chủ sân Thiên Phú', 'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000014'::UUID, '0900000014', 'owner09@sannha.test',  'Chủ sân Dĩ An Club', 'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000015'::UUID, '0900000015', 'owner10@sannha.test',  'Chủ sân Bình An', 'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000016'::UUID, '0900000016', 'owner11@sannha.test',  'Chủ sân B.Pickleball', 'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000017'::UUID, '0900000017', 'owner12@sannha.test',  'Chủ sân An Bình', 'FACILITY_MANAGER', 100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000007'::UUID, '0900000007', 'banned@sannha.test',   'Người chơi bị khóa',   'PLAYER',            20, 'BANNED'),
            ('10000000-0000-4000-8000-000000000065'::UUID, '0900000065', 'banned02@sannha.test', 'Nguyễn Hữu Tài',       'PLAYER',            15, 'BANNED')
        ) AS fixtures(id, phone, email, full_name, role, reliability_score, status)
        UNION ALL
        SELECT id, phone, email, full_name, 'PLAYER', score, 'ACTIVE' FROM sample_players
    LOOP
        -- Refuse identifier collisions instead of changing an unrelated account.
        IF EXISTS (
            SELECT 1 FROM public.users AS u
            WHERE (u.id = account.id OR u.phone = account.phone OR lower(u.email) = account.email)
              AND (u.id IS DISTINCT FROM account.id
                   OR u.phone IS DISTINCT FROM account.phone
                   OR lower(u.email) IS DISTINCT FROM account.email)
        ) THEN
            RAISE EXCEPTION 'Fixture account % conflicts with an existing user. No accounts were changed.', account.email;
        END IF;

        INSERT INTO public.users (
            id, phone, email, password_hash, full_name, role, reliability_score, status, created_at
        ) VALUES (
            account.id, account.phone, account.email, fixture_password_hash, account.full_name,
            account.role, account.reliability_score, account.status, LOCALTIMESTAMP
        ) ON CONFLICT (id) DO NOTHING;
    END LOOP;

    INSERT INTO public.sport_profiles (id, user_id, sport_type, skill_level, total_evaluations)
    SELECT md5(p.email || '/' || p.sport)::uuid, p.id, p.sport, p.skill, 0
    FROM sample_players p JOIN public.users u ON u.id = p.id
    WHERE u.role = 'PLAYER' AND u.status = 'ACTIVE'
    ON CONFLICT (user_id, sport_type) DO NOTHING;
END;
$seed$;

COMMIT;

SELECT email, phone, full_name, role, reliability_score, status
FROM public.users
WHERE id IN (
    SELECT ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
    FROM generate_series(1, 65) AS ids(n)
)
ORDER BY phone;
