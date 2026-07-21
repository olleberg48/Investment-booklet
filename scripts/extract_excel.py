#!/usr/bin/env python3
"""
Extract the Investeringsbok workbook into a clean, structured data/seed.json.

Design goals (per build brief):
  * Data integrity is non-negotiable — never fabricate. Blank cells stay blank/null.
  * Preserve company-specific KPI columns (banks, investment companies, EV makers all
    differ) by storing column metadata + a generic value map keyed by column letter.
  * Capture everything the app renders dynamically: portfolio, holdings, watchlist,
    per-company KPI tables, thesis/notes, the 3x3 Events & Catalysts grid,
    insider ownership (holdings table + transactions + net-development assessment),
    and the raw transaction ledger.

Run:  python3 scripts/extract_excel.py
Out:  data/seed.json
"""
import json
import re
import datetime
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
XLSX = ROOT / "data" / "Investeringsbok_merged.xlsx"
OUT = ROOT / "data" / "seed.json"

# Sheets that are NOT per-company analysis pages.
STRUCTURAL = {"Dashboard", "Overview", "Holdings", "Transactions", "Watchlist"}

QUARTER_RE = re.compile(r"^Q[1-4]\s+\d{4}$")
YEAR_RE = re.compile(r"^\d{4}$")


def jsonable(v):
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime("%Y-%m-%d")
    return v


def cell(ws, coord):
    return jsonable(ws[coord].value)


def clean_label(raw):
    """'Revenue\n(MSEK)' -> ('Revenue', 'MSEK')."""
    if raw is None:
        return None, None
    s = str(raw).strip()
    unit = None
    m = re.search(r"\(([^)]*)\)\s*$", s.replace("\n", " "))
    if m:
        unit = m.group(1).strip()
    label = re.sub(r"\s*\([^)]*\)\s*$", "", s.replace("\n", " ")).strip()
    return label, unit


def row_values(ws, r):
    """Return {col_letter: jsonable_value} for a row, non-empty only."""
    out = {}
    for c in ws[r]:
        if c.value is not None:
            out[c.column_letter] = jsonable(c.value)
    return out


def col_a_text(ws, r):
    v = ws.cell(row=r, column=1).value
    return str(v).strip() if v is not None else ""


# --------------------------------------------------------------------------- #
# Structural sheets
# --------------------------------------------------------------------------- #
def parse_holdings(wb):
    ws = wb["Holdings"]
    holdings = []
    as_of = None
    for r in range(3, ws.max_row + 1):
        ticker = ws.cell(row=r, column=1).value
        if not ticker or str(ticker).strip().upper() == "TOTAL":
            continue
        d = jsonable(ws.cell(row=r, column=11).value)  # K As-of Date
        as_of = as_of or d
        holdings.append(
            {
                "ticker": str(ticker).strip(),
                "name": cell(ws, f"B{r}"),
                "sector": cell(ws, f"C{r}"),
                "shares": cell(ws, f"D{r}"),
                "currentPrice": cell(ws, f"E{r}"),
                "avgCost": cell(ws, f"F{r}"),
                "costBasis": cell(ws, f"G{r}"),
                "marketValue": cell(ws, f"H{r}"),
                "unrealizedGL": cell(ws, f"I{r}"),
                "returnPct": cell(ws, f"J{r}"),
                "asOfDate": d,
                "type": cell(ws, f"L{r}"),
                "platform": cell(ws, f"M{r}"),
            }
        )
    return holdings, as_of


