-- Used only by check-simulation.py against the isolated Compose database.
BEGIN;
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';
SELECT pg_advisory_xact_lock(20261216);
CREATE TEMP TABLE plans ON COMMIT DROP AS
SELECT * FROM jsonb_to_recordset('__VENUES__'::jsonb) AS v(
    id uuid, manager uuid, name text, address text, lat numeric, lng numeric,
    outdoor boolean, sport text, courts jsonb, rates jsonb
);

DO $seed$
DECLARE
    venue record;
    item record;
BEGIN
    IF current_database() <> 'facility_db' THEN RAISE EXCEPTION 'Wrong database'; END IF;
    FOR venue IN SELECT * FROM plans LOOP
        IF EXISTS (SELECT FROM facilities f WHERE (f.id = venue.id OR f.name = venue.name)
            AND (f.id <> venue.id OR f.manager_id <> venue.manager OR f.name <> venue.name
                 OR f.status <> 'ACTIVE' OR f.business_license_url <> 'https://example.com/simulation-venues.pdf'))
        THEN RAISE EXCEPTION 'Conflicting venue %', venue.id; END IF;

        INSERT INTO facilities(id, manager_id, name, address, latitude, longitude, is_outdoor,
                               business_license_url, rating_avg, status, created_at)
        VALUES(venue.id, venue.manager, venue.name, venue.address, venue.lat, venue.lng, venue.outdoor,
               'https://example.com/simulation-venues.pdf', 0, 'ACTIVE', LOCALTIMESTAMP)
        ON CONFLICT (id) DO NOTHING;

        FOR item IN SELECT * FROM jsonb_to_recordset(venue.courts) AS c(id uuid, name text) LOOP
            IF EXISTS (SELECT FROM courts c WHERE (c.id = item.id OR (c.facility_id = venue.id AND c.court_name = item.name))
                AND (c.id <> item.id OR c.facility_id <> venue.id OR c.court_name <> item.name
                     OR c.sport_type <> venue.sport OR c.status <> 'ACTIVE'))
            THEN RAISE EXCEPTION 'Conflicting court %', item.id; END IF;
            INSERT INTO courts(id, facility_id, court_name, sport_type, status)
            VALUES(item.id, venue.id, item.name, venue.sport, 'ACTIVE') ON CONFLICT (id) DO NOTHING;
        END LOOP;
    END LOOP;
END;
$seed$;

-- Keep all existing prices, locks and reservations. Only extend gaps in the calendar.
WITH schedule AS (
    SELECT court.id, current_date + d AS day, h AS hour,
           CASE WHEN extract(isodow FROM current_date + d) >= 6 THEN rate.weekend ELSE rate.weekday END AS price
    FROM plans p
    CROSS JOIN LATERAL jsonb_to_recordset(p.courts) AS court(id uuid)
    CROSS JOIN LATERAL jsonb_to_recordset(p.rates) AS rate(first_hour int, last_hour int, weekday int, weekend int)
    CROSS JOIN LATERAL generate_series(rate.first_hour, rate.last_hour - 1) h
    CROSS JOIN generate_series(0, 29) d
)
INSERT INTO court_slots(id, court_id, play_date, start_time, end_time, price, status)
SELECT md5(s.id::text || '/' || s.day::text || '/' || s.hour::text)::uuid, s.id, s.day,
       make_time(s.hour, 0, 0), make_time(s.hour+1, 0, 0), s.price, 'AVAILABLE'
FROM schedule s
WHERE s.day + make_time(s.hour,0,0) > LOCALTIMESTAMP
AND NOT EXISTS (
    SELECT FROM court_slots old WHERE old.court_id = s.id AND old.play_date = s.day
    AND old.start_time < make_time(s.hour+1,0,0) AND old.end_time > make_time(s.hour,0,0)
);
COMMIT;
