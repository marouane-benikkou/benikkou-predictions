#!/usr/bin/env python3
"""Fetch the 2026-27 season (results + fixtures) for the five big leagues from ESPN.

Writes data/leagues.json: one record per league with its teams and every match
(played matches carry scores, upcoming ones carry only the date).
"""
import json, os, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arabic_names import TEAM_AR

SEASON = 2026
BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer"
LEAGUES = [
    ("eng.1", "الدوري الإنجليزي الممتاز", "Premier League", "إنجلترا"),
    ("esp.1", "الدوري الإسباني", "LaLiga", "إسبانيا"),
    ("ita.1", "الدوري الإيطالي", "Serie A", "إيطاليا"),
    ("ger.1", "الدوري الألماني", "Bundesliga", "ألمانيا"),
    ("fra.1", "الدوري الفرنسي", "Ligue 1", "فرنسا"),
]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "build", ".cache")


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (predictions-site build)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(1 + i)


def cached(url, name):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and time.time() - os.path.getmtime(p) < 3600:
        with open(p) as f:
            return json.load(f)
    d = get(url)
    with open(p, "w") as f:
        json.dump(d, f)
    return d


def team_schedule(slug, tid):
    d = cached(f"{BASE}/{slug}/teams/{tid}/schedule?season={SEASON}", f"{slug}_{tid}.json")
    out = []
    for e in d.get("events", []):
        c = e["competitions"][0]
        comp = c["competitors"]
        home = next((x for x in comp if x.get("homeAway") == "home"), None)
        away = next((x for x in comp if x.get("homeAway") == "away"), None)
        if not home or not away:
            continue
        state = c["status"]["type"]["state"]
        rec = {
            "id": str(e["id"]),
            "date": e["date"],
            "home": str(home["team"]["id"]),
            "away": str(away["team"]["id"]),
            "state": state,
            "venue": (c.get("venue") or {}).get("fullName"),
        }
        if state == "post":
            try:
                rec["hg"] = int(home["score"]["displayValue"])
                rec["ag"] = int(away["score"]["displayValue"])
            except Exception:
                continue
        out.append(rec)
    return out


def date_list(days_back, days_fwd):
    import datetime
    today = datetime.datetime.utcnow().date()
    return [(today + datetime.timedelta(days=d)).strftime("%Y%m%d")
            for d in range(-days_back, days_fwd + 1)]


def fixtures_for(slug, date):
    d = cached(f"{BASE}/{slug}/scoreboard?dates={date}", f"sb_{slug}_{date}.json")
    out = []
    for e in d.get("events", []):
        c = e["competitions"][0]
        comp = c["competitors"]
        home = next((x for x in comp if x.get("homeAway") == "home"), None)
        away = next((x for x in comp if x.get("homeAway") == "away"), None)
        if not home or not away:
            continue
        state = c["status"]["type"]["state"]
        rec = {
            "id": str(e["id"]),
            "date": e["date"],
            "home": str(home["team"]["id"]),
            "away": str(away["team"]["id"]),
            "state": state,
            "venue": (c.get("venue") or {}).get("fullName"),
        }
        if state == "post":
            try:
                rec["hg"] = int(home["score"]["displayValue"])
                rec["ag"] = int(away["score"]["displayValue"])
            except Exception:
                pass
        elif state == "in":
            try:
                rec["hg"] = int(home["score"]["displayValue"])
                rec["ag"] = int(away["score"]["displayValue"])
                rec["live"] = True
            except Exception:
                pass
        out.append(rec)
    return out


def main():
    leagues = []
    for slug, name_ar, name_en, country_ar in LEAGUES:
        tl = cached(f"{BASE}/{slug}/teams", f"{slug}_teams.json")
        teams = tl["sports"][0]["leagues"][0]["teams"]
        team_rows = []
        for t in teams:
            tt = t["team"]
            logo = None
            for lg in tt.get("logos") or []:
                if "dark" not in (lg.get("rel") or []):
                    logo = lg.get("href")
                    break
            if not logo and tt.get("logos"):
                logo = tt["logos"][0]["href"]
            team_rows.append({
                "id": str(tt["id"]),
                "name": tt.get("displayName"),
                "ar": TEAM_AR.get(str(tt["id"]), tt.get("displayName")),
                "short": tt.get("shortDisplayName") or tt.get("displayName"),
                "abbr": tt.get("abbreviation"),
                "logo": logo,
                "color": tt.get("color"),
            })
        with ThreadPoolExecutor(max_workers=8) as ex:
            scheds = list(ex.map(lambda t: team_schedule(slug, t["id"]), team_rows))
        matches = {}
        for s in scheds:
            for m in s:
                matches[m["id"]] = m
        dates = date_list(1, 21)
        with ThreadPoolExecutor(max_workers=8) as ex:
            fx = list(ex.map(lambda dt: fixtures_for(slug, dt), dates))
        for f in fx:
            for m in f:
                matches.setdefault(m["id"], m)
        ms = sorted(matches.values(), key=lambda m: m["date"])
        leagues.append({
            "slug": slug, "name_ar": name_ar, "name_en": name_en, "country_ar": country_ar,
            "teams": team_rows, "matches": ms,
        })
        played = sum(1 for m in ms if m["state"] == "post")
        print(f"{slug}: {len(team_rows)} teams, {len(ms)} matches ({played} played, {len(ms)-played} upcoming)", file=sys.stderr)

    doc = {
        "season": "2026-27",
        "source": "ESPN",
        "source_url": "https://www.espn.com/soccer/",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "leagues": leagues,
    }
    outp = os.path.join(ROOT, "data", "leagues.json")
    os.makedirs(os.path.dirname(outp), exist_ok=True)
    with open(outp, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", outp, os.path.getsize(outp), "bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