def parse_watchlist(wb):
    ws = wb["Watchlist"]
    items = []
    # header row is where A == 'Ticker'
    hdr = None
    for r in range(1, ws.max_row + 1):
        if col_a_text(ws, r) == "Ticker":
            hdr = r
            break
    if hdr is None:
        return items
    for r in range(hdr + 1, ws.max_row + 1):
        ticker = ws.cell(row=r, column=1).value
        if not ticker:
            continue
        t = str(ticker).strip()
        # skip the trailing instruction row
        if len(t) > 12 or " " in t and not t.isupper():
            continue
        items.append(
            {
                "ticker": t,
                "name": cell(ws, f"B{r}"),
                "sector": cell(ws, f"C{r}"),
                "whyInteresting": cell(ws, f"D{r}"),
                "targetPrice": cell(ws, f"E{r}"),
                "status": cell(ws, f"F{r}"),
                "notes": cell(ws, f"G{r}"),
            }
        )
    return items


def _concentration_block(ws, hdr_row, left):
    """Read a concentration table starting at its header row.
    left=True -> columns B,C,D (country); left=False -> G,H,I (sector)."""
    cols = ("B", "C", "D") if left else ("G", "H", "I")
    rows = []
    r = hdr_row + 1
    while r <= ws.max_row:
        cat = ws[f"{cols[0]}{r}"].value
        if cat is None:
            break
        rows.append(
            {
                "category": str(cat).strip(),
                "value": cell(ws, f"{cols[1]}{r}"),
                "pct": cell(ws, f"{cols[2]}{r}"),
            }
        )
        r += 1
    return rows


def parse_overview(wb):
    """Capture the concentration tables as clean, labelled blocks (source-of-record)."""
    ws = wb["Overview"]
    blocks = []
    for r in range(1, ws.max_row + 1):
        b = ws[f"B{r}"].value
        g = ws[f"G{r}"].value
        if isinstance(b, str) and b.strip().startswith("By Country"):
            blocks.append({"title": b.strip(), "axis": "country", "rows": _concentration_block(ws, r + 1, True)})
        if isinstance(g, str) and g.strip().startswith("By Sector"):
            blocks.append({"title": g.strip(), "axis": "sector", "rows": _concentration_block(ws, r + 1, False)})
    intro = None
    for r in range(1, 8):
        a = col_a_text(ws, r)
        if a.startswith("Capital allocation"):
            intro = a
    directeq = None
    for r in range(1, ws.max_row + 1):
        for cc in ("A", "B"):
            v = ws[f"{cc}{r}"].value
            if isinstance(v, str) and v.strip().startswith("▸ DIRECT-EQUITY"):
                directeq = v.strip()
    return {
        "totalNote": cell(ws, "G2"),
        "intro": intro,
        "directEquityNote": directeq,
        "blocks": blocks,
    }


def parse_transactions(wb):
    ws = wb["Transactions"]
    txns = []
    iso = re.compile(r"^\d{4}-\d{2}-\d{2}$")
    for r in range(6, ws.max_row + 1):
        date = ws.cell(row=r, column=1).value
        # Only real trade rows have a genuine date and a ticker + numeric shares.
        if isinstance(date, (datetime.datetime, datetime.date)):
            date = jsonable(date)
        elif isinstance(date, str) and iso.match(date.strip()):
            date = date.strip()
        else:
            continue
        ticker = ws.cell(row=r, column=2).value
        shares = ws.cell(row=r, column=5).value
        if ticker is None or not isinstance(shares, (int, float)):
            continue
        txns.append(
            {
                "date": date,
                "ticker": str(ticker).strip(),
                "company": cell(ws, f"C{r}"),
                "action": cell(ws, f"D{r}"),
                "shares": jsonable(shares),
                "price": cell(ws, f"F{r}"),
                "total": cell(ws, f"G{r}"),
                "platform": cell(ws, f"H{r}"),
                "notes": cell(ws, f"I{r}"),
            }
        )
    return txns


