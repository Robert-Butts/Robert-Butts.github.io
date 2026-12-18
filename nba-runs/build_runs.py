"""
NBA SCORING RUNS (nba-runs/build_runs.py)

Builds the data files for the runs deep dive (robert-butts.com/nba-runs/)
from the NBA Game Explorer's game files (nba-games/data/<season>/).

Run from the site folder:
  python3 -I nba-runs/build_runs.py nba-games/data nba-runs 2025-26

It writes three files:
  nba-runs/data/<season>.json        every run of 6+ points in the season
                                     (used by the "Every team" appendix)
  nba-runs/data/story-<season>.json  the numbers behind each figure
  nba-runs/figures.csv               every number on the page, with its source

The run rules match the explorer (see claude/runs_analysis_handoff.md):
  Unanswered runs: points one team scores in a row before the other
    team scores, like 10-0.
  All runs: any stretch of 4 minutes of game time or less, inside one
    quarter, that starts and ends with that team's baskets, in which the
    team outscores the other by at least 6, like 12-4. When runs overlap,
    the bigger margin is kept, then fewer points against, then the
    shorter stretch, then the earlier start.
  Both kinds stop at the end of each quarter.

The time-of-year section compares random splits of each team's games,
using a fixed seed (2026), so its numbers can be rebuilt exactly.
"""

import collections
import csv
import json
import math
import os
import random
import statistics as st
import sys
from datetime import date

RUN_MIN = 6        # the smallest run counted
RUN_WINDOW = 240   # all runs: 4 minutes of game time
LARGE = 10         # large runs are 10 points or more
SEED = 2026
SPLITS = 200       # random splits of each team's games (time-of-year section)
ROLL = 20          # games in each team's rolling average (time-of-year section)
T_CRIT_28 = 2.048407   # t value for a 95% interval with 28 degrees of freedom (30 teams)
STAGES = {"Regular season": 0, "Play-In Tournament": 1, "Playoffs": 2}


# ---- the run rules (the same code as the handoff and the explorer) ----
def events(g):
    out = []; ph = pa = 0
    for i, p in enumerate(g['plays']):
        if (p[3], p[4]) == (ph, pa): continue
        dh = max(0, p[3] - ph); da = max(0, p[4] - pa)
        side = 1 if dh > 0 and not da else 2 if da > 0 and not dh else 0
        out.append(dict(i=i, t=p[0], per=p[1], dh=dh, da=da, side=side)); ph, pa = p[3], p[4]
    return out


def unanswered(E, n):
    # returns [side, first event, last event, points]
    res = []; cur = None
    for k, e in enumerate(E):
        if cur and (e['side'] != cur[0] or e['per'] != E[cur[2]]['per']): res.append(cur); cur = None
        if not e['side']: continue
        pts = e['dh'] if e['side'] == 1 else e['da']
        if cur: cur[2] = k; cur[3] += pts
        else: cur = [e['side'], k, k, pts]
    if cur: res.append(cur)
    return [r for r in res if r[3] >= n]


def allruns(E, n, window=240):
    # returns (margin, points against, seconds, first event, last event, side, points for)
    c = []
    for a, ea in enumerate(E):
        if not ea['side']: continue
        h = w = 0
        for b in range(a, len(E)):
            eb = E[b]
            if eb['per'] != ea['per'] or eb['t'] - ea['t'] > window: break
            h += eb['dh']; w += eb['da']
            if eb['side'] != ea['side']: continue
            us, them = (h, w) if ea['side'] == 1 else (w, h)
            if us - them >= n: c.append((us - them, them, eb['t'] - ea['t'], a, b, ea['side'], us))
    c.sort(key=lambda r: (-r[0], r[1], r[2], r[3])); used = set(); out = []
    for r in c:
        if any(k in used for k in range(r[3], r[4] + 1)): continue
        used.update(range(r[3], r[4] + 1)); out.append(r)
    return sorted(out, key=lambda r: r[3])


# ---- small helpers ----
def period_start(p): return (p - 1) * 720 if p <= 4 else 2880 + (p - 5) * 300
def period_len(p): return 720 if p <= 4 else 300
def game_end(E): p = max(e['per'] for e in E); return period_start(p) + period_len(p)
def r3(x): return round(x, 3)
def r4(x): return round(x, 4)


def margins_before(E):
    out = []; h = a = 0
    for e in E: out.append(h - a); h += e['dh']; a += e['da']
    return out


