"""Fetch TVA release schedules for South Holston and Wilbur dams and interpret them for wading.

Writes data/generation.json and assets/generation.js (window.GENERATION) for the site.
The interpretation is deterministic and conservative; the rules are written into the output.
"""
import json
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EST = timezone(timedelta(hours=-5))
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
DAYLIGHT = (7, 18)          # 7 AM to 6 PM EST counts as fishable daylight
GOOD_WINDOW_HOURS = 4

DAMS = {
    "soho": {
        "name": "South Holston", "code": "SHDT1", "buffer": 3,
        "tva_page": "https://www.tva.com/environment/lake-levels/south-holston",
        "buffer_note": "3 hours after generation stops before wading. TVA publishes no travel times for this river, so this is a cautious allowance; lower sections lag longer.",
    },
    "watauga": {
        "name": "Watauga (Wilbur Dam)", "code": "WL", "buffer": 2,
        "tva_page": "https://www.tva.com/environment/lake-levels/wilbur",
        "buffer_note": "2 hours after generation stops. Water from Wilbur takes roughly 45 minutes to reach Siam, 75 minutes to Hunter and about 2 hours to Elizabethton, so lower water stays high longer.",
    },
}


def get(kind, code):
    req = urllib.request.Request(f"https://www.tva.com/RestApi/{kind}/{code}?format=json", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def hour(token):
    token = token.strip().replace("EST", "").replace("EDT", "").strip()
    if token.lower() == "midnight":
        return 0
    if token.lower() == "noon":
        return 12
    m = re.match(r"(\d{1,2})\s*(AM|PM)", token, re.I)
    h = int(m.group(1)) % 12
    return h + (12 if m.group(2).upper() == "PM" else 0)


def hourly_plan(releases):
    """Map (date, hour) -> generators string from TVA's range rows."""
    plan = {}
    for row in releases:
        day = datetime.strptime(row["Day"], "%m/%d/%Y").date()
        start_s, end_s = [t.strip() for t in row["Time"].split("-", 1)]
        start, end = hour(start_s), hour(end_s)
        if end == 0:
            end = 24
        for h in range(start, end):
            plan[(day, h)] = row["Generators"].strip()
    return plan


def interpret(plan, buffer):
    """Per day: hourly status (gen / settling / wade / unknown) and verdict."""
    days = sorted({d for d, _ in plan})
    out = []
    for day in days:
        hours = []
        last_gen_end = None
        for h in range(24):
            # look back across midnight using the previous day's plan
            g = plan.get((day, h))
            prev_hours = [plan.get(((datetime.combine(day, datetime.min.time()) + timedelta(hours=h - k)).date(),
                                    (h - k) % 24)) for k in range(1, buffer + 1)]
            if g is None:
                status = "unknown"
            elif g != "0":
                status = "gen"
            elif any(p not in (None, "0") for p in prev_hours):
                status = "settling"
            else:
                status = "wade"
            hours.append({"hour": h, "generators": g, "status": status})
        windows, run = [], None
        for x in hours:
            in_day = DAYLIGHT[0] <= x["hour"] < DAYLIGHT[1]
            if x["status"] == "wade" and in_day:
                run = run or [x["hour"], x["hour"]]
                run[1] = x["hour"] + 1
            else:
                if run:
                    windows.append(run)
                run = None
        if run:
            windows.append(run)
        known_day = [x for x in hours if DAYLIGHT[0] <= x["hour"] < DAYLIGHT[1] and x["status"] != "unknown"]
        if len(known_day) < (DAYLIGHT[1] - DAYLIGHT[0]):
            verdict = "partial"
        elif any(b - a >= GOOD_WINDOW_HOURS for a, b in windows):
            verdict = "good"
        elif windows:
            verdict = "short"
        else:
            verdict = "no"
        out.append({"date": day.isoformat(), "hours": hours, "windows": windows, "verdict": verdict})
    return out


def main():
    result = {"generated_utc": datetime.now(timezone.utc).isoformat(timespec="minutes"),
              "rules": {"daylight_est": DAYLIGHT, "good_window_hours": GOOD_WINDOW_HOURS}, "rivers": {}}
    for key, d in DAMS.items():
        releases = get("generation-releases", d["code"])
        observed = get("observed-data-48-hours", d["code"])
        predicted = get("predicted-data", d["code"])
        messages = get("lake-messages", d["code"])
        last = observed[-1] if observed else {}
        result["rivers"][key] = {
            "name": d["name"], "tva_page": d["tva_page"], "buffer_hours": d["buffer"], "buffer_note": d["buffer_note"],
            "latest": {"day": last.get("Day"), "time": last.get("Time"), "cfs": last.get("AverageHourlyDischarge")},
            "forecast": [{"day": p["Day"], "avg_outflow_cfs": p.get("AverageOutflow")} for p in predicted],
            "notice": next((m["Message"].strip() for m in messages if m.get("Message", "").strip()), ""),
            "days": interpret(hourly_plan(releases), d["buffer"]),
        }
    (ROOT / "data/generation.json").write_text(json.dumps(result, indent=1))
    (ROOT / "assets/generation.js").write_text(
        "// Generated by scripts/fetch_generation.py from TVA data.\nwindow.GENERATION = " + json.dumps(result) + ";\n")
    sig = {k: {"days": r["days"], "forecast": r["forecast"], "notice": r["notice"]} for k, r in result["rivers"].items()}
    import hashlib
    (ROOT / "data/schedule-signature.txt").write_text(hashlib.sha256(json.dumps(sig, sort_keys=True).encode()).hexdigest() + "\n")
    for k, r in result["rivers"].items():
        print(k, [(x["date"], x["verdict"], x["windows"]) for x in r["days"]], "latest", r["latest"])


if __name__ == "__main__":
    main()