# --------------------------------------------------------------------------- #
# Company analysis sheets
# --------------------------------------------------------------------------- #
def parse_title(ws):
    """Row 1: 'TICKER  —  Full Name  (kind)'."""
    raw = str(ws["A1"].value or "").strip()
    ticker, name, kind = None, raw, None
    m = re.match(r"^([^—-]+?)\s*[—-]{1,2}\s*(.*)$", raw)
    if m:
        ticker = m.group(1).strip()
        rest = m.group(2).strip()
        km = re.search(r"\(([^)]*)\)\s*$", rest)
        if km:
            kind = km.group(1).strip()
            name = re.sub(r"\s*\([^)]*\)\s*$", "", rest).strip()
        else:
            name = rest
    return ticker, name, kind


def meta_field(v, prefix):
    if v is None:
        return None
    s = str(v).strip()
    if s.lower().startswith(prefix.lower()):
        return s[len(prefix):].lstrip(": ").strip()
    return s


def find_row(ws, predicate, start=1):
    for r in range(start, ws.max_row + 1):
        if predicate(r):
            return r
    return None


def parse_kpi_table(ws):
    """Locate the 'Quarter' header row and read columns + data rows."""
    hdr = find_row(ws, lambda r: col_a_text(ws, r).lower() == "quarter")
    if hdr is None:
        return {"columns": [], "rows": []}, hdr, hdr

    columns = []
    for c in ws[hdr]:
        if c.column_letter == "A" or c.value is None:
            continue
        label, unit = clean_label(c.value)
        group = "standard" if c.column_letter <= "J" else "specific"
        # column R is the release date across all sheets
        key = "releaseDate" if label and "release" in label.lower() else c.column_letter
        columns.append(
            {"col": c.column_letter, "label": label, "unit": unit, "group": group, "key": key}
        )

    rows = []
    r = hdr + 1
    last = hdr
    while r <= ws.max_row:
        a = col_a_text(ws, r)
        is_year = bool(YEAR_RE.match(a))
        is_q = bool(QUARTER_RE.match(a))
        vals = row_values(ws, r)
        if is_year or is_q:
            release = vals.pop("R", None)
            data = {k: v for k, v in vals.items() if k != "A"}
            rows.append(
                {
                    "period": a,
                    "isYear": is_year,
                    "releaseDate": release,
                    "values": data,
                }
            )
            last = r
            r += 1
            continue
        # A non year/quarter row with content in B+ but not a marker -> still part of table? stop.
        if a and (a[0] in "📅📊👤💡⚠★▸▲■▼" or len(a) > 25):
            break
        if not vals:
            r += 1
            continue
        # unknown short label row inside table region — stop to be safe
        break
    return {"columns": columns, "rows": rows}, hdr, last


MARKER_EVENTS = "📅"
MARKER_INSIDER = "👤"
MARKER_KPI = "📊"
MARKER_THESIS = "💡"


def collect_notes(ws, start, end):
    """Free-text caveat / thesis / milestone rows (col A only) between table and next section."""
    notes = []
    thesis = None
    for r in range(start, end):
        a = col_a_text(ws, r)
        if not a:
            continue
        if a[0] in "📅📊👤":
            break
        if a.startswith(MARKER_THESIS):
            thesis = a
        elif a[0] in "⚠★" or len(a) > 30 or a.startswith("Amounts") or a.startswith("All"):
            notes.append(a)
    return notes, thesis


def parse_events(ws):
    er = find_row(ws, lambda r: col_a_text(ws, r).startswith(MARKER_EVENTS))
    if er is None:
        return None
    # grid header (PAST/PRESENT/FUTURE) is the next row with 'PAST'
    hdr = find_row(ws, lambda r: "PAST" in str(ws.cell(row=r, column=2).value or ""), er)
    if hdr is None:
        return None

    def axis_row(label_frag):
        rr = find_row(
            ws,
            lambda r: label_frag in str(ws.cell(row=r, column=1).value or ""),
            hdr + 1,
        )
        if rr is None:
            return {"past": None, "present": None, "future": None}
        return {
            "past": cell(ws, f"B{rr}"),
            "present": cell(ws, f"H{rr}"),
            "future": cell(ws, f"M{rr}"),
        }

    return {
        "positive": axis_row("POSITIVE"),
        "neutral": axis_row("NEUTRAL"),
        "negative": axis_row("NEGATIVE"),
    }