def note_code(text):
    if not text: return 0
    return 1 if "out of order" in text else 2


def ols(xs, ys):
    n = len(xs); mx = st.mean(xs); my = st.mean(ys)
    sxx = sum((x - mx) ** 2 for x in xs); sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    b = sxy / sxx; a = my - b * mx
    res = [y - (a + b * x) for x, y in zip(xs, ys)]
    s = math.sqrt(sum(e * e for e in res) / (n - 2))
    r2 = 1 - sum(e * e for e in res) / sum((y - my) ** 2 for y in ys)
    return dict(a=a, b=b, seb=s / math.sqrt(sxx), s=s, r2=r2, r=st.correlation(xs, ys), mx=mx, sxx=sxx, n=n), res


def load_games(src, season):
    ix = json.load(open(os.path.join(src, season, "games.json")))
    rows = sorted(ix["games"], key=lambda g: (g["date"], g["id"]))
    return ix, rows


# ---- 1. every run in the season (the appendix's file) ----
def season_runs(src, season):
    ix, rows = load_games(src, season)
    teams = {a: {"name": t["name"], "short": t["short"], "color": t["colors"][0]} for a, t in ix["teams"].items()}
    games = {k: [] for k in ("id", "date", "stage", "h", "a", "hs", "as", "note")}
    runs = {k: [] for k in ("g", "s", "k", "m", "o", "t0", "t1", "p")}
    for gi, row in enumerate(rows):
        g = json.load(open(os.path.join(src, season, "g", f"{row['id']}.json")))
        games["id"].append(row["id"]); games["date"].append(row["date"])
        games["stage"].append(STAGES.get(row["stage"], 3))
        games["h"].append(row["h"]); games["a"].append(row["a"])
        games["hs"].append(row["hs"]); games["as"].append(row["as"])
        games["note"].append(note_code(g.get("dataNote")))
        E = events(g)
        found = [(s, 0, pts, 0, E[k0], E[k1]) for s, k0, k1, pts in unanswered(E, RUN_MIN)]
        found += [(s, 1, m, o, E[a], E[b]) for m, o, secs, a, b, s, us in allruns(E, RUN_MIN, RUN_WINDOW)]
        found.sort(key=lambda r: (r[4]["t"], r[1]))
        for side, kind, margin, them, e0, e1 in found:
            runs["g"].append(gi); runs["s"].append(side); runs["k"].append(kind)
            runs["m"].append(margin); runs["o"].append(them)
            runs["t0"].append(int(round(e0["t"]))); runs["t1"].append(int(round(e1["t"])))
            runs["p"].append(e0["per"])
    return {"season": season, "built": date.today().isoformat(),
            "rules": {"smallest": RUN_MIN, "window": RUN_WINDOW},
            "teams": teams, "games": games, "runs": runs}


# ---- 2. the story: every figure's numbers ----
def size_bin(m): return min(m, 16) - RUN_MIN          # 6..15 and 16+


