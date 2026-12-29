"""Seed and verify ONLY the isolated environment started by start-simulation.ps1.

Schedule changes apply only to bookings created by this check.
"""
from pathlib import Path
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import argparse
import json
import subprocess
import time
import urllib.request
import urllib.error
import uuid
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parent.parent
BASE = "http://127.0.0.1:8080/api/v1"
STATE = ROOT / ".local/simulation"
TZ = timezone(timedelta(hours=7))
CHECKS = []


def docker(*arguments, data=None):
    result = subprocess.run(
        ["docker", "compose", "-p", "sports-simulation", "-f", str(ROOT / "compose.simulation.yml"), *arguments],
        cwd=ROOT, input=data, capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if result.returncode:
        raise RuntimeError(result.stderr.strip())
    return result.stdout.strip()


def sql(database, statement):
    return docker("exec", "-T", "postgres", "psql", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-At", data=statement)


def response_for(path, token, method, body):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode("utf-8") if body is not None else None, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            status = response.status
            payload = json.loads(response.read())
    except urllib.error.HTTPError as error:
        status = error.code
        payload = json.loads(error.read())
        if status == 429:
            payload["retryAfter"] = error.headers.get("Retry-After", "60")
    return status, payload


def request(path, token=None, method="GET", body=None, expected=200):
    status, payload = response_for(path, token, method, body)
    # The fixture signs in many sample accounts from the same address.
    if path == "/auth/login" and status == 429 and expected != 429:
        delay = int(payload.get("retryAfter", 60))
        print(f"Login limit reached. Waiting {delay}s for the gateway.", flush=True)
        time.sleep(delay)
        status, payload = response_for(path, token, method, body)
    if status != expected:
        raise RuntimeError(f"{method} {path}: expected {expected}, got {status}: {payload.get('message')}")
    return payload.get("data")


def check(label, condition):
    if not condition:
        raise AssertionError(label)
    CHECKS.append(label)
    print("PASS " + label, flush=True)


def login(email):
    return request("/auth/login", method="POST", body={"phoneOrEmail": email, "password": "SanNha@123456"})["accessToken"]


def seed_venues(sql=sql, verify=True):
    catalog = json.loads((ROOT / "frontend-web/src/api/venues.json").read_text(encoding="utf-8"))
    hours = catalog["hours"]
    owners = dict(row.split("|") for row in sql("identity_db", """
        SELECT email, id FROM users WHERE role = 'FACILITY_MANAGER' AND status = 'ACTIVE'
        AND email ~ '^owner[0-9]{2}@sannha[.]test$';
    """).splitlines())
    plans = []
    for venue in catalog["venues"]:
        sport = venue["sports"][0]
        prefix = "Bàn" if sport == "TABLE_TENNIS" else "Sân"
        fid = uuid.UUID(venue["liveId"])
        rates = [{"first_hour": start, "last_hour": end,
                  "weekday": venue["weekday"][i], "weekend": venue["weekend"][i]}
                 for i, (start, end) in enumerate(zip(hours, hours[1:]))]
        plans.append({
            "id": str(fid), "manager": owners[venue["owner"] + "@sannha.test"],
            "name": venue["name"], "address": venue["address"], "sport": sport,
            "lat": venue["latitude"], "lng": venue["longitude"], "outdoor": venue["isOutdoor"],
            "courts": [{"id": str(uuid.uuid5(fid, f"A{n}")), "name": f"{prefix} A{n}"}
                       for n in range(1, venue["count"] + 1)],
            "rates": rates,
        })
    template = (ROOT / "scripts/seed-venues.sql").read_text(encoding="utf-8")
    sql("facility_db", template.replace("__VENUES__", json.dumps(plans).replace("'", "''")))
    if not verify:
        return catalog["venues"]
    today = datetime.now(TZ).date()
    for venue, plan in zip(catalog["venues"], plans):
        owner = venue["owner"]
        managed = request("/facilities/mine", login(owner + "@sannha.test"))
        check(owner + " manages the correct venue", any(f["id"] == plan["id"] for f in managed))
        public = request(f"/facilities/{plan['id']}")
        check(owner + " public map location", all(public[field] == venue[field]
              for field in ("name", "address", "latitude", "longitude")))
        court_ids = {court["id"] for court in plan["courts"]}
        for weekday in (0, 5):
            date = today + timedelta(days=(weekday - today.weekday()) % 7 or 7)
            slots = request(f"/facilities/{plan['id']}/slots?playDate={date}")
            expected = {(court["name"], hour): rate["weekend" if weekday == 5 else "weekday"]
                        for rate in plan["rates"] for court in plan["courts"]
                        for hour in range(rate["first_hour"], rate["last_hour"])}
            listed = [s for s in slots if s["courtId"] in court_ids]
            actual = {(s["courtName"], int(s["startTime"][:2])): s["price"] for s in listed}
            check(f"{owner} court names and prices on {date}",
                  len(listed) == len(expected) and expected == actual)
    return catalog["venues"]


def seed_activity(venues, admin):
    """Create sample player activity through the isolated gateway, once per fixture."""
    config = request("/payments/config")
    check("manual payment simulation only", config.get("simulation") is True
          and config.get("configured") and config.get("provider") == "VIETQR_MANUAL")
    players = {}
    for n in range(1, 51):
        email = f"player{n:02}@sannha.test"
        token = login(email)
        profile = request("/users/me", token)
        if profile["role"] != "PLAYER" or profile["email"] != email or not profile["sportProfiles"]:
            raise RuntimeError(f"Unexpected player profile: {email}")
        players[n] = token, profile
    check("50 active players with sport profiles", len(players) == 50)
    for account in ("banned", "banned02"):
        request("/auth/login", method="POST", body={
            "phoneOrEmail": account + "@sannha.test", "password": "SanNha@123456",
        }, expected=403)
    print("PASS both banned accounts rejected", flush=True)

    owners = {v["owner"]: login(v["owner"] + "@sannha.test") for v in venues}
    by_id = {v["id"]: v for v in venues}
    now = datetime.now(TZ)
    today = now.date()
    offsets = (1, 0 if now.hour < 16 else 4, 2, 3, 5)
    # An unconfirmed request is still shown as AVAILABLE. Leave those slots alone.
    requested = set(sql("booking_db", "SELECT slot_id FROM bookings WHERE status='REQUESTED'").splitlines())

    def pick(venue, day, hour, price=None):
        slots = request(f"/facilities/{venue['liveId']}/slots?playDate={day}")
        options = [s for s in slots if s["status"] == "AVAILABLE" and s["slotId"] not in requested
                   and s["sportType"] == venue["sports"][0] and (price is None or price == s["price"])]
        if not options:
            raise RuntimeError(f"No available slot for {venue['slug']} on {day}")
        return min(options, key=lambda s: (abs(int(s["startTime"][:2]) - hour), s["courtName"]))

    for n, (token, profile) in players.items():
        group, index = divmod(n - 1, 12)
        venue = by_id[f"demo-{index + 1}"]
        # Hosts play tomorrow. Guests play separately today or on a later day.
        day = today + timedelta(days=offsets[group])
        host = group == 0
        history = {b["note"]: b for b in request("/bookings/mine", token)
                   if b["facilityId"] == venue["liveId"]}

        def reservation(label, play_date, hour, matchmaking=False):
            note = f"Sân Nhà · {label} mẫu · player{n:02}"
            if note in history:
                return history[note]
            slot = pick(venue, play_date, hour)
            return request("/bookings", token, "POST", {
                "slotId": slot["slotId"], "contactName": profile["fullName"],
                "contactPhone": profile["phone"], "note": note, "hasMatchmaking": matchmaking,
            }, expected=201)["booking"]

        if host:
            cancelled = reservation("Hủy lịch", today + timedelta(days=6), 10)
            if cancelled["status"] == "REQUESTED":
                request(f"/bookings/{cancelled['id']}/cancel", token, "POST", {"cancelReason": "USER_CANCEL"})

        change_time = group == 3 and index < 8
        booking = reservation("Lịch tập", day, 17 if change_time else 17 + (index + group) % 4, host)
        path = "/bookings/" + booking["id"]
        if booking["status"] == "REQUESTED":
            booking = request(path + "/confirm", owners[venue["owner"]], "POST", {})
        if booking["status"] == "PENDING":
            payment = request(path + "/payment", token, "POST", {})
            if payment.get("simulation") is not True or payment["purpose"] != "DEPOSIT" or payment["amount"] != 40000:
                raise RuntimeError("Expected simulated deposit")
            order = payment["orderId"]
            request(f"/payments/bank/{order}/report", token, "POST", {})
            request(f"/admin/bank-transfers/{order}", admin, "POST", {
                "status": "CONFIRMED", "bankTransactionRef": "SIM-" + order, "receivedAmount": 40000,
            })
            booking = request(path, token)
        # Respect changes made by testers after the initial run.
        if booking["status"] != "BOOKED" or booking["playDate"] < today.isoformat():
            continue
        if change_time and not booking["rescheduleCount"] and booking["playDate"] > today.isoformat():
            replacement = pick(venue, booking["playDate"], 18, booking["courtPrice"])
            request(path + "/reschedule?newSlotId=" + replacement["slotId"], token, "PUT")
        if host and booking["playDate"] > today.isoformat():
            seed_room(booking, token, profile, players[n + 12][0], index)
        if n % 10 == 0:
            print(f"Processed {n} players", flush=True)

    counts = sql("booking_db", """
        SELECT count(*), count(DISTINCT booker_id), count(DISTINCT note)
        FROM bookings WHERE note ~ '^Sân Nhà · (Lịch tập|Hủy lịch) mẫu · player[0-9]{2}$';
    """)
    check("50 unique players, 50 practice bookings and 12 cancellation examples", counts == "62|50|62")


def seed_room(booking, token, profile, guest, index):
    if any(lobby["bookingId"] == booking["id"] for lobby in request("/lobbies/mine", token)):
        return
    sport = booking["sportType"]
    level = next(p["skillLevel"] for p in profile["sportProfiles"] if p["sportType"] == sport)
    recruits = 1 if sport == "TABLE_TENNIS" else 3
    lobby = request("/lobbies", token, "POST", {
        "bookingId": booking["id"], "sportType": sport, "requiredSkillLevel": level,
        "maxRecruits": recruits, "shareAmountPerPerson": int(booking["courtPrice"]) // (recruits + 1),
        "hostVietqrUrl": "https://example.com/simulation-only.png",
    }, expected=201)
    room = "/lobbies/" + lobby["id"]
    member = request(room + "/join", guest, "POST", {}, expected=201)
    if recruits > 1 and index % 2 == 0:
        request(f"{room}/members/{member['userId']}/approval?decision=APPROVED", token, "PUT")


def check_contention(owner, player, facility_id, day, slot_id, admin=None):
    """Use one technical slot and only change deadlines on requests created by this run."""
    players = [player, login("player02@sannha.test")]
    body = {"slotId": slot_id, "contactName": "Test dat cung ca", "contactPhone": "0900000004",
            "hasMatchmaking": False, "note": "Simulation contention check"}

    def create(token):
        return request("/bookings", token, "POST", body, expected=201)["booking"]

    def slot_status():
        slots = request(f"/facilities/{facility_id}/slots?playDate={day}")
        return next(item["status"] for item in slots if item["slotId"] == slot_id)

    def confirm(booking):
        return response_for(f"/bookings/{booking['id']}/confirm", owner, "POST", {})[0]

    with ThreadPoolExecutor(max_workers=2) as pool:
        bookings = list(pool.map(create, players))
        check("free requests have deadlines and leave the court available",
              all(b["status"] == "REQUESTED" and b["requestDeadline"] for b in bookings) and slot_status() == "AVAILABLE")
        request("/bookings", player, "POST", body, expected=409)
        check("only one simultaneous confirmation succeeds", sorted(pool.map(confirm, bookings)) == [200, 409])
    results = [(request(f"/bookings/{b['id']}", token), token) for b, token in zip(bookings, players)]
    check("one pending deposit and one closed competing request",
          sorted(b["status"] for b, _ in results) == ["EXPIRED", "PENDING"]
          and any(b.get("cancelReason") == "SLOT_TAKEN" for b, _ in results))
    winner, token = next(item for item in results if item[0]["status"] == "PENDING")
    check("awaiting deposit holds the court", slot_status() == "LOCKED")
    request(f"/bookings/{winner['id']}/cancel", token, "POST", {"cancelReason": "USER_CANCEL"})
    check("cancellation releases the same court", slot_status() == "AVAILABLE")

    late = uuid.UUID(create(player)["id"])
    sql("booking_db", f"UPDATE bookings SET created_at=created_at - interval '31 minutes' WHERE id='{late}' AND status='REQUESTED';")
    request(f"/bookings/{late}/confirm", owner, "POST", {}, expected=409)
    def expire_deposit(booking_id):
        sql("booking_db", f"UPDATE bookings SET deposit_deadline=confirmed_at - interval '1 second' WHERE id='{booking_id}' AND status='PENDING';")
        for _ in range(45):
            if slot_status() == "AVAILABLE":
                break
            time.sleep(1)
        expired = request(f"/bookings/{booking_id}", player)
        check("deposit timeout automatically releases the court",
              expired["cancelReason"] == "PAYMENT_TIMEOUT" and slot_status() == "AVAILABLE")

    unpaid = uuid.UUID(create(player)["id"])
    request(f"/bookings/{unpaid}/confirm", owner, "POST", {})
    expire_deposit(unpaid)
    check("expired requests cannot be confirmed", request(f"/bookings/{late}", player)["cancelReason"] == "REQUEST_TIMEOUT")
    if admin:
        pending = uuid.UUID(create(player)["id"])
        request(f"/bookings/{pending}/confirm", owner, "POST", {})
        transfer = request(f"/bookings/{pending}/payment", player, "POST", {})
        request(f"/payments/bank/{transfer['orderId']}/report", player, "POST", {})
        ticket = request(f"/bookings/{pending}", player)
        check("report is visible on the ticket without crediting the deposit",
              ticket["transferStatus"] == "REPORTED" and ticket["depositPaid"] == 0)
        expire_deposit(pending)
        code = ticket["bookingCode"]
        matches = request("/admin/bank-transfers?bookingCode=" + code, admin)
        check("admin finds the reported transfer by booking code",
              len(matches) == 1 and matches[0]["orderId"] == transfer["orderId"])
        review = {"status": "CONFIRMED", "bankTransactionRef": "SIM" + uuid.uuid4().hex, "receivedAmount": 40000}
        for _ in range(2):
            request(f"/admin/bank-transfers/{transfer['orderId']}", admin, "POST", review)
        ticket = request(f"/bookings/{pending}", player)
        refunds = [r for r in request("/admin/bank-refunds", admin) if r["bookingCode"] == code]
        check("late review queues exactly one refund and never reopens the ticket",
              ticket["status"] == "EXPIRED" and ticket["refundStatus"] == "PENDING"
              and ticket["refundAmount"] == 40000 and len(refunds) == 1 and slot_status() == "AVAILABLE")
        confirm_simulated_refund(admin, player, ticket, refunds[0])


def confirm_simulated_refund(admin, player, ticket, refund):
    request(f"/admin/bank-refunds/{refund['id']}", admin, "POST", {"transferReference": "SIM" + uuid.uuid4().hex})
    check("player sees refund completion", request(f"/bookings/{ticket['id']}", player)["refundStatus"] == "SUCCESS")


def check_course_lobbies(create_booking, available, player, owner, admin):
    member = login("player02@sannha.test")

    def wait_for_room(room_id, matches):
        for _ in range(40):
            room = next(r for r in request("/lobbies/mine", member) if r["id"] == room_id)
            if matches(room):
                return room
            time.sleep(1)
        raise AssertionError("Room not synchronized within 40s")

    for move in (True, False):
        ticket = create_booking(matchmaking=True)
        path = "/bookings/" + ticket["id"]
        lobby = request("/lobbies", player, "POST", {
            "bookingId": ticket["id"], "sportType": "BADMINTON", "maxRecruits": 1,
            "requiredSkillLevel": "NEWBIE", "shareAmountPerPerson": 20000,
            "hostVietqrUrl": "https://example.com/simulation-only.png",
        }, expected=201)
        room = "/lobbies/" + lobby["id"]
        joined = request(room + "/join", member, "POST", {}, expected=201)
        participant = room + "/members/" + joined["userId"]
        request(participant + "/approval?decision=APPROVED", player, "PUT")
        request(room + "/report-paid", member, "POST", {})
        request(participant + "/confirm-paid", player, "PUT")
        if move:
            replacement = next(s for s in available if s["startTime"] != ticket["startTime"])
            available.remove(replacement)
            moved = request(path + "/reschedule?newSlotId=" + replacement["slotId"], player, "PUT")
            updated = wait_for_room(lobby["id"], lambda r: r["scheduleChanged"] and r["startTime"] == moved["startTime"])
            slots = request(f"/facilities/{ticket['facilityId']}/slots?playDate={ticket['playDate']}")
            states = {s["slotId"]: s["status"] for s in slots}
            check("rescheduling updates both slots and the member's room via RabbitMQ",
                  updated["playDate"] == moved["playDate"] and updated["endTime"] == moved["endTime"]
                  and states[ticket["slotId"]] == "AVAILABLE" and states[replacement["slotId"]] == "BOOKED")
            request(participant + "/leave", member, "PUT")
            check("paid member can leave the rescheduled team",
                  request(room + "/members/me", member)["joinStatus"] == "LEFT")
        else:
            request(path + "/cancel", owner, "POST", {"cancelReason": "OWNER_CANCEL"})
            updated = wait_for_room(lobby["id"], lambda r: r["status"] == "CANCELLED")
            cancelled = request(path, player)
            check("owner cancellation closes the room and queues the entire deposit separately",
                  cancelled["status"] == "CANCELLED" and cancelled["refundStatus"] == "PENDING"
                  and cancelled["refundAmount"] == 40000 and updated["myPaymentStatus"] == "PAID")
        request(participant + "/refund", player, "PUT")
        check("host reports sending the share back",
              request(room + "/members/me", member)["paymentStatus"] == "REFUND_SENT")
        request(participant + "/received", member, "PUT")
        check("member confirms receipt independently of the booking deposit",
              request(room + "/members/me", member)["paymentStatus"] == "REFUNDED"
              and request(path, player)["status"] == ("BOOKED" if move else "CANCELLED"))
        if move:
            request(path + "/cancel", owner, "POST", {"cancelReason": "OWNER_CANCEL"})
        refund = next(r for r in request("/admin/bank-refunds", admin) if r["bookingCode"] == ticket["bookingCode"])
        confirm_simulated_refund(admin, player, ticket, refund)


def seed_reviews(venues):
    """Give sample players one past, complimentary session each. Publish through the normal review API."""
    samples = {
        "hung-cuong": [
            (7, 5, "Mặt thảm bám chân, đổi hướng khi đánh đôi khá thoải mái. Nhóm mình thích sân A1."),
            (19, 4, "Đèn sáng đều, đứng cuối sân vẫn thấy cầu rõ. Giá mà có thêm ghế chờ bên ngoài."),
            (31, 5, "Nhóm mình đến sớm vài phút, được chỉ đúng sân ngay. Vào chơi đúng giờ hẹn."),
        ],
        "pickleball-di-an": [
            (9, 4, "Vạch sân rõ, bóng nảy đều. Chơi ngoài trời thì mình thích ca chiều mát hơn."),
            (21, 5, "Khoảng trống sau đường biên đủ rộng để lùi đỡ bóng. Đánh đôi rất ổn."),
            (33, 3, "Sân dễ tìm. Hôm mình chơi có gió nên hơi khó tập giao bóng, lần sau sẽ thử ca sáng."),
        ],
        "ky-hoa": [
            (1, 5, "Đi cùng bạn mới tập, hai đứa có đủ chỗ để khởi động và tập phông cầu."),
            (13, 4, "Sân sạch, lưới căng vừa phải. Lần đầu đến mình mất vài phút tìm lối vào."),
        ],
        "hoa-lu": [
            (3, 5, "Bàn phẳng, bóng nảy đều cả hai bên. Tập giao bóng và đỡ xoáy rất thích."),
            (15, 5, "Ánh sáng không bị chói lúc đánh trái tay. Khoảng cách giữa các bàn khá thoải mái."),
        ],
    }
    check("review fixtures only run in simulation", request("/payments/config").get("simulation") is True)
    players = dict(row.split("|") for row in sql("identity_db", """
        SELECT email, id FROM users WHERE role='PLAYER' AND status='ACTIVE' AND email LIKE 'player%@sannha.test';
    """).splitlines())
    catalog = {v["slug"]: v["liveId"] for v in venues}
    planned, submissions = [], []
    for slug, entries in samples.items():
        fid = uuid.UUID(catalog[slug])
        for index, (number, stars, text) in enumerate(entries, start=1):
            email = f"player{number:02}@sannha.test"
            booking = uuid.uuid5(fid, "sample-review:" + email)
            planned.append(dict(booking=str(booking), player=players[email], court=str(uuid.uuid5(fid, f"A{index}")),
                                slot=str(uuid.uuid5(booking, "slot")), reservation=str(uuid.uuid5(booking, "reservation")),
                                days_ago=35 + number, hour=16 + index))
            submissions.append((email, str(booking), stars, "[Mẫu] " + text))
    # Stable IDs let a rerun recover after either database write or a partial API submission.
    fixtures = json.dumps(planned).replace("'", "''")
    slots = sql("facility_db", rf"""
        \set QUIET on
        BEGIN;
        SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';
        CREATE TEMP TABLE fixtures ON COMMIT DROP AS
            SELECT * FROM jsonb_to_recordset('{fixtures}') AS t(booking uuid, player uuid, court uuid,
                slot uuid, reservation uuid, days_ago int, hour int);
        INSERT INTO court_slots(id, court_id, play_date, start_time, end_time, price, status, current_booking_id, reservation_id)
        SELECT t.slot, t.court, current_date-t.days_ago, make_time(t.hour,0,0), make_time(t.hour+1,0,0),
               0, 'BOOKED', t.booking, t.reservation
        FROM fixtures t JOIN courts c ON c.id=t.court JOIN facilities f ON f.id=c.facility_id
        WHERE f.business_license_url='https://example.com/simulation-venues.pdf'
          AND NOT EXISTS (SELECT FROM court_slots s WHERE s.court_id=t.court AND s.play_date=current_date-t.days_ago
              AND s.start_time < make_time(t.hour+1,0,0) AND s.end_time > make_time(t.hour,0,0))
        ON CONFLICT (id) DO NOTHING;
        SELECT json_agg(r) FROM (
            SELECT t.*, s.play_date, s.start_time, s.end_time, c.court_name, c.sport_type, f.id AS fid, f.name, f.manager_id
            FROM fixtures t JOIN court_slots s ON s.id=t.slot AND s.current_booking_id=t.booking
                AND s.court_id=t.court AND s.reservation_id=t.reservation AND s.play_date < current_date
            JOIN courts c ON c.id=t.court JOIN facilities f ON f.id=c.facility_id
        ) r;
        COMMIT;
    """)
    rows = json.loads(slots or "[]")
    check("past sample slots match the planned tickets", len(rows) == len(planned))
    tickets = json.dumps(rows).replace("'", "''")
    sql("booking_db", f"""
        INSERT INTO bookings(id, booking_code, booker_id, facility_id, owner_id, facility_name, court_id, court_name,
            slot_id, reservation_id, sport_type, play_date, start_time, end_time, status, created_at, confirmed_at,
            checked_in_at, completed_at, note, qr_checkin_token, has_matchmaking, reschedule_count, voucher_reserved,
            court_price, facility_discount, platform_discount, deposit_amount, remaining_amount, platform_fee,
            net_owner_deposit_rev, deposit_paid, balance_paid, refund_amount, revenue_settled)
        SELECT booking, 'SAMPLE-' || replace(booking::text,'-',''), player, fid, manager_id, name, court, court_name,
            slot, reservation, sport_type, play_date, start_time, end_time, 'COMPLETED',
            play_date + start_time - interval '2 hours', play_date + start_time - interval '110 minutes',
            play_date + start_time, play_date + end_time, 'Sân Nhà · Vé trải nghiệm miễn phí mẫu',
            'SAMPLE-' || booking::text, false, 0, false, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, true
        FROM jsonb_to_recordset('{tickets}') AS t(booking uuid, player uuid, fid uuid, manager_id uuid, name text,
            court uuid, court_name text, slot uuid, reservation uuid, sport_type text, play_date date,
            start_time time, end_time time)
        ON CONFLICT (id) DO NOTHING;
    """)
    created = 0
    for email, booking, stars, comment in submissions:
        token = login(email)
        existing = next((r for r in request("/facilities/reviews/mine", token) if r["bookingId"] == booking), None)
        if existing is None:
            request("/reviews/post-match", token, "POST", {
                "bookingId": booking, "facilityReview": {"starRating": stars, "comment": comment},
            }, expected=201)
            created += 1
        elif existing["starRating"] != stars or existing["comment"] != comment:
            raise RuntimeError(f"Existing review differs for sample ticket {booking}, leaving it unchanged")
    print(f"Created {created} sample reviews")
    for slug, entries in samples.items():
        path = "/facilities/" + catalog[slug]
        summary = request(path + "/reviews")
        check(f"{slug}: {summary['total']} reviews, score {summary['ratingAvg']}",
              summary["total"] >= len(entries) and request(path)["ratingAvg"] == summary["ratingAvg"])


def check_reviews(booking, player, member):
    facility = f"/facilities/{booking['facilityId']}"
    path = facility + "/reviews"
    before = request(path)
    review = {"bookingId": booking["id"], "facilityReview": {"starRating": 4, "comment": "  Simulation review  "}}
    request("/facilities/reviews/mine", expected=401)
    request("/reviews/post-match", member, "POST", review, expected=403)
    for invalid in ({"starRating": 6}, {"starRating": 4, "comment": "x" * 501}):
        request("/reviews/post-match", player, "POST", dict(review, facilityReview=invalid), expected=400)
    request("/reviews/post-match", player, "POST", review, expected=201)
    request("/reviews/post-match", player, "POST", review, expected=409)
    after = request(path + "?stars=4&page=0")
    check("verified reviews count once and update the public score",
          after["total"] == before["total"] + 1 and after["counts"][3] == before["counts"][3] + 1
          and after["ratingAvg"] == request(facility)["ratingAvg"])
    check("public feedback does not include booking or player information",
          after["items"][0]["comment"] == "Simulation review"
          and all(item["starRating"] == 4 and set(item) <= {"id", "starRating", "comment", "createdAt"} for item in after["items"]))
    check("only the author can link the review to a ticket",
          any(r["bookingId"] == booking["id"] for r in request("/facilities/reviews/mine", player))
          and all(r["bookingId"] != booking["id"] for r in request("/facilities/reviews/mine", member)))


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--seed-only", action="store_true")
    mode.add_argument("--seed-reviews", action="store_true", help="Add sample reviews on four venues, once per ticket")
    mode.add_argument("--check-coursework", action="store_true", help="Verify five booking and team scenarios in simulation")
    mode.add_argument("--check-contention", action="store_true", help="Check simultaneous confirmations and timeout recovery")
    mode.add_argument("--check-reviews", action="store_true", help="Complete one simulated booking and test court reviews")
    mode.add_argument("--seed-activity", action="store_true", help="Seed players, bookings and lobbies without running payment tests")
    args = parser.parse_args()
    if not (STATE / "processes.json").exists():
        raise RuntimeError("No owned simulation environment is recorded. Start scripts/start-simulation.ps1 first.")
    # Reject any default/production database connection before loading fixtures.
    rows = sql("postgres", "SELECT datname FROM pg_database WHERE datname IN ('identity_db','booking_db','facility_db','matchmaking_db');")
    check("isolated Docker project has four application databases", len(rows.splitlines()) == 4)
    for attempt in range(36):
        try:
            request("/facilities/nearby")
            break
        except Exception:
            if attempt == 35:
                raise
            time.sleep(5)
    # This is the isolated project's PostgreSQL service, not sports-postgres or the main volume.
    sql("identity_db", (ROOT / "init-db/seed-test-accounts.sql").read_text(encoding="utf-8"))
    player, owner, admin, other_owner = [login(email) for email in ["player01@sannha.test", "owner01@sannha.test", "admin@sannha.test", "owner02@sannha.test"]]
    # Identity's signing key must be the simulation-specific key before any fixture API mutation.
    import hmac
    import hashlib
    import base64
    signed, signature = player.rsplit(".", 1)
    header = json.loads(base64.urlsafe_b64decode(player.split('.')[0] + '==='))
    hash_algorithm = {"HS256": hashlib.sha256, "HS384": hashlib.sha384, "HS512": hashlib.sha512}.get(header.get("alg"))
    if hash_algorithm is None:
        raise RuntimeError("Unexpected simulation JWT algorithm")
    expected_signature = base64.urlsafe_b64encode(hmac.new(b"SimulationOnlyJwtSecretForLocalTesting2026NoRealAccounts", signed.encode(), hash_algorithm).digest()).decode().rstrip("=")
    check("API is signed by the isolated simulation environment", hmac.compare_digest(signature, expected_signature))
    if not (args.check_contention or args.check_reviews or args.check_coursework):
        venues = seed_venues()
    if args.seed_reviews:
        seed_reviews(venues)
        return
    if args.seed_activity:
        seed_activity(venues, admin)
        return
    facilities = request("/facilities/mine", owner)
    facility = next((item for item in facilities if item["name"] == "San mo phong thanh toan"), None)
    if facility is None:
        facility = request("/facilities/register", owner, "POST", {
            "name": "San mo phong thanh toan", "address": "Du lieu thu nghiem - TP. Ho Chi Minh",
            "latitude": 10.8018, "longitude": 106.7144,
            "businessLicenseUrl": "https://example.com/simulation-only.pdf", "isOutdoor": False,
        }, expected=201)
    facility_id = str(uuid.UUID(facility["id"]))
    if facility["status"] != "ACTIVE":
        request(f"/admin/facilities/{facility_id}/approval?status=ACTIVE", admin, "PUT")
    # Keep technical test slots separate from the court that people use in the UI.
    sql("facility_db", f"UPDATE courts SET court_name='ZZ - kiem thu API' WHERE facility_id='{facility_id}' AND court_name='San A1 - mo phong';")
    today = datetime.now(TZ).date().isoformat()
    today_slots = request(f"/facilities/{facility_id}/slots?playDate={today}")
    if not args.check_coursework and not any(item["courtName"] == "San A1 - trai nghiem" for item in today_slots):
        demo_slots = []
        for offset in range(3):
            demo_day = (datetime.now(TZ) + timedelta(days=offset)).date().isoformat()
            for hour in range(7, 22):
                if datetime.fromisoformat(f"{demo_day}T{hour:02d}:00:00").replace(tzinfo=TZ) <= datetime.now(TZ):
                    continue
                demo_slots.append({"playDate":demo_day,"startTime":f"{hour:02d}:00:00","endTime":f"{hour+1:02d}:00:00","price":120000})
        request(f"/facilities/{facility_id}/courts", owner, "POST", {"courtName":"San A1 - trai nghiem","sportType":"BADMINTON","slots":demo_slots}, expected=201)
    day = (datetime.now(TZ) + timedelta(days=1)).date().isoformat()
    slots = request(f"/facilities/{facility_id}/slots?playDate={day}")
    required_slots = 1 if args.seed_only or args.check_contention or args.check_reviews else 6
    court_name = f"ZZ - do an {day}" if args.check_coursework else "ZZ - kiem thu API"
    if sum(item["status"] == "AVAILABLE" and item["courtName"] == court_name for item in slots) < required_slots:
        if args.check_coursework and any(s["courtName"] == court_name for s in slots):
            court_name += "-" + uuid.uuid4().hex[:6]
        request(f"/facilities/{facility_id}/courts", owner, "POST", {
            "courtName": court_name, "sportType": "BADMINTON",
            "slots": [{"playDate": day, "startTime": f"{hour:02d}:00:00", "endTime": f"{hour+1:02d}:00:00", "price": 120000} for hour in range(7, 22)],
        }, expected=201)
        slots = request(f"/facilities/{facility_id}/slots?playDate={day}")
    available = [item for item in slots if item["status"] == "AVAILABLE" and item["courtName"] == court_name]
    (STATE / "fixtures.json").write_text(json.dumps({"facilityId": facility_id, "playDate": day}, indent=2), encoding="utf-8")
    check("sample facility and future slots available through Gateway", len(available) >= required_slots)
    if args.seed_only:
        return
    if args.check_contention:
        check_contention(owner, player, facility_id, day, available[0]["slotId"])
        return

    def balance():
        return Decimal(str(request("/owner-wallet", owner)["available"]))

    def create_booking(matchmaking=False):
        slot = available.pop(0)
        result = request("/bookings", player, "POST", {
            "slotId": slot["slotId"], "contactName": "Khach kiem thu mo phong", "contactPhone": "0900000004",
            "note": "API simulation check - no real money", "hasMatchmaking": matchmaking,
        }, expected=201)
        booking = result["booking"]
        check("request is free and awaits owner confirmation", booking["status"] == "REQUESTED")
        request(f"/bookings/{booking['id']}/simulate-payment", player, "POST", {}, expected=403)
        request(f"/bookings/{booking['id']}/confirm", owner, "POST", {})
        payment = request(f"/bookings/{booking['id']}/payment", player, "POST", {})
        check("backend offers VietQR with fixed 40000 deposit", payment["paymentMode"] == "VIETQR_MANUAL" and Decimal(str(payment["amount"])) == 40000)
        request(f"/payments/bank/{payment['orderId']}/report", player, "POST", {})
        check("player report does not credit money", Decimal(str(request(f"/bookings/{booking['id']}", player)["depositPaid"])) == 0)
        request(f"/admin/bank-transfers/{payment['orderId']}", admin, "POST", {"status":"CONFIRMED", "bankTransactionRef":"SIM"+uuid.uuid4().hex, "receivedAmount":40000})
        return request(f"/bookings/{booking['id']}", player)

    def schedule(booking, start, end):
        # Only UUIDs returned by this test and locally generated timestamps enter these SQL statements.
        booking_id, slot_id = str(uuid.UUID(booking["id"])), str(uuid.UUID(booking["slotId"]))
        values = f"play_date='{start.date().isoformat()}',start_time='{start.time().isoformat(timespec='seconds')}',end_time='{end.time().isoformat(timespec='seconds')}'"
        sql("booking_db", f"UPDATE bookings SET {values} WHERE id='{booking_id}';")
        sql("facility_db", f"UPDATE court_slots SET {values} WHERE id='{slot_id}';")

    def complete(booking):
        now = datetime.now(TZ).replace(tzinfo=None, microsecond=0)
        midnight = now.replace(hour=0, minute=0, second=0)
        schedule(booking, max(midnight, now - timedelta(minutes=10)), min(midnight + timedelta(days=1, seconds=-1), now + timedelta(minutes=20)))
        request("/bookings/verify-qr", owner, "POST", {"qrToken": booking["qrCheckinToken"]})
        payment = request(f"/bookings/{booking['id']}/payment", player, "POST", {})
        check("remaining payment after check-in is 80000", Decimal(str(payment["amount"])) == 80000)
        request(f"/payments/bank/{payment['orderId']}/report", player, "POST", {})
        request(f"/admin/bank-transfers/{payment['orderId']}", admin, "POST", {"status":"CONFIRMED", "bankTransactionRef":"SIM"+uuid.uuid4().hex, "receivedAmount":80000})
        schedule(booking, max(midnight, now - timedelta(minutes=30)), now - timedelta(seconds=1))
        request(f"/bookings/{booking['id']}/complete", owner, "POST", {})

    if args.check_coursework:
        check_contention(owner, player, facility_id, day, available.pop(0)["slotId"], admin)
        check_course_lobbies(create_booking, available, player, owner, admin)
        print(f"Five coursework scenarios passed ({len(CHECKS)} checks). No real money transferred.")
        return

    if args.check_reviews:
        booking = create_booking()
        request("/reviews/post-match", player, "POST", {"bookingId": booking["id"], "facilityReview": {"starRating": 5}}, expected=409)
        complete(booking)
        check_reviews(booking, player, login("player02@sannha.test"))
        return

    initial = balance()
    booking = create_booking(matchmaking=True)
    member = login("player02@sannha.test")
    lobby = request("/lobbies", player, "POST", {
        "bookingId": booking["id"], "sportType": "BADMINTON", "maxRecruits": 1,
        "requiredSkillLevel": "NEWBIE", "shareAmountPerPerson": 20000,
        "hostVietqrUrl": "https://example.com/simulation-only.png",
    }, expected=201)
    room = "/lobbies/" + lobby["id"]
    joined = request(room + "/join", member, "POST", {}, expected=201)
    check("member sees own pending application", request(room + "/members/me", member)["joinStatus"] == "PENDING_APPROVAL")
    member_path = room + "/members/" + joined["userId"]
    request(member_path + "/approval?decision=APPROVED", player, "PUT")
    check("approved member sees approval", request(room + "/members/me", member)["joinStatus"] == "APPROVED")
    request(room + "/report-paid", member, "POST", {})
    request(member_path + "/confirm-paid", player, "PUT")
    check("member sees share confirmed by host", request(room + "/members/me", member)["paymentStatus"] == "PAID")
    replacement = available.pop(0)
    booking = request(f"/bookings/{booking['id']}/reschedule?newSlotId={replacement['slotId']}", player, "PUT")
    check("rescheduling keeps the paid booking", booking["slotId"] == replacement["slotId"] and booking["status"] == "BOOKED")
    existing = request(f"/bookings/{booking['id']}/payment-status?purpose=DEPOSIT", player)
    check("payment order remains confirmed", existing["status"] == "CONFIRMED")
    check("deposit retry is idempotent", Decimal(str(request(f"/bookings/{booking['id']}", player)["depositPaid"])) == 40000)
    request(f"/bookings/{booking['id']}/cancel", other_owner, "POST", {"cancelReason": "OWNER_CANCEL"}, expected=403)
    complete(booking)
    for attempt in range(30):
        rooms = request("/lobbies/mine", member)
        if any(item["id"] == lobby["id"] and item["status"] == "COMPLETED" for item in rooms):
            break
        time.sleep(1)
    check("completed booking closes its lobby through the event queue",
          any(item["id"] == lobby["id"] and item["status"] == "COMPLETED" for item in rooms))
    request("/reviews/post-match", player, "POST", {
        "bookingId": booking["id"], "lobbyId": lobby["id"],
        "facilityReview": {"starRating": 5, "comment": "Simulation review"},
    }, expected=201)
    check("completed booking credits owner 108000 after 10 percent commission", balance() == initial + 108000)
    body = {"requestId": str(uuid.uuid4()), "amount": 20000, "bankName": "SIMULATION", "accountNumber": "123456789", "accountName": "CHU SAN MO PHONG"}
    withdrawal = request("/owner-wallet/withdrawals", owner, "POST", body)
    request("/owner-wallet/withdrawals", owner, "POST", body)
    check("withdrawal retry only reserves balance once", balance() == initial + 88000)
    request(f"/admin/withdrawals/{withdrawal['id']}", admin, "POST", {"status": "REJECTED"})
    check("rejected withdrawal restores available balance", balance() == initial + 108000)
    body["requestId"] = str(uuid.uuid4())
    withdrawal = request("/owner-wallet/withdrawals", owner, "POST", body)
    request(f"/admin/withdrawals/{withdrawal['id']}", admin, "POST", {"status": "PAID", "transferReference": "SIM-" + str(uuid.uuid4())})
    check("simulated withdrawal approval clears reservation", Decimal(str(request("/owner-wallet", owner)["reserved"])) == 0)
    after_withdrawal = balance()
    booking = create_booking()
    preview = request(f"/bookings/{booking['id']}/cancel-preview", player)
    check("early customer cancellation refunds full deposit", Decimal(str(preview["estimatedRefundAmount"])) == 40000)
    request(f"/bookings/{booking['id']}/cancel", player, "POST", {"cancelReason": "USER_CANCEL"})
    refund = next(r for r in request("/admin/bank-refunds", admin) if r["bookingCode"] == booking["bookingCode"])
    request(f"/admin/bank-refunds/{refund['id']}", admin, "POST", {"transferReference":"SIMREFUND"+uuid.uuid4().hex})
    check("admin refund recording updates customer refund status", request(f"/bookings/{booking['id']}", player)["refundStatus"] == "SUCCESS")
    now = datetime.now(TZ).replace(tzinfo=None, microsecond=0)
    booking = create_booking()
    schedule(booking, now + timedelta(hours=1), now + timedelta(hours=2))
    request(f"/bookings/{booking['id']}/cancel", player, "POST", {"cancelReason": "USER_CANCEL"})
    check("late cancellation splits deposit 20000 per side", balance() == after_withdrawal + 20000)
    booking = create_booking()
    schedule(booking, now + timedelta(hours=1), now + timedelta(hours=2))
    result = request(f"/bookings/{booking['id']}/cancel", owner, "POST", {"cancelReason": "OWNER_CANCEL"})
    check("owner cancellation refunds full deposit even within two hours", Decimal(str(result["refundAmount"])) == 40000 and balance() == after_withdrawal + 20000)
    booking = create_booking()
    no_show_start = now - timedelta(minutes=16)
    schedule(booking, no_show_start, min(no_show_start.replace(hour=23, minute=59, second=59), no_show_start + timedelta(hours=1)))
    request(f"/bookings/{booking['id']}/no-show", owner, "POST", {})
    check("no-show splits deposit 20000 per side", balance() == after_withdrawal + 40000)
    (STATE / "verification.json").write_text(json.dumps({"checkedAt": datetime.now(TZ).isoformat(), "mode": "SIMULATION", "checks": CHECKS, "realMoneyTransferred": False}, indent=2), encoding="utf-8")
    print(f"Simulation verified: {len(CHECKS)} assertions. No real money transferred.", flush=True)


if __name__ == "__main__":
    import urllib.parse
    main()