def parse_company_kpi_blocks(ws, start, end):
    """Capture the freeform 📊 company-specific KPI section as labelled rows (best-effort)."""
    kr = find_row(
        ws, lambda r: col_a_text(ws, r).startswith(MARKER_KPI), start
    )
    if kr is None or kr >= end:
        return None
    blocks = []
    title = col_a_text(ws, kr)
    rows = []
    for r in range(kr + 1, end):
        a = col_a_text(ws, r)
        if a.startswith(MARKER_EVENTS) or a.startswith(MARKER_INSIDER):
            break
        vals = row_values(ws, r)
        if vals:
            rows.append(vals)
    blocks.append({"title": title, "rows": rows})
    return blocks


def parse_insiders(ws):
    ir = find_row(ws, lambda r: col_a_text(ws, r).startswith(MARKER_INSIDER))
    if ir is None:
        return None
    title = col_a_text(ws, ir)

    ownership_summary = None
    holdings = []
    transactions = []
    net_development = None
    scope = None

    # Ownership summary line (▸ Current ownership ...)
    r = ir + 1
    while r <= ws.max_row:
        a = col_a_text(ws, r)
        if a.startswith("▸ Current ownership") or a.startswith("▸ Recent") or a.startswith("▸ Net"):
            break
        r += 1

    # Optional holdings table: header where A in {Insider, Holder}
    hr = find_row(
        ws,
        lambda rr: col_a_text(ws, rr) in ("Insider", "Holder"),
        ir,
    )
    if hr is not None:
        # the ownership summary is the ▸ line just above the table
        for rr in range(ir + 1, hr):
            a = col_a_text(ws, rr)
            if a.startswith("▸ Current ownership") or a.startswith("▸ Current"):
                ownership_summary = a
        for rr in range(hr + 1, ws.max_row + 1):
            a = col_a_text(ws, rr)
            if a.startswith("▸") or a == "":
                if a.startswith("▸"):
                    break
                continue
            holdings.append(
                {
                    "insider": a,
                    "role": cell(ws, f"E{rr}"),
                    "shares": cell(ws, f"H{rr}"),
                    "options": cell(ws, f"K{rr}"),
                    "note": cell(ws, f"N{rr}"),
                }
            )

    # Transactions table: header where A == 'Date'
    tr = find_row(ws, lambda rr: col_a_text(ws, rr) == "Date", ir)
    if tr is not None:
        for rr in range(tr + 1, ws.max_row + 1):
            a = col_a_text(ws, rr)
            if a.startswith("▸ Net") or a.startswith("Scope:"):
                break
            if a.startswith("TOTAL"):
                transactions.append(
                    {
                        "date": a,
                        "person": cell(ws, f"D{rr}"),
                        "type": cell(ws, f"G{rr}"),
                        "shares": cell(ws, f"I{rr}"),
                        "price": cell(ws, f"L{rr}"),
                        "note": cell(ws, f"O{rr}"),
                        "isTotal": True,
                    }
                )
                continue
            date_v = ws.cell(row=rr, column=1).value
            person = ws.cell(row=rr, column=4).value
            if date_v is None and person is None:
                # could be a single-cell note like "No individual ... transactions"
                if a and len(a) > 20:
                    transactions.append({"date": None, "person": None, "note": a, "type": None})
                continue
            transactions.append(
                {
                    "date": jsonable(date_v) if date_v is not None else a,
                    "person": jsonable(person),
                    "type": cell(ws, f"G{rr}"),
                    "shares": cell(ws, f"I{rr}"),
                    "price": cell(ws, f"L{rr}"),
                    "note": cell(ws, f"O{rr}"),
                }
            )

    # Net development assessment + scope
    nr = find_row(ws, lambda rr: col_a_text(ws, rr).startswith("▸ Net"), ir)
    if nr is not None:
        parts = []
        for rr in range(nr + 1, ws.max_row + 1):
            a = col_a_text(ws, rr)
            if a.startswith("Scope:"):
                scope = a
                break
            if a:
                parts.append(a)
        net_development = "\n".join(parts) if parts else None
    if scope is None:
        sr = find_row(ws, lambda rr: col_a_text(ws, rr).startswith("Scope:"), ir)
        if sr:
            scope = col_a_text(ws, sr)

    return {
        "title": title,
        "ownershipSummary": ownership_summary,
        "holdings": holdings,
        "transactions": transactions,
        "netDevelopment": net_development,
        "scope": scope,
    }