def story(src, season, all_seasons):
    ix, rows = load_games(src, season)
    teams = ix["teams"]
    reg = [r for r in rows if r["stage"] == "Regular season"]
    T = {a: dict(g=0, w=0, pts=0, opp=0, made=0, given=0, large=0, zero_large=0, close_runs=0, close_min=0.0,
                 lead_bins=[0, 0, 0], months=collections.Counter(), mgames=collections.Counter(),
                 sizes_made=[0] * 11, sizes_given=[0] * 11, seen=0, half=[dict(g=0, pd=0, given=0), dict(g=0, pd=0, given=0)])
         for a in teams}
    league = dict(games=len(reg), minutes=0.0, all_sizes=[0] * 11, un_sizes=[0] * 11, tiers=[0, 0, 0], margin_sum=0, for_sum=0,
                  against_sum=0, durations=[], given_per_tg=collections.Counter())
    winning = dict(diff_n=collections.Counter(), diff_w=collections.Counter(), more_n=0, more_w=0, ties=0, big_n=0, big_w=0)
    to_tiers = [[0, 0], [0, 0], [0, 0]]   # [runs, runs with a chosen timeout by the team giving up the run]
    big_runs = []

    for row in reg:
        g = json.load(open(os.path.join(src, season, "g", f"{row['id']}.json")))
        E = events(g); mb = margins_before(E); end = game_end(E)
        league["minutes"] += end / 60
        h, a = row["h"], row["a"]; win = h if row["hs"] > row["as"] else a
        ar = allruns(E, RUN_MIN, RUN_WINDOW); un = unanswered(E, RUN_MIN)
        for x in (h, a):
            T[x]["seen"] += 1
        for x, us, them in ((h, row["hs"], row["as"]), (a, row["as"], row["hs"])):
            X = T[x]; X["g"] += 1; X["pts"] += us; X["opp"] += them; X["w"] += us > them
            X["mgames"][row["date"][:7]] += 1
        # time each team spends within 9 points (for the close-game rate)
        prev = 0.0; m = 0
        for k, e in enumerate(E):
            dt = (e['t'] - prev) / 60
            if abs(m) <= 9: T[h]["close_min"] += dt; T[a]["close_min"] += dt
            prev = e['t']; m = mb[k] + e['dh'] - e['da']
        if abs(m) <= 9: T[h]["close_min"] += (end - prev) / 60; T[a]["close_min"] += (end - prev) / 60
        given_here = collections.Counter(); large_here = collections.Counter(); runs_by = collections.Counter()
        big = {}   # each team's biggest run margin in this game
        TO = [(i, k, g['plays'][i][5]) for i, k in g['timeouts']]
        for (mg, them, secs, i0, i1, side, us) in ar:
            by, ag = (h, a) if side == 1 else (a, h)
            lead_giver = -(mb[i0] if side == 1 else -mb[i0])
            b = size_bin(mg)
            league["all_sizes"][b] += 1; league["margin_sum"] += mg; league["for_sum"] += us; league["against_sum"] += them
            league["durations"].append(E[i1]['t'] - E[i0]['t'])
            tier = 0 if mg < 8 else 1 if mg < LARGE else 2
            league["tiers"][tier] += 1
            T[by]["made"] += 1; T[by]["sizes_made"][b] += 1
            T[ag]["given"] += 1; T[ag]["sizes_given"][b] += 1; T[ag]["months"][row["date"][:7]] += 1
            T[ag]["lead_bins"][0 if lead_giver <= -10 else 1 if lead_giver <= 9 else 2] += 1
            if abs(lead_giver) <= 9: T[ag]["close_runs"] += 1
            if mg >= LARGE: T[ag]["large"] += 1; large_here[ag] += 1
            given_here[ag] += 1; runs_by[by] += 1
            if mg > big.get(by, 0): big[by] = mg
            giver_side = 2 if side == 1 else 1
            to_tiers[tier][0] += 1
            if any(E[i0]['i'] < i < E[i1]['i'] and k == 0 and sd == giver_side for i, k, sd in TO): to_tiers[tier][1] += 1
            big_runs.append((mg, them, row["date"], by, ag, row["id"]))
        for (side, k0, k1, pts) in un:
            league["un_sizes"][size_bin(pts)] += 1
        for x in (h, a):
            league["given_per_tg"][given_here[x]] += 1
            if large_here[x] == 0: T[x]["zero_large"] += 1
            half = T[x]["half"][T[x]["seen"] % 2]   # odd and even games
            us, them = (row["hs"], row["as"]) if x == h else (row["as"], row["hs"])
            half["g"] += 1; half["pd"] += us - them; half["given"] += given_here[x]
        # runs and winning
        for x, y in ((h, a), (a, h)):
            d = max(-5, min(5, runs_by[x] - runs_by[y]))
            winning["diff_n"][d] += 1; winning["diff_w"][d] += x == win
        if runs_by[h] == runs_by[a]: winning["ties"] += 1
        else:
            winning["more_n"] += 1; winning["more_w"] += (h if runs_by[h] > runs_by[a] else a) == win
        if big.get(h, 0) != big.get(a, 0):   # one team made the single biggest run
            winning["big_n"] += 1; winning["big_w"] += (h if big.get(h, 0) > big.get(a, 0) else a) == win

    G = league["games"]; TG = 2 * G
    lst = sorted(T)
    pd = {x: (T[x]["pts"] - T[x]["opp"]) / T[x]["g"] for x in lst}
    given = {x: T[x]["given"] / T[x]["g"] for x in lst}
    fit, res = ols([pd[x] for x in lst], [given[x] for x in lst])
    resid = dict(zip(lst, res))
    band = []
    lo, hi = -15, 15
    for k in range(31):
        xv = lo + (hi - lo) * k / 30
        se = fit["s"] * math.sqrt(1 / fit["n"] + (xv - fit["mx"]) ** 2 / fit["sxx"])
        yv = fit["a"] + fit["b"] * xv
        band.append([r3(xv), r3(yv), r3(yv - T_CRIT_28 * se), r3(yv + T_CRIT_28 * se)])
    odd_fit, odd_res = ols([T[x]["half"][1]["pd"] / T[x]["half"][1]["g"] for x in lst], [T[x]["half"][1]["given"] / T[x]["half"][1]["g"] for x in lst])
    even_fit, even_res = ols([T[x]["half"][0]["pd"] / T[x]["half"][0]["g"] for x in lst], [T[x]["half"][0]["given"] / T[x]["half"][0]["g"] for x in lst])
    months = sorted(set(m for x in lst for m in T[x]["mgames"]))
    lg_month = {m: sum(T[x]["months"][m] for x in lst) / sum(T[x]["mgames"][m] for x in lst) for m in months}
    close_rate_league = sum(T[x]["close_runs"] for x in lst) / sum(T[x]["close_min"] for x in lst) * 48

    team_rows = []
    for x in lst:
        X = T[x]; g = X["g"]
        team_rows.append(dict(
            abbr=x, name=teams[x]["name"], short=teams[x]["short"], g=g, w=X["w"], l=g - X["w"],
            pd=r4(pd[x]), made=r4(X["made"] / g), given=r4(given[x]), net=r4((X["made"] - X["given"]) / g),
            large=r4(X["large"] / g), exp=r4(given[x] - resid[x]), resid=r4(resid[x]), zero_large=X["zero_large"],
            close_rate=r4(X["close_runs"] / X["close_min"] * 48), close_min=r4(X["close_min"] / g),
            lead_bins=[r4(v / g) for v in X["lead_bins"]], lead10_share=r4(X["lead_bins"][2] / X["given"]),
            months=[r4(X["months"][m] / X["mgames"][m]) if X["mgames"][m] else None for m in months],
            odd=r4(dict(zip(lst, odd_res))[x]), even=r4(dict(zip(lst, even_res))[x]),
            sizes_made=X["sizes_made"], sizes_given=X["sizes_given"]))

    # the opening games: Houston's point of view
    def opening(gid, team, run_label):
        g = json.load(open(os.path.join(src, season, "g", f"{gid}.json")))
        E = events(g); home = g["home"]["abbr"] == team
        pts = [[0, 0]]; h = a = 0
        for e in E:
            h += e['dh']; a += e['da']; pts.append([round(e['t'], 1), (h - a) if home else (a - h)])
        pts.append([game_end(E), pts[-1][1]])
        span = [r for r in allruns(E, LARGE, RUN_WINDOW)]
        uns = unanswered(E, LARGE)
        u = max(uns, key=lambda r: r[3])
        k0, k1 = u[1], u[2]
        return dict(id=gid, date=g["date"], home=g["home"]["abbr"], away=g["away"]["abbr"],
                    hs=g["home"]["score"], as_=g["away"]["score"], team=team, label=run_label,
                    points=pts, run=[round(E[k0]['t'], 1), round(E[k1]['t'], 1)], run_pts=u[3],
                    run_side="team" if (u[0] == 1) == home else "opp",
                    timeouts=[[round(g['plays'][i][0], 1), "team" if (g['plays'][i][5] == 1) == home else "opp"]
                              for i, k in g['timeouts'] if k == 0 and E[k0]['i'] < i < E[k1]['i']])

    # the rule demo: the first quarter of Rockets at Suns, April 7, 2026
    demo_g = json.load(open(os.path.join(src, season, "g", "401811012.json")))
    demo_E = [e for e in events(demo_g) if e['per'] == 1]
    demo = dict(id=401811012, date=demo_g["date"], home=demo_g["home"]["abbr"], away=demo_g["away"]["abbr"], quarter=1,
                baskets=[[round(e['t'], 1), e['side'], e['dh'] + e['da']] for e in demo_E],
                timeouts=[[round(demo_g['plays'][i][0], 1), demo_g['plays'][i][5], k] for i, k in demo_g['timeouts'] if demo_g['plays'][i][1] == 1])

    big_runs.sort(key=lambda r: (-r[0], r[1], r[2]))
    out = dict(
        season=season, built=date.today().isoformat(),
        league=dict(games=G, team_games=TG, minutes=r3(league["minutes"]), runs=sum(league["tiers"]),
                    runs_pg=r3(sum(league["tiers"]) / G), runs_ptg=r3(sum(league["tiers"]) / TG),
                    unanswered=sum(league["un_sizes"]), unanswered_pg=r3(sum(league["un_sizes"]) / G),
                    tiers=league["tiers"], large_pg=r3(league["tiers"][2] / G),
                    minutes_per_large=r3(league["minutes"] / league["tiers"][2]),
                    mean_margin=r3(league["margin_sum"] / sum(league["tiers"])),
                    mean_for=r3(league["for_sum"] / sum(league["tiers"])), mean_against=r3(league["against_sum"] / sum(league["tiers"])),
                    median_secs=st.median(league["durations"]),
                    sizes=[r3(v / G) for v in league["all_sizes"]], un_sizes=[r3(v / G) for v in league["un_sizes"]],
                    given_per_tg=sorted(league["given_per_tg"].items()),
                    zero_large_share=r3(sum(T[x]["zero_large"] for x in lst) / TG),
                    close_rate=r3(close_rate_league),
                    lead10_share=r3(sum(T[x]["lead_bins"][2] for x in lst) / sum(T[x]["given"] for x in lst)),
                    lead_bins=[r3(sum(T[x]["lead_bins"][k] for x in lst) / TG) for k in range(3)],
                    large_given_pg=r3(sum(T[x]["large"] for x in lst) / TG),
                    months=months, month_avg=[r3(lg_month[m]) for m in months],
                    biggest=[dict(m=r[0], o=r[1], date=r[2], by=r[3], ag=r[4], id=r[5]) for r in big_runs[:5]]),
        winning=dict(diff=[[d, winning["diff_n"][d], r3(winning["diff_w"][d] / winning["diff_n"][d])] for d in range(-5, 6)],
                     more_w=winning["more_w"], more_n=winning["more_n"], ties=winning["ties"], big_n=winning["big_n"], big_w=winning["big_w"]),
        fit=dict(a=round(fit["a"], 4), b=round(fit["b"], 5), seb=round(fit["seb"], 5), r=round(fit["r"], 4), r2=round(fit["r2"], 4), n=fit["n"], band=band),
        split=dict(r_adjusted=r4(st.correlation(odd_res, even_res)),
                   r_raw=r4(st.correlation([T[x]["half"][1]["given"] / T[x]["half"][1]["g"] for x in lst], [T[x]["half"][0]["given"] / T[x]["half"][0]["g"] for x in lst]))),
        timeouts=[dict(tier=n, runs=v[0], with_timeout=v[1], share=r3(v[1] / v[0])) for n, v in zip(("short", "medium", "large"), to_tiers)],
        teams=team_rows,
        opening=[opening(401810707, "HOU", "21-0"), opening(401811012, "HOU", "24-0")],
        demo=demo,
        stability=stability(src, all_seasons),
        calendar=calendar(src, all_seasons, season))
    return out


