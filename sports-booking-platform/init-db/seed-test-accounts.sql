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
            ('10000000-0000-4000-8000-000000000004'::UUID, '0900000004', 'player01@sannha.test', 'Nguyễn Minh Anh',      'PLAYER',           100, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000005'::UUID, '0900000005', 'player02@sannha.test', 'Trần Hoàng Nam',       'PLAYER',            90, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000006'::UUID, '0900000006', 'player03@sannha.test', 'Lê Thảo Linh',         'PLAYER',            70, 'ACTIVE'),
            ('10000000-0000-4000-8000-000000000007'::UUID, '0900000007', 'banned@sannha.test',   'Người chơi bị khóa',   'PLAYER',            20, 'BANNED')
        ) AS fixtures(id, phone, email, full_name, role, reliability_score, status)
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
END;
$seed$;

COMMIT;

SELECT email, phone, full_name, role, reliability_score, status
FROM public.users
WHERE id IN (
    '10000000-0000-4000-8000-000000000001'::UUID,
    '10000000-0000-4000-8000-000000000002'::UUID,
    '10000000-0000-4000-8000-000000000003'::UUID,
    '10000000-0000-4000-8000-000000000004'::UUID,
    '10000000-0000-4000-8000-000000000005'::UUID,
    '10000000-0000-4000-8000-000000000006'::UUID,
    '10000000-0000-4000-8000-000000000007'::UUID,
    '10000000-0000-4000-8000-000000000008'::UUID,
    '10000000-0000-4000-8000-000000000009'::UUID,
    '10000000-0000-4000-8000-000000000010'::UUID,
    '10000000-0000-4000-8000-000000000011'::UUID,
    '10000000-0000-4000-8000-000000000012'::UUID,
    '10000000-0000-4000-8000-000000000013'::UUID,
    '10000000-0000-4000-8000-000000000014'::UUID,
    '10000000-0000-4000-8000-000000000015'::UUID,
    '10000000-0000-4000-8000-000000000016'::UUID,
    '10000000-0000-4000-8000-000000000017'::UUID
)
ORDER BY phone;
