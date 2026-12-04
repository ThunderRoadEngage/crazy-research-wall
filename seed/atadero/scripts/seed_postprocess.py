# Post-process the seed after sr_additions.py and book_additions.py.
# Drop duplicate DNA rels, attach locators, tidy dates, block _raw/ URLs.

import csv, os, re

def _row(seq, i):
    return next(x for x in seq if x[0]==i)

# --- 1. Drop duplicate DNA TESTED links R113-R115 in favour of TESTED_FIRST/SECOND/THIRD
# Verify same endpoints first.
_dup_map = {}
def _find_rel(frm, to, typ):
    hits = [r for r in R if r[1]==frm and r[2]==to and r[3]==typ]
    return hits

pairs = [
    ("O006","E018","TESTED","TESTED_FIRST"),
    ("O018","E018","TESTED","TESTED_SECOND"),
    ("O017","E018","TESTED","TESTED_THIRD"),
]
for frm,to,old_t,new_t in pairs:
    old, new = _find_rel(frm,to,old_t), _find_rel(frm,to,new_t)
    if len(old)!=1 or len(new)!=1:
        raise SystemExit("DNA duplicate check failed for %s-%s %s/%s: old=%s new=%s" % (frm,to,old_t,new_t,old,new))
    _dup_map[old[0][0]] = new[0][0]
# expected ids (stable because we do not renumber)
if set(_dup_map.keys()) != {"R113","R114","R115"}:
    # still drop whatever we found, but warn
    print("note: DNA TESTED ids were", _dup_map, "not R113-R115")

R[:] = [r for r in R if r[0] not in _dup_map]
for e in EV:
    parts = [ _dup_map.get(x,x) for x in e[2].split(";") if x ]
    # de-dupe if a row already listed both
    seen=set(); out=[]
    for x in parts:
        if x not in seen:
            seen.add(x); out.append(x)
    e[2]=";".join(out)

# --- pad relationship rows to 8 columns
for r in R:
    while len(r)<8: r.append("")

# --- 6b leftover date notes (R039, R116, R353 as well as the named ones)
# R112, R114, R342, R343, R354 are set in additions; R114 is dropped.
def _set_date_notes(rid, date, notes):
    try:
        r=_row(R, rid)
    except StopIteration:
        return
    r[4]=date
    r[7]=notes if not r[7] else (r[7] if notes in r[7] else (r[7]+" "+notes))

_set_date_notes("R039", "1999-10-02 to 1999-10-04", "Incident commander (IC).")
_set_date_notes("R116", "2003", "Start of CBI documentation of the DNA testing; open-ended.")
_set_date_notes("R353", "c.2006-05", "Late May, year unstated in the book, presumably 2006.")

# --- source URLs must not point at _raw/
# evidence columns: 0-10 as before, 11 = independence_group
for e in EV:
    if len(e)<12:
        # id,claim,supports,title,url,date,type,rel,src,locator,section,independence_group
        while len(e)<12: e.append("")
    if "_raw/" in (e[4] or ""):
        e[4] = "user-provided LCSO public-release copy (no public URL; not in the load set)"
    if not e[11]:
        e[11] = independence_group(e[8] if len(e)>8 else "")

# --- attach page_locator and section from the companion table (blank if unknown)
loc_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "evidence_locators.csv")
loc = {}
with open(loc_path, newline="") as f:
    for row in csv.DictReader(f):
        loc[row["evidence_id"]] = row
for e in EV:
    row = loc.get(e[0])
    if not row:
        continue
    # do not overwrite a locator already set on the ev() call
    if not e[9]:
        e[9] = row.get("page_locator") or ""
    if not e[10]:
        e[10] = row.get("section") or ""

# --- 6d already set on X007/X008/X013 in build.py; ensure X019
for eid, note in (("X019","Will map to Item in the app (an animal, not a discrete object)."),):
    entrow = _row(E, eid)
    if "Will map to Item" not in (entrow[4] or ""):
        entrow[4] = ((entrow[4]+" ") if entrow[4] else "") + note

# --- re-normalize any properties set after ent() (setE may have used ';')
for e in E:
    if e[3]:
        e[3] = normalize_props(e[3])


# --- CanAm exclusion (Mystic, 2026-12-01): proposal (e) applied; official build is ON.
# Set EXCLUDE_CANAM=0 to keep the graph for comparison only.
CANAM_ENTITIES = {"P027", "O013", "D014"}

def _canam_rel_ids():
    return {r[0] for r in R if r[1] in CANAM_ENTITIES or r[2] in CANAM_ENTITIES}

def _canam_ev_ids():
    ids=set()
    for e in EV:
        if (len(e) > 8 and e[8] == "CANAM") or (e[1] or "").startswith("CanAm (Paulides)"):
            ids.add(e[0])
    return ids

def apply_exclude_canam():
    rel_ids = _canam_rel_ids()
    ev_ids = _canam_ev_ids()
    drop = CANAM_ENTITIES | rel_ids | ev_ids
    E[:] = [e for e in E if e[0] not in drop]
    R[:] = [r for r in R if r[0] not in drop]
    EV[:] = [e for e in EV if e[0] not in drop]
    for e in EV:
        e[2] = ";".join(x for x in e[2].split(";") if x and x not in drop)

_canam_env = os.environ.get("EXCLUDE_CANAM", "1").strip().lower()
EXCLUDE_CANAM = _canam_env not in {"0", "false", "no", "off"}
_preview_e, _preview_r, _preview_ev = len(E), len(R), len(EV)
_drop_e, _drop_r, _drop_ev = CANAM_ENTITIES, _canam_rel_ids(), _canam_ev_ids()
print("EXCLUDE_CANAM=%s would drop entities=%s rels=%s evidence=%s" % (
    EXCLUDE_CANAM, sorted(_drop_e), sorted(_drop_r), sorted(_drop_ev)))
print("counts now: entities %d rels %d evidence %d; with switch on: entities %d rels %d evidence %d" % (
    _preview_e, _preview_r, _preview_ev,
    _preview_e - len(_drop_e), _preview_r - len(_drop_r), _preview_ev - len(_drop_ev)))
if EXCLUDE_CANAM:
    apply_exclude_canam()
