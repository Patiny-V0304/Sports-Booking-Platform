-- Run against booking_db after backup, before starting the new application with ddl-auto=validate.
-- This changes schema only. Historical simulated payments never become withdrawable money.
BEGIN;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS owner_id uuid;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS contact_name varchar(255);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS contact_phone varchar(255);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS note varchar(500);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS confirmed_at timestamp(6);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deposit_deadline timestamp(6);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deposit_paid numeric(38,2) DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS balance_paid numeric(38,2) DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS voucher_reserved boolean DEFAULT false;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS revenue_settled boolean DEFAULT false;
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK (status IN ('REQUESTED','PENDING','BOOKED','CHECKED_IN','COMPLETED','CANCELLED','EXPIRED','NO_SHOW'));
UPDATE bookings SET deposit_deadline = created_at + interval '5 minutes' WHERE status = 'PENDING' AND deposit_deadline IS NULL;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS original_trans_id bigint;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS applied boolean DEFAULT false;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS source_payment_id uuid UNIQUE;
CREATE TABLE IF NOT EXISTS momo_orders (
    id varchar(255) PRIMARY KEY, booking_id uuid NOT NULL REFERENCES bookings(id), request_id varchar(255) NOT NULL UNIQUE,
    purpose varchar(255) NOT NULL, amount numeric(38,2) NOT NULL, status varchar(255) NOT NULL,
    trans_id bigint UNIQUE, pay_url varchar(2000), qr_code_url varchar(2000), created_at timestamp(6)
);
CREATE TABLE IF NOT EXISTS owner_accounts (
    id uuid PRIMARY KEY, available numeric(38,2) NOT NULL DEFAULT 0 CHECK (available >= 0),
    reserved numeric(38,2) NOT NULL DEFAULT 0 CHECK (reserved >= 0)
);
CREATE TABLE IF NOT EXISTS owner_wallet_entries (
    id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES owner_accounts(id), reference varchar(255) NOT NULL UNIQUE,
    description varchar(255), amount numeric(38,2) NOT NULL, created_at timestamp(6)
);
CREATE TABLE IF NOT EXISTS withdrawals (
    id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES owner_accounts(id), request_id uuid NOT NULL UNIQUE,
    amount numeric(38,2) NOT NULL CHECK (amount > 0), bank_name varchar(255), account_number varchar(255),
    account_name varchar(255), status varchar(255) NOT NULL, transfer_reference varchar(255) UNIQUE,
    processed_by uuid, created_at timestamp(6), processed_at timestamp(6)
);
CREATE INDEX IF NOT EXISTS idx_bookings_deposit_deadline ON bookings(status, deposit_deadline);
CREATE INDEX IF NOT EXISTS idx_momo_booking_purpose ON momo_orders(booking_id, purpose, status);
CREATE INDEX IF NOT EXISTS idx_owner_entries ON owner_wallet_entries(owner_id, created_at);
COMMIT;