def stability(src, seasons):
    """How well a team's runs given up repeat: odd games against even games, and season to season."""
    per = {}
    for season in seasons:
        ix, rows = load_games(src, season)
        T = collections.defaultdict(lambda: [dict(g=0, pd=0, given=0) for _ in range(3)])
        seen = collections.Counter()
        for row in rows:
            if row["stage"] != "Regular season": continue
            g = json.load(open(os.path.join(src, season, "g", f"{row['id']}.json")))
            given = collections.Counter(row['a'] if r[5] == 1 else row['h'] for r in allruns(events(g), RUN_MIN, RUN_WINDOW))
            for x, us, them in ((row['h'], row['hs'], row['as']), (row['a'], row['as'], row['hs'])):
                seen[x] += 1
                for p in (0, 1 + seen[x] % 2):
                    T[x][p]['g'] += 1; T[x][p]['pd'] += us - them; T[x][p]['given'] += given[x]
        lst = sorted(T)
        def part(p):
            xs = [T[x][p]['pd'] / T[x][p]['g'] for x in lst]; ys = [T[x][p]['given'] / T[x][p]['g'] for x in lst]
            f, res = ols(xs, ys)
            return dict(zip(lst, res)), dict(zip(lst, ys)), f
        r0, y0, f0 = part(0); r1, y1, _ = part(1); r2, y2, _ = part(2)
        per[season] = dict(res=r0, given=y0, r=f0["r"],
                           split_adjusted=st.correlation([r1[x] for x in lst], [r2[x] for x in lst]),
                           split_raw=st.correlation([y1[x] for x in lst], [y2[x] for x in lst]))
    ss = sorted(per)
    years = []
    for a, b in zip(ss, ss[1:]):
        tm = sorted(set(per[a]['res']) & set(per[b]['res']))
        years.append(dict(seasons=f"{a} to {b}",
                          adjusted=r4(st.correlation([per[a]['res'][x] for x in tm], [per[b]['res'][x] for x in tm])),
                          raw=r4(st.correlation([per[a]['given'][x] for x in tm], [per[b]['given'][x] for x in tm]))))
    return dict(seasons=[dict(season=s, r_strength=r4(per[s]["r"]), split_adjusted=r4(per[s]["split_adjusted"]),
                              split_raw=r4(per[s]["split_raw"])) for s in ss], years=years)


