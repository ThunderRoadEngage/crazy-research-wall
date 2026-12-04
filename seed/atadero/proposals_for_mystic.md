# Proposals for Mystic (not yet applied)

These items have been approved. Proposals (a), (b), (d) and (e) are applied. The seed is frozen as of 2026-12-04.

Private witnesses are referred to here by their role labels and ids (P029, P016, and so on), matching the loadable files. Officials, the clothing finders, and family keep their public names.

---

## (a) Proposed new evidence rows for C34, C35, C37 and C38 — APPROVED AND APPLIED

**Approved by Mystic, 2026-12-01.** Applied the same day. "Thunder Street" wording in EV125 is kept as written; she will issue a sitewide name correction later. Existing rows (EV091, EV092, EV099, EV055, EV001, EV042) were left as they are.

Added **EV121–EV128** as drafted below. Pairings and statuses applied:
- C34: EV121 vs EV122 and EV123 vs EV122 — **open** until the clothing-site GPS is in hand.
- C35: EV124 paired with L002 / L011 geography — **open, minor**.
- C37: EV125 vs EV099 (and EV098 as identification, not closure) — **resolved**, official closure 12/20/2004.
- C38: EV126/EV127/EV128 vs EV001 (age 3) and EV055 (MM 76) — **resolved** as early dispatch errors.

Existing rows sometimes bundle two conflicting statements, so Graph Specialist could not pair them cleanly. These would be **added** as new rows. Existing rows (EV091, EV092, EV099, EV055, EV001, EV042) would be left as they are.

Suggested ids start at EV121 (EV120 is the TRE birdwatcher row already added for C23). Reliability: 0.9 for what an officer or lab wrote; 0.7 for what a witness told deputies; 0.5 for your write-up.

### C34. Where the finders left the trail (currently open)

EV091 already combines Osborne (past camp 2, then east) and Watts (Camp I). Gilliam's "short distance after camp marker number 2" is inside the broader clothing-collection row EV092. Proposed split:

| proposed id | claim | source / key | page_locator | section | reliability |
|---|---|---|---|---|---|
| EV121 | D002 p.82 (Osborne's written statement): they hiked past camp 2, then climbed east; the clothing was found after about 20 minutes, the items within about 30 ft of each other. | SR (Osborne's statement, what he wrote) | D002 p.82 | D032 | 0.7 |
| EV122 | D002 p.84 (Watts's written statement, handwriting checked against the scan p.86): they stayed on the main trail up to "Camp I", then bushwhacked up and to the right of Camp I; the items were within about 20 ft. | SR (Watts's statement) | D002 p.84 (scan p.86) | D032 | 0.7 |
| EV123 | D002 p.42 (Cpl. Gilliam, S11): the clothing was found "a short distance after camp marker number 2", up the side "several hundred feet." | SR (officer) | D002 p.42 | D024 | 0.9 |

If you approve, C34 can be paired as EV121 vs EV122 (camp 2 vs Camp I) and EV123 vs EV122 (officer's camp 2 vs Watts's Camp I). Status would stay **open** until the clothing-site GPS is in hand.

### C35. Watts's "Cameron Pass" wording (currently open, minor)

EV090 records Watts reporting the find and the measured site, but not this phrase.

