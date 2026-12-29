"""Start the isolated course demo. Only --share publishes an HTTPS tunnel."""
import argparse
import json
import os
from pathlib import Path
import re
import runpy
import secrets
import subprocess
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / ".local" / "deploy"
ENV = STATE / "demo.env"
LOCAL = "http://127.0.0.1:18180"


def compose(*args, data=None, capture=False):
    command = ["docker", "compose", "--env-file", str(ENV), "-p", "sannha-demo",
               "-f", "compose.demo.yml", "--profile", "share", *args]
    result = subprocess.run(command, cwd=ROOT, input=data, text=True, encoding="utf-8", errors="replace",
                            stdout=subprocess.PIPE if capture else None, check=True)
    return result.stdout


def sql(db, statement):
    return compose("exec", "-T", "postgres", "psql", "-U", "postgres", "-d", db,
                   "-v", "ON_ERROR_STOP=1", "-At", data=statement, capture=True).strip()


def prepare():
    STATE.mkdir(parents=True, exist_ok=True)
    if not ENV.exists():
        with ENV.open("x", encoding="ascii") as out:
            for key in ("DATABASE", "BROKER", "JWT", "INTERNAL", "CODE", "COOKIE"):
                out.write(f"SN_{key}={secrets.token_hex(8 if key == 'CODE' else 32)}\n")
        ENV.chmod(0o600)
    return dict(line.split("=", 1) for line in ENV.read_text(encoding="ascii").splitlines())


def fetch(url, path, *, headers=None, body=None):
    request_headers = {"User-Agent": "SanNha-Course-Demo/1.0 (deployment health check)", **(headers or {})}
    req = urllib.request.Request(url + path, headers=request_headers, data=body)
    with urllib.request.urlopen(req, timeout=12) as res:
        return res.headers, res.read()


def check(url, config, full=True):
    if b'id="code"' not in fetch(url, "/")[1]:
        raise RuntimeError("Expected access screen")
    try:
        fetch(url, "/api/v1/facilities/nearby")
    except urllib.error.HTTPError as error:
        if error.code != 403:
            raise
    else:
        raise RuntimeError("API gate is missing")
    headers, _ = fetch(url, "/enter", headers={"X-Demo-Code": config["SN_CODE"]}, body=b"")
    cookie = headers.get("Set-Cookie", "")
    if not cookie.startswith("sn_demo=" + config["SN_COOKIE"] + ";") or "HttpOnly" not in cookie:
        raise RuntimeError("Invalid access cookie")
    auth = {"Cookie": cookie.split(";", 1)[0], "Content-Type": "application/json"}
    index = fetch(url, "/lich-dat", headers=auth)[1]
    script = re.search(rb'src="(/assets/index-[\w-]+\.js)"', index)
    if not script or b"javascript" not in fetch(url, script[1].decode(), headers=auth)[0]["Content-Type"].encode():
        raise RuntimeError("React bundle missing")

    def api(path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        return json.loads(fetch(url, "/api/v1" + path, headers=auth, body=data)[1]).get("data")

    venues = api("/facilities/nearby?radiusKm=20")
    if len(venues) < 12:
        raise RuntimeError("Demo catalog not ready")
    if full:
        session = api("/auth/login", {"phoneOrEmail": "player01@sannha.test", "password": "SanNha@123456"})
        auth["Authorization"] = "Bearer " + session["accessToken"]
        try:
            api("/bookings/mine")
            api("/lobbies/mine")
            if not api("/payments/config")["simulation"]:
                raise RuntimeError("Expected simulated payments")
        finally:
            api("/auth/logout", {})
    print(f"OK: access gate, React, catalog ({len(venues)} venues)" + (", login, bookings, teams, simulated payments and logout" if full else ""))


def wait_for_schema():
    for _ in range(90):
        ready = all(sql(db, f"SELECT to_regclass('public.{table}') IS NOT NULL;") == "t"
                    for db, table in [("identity_db", "users"), ("facility_db", "court_slots"),
                                      ("booking_db", "bookings"), ("matchmaking_db", "team_lobbies")])
        if ready:
            return
        time.sleep(2)
    raise RuntimeError("Schema timeout. Check docker compose logs.")


def seed():
    wait_for_schema()
    sql("identity_db", (ROOT / "init-db/seed-test-accounts.sql").read_text(encoding="utf-8"))
    runpy.run_path(str(ROOT / "scripts/check-simulation.py"))["seed_venues"](sql=sql, verify=False)


def share(config):
    compose("up", "-d", "--no-deps", "--force-recreate", "tunnel")
    verify_tunnel(config)


def verify_tunnel(config):
    for _ in range(45):
        log = compose("logs", "--no-color", "tunnel", capture=True)
        link = re.search(r"https://(?:[a-z0-9-]+\.)+trycloudflare\.com\b", log)
        if link and "Registered tunnel connection" in log:
            url = link[0]
            break
        time.sleep(2)
    else:
        raise RuntimeError("Cloudflare connection unavailable. Inspect tunnel logs.")
    print(url, flush=True)
    for attempt in range(12):
        try:
            check(url, config, full=False)
            write_access(url, config)
            return
        except (OSError, RuntimeError):
            if attempt == 11:
                raise
            time.sleep(3)


def write_access(url, config):
    path = STATE / "access.txt"
    path.write_text(f"Sân Nhà · Demo\n{url}\nMã truy cập: {config['SN_CODE']}\n"
                    "Chỉ chia sẻ với người tham gia buổi demo. Không nhập dữ liệu thật.\n"
                    "Người chơi: player01@sannha.test\nChủ sân Kỳ Hòa: owner01@sannha.test\n"
                    "Quản trị: admin@sannha.test\nMật khẩu tài khoản mẫu: SanNha@123456\n", encoding="utf-8-sig")
    path.chmod(0o600)
    print("Access details:", path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--share", action="store_true", help="Publish a temporary Cloudflare URL")
    mode.add_argument("--verify-link", action="store_true", help="Check the current tunnel without restarting it")
    mode.add_argument("--stop", action="store_true", help="Stop this demo and preserve its volume")
    mode.add_argument("--check", action="store_true", help="Check the local demo without starting it")
    parser.add_argument("--build", action="store_true", help="Package backend and build React before starting")
    args = parser.parse_args()
    if args.stop:
        compose("stop")
        (STATE / "access.txt").unlink(missing_ok=True)
        return
    config = prepare()
    if args.verify_link:
        verify_tunnel(config)
        return
    if args.check:
        check(LOCAL, config)
        return
    if args.build:
        subprocess.run(["mvn.cmd" if os.name == "nt" else "mvn", "package"], cwd=ROOT, check=True)
        subprocess.run(["npm.cmd" if os.name == "nt" else "npm", "run", "build"], cwd=ROOT / "frontend-web", check=True)
    if not (ROOT / "frontend-web/dist/index.html").is_file():
        raise RuntimeError("Missing React build. Use --build.")
    compose("stop", "tunnel")
    compose("up", "-d", "--wait", "--wait-timeout", "150", "web", "identity", "facility", "booking", "matchmaking")
    seed()
    for attempt in range(20):
        try:
            check(LOCAL, config)
            break
        except (OSError, RuntimeError):
            if attempt == 19:
                raise
            time.sleep(3)
    if args.share:
        share(config)
    else:
        write_access(LOCAL, config)


if __name__ == "__main__":
    main()