def calendar(src, seasons, main_season):
    """Does the time of year matter? Runs by month for every season, and each team's first half against its second half."""
    rng = random.Random(SEED)
    out = dict(seasons=[], all_months=None, main=None)
    pooled = collections.defaultdict(lambda: [0, 0])          # month number -> [runs, team-games]
    order = ["10", "11", "12", "01", "02", "03", "04"]
    for season in seasons:
        ix, rows = load_games(src, season)
        by_month = collections.defaultdict(list)              # month -> runs per team in each game
        team = collections.defaultdict(list)                  # team -> [given, point margin, date] for each game, in date order
        for row in rows:
            if row["stage"] != "Regular season": continue
            g = json.load(open(os.path.join(src, season, "g", f"{row['id']}.json")))
            A = allruns(events(g), RUN_MIN, RUN_WINDOW)
            by_home = sum(1 for r in A if r[5] == 1); by_away = len(A) - by_home
            by_month[row["date"][5:7]].append(len(A) / 2)
            pooled[row["date"][5:7]][0] += len(A); pooled[row["date"][5:7]][1] += 2
            team[row["h"]].append((by_away, row["hs"] - row["as"], row["date"]))
            team[row["a"]].append((by_home, row["as"] - row["hs"], row["date"]))
        months = []
        for m in order:
            v = by_month.get(m, [])
            if len(v) < 2: continue
            months.append([m, r4(st.mean(v)), r4(1.96 * st.stdev(v) / math.sqrt(len(v))), len(v)])
        all_games = [x for m in by_month for x in by_month[m]]
        # first half of each team's schedule against the second half
        lst = sorted(team)
        half = {}
        for x in lst:
            gs = team[x]; h = len(gs) // 2
            f, l = gs[:h], gs[h:]
            half[x] = dict(g=len(gs), first=st.mean(a[0] for a in f), second=st.mean(a[0] for a in l),
                           pd_first=st.mean(a[1] for a in f), pd_second=st.mean(a[1] for a in l))
        d_given = [half[x]["second"] - half[x]["first"] for x in lst]
        d_pd = [half[x]["pd_second"] - half[x]["pd_first"] for x in lst]
        spreads = []
        for k in range(SPLITS):
            d = []
            for x in lst:
                v = [a[0] for a in team[x]]; rng.shuffle(v); h = len(v) // 2
                d.append(st.mean(v[h:]) - st.mean(v[:h]))
            spreads.append(st.pstdev(d))
        firsts = [half[x]["first"] for x in lst]; seconds = [half[x]["second"] for x in lst]
        fit, _ = ols([half[x]["pd_first"] for x in lst], firsts)
        err_avg = st.mean(abs(s2 - st.mean(firsts)) for s2 in seconds)
        err_team = st.mean(abs(s2 - f1) for s2, f1 in zip(seconds, firsts))
        err_pd = st.mean(abs(half[x]["second"] - (fit["a"] + fit["b"] * half[x]["pd_first"])) for x in lst)
        out["seasons"].append(dict(season=season, games=len(all_games), avg=r4(st.mean(all_games)), months=months,
                                   r_halves=r4(st.correlation(firsts, seconds)), r_change=r4(st.correlation(d_given, d_pd)),
                                   spread_real=r4(st.pstdev(d_given)), spread_random=r4(st.mean(spreads)),
                                   err_avg=r4(err_avg), err_team=r4(err_team), err_pd=r4(err_pd)))
        if season == main_season:
            within = [a[0] - st.mean(b[0] for b in team[x]) for x in lst for a in team[x]]   # game-to-game swings around each team's average
            sd = st.pstdev(within)
            rows_t = []
            for x in lst:
                v = [a[0] for a in team[x]]
                roll = [r3(st.mean(v[k - ROLL + 1:k + 1])) for k in range(ROLL - 1, len(v))]
                H = half[x]
                rows_t.append(dict(abbr=x, name=ix["teams"][x]["name"], short=ix["teams"][x]["short"], g=H["g"], avg=r4(st.mean(v)),
                                   first=r4(H["first"]), second=r4(H["second"]), change=r4(H["second"] - H["first"]),
                                   pd_first=r4(H["pd_first"]), pd_second=r4(H["pd_second"]), pd_change=r4(H["pd_second"] - H["pd_first"]),
                                   roll=roll))
            cf, _ = ols([t["pd_change"] for t in rows_t], [t["change"] for t in rows_t])
            out["main"] = dict(season=season, league_avg=r4(st.mean(all_games)), game_sd=r4(sd),
                               band=r4(1.96 * sd / math.sqrt(ROLL)), roll=ROLL, splits=SPLITS,
                               change_fit=dict(a=r4(cf["a"]), b=r4(cf["b"]), r=r4(cf["r"])), teams=rows_t)
    out["all_months"] = [[m, r4(pooled[m][0] / pooled[m][1]), pooled[m][1] // 2] for m in order if pooled[m][1]]
    return out


# ---- 3. every number on the page, as a CSV ----
def figures_csv(S, path):
    src = "ESPN play-by-play via SportsDataverse; author's calculations"
    L = S["league"]; W = S["winning"]; F = S["fit"]
    rows = [
        ("League", "Regular season games", L["games"], "games"),
        ("League", "All runs of 6+ points", L["runs"], "runs"),
        ("League", "All runs per game, both teams", L["runs_pg"], "runs per game"),
        ("League", "All runs per team per game", L["runs_ptg"], "runs per team-game"),
        ("League", "Unanswered runs of 6+ points per game, both teams", L["unanswered_pg"], "runs per game"),
        ("League", "Short runs (6 to 7 points)", L["tiers"][0], "runs"),
        ("League", "Medium runs (8 to 9 points)", L["tiers"][1], "runs"),
        ("League", "Large runs (10+ points)", L["tiers"][2], "runs"),
        ("League", "Large runs per game, both teams", L["large_pg"], "runs per game"),
        ("League", "Minutes of play per large run", L["minutes_per_large"], "minutes"),
        ("League", "Average run: points for", L["mean_for"], "points"),
        ("League", "Average run: points against", L["mean_against"], "points"),
        ("League", "Median run length, first basket to last", L["median_secs"], "seconds"),
        ("League", "Team-games with no large run given up", L["zero_large_share"], "share"),
    ]
    for k, s in enumerate(range(6, 17)):
        lab = f"{s}+" if s == 16 else str(s)
        rows.append(("Run sizes", f"All runs of {lab} points per game", L["sizes"][k], "runs per game"))
    rows += [
        ("Winning", "Games where one team made more runs", W["more_n"], "games"),
        ("Winning", "Of those, games won by the team with more runs", W["more_w"], "games"),
        ("Winning", "Games where the teams made the same number of runs", W["ties"], "games"),
        ("Winning", "Games where one team made the single biggest run", W["big_n"], "games"),
        ("Winning", "Of those, games won by the team that made the biggest run", W["big_w"], "games"),
    ]
    for d, n, w in W["diff"]:
        lab = ("+" if d > 0 else "") + str(d) + (" or more" if abs(d) == 5 and d > 0 else " or fewer" if d == -5 else "")
        rows.append(("Winning", f"Win share, run difference {lab}", w, f"share of {n} team-games"))
    rows += [("Team strength", "Fit intercept", F["a"], "runs per game"), ("Team strength", "Fit slope", F["b"], "runs per point"),
             ("Team strength", "Slope standard error", F["seb"], "runs per point"), ("Team strength", "R squared", F["r2"], "share"),
             ("Team strength", "Correlation", F["r"], "r")]
    for t in S["teams"]:
        for key, lab, unit in (("made", "Runs made per game", "runs"), ("given", "Runs given up per game", "runs"),
                               ("large", "Large runs given up per game", "runs"), ("resid", "Given up vs. expected", "runs per game"),
                               ("pd", "Point differential per game", "points"), ("zero_large", "Games with no large run given up", "games"),
                               ("close_rate", "Runs given up per 48 minutes within 9 points", "runs"),
                               ("lead10_share", "Share of runs given up while leading by 10+", "share")):
            rows.append(("Teams", f"{t['name']}: {lab}", t[key], unit))
    for s in S["stability"]["seasons"]:
        rows.append(("Stability", f"{s['season']}: odd vs. even games, runs given up", s["split_raw"], "r"))
        rows.append(("Stability", f"{s['season']}: odd vs. even games, given up vs. expected", s["split_adjusted"], "r"))
    for y in S["stability"]["years"]:
        rows.append(("Stability", f"{y['seasons']}: runs given up", y["raw"], "r"))
        rows.append(("Stability", f"{y['seasons']}: given up vs. expected", y["adjusted"], "r"))
    C = S["calendar"]
    names = {"10": "October", "11": "November", "12": "December", "01": "January", "02": "February", "03": "March", "04": "April"}
    for c in C["seasons"]:
        lab = c["season"] + " regular season"
        rows.append(("Time of year", "All runs per team per game, whole season", c["avg"], "runs per team-game", lab))
        for m, v, hw, n in c["months"]:
            rows.append(("Time of year", f"All runs per team per game, {names[m]}", v, f"runs per team-game (95% range plus or minus {hw}, {n} games)", lab))
        for key, text, unit in (("r_halves", "First half vs. second half of each team's schedule, runs given up", "r"),
                                ("r_change", "Change in runs given up vs. change in point differential, first half to second half", "r"),
                                ("spread_real", "Spread of teams' changes in runs given up, first half to second half", "runs per game (standard deviation)"),
                                ("spread_random", f"Same spread when each team's games are split at random (average of {C['main']['splits']} splits)", "runs per game (standard deviation)"),
                                ("err_avg", "Second-half runs given up predicted by the league's first-half average: average miss", "runs per game"),
                                ("err_team", "Second-half runs given up predicted by the team's first-half runs: average miss", "runs per game"),
                                ("err_pd", "Second-half runs given up predicted by the team's first-half point differential: average miss", "runs per game")):
            rows.append(("Time of year", text, c[key], unit, lab))
    for m, v, n in C["all_months"]:
        rows.append(("Time of year", f"All runs per team per game, {names[m]}, five seasons combined", v, f"runs per team-game ({n} games)", "2021-22 to 2025-26 regular seasons"))
    M = C["main"]
    rows.append(("Time of year", f"Normal range of a {M['roll']}-game rolling average around a team's season average", M["band"], "plus or minus runs per game"))
    for t in M["teams"]:
        rows.append(("Time of year", f"{t['name']}: runs given up per game, first half of the season", t["first"], "runs"))
        rows.append(("Time of year", f"{t['name']}: runs given up per game, second half of the season", t["second"], "runs"))
        rows.append(("Time of year", f"{t['name']}: change in point differential, first half to second half", t["pd_change"], "points per game"))
    for t in S["timeouts"]:
        rows.append(("Timeouts", f"{t['tier'].capitalize()} runs with a timeout called by the team giving up the run", t["share"], f"share of {t['runs']} runs"))
    with open(path, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["section", "figure", "value", "unit", "season", "source"])
        for row in rows:
            sec, fig, val, unit = row[:4]
            w.writerow([sec, fig, val, unit, row[4] if len(row) > 4 else S["season"] + " regular season", src])


def main():
    if len(sys.argv) != 4:
        print("Use: python3 -I nba-runs/build_runs.py nba-games/data nba-runs 2025-26"); sys.exit(1)
    src, out, season = sys.argv[1:4]
    os.makedirs(os.path.join(out, "data"), exist_ok=True)
    seasons = sorted(d for d in os.listdir(src) if os.path.isfile(os.path.join(src, d, "games.json")))
    R = season_runs(src, season)
    with open(os.path.join(out, "data", f"{season}.json"), "w") as f: json.dump(R, f, separators=(",", ":"))
    S = story(src, season, seasons)
    with open(os.path.join(out, "data", f"story-{season}.json"), "w") as f: json.dump(S, f, separators=(",", ":"))
    figures_csv(S, os.path.join(out, "figures.csv"))
    L = S["league"]
    print(f"{season}: {L['games']} regular season games, {L['runs']} all runs ({L['runs_pg']} per game)")


if __name__ == "__main__":
    main()