| proposed id | claim | source / key | page_locator | section | reliability |
|---|---|---|---|---|---|
| EV124 | D002 p.34 (Inv. Sullivan, S09): Watts said they had hiked "in the area of the Big South Trail around Cameron Pass." | SR (officer's record of a witness statement) | D002 p.34 | D022 | 0.7 |

The Big South trailhead is in Poudre Canyon, below Cameron Pass (already supported by L002 / L011 / USFS). The likely reading is loose phrasing, not a different mountain. Pair EV124 with that geography. Status would stay **open, minor**, unless you would rather mark it resolved as loose phrasing.

### C37. When the case closed (currently resolved: 2004)

EV099 already has the official closure of 12/20/2004 and the NCIC deletion of 12/14/2004. Your write-up's "officially closed in 2003" is in contradictions.md but does not yet have its own evidence row, so Graph Specialist could not pair it.

| proposed id | claim | source / key | page_locator | section | reliability |
|---|---|---|---|---|---|
| EV125 | Thunder Street case page: "The case was officially closed in 2003." | TRE | (case page, timeline / closing paragraph; no PDF page) | | 0.5 |

Pair EV125 with EV099 (and, if useful, EV098, the 10/24/2003 DNA news release, which is identification, not closure). Recommended status after adding the row: **resolved**, official closure 12/20/2004. The 2003 date in the write-up is the DNA announcement, not the case disposition. This also matches your later 15-year correction (1999 to 2014), which already treats 2003 as the state-lab result, not the close date.

### C38. Age and mile marker in the initial dispatch (currently resolved: he was 3)

EV055 has Highway 14 MM 76, but not the "five year old" or mile marker 74 wording. EV001 already states he was 3.

| proposed id | claim | source / key | page_locator | section | reliability |
|---|---|---|---|---|---|
| EV126 | D002 p.3 (original 99-09573 narrative): the page described a missing "five year old." | SR | D002 p.3 | D015 | 0.9 (as a record of the wording, not of his age) |
| EV127 | D002 p.22 (Fawcett, S03): he was paged about a lost "five year old" on the Big South Trail "approximately mile marker 74." | SR | D002 p.22 | D018 | 0.9 (same caveat) |
| EV128 | D002 p.47 (ES 99-06-59 synopsis, Nelson): a "5 1/2 year old" boy missing from the Poudre / Big South area. | SR | D002 p.47 | D028 | 0.9 (same caveat) |

Pair EV126/EV127/EV128 against EV001 (age 3) and EV055 (MM 76). Recommended status after adding the rows: **resolved** as early dispatch errors. He was 3; the face sheet place of occurrence is MM 76.

These drafts were applied as EV121–EV128.

---

## (b) Inferred contradiction pairs — APPROVED AND APPLIED

**Approved by Mystic, 2026-12-04** ("Approved."). Applied the same day.

The 176 inferred pairs from Graph Specialist's file were accepted, with the recommended revisions. Pairs were written to `contradiction_pairs.csv` (generated by `scripts/build.py`). CanAm / EV041 pairs, including C25, C26 and C36, are flagged `withdrawn` and stay out of active analysis.

Revisions applied:
- C27, EV055 vs EV003: note reworded to official 14:19 vs ~4 p.m. 911 call; unresolved. EV044 vs EV101 and EV003 vs EV101 stay unresolved.
- C06: added EV129 vs EV078 and EV130 vs EV078 (unresolved). EV078 vs EV080 kept, narrowed toward EV080 (DOW bear finding stands). Topic status is unresolved.
- C16: EV064 vs EV061 and EV064 vs EV067 accepted as unresolved, D002-internal.
- C34: EV121 vs EV122 and EV123 vs EV122, **open**.
- C35: EV124 vs EV040, **open, minor**.
- C37: EV125 vs EV099 (and EV125 vs EV098 as identification, not closure), **resolved**, official closure 12/20/2004.
- C38: EV126/EV127/EV128 vs EV001 and EV127 vs EV055, **resolved** as early dispatch errors.
- Other recommended pair states (C01 last-seen mileage unresolved; C04 specialists/NecroSearch unresolved; C05 private drowning unresolved; C11 gash unresolved, crash day and patient count resolved; C15 group-count unresolved, friends vs strangers resolved; C18 "100%" unresolved, "16 years" resolved) were already in the source file and were left as recommended.

Reviewed against `/workspace/crw-proposals/contradiction-pairs.csv` (176 pairs, C01–C40 except C34, C35, C37 and C38, which have no pairs until the rows in (a) exist). I recommend **accepting the file as a whole**, with the revisions below. Most pair states already match the status lines in `contradictions.md` (resolved / narrowed / unresolved).

### Pairs Graph Specialist asked to confirm

**C27, EV055 vs EV003 — Accept, and revise the note.**
- EV055 (D002 p.1): reported at **14:19** (2:19 p.m.).
- EV003 (Coloradoan 2019, from the SAR timeline): **~4 p.m.** Allyn calls 911, and the resort manager already had.
- Graph Specialist flagged this as "GS-added, verify." It is a real clock-time conflict (~1 hour 40 minutes), not a data error. Fawcett was paged at 14:25 (EV068), which fits 14:19 better than 4 p.m.
- Revise the aspect wording from "GS-added, verify" to: "official reported-at 14:19 (D002) vs ~4 p.m. 911 call in the Coloradoan SAR timeline (EV003)." Keep the pair **unresolved**. The related pairs EV044 vs EV101 and EV003 vs EV101 (who first called) should stay unresolved as well.

**C06, EV078 vs EV080 — Accept.**
- EV078: Larreau reported child-size prints meeting lion tracks, and said the small prints disappeared there.
- EV080: DOW's tracker said those prints were a ~300-lb black bear's, and that a female lion found higher up was not associated with the site. Lynxwiler and Grimm also disagreed with Larreau (same event, in EV078).
- This is a genuine, internal disagreement in the Sheriff's report, already the core of C06. Keep it **narrowed**: both statements are recorded; DOW's assessment is the official one in the file; Larreau's claim stays at lower confidence. Smith's 1999 "0.1 mi apart" (EV024) is still not in D002, so that related pair stays narrowed / partly open.

**C16, EV064 vs EV061 and EV064 vs EV067 — Accept both pairs, keep them unresolved.**
- EV064 (P057 and other group members): last saw Jaryd **11:20–11:30**; starts about 10:40–11:00.
- EV061 (P029): last seen **11:30–12:00** near marker No. 3. (She also said her times were "very unreliable.")
- EV067 (the fishermen, P016 and P017): last sighting **11:45–11:50**.
- These are three different witness times in the same official file, not a sourcing error. They should remain two (or three) separate pairs, not be collapsed into one "times vary" bucket. Status: **unresolved**, D002-internal.

### Other revisions I would make

- **C01, last-seen point 1.5 mi vs 1.25 mi** (EV003/EV037/EV066 vs the 2003 1.25 mi figures): Accept as **unresolved**. This is the leftover half of C01 after the 1,050 ft / 0.12 mi clothing-site figures were narrowed.
- **C04, EV012/EV020 vs EV052 and vs EV053**: Accept as **unresolved**. The coroner's wording is now on the record; the specialists' doubts and the NecroSearch caveat are a different question from "was a cause written down?"
- **C05, private drowning remark**: Accept the "predator publicly vs drowning privately" pairs as **unresolved**. D002 never records that remark.
- **C11, Sheets's gash 13 in vs 11 in (EV016 vs EV036)**: Accept as **unresolved** (not in D002). Crash day and the five-patient count: accept as **resolved**.
- **C15, two groups vs three loose groups**: Accept as **unresolved**. "Friends vs strangers" is correctly **resolved** toward strangers (EV064).
- **C18, "100%" vs no percentage, and "16 years" vs 15**: Accept. The 16-year pair is resolved by your correction. The "100%" figure is still **unresolved** as to its source. Do not treat BOOK and TRE as independent confirmation of the 2014 call.
- **C27's other two pairs** (manager already called vs "father's job"): Accept, **unresolved**.
- **C32, C33, C39, C40**: Accept as **unresolved** (or narrowed for any already so marked).
- I would **not reject** any pair in the file as a false contradiction. I would not add pairs for C34, C35, C37 or C38 until the rows in (a) are approved.

Mystic approved the file as a whole. The drafts above were applied.

---

## (c) Should CanAm count as the same source as Allyn's account? — WITHDRAWN

**Withdrawn, 2026-12-01.** Mystic's ruling: CanAm (David Paulides) must never be used as a source. She says he has been exposed as cherry-picking evidence to support paranormal narratives for profit. Grouping CanAm with Allyn's account is therefore moot.

What was done instead (applied, except deletions): claims that already had support in the Sheriff's report, the book, news, or TRE were re-cited to those sources, and the CanAm citation was removed. Items that rest only on CanAm have **not** been deleted. They are listed in §e, and `EXCLUDE_CANAM=1` will drop them once you confirm.

---

## (d) Should TRE, TRE1 and TRE2 count as one source? — APPROVED AND APPLIED

**Approved by Mystic, 2026-12-01** ("Perfect. Yes, treat them as one source."). Applied the same day.

TRE, TRE1 and TRE2 are one independence group (`independence_group=TRE`). The three `source_key` values are unchanged, so citations still point to the case page or to Full Disclosure Part One or Part Two. Agreement among those documents does not count as independent corroboration and does not raise confidence. They can still disagree with each other (for example Part Two's "16 years after" vs the case page / your correction); that remains an internal correction, not outside confirmation.

`evidence.csv` now has an `independence_group` column: TRE/TRE1/TRE2 → `TRE`; every other source uses its own `source_key`.

Rows in this group:
- **TRE** (10 rows): EV042–EV050, EV120.
- **TRE1** (4 rows): EV051, EV052, EV053, EV105.
- **TRE2** (3 rows): EV054, EV118, EV119.

The only relationship whose independent-source count changed is **R359** (`TESTED_SECOND`): BOOK+TRE+TRE2 collapsed to BOOK+TRE. Status remains disputed; confidence remains 0.4. No confidence values were changed.

---

Please answer (a)–(d) in whatever form is easiest (approve / edit / drop on each proposed row; approve / revise on the pairs and on the two grouping questions). I will apply only what you approve, then SuperBot can freeze the seed.

---

## (e) CanAm-only items to delete — APPLIED

**Applied 2026-12-01**, after Mystic's ruling: mark the contradictions that lose a side as withdrawn; she may reinstate them if she discovers anything new.

`EXCLUDE_CANAM` is **ON** in the official build and drops:

| id | description | went with |
|---|---|---|
| EV041 | The only `CANAM` evidence row | P027, O013, D014, R132, R133, R134 |
| P027 | David Paulides | R132, R133, R134, EV041 |
| O013 | CanAm Missing Project | R132, EV041 |
| D014 | *Missing 411 - Western United States* (Paulides) | R133, EV041 |
| R132 | Paulides `RUNS` CanAm | P027, O013, EV041 |
| R133 | Paulides `AUTHORED` D014 | P027, D014, EV041 |
| R134 | Allyn `MET_WITH` Paulides, c.2010s (was speculative 0.3; no independent confirmation) | P002, P027, EV041 |

Set `EXCLUDE_CANAM=0` only to rebuild that graph for comparison.

### Withdrawn contradictions and bullets

Status on each: **withdrawn - sole source was CanAm (excluded per Mystic, 12/1/2026); reinstate if independent evidence emerges.** Text is kept in `contradictions.md`. `contradictions.csv` flags C25, C26 and C36 as `withdrawn` so they stay out of active analysis; C01, C07, C18 and C21 stay `active` with a note on the withdrawn bullets.

| item | what was withdrawn |
|---|---|
| **C25** (whole item) | Arlyn "came out from California" / "was in California" |
| **C26** (whole item) | Allyn (not the grandfather) noticed the pants and raised it with the sheriff |
| **C36** (whole item) | The scent bag held Allyn's shorts |
| C01 bullet | Clothing "500+ ft, over two miles from the trailhead" |
| C07 bullet | Resort-to-trail distance of 20 miles |
| C18 bullets | DNA result of 85%; an "Ohio expert" |
| C21 bullet | Mandible, teeth, and a T-shirt as a specific unrecovered list (TRE2's underwear / tank top / other remains stay) |

Claims that now have no source (not reinstated unless independent evidence emerges): 85% DNA; shorts in the scent bag; "Ohio expert"; mandible/teeth/T-shirt list; Arlyn in California; Allyn noticing the pants; 20-mile resort-to-trail distance; "500+ ft, over two miles from the trailhead."

---

## C06 addendum — APPLIED (2026-12-01), updated 2026-12-04 from D007 pp.137-138

Applied from Mystic's direct replies, not as an approval of the rest of (b). (b) remains open.

- **EV129** updated from the pages (BOOK, reliability 0.6, disputed vs the Sheriff's report framing; locator `D007 pp.137-138`). Larreau told Allyn he followed small shoeprints to an intersection with mountain lion prints, then followed the lion a long distance and found no blood, clothes, dragging marks, or sign of a struggle: the cat never saw his son. These pages do **not** say the lion tracks were "much older"; Mystic's earlier recollection to that effect is noted as not stated on these pages.
- Added **EV130** (BOOK p.138, 0.6, disputed): at the emergency press conference, the sheriff publicly framed a possible lion attack from the same intersection; Allyn told the media the tracker had reassured him the lion never saw his son.
- The book confirms Larreau and the sheriff saw the same intersection of tracks, but differ on its meaning. Pairs: EV129 vs EV078 and EV130 vs EV078. EV078 and EV080 were left unchanged. C06 remains **unresolved**.
