-- Run on booking_db after 20261206-booking-payments.sql and after a backup.
BEGIN;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS settlement_reference varchar(255) UNIQUE;
CREATE TABLE IF NOT EXISTS bank_transfer_orders (
    id uuid PRIMARY KEY, booking_id uuid NOT NULL REFERENCES bookings(id), reference varchar(25) NOT NULL UNIQUE,
    purpose varchar(255) NOT NULL, amount numeric(38,2) NOT NULL, status varchar(255) NOT NULL,
    bank_bin varchar(255), bank_name varchar(255), account_number varchar(255), account_name varchar(255),
    bank_transaction_ref varchar(255) UNIQUE, reviewed_by uuid, review_note varchar(255),
    created_at timestamp(6), reported_at timestamp(6), reviewed_at timestamp(6)
);
CREATE INDEX IF NOT EXISTS idx_bank_transfer_booking ON bank_transfer_orders(booking_id, purpose, created_at);
CREATE INDEX IF NOT EXISTS idx_bank_transfer_review ON bank_transfer_orders(status, reported_at);
COMMIT;
