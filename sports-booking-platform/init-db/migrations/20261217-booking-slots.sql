-- Run on booking_db before starting booking-service with ddl-auto=validate.
CREATE TABLE IF NOT EXISTS booking_slots (
    slot_id uuid PRIMARY KEY,
    release_booking_id uuid,
    release_reservation_id uuid
);
CREATE INDEX IF NOT EXISTS idx_booking_slot_status ON bookings(slot_id, status);
CREATE INDEX IF NOT EXISTS idx_booking_status_created ON bookings(status, created_at);