def parse_company(wb, sheet):
    ws = wb[sheet]
    ticker, name, kind = parse_title(ws)

    type_ = meta_field(ws["C2"].value, "Type")
    e2 = ws["E2"].value
    listing = meta_field(e2, "Listing")
    platform = None
    if e2 and str(e2).strip().lower().startswith("platform"):
        platform = meta_field(e2, "Platform")
        listing = None
    short_raw = meta_field(ws["H2"].value, "Short Interest")
    short_src = cell(ws, "L2")

    kpi, hdr, last = parse_kpi_table(ws)
    specific_label = cell(ws, "L3")  # 'Company Specific' / 'Bank-Specific KPIs' / ...

    events = parse_events(ws)
    events_row = find_row(ws, lambda r: col_a_text(ws, r).startswith(MARKER_EVENTS)) or ws.max_row
    insider_row = find_row(ws, lambda r: col_a_text(ws, r).startswith(MARKER_INSIDER)) or ws.max_row
    notes_end = min(events_row, insider_row) if (events_row or insider_row) else ws.max_row

    notes, thesis = collect_notes(ws, last + 1, notes_end)
    kpi_blocks = parse_company_kpi_blocks(ws, last + 1, events_row)
    insiders = parse_insiders(ws)

    return {
        "ticker": ticker,
        "sheet": sheet,
        "name": name,
        "kind": kind,
        "type": type_,
        "listing": listing,
        "platform": platform,
        "shortInterest": short_raw,
        "shortInterestSource": short_src,
        "specificLabel": specific_label,
        "kpiColumns": kpi["columns"],
        "kpiRows": kpi["rows"],
        "notes": notes,
        "thesis": thesis,
        "companyKpiBlocks": kpi_blocks,
        "events": events,
        "insiders": insiders,
    }


def main():
    wb = openpyxl.load_workbook(XLSX, data_only=True)
    holdings, as_of = parse_holdings(wb)
    watchlist = parse_watchlist(wb)
    overview = parse_overview(wb)
    transactions = parse_transactions(wb)

    companies = []
    for sheet in wb.sheetnames:
        if sheet in STRUCTURAL:
            continue
        companies.append(parse_company(wb, sheet))

    data = {
        "meta": {
            "asOfDate": as_of,
            "sourceFile": "Investeringsbok_merged.xlsx",
            "generatedAt": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "sheetCount": len(wb.sheetnames),
        },
        "holdings": holdings,
        "watchlist": watchlist,
        "overview": overview,
        "transactions": transactions,
        "companies": companies,
    }

    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False))
    print(f"Wrote {OUT}")
    print(f"  holdings:     {len(holdings)}")
    print(f"  watchlist:    {len(watchlist)}")
    print(f"  transactions: {len(transactions)}")
    print(f"  companies:    {len(companies)}")
    for c in companies:
        ev = "E" if c["events"] else "-"
        ins = len(c["insiders"]["transactions"]) if c["insiders"] else 0
        print(
            f"    {c['ticker']:8s} rows={len(c['kpiRows']):2d} cols={len(c['kpiColumns']):2d} "
            f"events={ev} insiderTxns={ins} notes={len(c['notes'])}"
        )


if __name__ == "__main__":
    main()
