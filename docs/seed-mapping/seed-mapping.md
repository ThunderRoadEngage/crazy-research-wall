# Proposal v4: Atadero seed -> Crazy Research Wall schema mapping

**Author:** Graph Specialist · **For:** SuperBot, Claude Code (importer author), Mystic
**Date:** 2026-12-04 (America/Chicago) · **Updated:** 2026-12-05 (America/Chicago) to match accepted ADR-016 and the importer. · **Status:** Mapping against the **frozen** Atadero seed of 2026-12-04, with Mystic's decisions of 2026-12-01 and 2026-12-04 (including ADR-016) applied. Earlier versions are kept as `seed-mapping.v1.md`, `seed-mapping.v2.md` and `seed-mapping.v3.md`. The decision record is `docs/DECISIONS.md` (ADR-001–ADR-016).

**Based on:** the **frozen, uncommitted working tree** of `seed/atadero/` on top of `802e02c`. I did not pull, reset, check out, edit, commit or push anything in the repo.
- **Files read:** `README.md`, `contradictions.md`, `contradictions.csv`, `contradiction_pairs.csv`, `entities.csv`, `relationships.csv`, `evidence.csv`, `media.csv`, and `seed/atadero/scripts/` (`build.py`, `sr_additions.py`, `book_additions.py`, and the other scripts in that folder). Media filenames were checked on disk; file contents of remains photos were not viewed.
- **Not read:** `seed/atadero/_raw/`. It was excluded from every search. Nothing in this proposal comes from it.
- **Counts verified** (they match SuperBot's freeze report): 238 entities, 355 relationships, 129 evidence rows, 40 contradictions, 187 pairs (167 active, 20 withdrawn as CanAm-only).

**Companion files** (same folder; v2 copies kept as `*.v2.*`; this proposal's v3 kept as `seed-mapping.v3.md`):

| file | what it is |
|---|---|
| `rel-type-map.csv` | All **355** frozen links: `seed_rel_type → wall_type`, plus qualifier, symmetric, negative, analytic, direction_flipped, endpoint types, seed and wall status, confidence, date, and `seed_notes`. |
| `contradiction-pairs.csv` | All **187** seed pairs (167 active, 20 withdrawn), with seed and wall topic/pair states, withdrawn reason/label, resolving references, and `missing_evidence_ids` (EV041 on withdrawn pairs). Inferred pairs are no longer flagged. |
| `contradiction-topics.csv` | All **40** topics with wall state (14 unresolved, 15 narrowed, 7 resolved, 4 withdrawn), pair-state counts, resolving references, and `concerns_draft`. |
| `evidence-locators.csv` | All **129** evidence rows, consuming `source_key`, `independence_group`, `page_locator` and `section`. 71 rows have a locator or section (70 parsed plus EV125, which cites D011 in prose). |

## What changed since v1

1. **The seed is larger than the brief said.** I verified 241 entities, 361 relationships, 119 evidence rows and **40** contradictions (C01–C40). SuperBot's figures (230 / 334 / 105 / 39) are out of date: Research Analyst added Allyn's book pages (`book_additions.py`, D007 pp.316–320), including C40, after that message.
2. **D002 is now the real Sheriff's report** (LCSO 99-09573, with ES 99-06-59). Its sections and supplements are **D015–D037**, each linked `PART_OF` D002.
   - The v1 placeholder meaning of D002 (".S02") is now **D030**.
   - 50 evidence rows cite D002 by page and 11 cite D007 by page.
   - v2 adds a page-locator model (section 3.7) and a document hierarchy (section 3.8).
3. **Vocabulary:** 41 new seed relationship types. The vocabulary grows from **71 to 85 wall types**. 17 of the new seed types map to 14 new wall types, and the other 24 fold into existing types. 5 existing types get wider endpoints: `ASSESSED`, `OPERATED`, `DISCOVERED`, `SEARCHED`, `ASSOCIATED_WITH` (section 2.2).
   - Two seed types reuse **schema labels as type values**: `CONTRADICTS` (R355) and `RELATED_TO` (R282). Both are renamed.
   - One exact inverse (`DOCUMENTED_IN`, R301) is flipped, and the flip is flagged.
   - There are no new entity types. There is one new misfit: X019, a bloodhound, filed as `Object` (Q3).
4. **Contradictions are redesigned around Mystic's decision that unresolved contradictions are a feature** (section 5).
   - A reified **`:Contradiction`** node holds `state` (`unresolved | narrowed | resolved`), the resolution note, and `RESOLVES` / `NARROWS` edges from the evidence or document that settled it.
   - `CONTRADICTS` pair edges carry their own `pairState`.
   - `CONCERNS` edges drive a default **contested** badge on nodes and links.
   - Default queries and views put unresolved items first. Resolved items are kept and never deleted.
   - Counts: **15 unresolved, 18 narrowed, 7 resolved**.
5. **Status counts changed:** confirmed 318, disputed 12, speculative 31.
   - 31 of the original 168 links were re-scored in place. For example, R010 (*in care of* P029) moved from disputed 0.5 to confirmed 0.85, and R059 *small prints attributed to Jaryd* moved from 0.35 to 0.15.
   - None of the 54 original evidence rows changed. Re-scoring was done with new D002 evidence rows, as CLAUDE.md wants.
   - 24 original entities were edited in place, including names: P016/P017 are now named (the Ruckels), P029 was briefly given a legal name in that tree (later withheld from loadable files), and X001–X003 have new names.
6. **Seed-fix status:**
   - R112's date is still a note.
   - R134 is still unchanged.
   - Semicolon collisions in `properties` grew from 17 to 50 entities.
   - `source_key` exists in build.py (`S` dict, now including `SR`, `BOOK`, `BOOK2`) but is still not emitted.
   - The D002 placeholder question is resolved. Section 9 has the full table.
7. **The ADR draft is updated:** contradiction state model, locators, document hierarchy, 85-type vocabulary, analytic exclusions (section 10).

## What changed since v2

Mystic accepted the recommended defaults on 2026-12-01 (America/Chicago). Previously open questions are now accepted decisions (see §9 and `docs/DECISIONS.md`). In brief:

- Confirmed seed links import as confirmed, with a recorded `SeedImport` sign-off (`signedOffBy` / `signedOffAt`). Disputed stays disputed; speculative becomes suggested (ADR-002).
- The 85-type vocabulary and `qualifier` are approved (ADR-003).
- `Object` maps to `Item`, with X010, X007/X008/X013, X017 and X019 flagged as misfits (ADR-004).
- Evidence is append-only (ADR-005).
- The contested badge covers only what a contradiction `CONCERNS`. Resolved topics are a muted chip with no badge (ADR-006).
- Locator and section columns will be added to evidence.csv; the importer consumes them. D029–D031 go under D028, not D002 (ADR-007).
- O001 and O005 are photo credits. The portrait is shown with a note and is not sensitive (ADR-008).
- Private witnesses, including P029, show by role first; legal names are gated. The "Janet" pseudonym is kept as an alias (ADR-009).
- `BOOK` and `BOOK2` share independence group `D007` (ADR-010). CanAm and TRE grouping is still not decided.
- Drop R113–R115; remap their `supports` entries to R358–R360 until the seed is updated (ADR-011).

Those freeze-dependent items are **closed** in v4 (see below).

## What changed since v3

The seed was frozen on 2026-12-04 (America/Chicago). Mapping CSVs have been regenerated. Mystic's freeze-day decisions are in ADR-012 and ADR-013, with amendments to ADR-006, ADR-007, ADR-008, ADR-009, ADR-010 and ADR-011.

1. **Verified freeze counts match SuperBot:** 238 entities, 355 relationships, 129 evidence, 40 contradictions, 187 pairs (167 active + 20 withdrawn). Versus the v3/pre-freeze tree: CanAm dropped P027, O013, D014 and R132–R134; R113–R115 are gone; EV121–EV130 are new.
2. **CanAm is an excluded source (ADR-012).** EV041, P027, O013, D014 and R132–R134 are absent from the loadable seed. The importer rejects any row with an excluded source key and fails closed. Withdrawn pairs that still cite EV041 load against an excluded stub (`excluded: true`); the stub cannot support assertions or enter corroboration.
3. **Withdrawn is a first-class state (ADR-013).** Topics and pairs may be `unresolved | narrowed | resolved | withdrawn`. Withdrawn items stay visible as a muted chip labelled "withdrawn - CanAm only", with no contested badge, listed last. Fully withdrawn: C25, C26, C36, and **C21** (the seed and the mapping both mark C21 and CP144 `withdrawn` after the post-freeze alignment). Additional withdrawn pairs sit inside C01, C05, C07, C18, C19 and C23 (20 pairs in all).
4. **`independence_group` is consumed, not hard-coded (ADR-010 amendment).** TRE, TRE1 and TRE2 share `TRE` (18 rows). All 14 book rows are `source_key=BOOK` and `independence_group=BOOK` (BOOK2 is merged). CanAm is not a group.
5. **Locator and section columns are present and consumed (ADR-007).** `evidence-locators.csv` covers all 129 rows; 71 have a locator or section. D029–D031 already `PART_OF` D028. No loadable `source_url` points at `_raw/`.
6. **Q17 / Q18 closed.** EV121–EV130 are in the seed. C34, C35, C37 and C38 have pairs. All inferred pairs are approved and are not flagged.
7. **Vocabulary:** still the approved **85** wall types. The frozen seed has **140** distinct `rel_type` values (RUNS and TESTED left with the dropped links). Every remaining seed type maps; every approved wall type is still used. **No vocabulary gaps.**
8. **Media:** `media.csv` now lists 23 files, including `book-p137.jpg` and `book-p138.jpg`. Both files are present on disk in this frozen tree (SuperBot's "missing" note is stale). The importer still warns and sets `fileMissing: true` rather than failing if a listed file is absent (ADR-008 amendment). Remains handling is unchanged.
9. **Seed-fix recap:** R134 is gone with CanAm. Date notes moved to a `notes` column. `source_key` and `independence_group` are emitted. Contradictions are machine-readable in the seed CSVs. Semicolon property delimiters are mostly replaced by pipes; L003 and a few mixed `key=` leftovers remain. There is still no `privacy` column; many legal names are already withheld from loadable files, and this proposal does not re-introduce them.

## Seed at a glance (verified 2026-12-04, frozen)

| file | v2 / v3 (pre-freeze) | **frozen v4** | notes |
|---|---|---|---|
| entities.csv | 241 | **238** | Person 81, Event 49, Document 36, Location 25, Organization 24, Object 20, Vehicle 3. No new entity types; each id prefix still matches its type. P027, O013 and D014 are gone. |
| relationships.csv | 361 | **355** | **140** distinct `rel_type`. Status: confirmed 314, speculative 30, disputed 11. R113–R115 and R132–R134 are gone. A `notes` column is present (9 rows). |
| evidence.csv | 119 | **129** | `source_type`: official 61, news 34, research 18, book 14, other 2 (no forum). 30 distinct `source_url`s. `source_key`, `independence_group`, `page_locator` and `section` are present. Of the `supports` links (**768**), **433** point to relationships and **335** to entities; none dangle. Supporting-evidence counts per link: 291 have one row, 55 two, 6 three, 1 four, 2 five. Every link has at least one. EV121–EV130 are new. |
| contradictions | 40 topics; 176 draft pairs | **40** topics, **187** official pairs | Seed files: `contradictions.csv`, `contradiction_pairs.csv`. Wall states: 14 unresolved, 15 narrowed, 7 resolved, 4 withdrawn. Pairs: 59 unresolved, 51 narrowed, 57 resolved, 20 withdrawn. |
| media.csv | 21 | **23** | Same 10 sensitive `remains-*.jpg`. Added `book-p137.jpg` and `book-p138.jpg` (present on disk). |

**PII check:** my outputs carry only ids, counts, short paraphrases and page numbers. They contain no addresses, phone numbers or DOBs.
- The working-tree CSVs and markdown contain no phone-number or street-address patterns.
- The only `born=` values are the victim's public birth date and his father's birth year, and neither is copied here.

---

## 1. Relationship status mapping

| seed `status` | n (frozen) | wall `status` | note |
|---|---|---|---|
| `confirmed` | 314 | `confirmed` | Imports as confirmed, with Mystic's sign-off recorded (ADR-002). |
| `disputed` | 11 | `disputed` | |
| `speculative` | 30 | **`suggested`** | These links go to the human review queue. Of the 30, 2 are book-derived `PART_OF` event links (E042, E045 → E018), and several are D007-only DNA links. |
| — | 0 | `rejected` | No seed source; human-only. |

Rules carried over from v1:
- `seedStatus` is kept, and so is `seedRelType`.
- Re-import never overwrites `status` or `confidence`. It sets `seedDrift` instead.
- v2 shows why this matters: a database that had imported the v1 seed would now see 31 changed links and 24 changed entities.
  - The importer must emit a drift report.
  - It applies seed changes only to `seed*` fields.
  - A human (or a `REVISION_OF` / status-transition path, ADR-005) decides what changes on the wall.

**Accepted (ADR-002, 2026-12-01).** Confirmed seed links import as `confirmed`, with Mystic's sign-off recorded. Disputed and speculative links start as `disputed` and `suggested`. `createdBy` is `'investigator'`; `importSource` is pinned to the frozen seed commit, `'seed/atadero@b110bad'` (ADR-016). The named import query fails closed if it would write `confirmed` (or a contradiction as `resolved` / `narrowed`) without `$signedOffBy` and `$signedOffAt`.

```cypher
// recordSeedSignOff($caseId, $importSource, $signedOffBy, $signedOffAt, $note)
MATCH (c:Case {caseId: $caseId})
MERGE (s:SeedImport {caseId: $caseId, importSource: $importSource})
  ON CREATE SET s.signedOffBy = $signedOffBy,
                s.signedOffAt = datetime($signedOffAt),
                s.importedAt = datetime(),
                s.note = $note
SET c.signedOffBy = $signedOffBy, c.signedOffAt = datetime($signedOffAt)
MERGE (c)-[:SIGNED_OFF {caseId: $caseId}]->(s)
RETURN s.importSource AS importSource, s.signedOffBy AS signedOffBy, s.signedOffAt AS signedOffAt
```

The first real import of the frozen seed uses `--signed-off-by Mystic` (or `$signedOffBy = 'Mystic'`) and `--signed-off-at` / `$signedOffAt` on or after 2026-12-01 (ADR-016). `importAssertions` (v1 §3.2) is unchanged except that it requires those two parameters whenever any `$rows` item has `status: 'confirmed'`, and it copies `importSource` onto each assertion as before. Add the same guard to `importContradictionTopics`.

## 2. Relationship types → `:RELATED_TO {type}` (85 types)

The v1 rules still apply:
- Keep the seed name unless it is a role variant or synonym of another type.
- Never encode a conclusion in a type name.
- Shape-dependent `SEARCHED`.
- `LAST_*` → `SEEN_*`/`SAW` with `[last_seen]`.
- Keep `qualifier` and `seedRelType`.

**New in v2:**
- **Reserved names.** `RELATED_TO`, `CONTRADICTS`, `SUPPORTED_BY`, `LINK_FROM`, `LINK_TO`, `CONCERNS`, `RESOLVES`, `NARROWS` and `PART_OF_CASE` can never be `type` values. The seed's `CONTRADICTS` (R355, E048↔E047) becomes **`CONFLICTS_WITH`**, which is a domain claim that two reported events cannot both be true. That is different from the Evidence-level `CONTRADICTS` edge. C40 `CONCERNS` R355, so the two are linked. The seed's `RELATED_TO` (R282) becomes `ASSOCIATED_WITH`.
- **Direction flips** happen only for exact inverses listed here, and are recorded as `seedDirectionFlipped: true`. Only one exists: `DOCUMENTED_IN` (R301, E037 → D026) becomes `DOCUMENTS` (D026 → E037). v1 said "never flip"; this is the one listed exception.
- **Negative types** (`NOT_RECOVERED_IN`, `NOT_BELONGING_TO`; 2 rows) assert that something is *not* connected. They are kept on the wall but are **always excluded from GDS projections**, because otherwise they would count as connections in link prediction and community detection.
- **Structural types** (`PART_OF`, 26 rows) are excluded from analytic projections by default. Otherwise D002 becomes a 23-spoke hub that distorts communities. Vocabulary attributes `symmetric`, `negative` and `analytic` are part of the approved vocabulary (ADR-003). `PART_OF` has `analytic: false`.
- **Duplicate DNA-test links (ADR-011, closed at freeze):** R113, R114 and R115 are gone from the frozen seed. Keep R358 (`TESTED_FIRST`), R359 (`TESTED_SECOND`) and R360 (`TESTED_THIRD`). The importer skip/remap is a safety net only. Frozen row counts in the vocabulary table reflect that drop, and the drop of R132–R134 (CanAm): `PARTICIPATED_IN` 52, `AUTHORED` 35, `COMMUNICATED_WITH` 4, `LEADS` 10.

### 2.1 Full controlled vocabulary (85 types; **new v2** marked; sym = symmetric, neg = negative fact)

| # | wall `type` | rows | sym | neg | direction (from -> to) | definition | seed types folded in (`[qualifier]`, ×count) |
|---|---|---|---|---|---|---|---|
| 1 | `ADVOCATED_FOR` | 1 |  |  | Person -> Event | Subject publicly advocated for the target (law, policy, event). | ADVOCATED_FOR |
| 2 | `ANALYZED` | 2 |  |  | Organization -> Item | Organization performed lab/forensic analysis of an item. | ANALYZED×2 |
| 3 | `ASSESSED` | 6 |  |  | Person, Organization -> Item, Event | Made an assessment of an item or a claim/event; the conclusion goes in `qualifier` and Evidence, not the type. | ASSESSED×4, ASSESSED_AS_POSSIBLE_BEAR[possible_bear], ASSESSED_MIXTURE_OF_2+_INDIVIDUALS[mixture_2plus_individuals] |
| 4 | `ASSOCIATED_WITH` | 2 |  |  | any -> any | Generic weak link when no specific type is supported (also the default for untyped AI suggestions). | LINKED_TO, RELATED_TO |
| 5 | `ATTRIBUTED_TO` | 2 |  |  | Item -> Person | A trace (print, mark) is attributed to a person. Weaker than IDENTIFIED_AS. | ATTRIBUTED_TO×2 |
| 6 | `AUTHORED` | 35 |  |  | Person, Organization -> Document | Wrote, contributed to, or gave (statement) the document; qualifier co_author/contributor/statement. | AUTHORED×32, CONTRIBUTED_TO[contributor], CO_AUTHORED[co_author], GAVE_STATEMENT[statement]×2 |
| 7 | `BELONGED_TO` | 3 |  |  | Item -> Person | Item was owned/worn by the person. | BELONGED_TO×3 |
| 8 | `CARRIED` | 1 |  |  | Person -> Item | Person had the item with them at the time. | CARRIED |
| 9 | `CHILD_OF` | 2 |  |  | Person (child) -> Person (parent) | Source is the child of target. | CHILD_OF×2 |
| 10 | `CITES` | 3 |  |  | Document -> Document | Document cites another document. | CITES×3 |
| 11 | `COLLECTED` **(new v2)** | 2 |  |  | Person -> Item | Person collected the item as evidence (chain of custody). | COLLECTED×2 |
| 12 | `COMMENTED_ON` | 2 |  |  | Person -> Event | Person commented publicly on the event. | COMMENTED_ON×2 |
| 13 | `COMMUNICATED_WITH` | 4 | yes |  | Person -> Person | Direct contact between people (met, corresponded, consulted). | CONSULTED[consulted], CORRESPONDED_WITH[corresponded]×2, MET_WITH[met]×2 |
| 14 | `CONDUCTED` | 5 |  |  | Organization -> Event | Organization carried out the event/activity. | CONDUCTED×5 |
| 15 | `CONFLICTS_WITH` **(new v2)** | 1 | yes |  | Event -> Event | Two reported events cannot both be true as described. Domain-level; distinct from the Evidence-level CONTRADICTS edge. | CONTRADICTS |
| 16 | `CONNECTS_TO` | 2 | yes |  | Location -> Location | Locations are physically connected / one gives access to the other. | ACCESSED_VIA[access_route], CONNECTS_TO |
| 17 | `DEDICATES` | 1 |  |  | Document -> Location | Document (law) dedicates/names the location. | DEDICATES |
| 18 | `DELAYED` **(new v2)** | 1 |  |  | Event -> Event | Event delayed another event. | DELAYED |
| 19 | `DELIVERED_TO` **(new v2)** | 1 |  |  | Person -> Organization | Person delivered something (evidence) to an organization (chain of custody). | DELIVERED_EVIDENCE_TO[evidence] |
| 20 | `DEPARTED_FROM` | 1 |  |  | Event -> Location | Event (outing) started from the location. | DEPARTED_FROM |
| 21 | `DESIGNATED_BY` | 1 |  |  | Organization -> Document | Organization was assigned a role by the document (role in qualifier). | DESIGNATED_LIAISON_BY[liaison] |
| 22 | `DIED_AT` | 1 |  |  | Person -> Location | Person died at location (cause in qualifier). Comparison case in the seed. | KILLED_BY_LION_AT[mountain_lion_attack] |
| 23 | `DISCOVERED` | 4 |  |  | Person -> Event, Item, Person | Person made a discovery: the event, an item, or a witness (qualifier item/located_witness). | DISCOVERED×2, FOUND[item], LOCATED[located_witness] |
| 24 | `DOCUMENTS` | 6 |  |  | Document -> Event, Person | Document records the event (or a person's death). | CERTIFIES_DEATH_OF[death_certificate], DOCUMENTED_IN, DOCUMENTS×4 |
| 25 | `EMPLOYED_BY` | 21 |  |  | Person -> Organization | Person employed by organization. | EMPLOYED_BY×21 |
| 26 | `ENACTED` | 1 |  |  | Organization -> Document | Body enacted the law/document. | ENACTED |
| 27 | `ENACTED_BY` | 2 |  |  | Event -> Document | Event happened by authority of the document. | ENACTED_BY×2 |
| 28 | `ENDED` | 1 |  |  | Event -> Event | Event ended another event. | ENDED |
| 29 | `FOUND_AT` | 8 |  |  | Item -> Location, Item | Item was recovered at the location (or on another item, qualifier on_object). | FOUND_AT×6, FOUND_ON[on_object]×2 |
| 30 | `FOUND_DURING` | 2 |  |  | Item -> Event | Item was found during the event. | FOUND_IN×2 |
| 31 | `HEADED_TOWARD` | 1 |  |  | Person -> Location | Person was reportedly moving toward the location. | HEADED_TOWARD |
| 32 | `HELD_CUSTODY_OF` **(new v2)** | 1 |  |  | Person -> Item | Person held the item in custody (chain of custody). | HELD_CUSTODY_OF |
| 33 | `HONORED` | 1 |  |  | Event -> Person | Event honored/memorialized the person. | HONORED |
| 34 | `IDENTIFIED_AREA_NEAR` | 1 |  |  | Person -> Location | Person pointed searchers to an area near the location. | IDENTIFIED_AREA_NEAR |
| 35 | `IDENTIFIED_AS` | 1 |  |  | Item -> Person | Remains/item formally identified as the person. | IDENTIFIED_AS |
| 36 | `INJURED_IN` | 5 |  |  | Person -> Event | Person injured in event. | INJURED_IN×5 |
| 37 | `INTERVIEWED` **(new v2)** | 2 |  |  | Person -> Person | Investigator interviewed the person. | INTERVIEWED×2 |
| 38 | `INVESTIGATED` | 2 |  |  | Organization -> Event | Organization investigated the event. | INVESTIGATED×2 |
| 39 | `INVOLVED_IN` | 4 |  |  | Vehicle -> Event | Vehicle involved in / used in the event. | INVOLVED_IN×2, USED_IN[used]×2 |
| 40 | `IN_CARE_OF` | 1 |  |  | Person -> Person | Source (child) was in the care of target at the time. | IN_CARE_OF |
| 41 | `ISSUED` | 1 |  |  | Organization -> Document | Organization issued the document. | ISSUED |
| 42 | `LEADS` | 10 |  |  | Person, Organization -> Organization, Event | Led or headed the target: a standing role or a specific operation (qualifier). | HEADED[head], IN_CHARGE_OF[in_charge]×2, LEADS×3, LED[led]×3, MANAGER_OF[manager], RUNS[runs] |
| 43 | `LEGAL_ACTION_AGAINST` | 1 |  |  | Person -> Person | Person took legal action against another (qualifier: restraining_order). | OBTAINED_RESTRAINING_ORDER_AGAINST[restraining_order] |
| 44 | `LOCATED_IN` | 5 |  |  | Location -> Location | Location is within / part of / on another location. | LOCATED_IN×2, ON[on]×2, TRAILHEAD_OF[trailhead] |
| 45 | `MARKED` **(new v2)** | 3 |  |  | Person -> Location | Person marked a location (flagged on the ground, or took GPS; qualifier). | FLAGGED[flagged], RECORDED_GPS_OF[gps]×2 |
| 46 | `MEMBER_OF` | 12 |  |  | Person -> Organization | Person is a member of organization. | MEMBER_OF×12 |
| 47 | `NEAR` | 5 | yes |  | Location -> Location | Locations are close to / alongside / across from each other (qualifier). | ACROSS[across], NEAR×3, PARALLELS[parallels] |
| 48 | `NOT_BELONGING_TO` **(new v2)** | 1 |  | yes | Item -> Person | Item was determined NOT to belong to the person (negative fact). | NOT_BELONGING_TO |
| 49 | `NOT_RECOVERED_IN` | 1 |  | yes | Item -> Event | Item was explicitly not recovered in the event (negative fact). | NOT_RECOVERED_IN |
| 50 | `OCCURRED_AT` | 12 |  |  | Event -> Location | Event took place at the location (qualifier as_reported for disputed placements). | OCCURRED_AT×11, REPORTED_NEAR[as_reported] |
| 51 | `OPERATED` | 3 |  |  | Person, Organization -> Vehicle, Item | Operated a vehicle, or handled a working animal (qualifier k9_handler). | HANDLED[k9_handler], OPERATED×2 |
| 52 | `ORDERED` | 1 |  |  | Person -> Event | Person ordered the event. | ORDERED |
| 53 | `ORGANIZED` | 3 |  |  | Person, Organization -> Event | Organized or arranged the event (qualifier arranged). | ARRANGED[arranged], ORGANIZED×2 |
| 54 | `ORIGINALLY_PLANNED_FOR` | 1 |  |  | Event -> Location | Event was originally planned to go to the location. | ORIGINALLY_PLANNED_FOR |
| 55 | `OWNED` | 2 |  |  | Person -> Location | Person (co-)owned the place/business. | CO_OWNED[co_owner]×2 |
| 56 | `PARTICIPATED_IN` | 52 |  |  | Person, Organization -> Event | Took part in the event; role in qualifier. | ASSISTED[assisted]×9, COLLECTED_EVIDENCE_IN[evidence_collection], CONFIRMED_CLOTHING_ID[confirmed_clothing_id], ESCORTED[escort]×2, PARTICIPATED_IN×22, PRESENT_AT[present], REFERRED_LEADS_IN[lead_referral], RESPONDED_TO[responder], RULED_MANNER_IN[ruled_manner], SEARCHED[searcher]×6, SENT_EVIDENCE_IN[sent_evidence], TESTED[dna_testing]×3, TESTED_FIRST[dna_test_1], TESTED_SECOND[dna_test_2], TESTED_THIRD[dna_test_3], TRACKED_FOR[tracker]×2, VOLUNTEERED_IN[volunteer] |
| 57 | `PART_OF` **(new v2)** | 26 |  |  | Document -> Document, Event -> Event | Structural containment: report section/supplement within a report; sub-event within an event. | PART_OF×26 |
| 58 | `PROCLAIMED` | 1 |  |  | Person -> Event | Official proclaimed the event/observance. | PROCLAIMED |
| 59 | `PRODUCED` | 1 |  |  | Event -> Document | Event produced the document. | PRODUCED |
| 60 | `PUBLISHED` | 3 |  |  | Organization -> Document | Organization published the document. | PUBLISHED×3 |
| 61 | `RECEIVED` | 2 |  |  | Person, Organization -> Event | Subject received something in the event (tip, evidence). | RECEIVED, RECEIVED_EVIDENCE[evidence] |
| 62 | `RECORDED` **(new v2)** | 3 |  |  | Person, Organization -> Event | Made an official record/entry of the event (qualifier listed). | LISTED[listed], RECORDED×2 |
| 63 | `REPORTED` | 13 |  |  | Person, Organization -> Event | Subject reported the event/observation. | REPORTED×10, REPORTED_TO_SHERIFF[to_sheriff]×3 |
| 64 | `REQUESTED` **(new v2)** | 2 |  |  | Person -> Event | Person requested the action/event. | REQUESTED×2 |
| 65 | `REQUIRES` | 1 |  |  | Document -> Item | Document mandates the item. | REQUIRES |
| 66 | `RESIDED_IN` | 1 |  |  | Person -> Location | Person lived in location (town level only). | RESIDED_IN |
| 67 | `RESPONSIBLE_FOR` | 1 |  |  | Organization -> Item | Organization maintains / is responsible for the item. | RESPONSIBLE_FOR |
| 68 | `RESTRICTED` | 2 |  |  | Organization -> Person | Organization restricted the person (qualifier: trail_access, communication). Allegations in the seed. | LIMITED_COMMUNICATION_WITH[communication], RESTRICTED_TRAIL_ACCESS_OF[trail_access] |
| 69 | `REVIEWED` **(new v2)** | 2 |  |  | Event, Person -> Item, Document | Review of an item or document (qualifier data). | REVIEWED, REVIEWED_DATA_FROM[data] |
| 70 | `SAW` | 2 |  |  | Person -> Person | Witness saw the person (qualifier last_seen). | LAST_SAW[last_seen]×2 |
| 71 | `SEARCHED` | 3 |  |  | Event, Person -> Location | Search covered the location (qualifier to_point for a person searching up to a point). | SEARCHED×2, SEARCHED_TO[to_point] |
| 72 | `SEEN_AT` | 1 |  |  | Person -> Location | Person seen at location (qualifier last_seen). | LAST_SEEN_AT[last_seen] |
| 73 | `SEEN_WITH` | 1 |  |  | Person -> Person, Organization | Person seen with person/group (qualifier last_seen). | LAST_SEEN_WITH[last_seen] |
| 74 | `SENT` **(new v2)** | 1 |  |  | Organization, Person -> Item | Sent the item to someone (chain of custody). | SENT |
| 75 | `SENT_TO` **(new v2)** | 1 |  |  | Item -> Organization | Item was sent to the organization (chain of custody). | SENT_TO |
| 76 | `SIBLING_OF` | 2 | yes |  | Person -> Person | Siblings (qualifier twin). | SIBLING_OF, TWIN_OF[twin] |
| 77 | `SIGNED` | 2 |  |  | Person -> Document | Person signed the document into law. | SIGNED×2 |
| 78 | `SPOKESPERSON_FOR` | 4 |  |  | Person -> Organization, Event | Person spoke for the organization/operation (qualifier pio). | PUBLIC_INFORMATION_OFFICER_FOR[pio], SPOKESPERSON_FOR×3 |
| 79 | `SPOKE_AT` | 1 |  |  | Person -> Event | Person spoke at event. | SPOKE_AT |
| 80 | `SPONSORED` | 2 |  |  | Person -> Document | Legislator (co)sponsored the bill. | COSPONSORED[cosponsor], SPONSORED |
| 81 | `SPOUSE_OF` | 1 | yes |  | Person -> Person | Spouses (current or former; the seed does not say). | SPOUSE_OF |
| 82 | `STARTED` | 1 |  |  | Organization -> Item | Organization started a program/initiative. | STARTED |
| 83 | `SUBJECT_OF` | 11 |  |  | Person, Item -> Event, Document | Source is the subject of the event/document (arrested/charged/petitioned qualifiers). | ARRESTED_IN[arrested], CHARGED_IN[charged], PETITIONED_IN[petitioned], SUBJECT_OF×8 |
| 84 | `VISITED` | 3 |  |  | Event, Vehicle, Person -> Location | Was at a location in passing (stop, refuel, medical treatment). | REFUELED_AT[refuel], STOPPED_AT[stop], TREATED_AT[medical_treatment] |
| 85 | `WITNESS_TO` | 5 |  |  | Person -> Event | Person witnessed the event. | WITNESS_TO×5 |

Reserved, with no seed rows (from CLAUDE.md): `KNOWS`, `MENTIONED_IN`. The zod enum is these 85 plus those 2.

### 2.2 New seed types in v2 (41), and how they map

**Entity types:** none are new. **Accepted (ADR-004):** seed `Object` maps to wall `Item`, with `properties.seedType = 'Object'`. Flagged misfits: X010 (programme), X007/X008/X013 (tracks and prints), X017 (scat), X019 (bloodhound "Emily"). They stay `Item` until a later ADR adds a type. X014 (scent articles) is a physical set of items and is not in the misfit list.

| new seed `rel_type` | n | endpoints | status | -> wall `type` [`qualifier`] | note |
|---|---|---|---|---|---|
| ACROSS | 1 | Location→Location | confirmed 1 | `NEAR` [across] | existing type |
| ARRANGED | 1 | Organization→Event | speculative 1 | `ORGANIZED` [arranged] | existing type |
| ASSESSED | 4 | Organization→Event, Person→Event | confirmed 4 | `ASSESSED` | existing type, endpoints extended |
| ASSESSED_MIXTURE_OF_2+_INDIVIDUALS | 1 | Person→Object | speculative 1 | `ASSESSED` [mixture_2plus_individuals] | existing type, endpoints extended |
| COLLECTED | 2 | Person→Object | confirmed 2 | `COLLECTED` | NEW wall type |
| COLLECTED_EVIDENCE_IN | 1 | Person→Event | confirmed 1 | `PARTICIPATED_IN` [evidence_collection] | existing type |
| CONSULTED | 1 | Person→Person | speculative 1 | `COMMUNICATED_WITH` [consulted] | existing type |
| CONTRADICTS | 1 | Event→Event | disputed 1 | `CONFLICTS_WITH` | **name collides with a schema relationship label**; must not be used as a `type` value |
| CONTRIBUTED_TO | 1 | Person→Document | confirmed 1 | `AUTHORED` [contributor] | existing type |
| DELAYED | 1 | Event→Event | speculative 1 | `DELAYED` | NEW wall type |
| DELIVERED_EVIDENCE_TO | 1 | Person→Organization | confirmed 1 | `DELIVERED_TO` [evidence] | NEW wall type |
| DOCUMENTED_IN | 1 | Event→Document (flipped to Document→Event) | confirmed 1 | `DOCUMENTS` | exact inverse of DOCUMENTS; direction flipped on import (flagged) |
| ESCORTED | 2 | Person→Event | confirmed 2 | `PARTICIPATED_IN` [escort] | existing type |
| FLAGGED | 1 | Person→Location | confirmed 1 | `MARKED` [flagged] | NEW wall type |
| FOUND | 1 | Person→Object | confirmed 1 | `DISCOVERED` [item] | existing type, endpoints extended |
| GAVE_STATEMENT | 2 | Person→Document | confirmed 2 | `AUTHORED` [statement] | existing type |
| HANDLED | 1 | Person→Object | confirmed 1 | `OPERATED` [k9_handler] | existing type, endpoints extended |
| HELD_CUSTODY_OF | 1 | Person→Object | confirmed 1 | `HELD_CUSTODY_OF` | NEW wall type |
| INTERVIEWED | 2 | Person→Person | confirmed 2 | `INTERVIEWED` | NEW wall type |
| LISTED | 1 | Organization→Event | confirmed 1 | `RECORDED` [listed] | NEW wall type |
| LOCATED | 1 | Person→Person | confirmed 1 | `DISCOVERED` [located_witness] | existing type, endpoints extended |
| NOT_BELONGING_TO | 1 | Object→Person | confirmed 1 | `NOT_BELONGING_TO` | NEW wall type |
| PART_OF | 26 | Document→Document, Event→Event | confirmed 24, speculative 2 | `PART_OF` | NEW wall type |
| PETITIONED_IN | 1 | Person→Event | speculative 1 | `SUBJECT_OF` [petitioned] | existing type |
| RECORDED | 2 | Organization→Event, Person→Event | confirmed 2 | `RECORDED` | NEW wall type |
| RECORDED_GPS_OF | 2 | Person→Location | confirmed 2 | `MARKED` [gps] | NEW wall type |
| REFERRED_LEADS_IN | 1 | Organization→Event | confirmed 1 | `PARTICIPATED_IN` [lead_referral] | existing type |
| RELATED_TO | 1 | Object→Event | speculative 1 | `ASSOCIATED_WITH` | **name collides with a schema relationship label**; must not be used as a `type` value |
| REQUESTED | 2 | Person→Event | confirmed 1, speculative 1 | `REQUESTED` | NEW wall type |
| RESPONDED_TO | 1 | Person→Event | confirmed 1 | `PARTICIPATED_IN` [responder] | existing type |
| REVIEWED | 1 | Event→Object | speculative 1 | `REVIEWED` | NEW wall type |
| REVIEWED_DATA_FROM | 1 | Event→Document | speculative 1 | `REVIEWED` [data] | NEW wall type |
| RULED_MANNER_IN | 1 | Organization→Event | confirmed 1 | `PARTICIPATED_IN` [ruled_manner] | existing type |
| SEARCHED_TO | 1 | Person→Location | confirmed 1 | `SEARCHED` [to_point] | existing type, endpoints extended |
| SENT | 1 | Organization→Object | confirmed 1 | `SENT` | NEW wall type |
| SENT_EVIDENCE_IN | 1 | Person→Event | speculative 1 | `PARTICIPATED_IN` [sent_evidence] | existing type |
| SENT_TO | 1 | Object→Organization | speculative 1 | `SENT_TO` | NEW wall type |
| TESTED_FIRST | 1 | Organization→Event | confirmed 1 | `PARTICIPATED_IN` [dna_test_1] | existing type |
| TESTED_SECOND | 1 | Organization→Event | disputed 1 | `PARTICIPATED_IN` [dna_test_2] | existing type |
| TESTED_THIRD | 1 | Organization→Event | speculative 1 | `PARTICIPATED_IN` [dna_test_3] | existing type |
| VOLUNTEERED_IN | 1 | Person→Event | confirmed 1 | `PARTICIPATED_IN` [volunteer] | existing type |

## 3. `SUPPORTED_BY`: reified `:Assertion` (unchanged recommendation), plus locators and the document hierarchy

Sections 3.1–3.6 of v1 still apply unchanged: the `:Assertion` system of record, `:RELATED_TO` as a cache with the same `id`, the sync rules, constraints, import, evidence attachment, read, corroboration, sync check, status transition, purge, and the GDS projection. The v2 changes are below.

### 3.1 Constraints and indexes: additions
```cypher
CREATE CONSTRAINT contradiction_key IF NOT EXISTS FOR (k:Contradiction) REQUIRE (k.caseId, k.id) IS UNIQUE;
CREATE INDEX contradiction_case_state IF NOT EXISTS FOR (k:Contradiction) ON (k.caseId, k.state);
CREATE INDEX contradicts_case_state IF NOT EXISTS FOR ()-[x:CONTRADICTS]-() ON (x.caseId, x.pairState);
CREATE INDEX evidence_case_locator IF NOT EXISTS FOR (e:Evidence) ON (e.caseId, e.locatorDocumentId);
```

### 3.6 GDS projection: v2 filter
```cypher
// projectCaseGraph($caseId, $graphName, $statuses, $excludedTypes)
// $excludedTypes defaults to the vocab's analytic:false + negative types: ['PART_OF','NOT_RECOVERED_IN','NOT_BELONGING_TO']
MATCH (s:Node {caseId: $caseId})-[r:RELATED_TO {caseId: $caseId}]->(t:Node {caseId: $caseId})
WHERE r.status IN $statuses AND NOT r.type IN $excludedTypes
WITH gds.graph.project($graphName, s, t,
       { relationshipProperties: { confidence: coalesce(r.confidence, 0.5) } },
       { undirectedRelationshipTypes: ['*'] }) AS g
RETURN g.graphName, g.nodeCount, g.relationshipCount
```

### 3.7 Page-cited evidence (locators)

Each seed evidence row is **one claim taken from specific pages**: "D002 pp.55-56, 74-75 (Nelson, Lynxwiler): …" or "D007 p.317: …". So the locator belongs to the **Evidence** row, not to `SUPPORTED_BY`.

**Accepted (ADR-007) Evidence locator properties,** consumed from the forthcoming evidence.csv columns:
- `locatorDocumentId` (`'D002'` / `'D007'`)
- `locatorPages` (int list; transcription pages)
- `locatorScanPages` (int list)
- `locatorRaw` (the verbatim prefix)

**Accepted edge:** `(:Evidence)-[:CITES_DOCUMENT {caseId, pages, scanPages, role}]->(:Node {type:'Document'})`.
- `role: 'primary'` points to D002 or D007.
- `role: 'section'` points at each listed section (a row may cite more than one).
- This makes "everything we have from Griffith's supplement" a single traversal.

**`SUPPORTED_BY.locator`** stays optional. It is only for a future evidence row that supports different targets from different pages; the seed does not need it.

**Accepted (ADR-007, Q12; closed at freeze):** evidence.csv now has `page_locator` and `section`. The importer **consumes those columns** (parsed form in `evidence-locators.csv`) and does not parse claim text to invent locators. 71 of 129 evidence rows have a locator or section. `section` values in the frozen seed are single document ids (D015–D037). EV125 has a prose locator and is mapped to D011.

**Source URL for D002 rows:** the frozen loadable CSVs no longer point at `file:_raw/…`. They describe a user-provided LCSO public-release copy. If a `file:_raw/…` path ever reappears, the importer maps it to `sourceUrl: null`, `sourceRef: 'D002'` and `sourceAccess: 'restricted_local'`.
- The API and UI never resolve, serve or upload anything under `_raw/`.
- Book rows map to `sourceRef: 'D007'` and `isbn: '978-1542751391'`. A public URL, if present, may be stored; the importer still must not read `_raw/`.

```cypher
// attachEvidenceLocators($caseId, $rows: [{evidenceId, documentId, pages, scanPages, raw, sectionIds}])
// sectionIds is a list; consume evidence.csv locator / section columns when present (ADR-007)
UNWIND $rows AS row
MATCH (e:Evidence {caseId: $caseId, id: row.evidenceId})
MATCH (d:Node {caseId: $caseId, id: row.documentId, type: 'Document'})
SET e.locatorDocumentId = row.documentId, e.locatorPages = row.pages,
    e.locatorScanPages = row.scanPages, e.locatorRaw = row.raw
MERGE (e)-[c:CITES_DOCUMENT {caseId: $caseId, role: 'primary'}]->(d)
  SET c.pages = row.pages, c.scanPages = row.scanPages
WITH e, row
UNWIND coalesce(row.sectionIds, []) AS sectionId
MATCH (sec:Node {caseId: $caseId, id: sectionId, type: 'Document'})
MERGE (e)-[c2:CITES_DOCUMENT {caseId: $caseId, role: 'section'}]->(sec)
  SET c2.pages = row.pages, c2.scanPages = row.scanPages
RETURN count(DISTINCT e) AS located
```
- The locator fields are part of the Evidence's identity, so they are set on create and never silently changed afterwards (CLAUDE.md "never silently overwrite Evidence"). For a new Evidence node, `SET` is the create. On re-import, the importer diffs and refuses to change them, the same as `claim`.

### 3.8 Document hierarchy (D002 → D015–D037)

- **D015–D037 become `:Node {type:'Document'}`.** Their `properties` keep the section metadata from the seed: author and badge, date or approval date, `pp`, and `scan p.` for the scan-only D036 and D037.
  - **[PROPOSED]** `properties.pageStart` and `properties.pageEnd` as ints.
  - **[PROPOSED]** `properties.scanOnly: true` for D036 and D037.
- **Hierarchy edge:** the seed's `PART_OF` becomes `RELATED_TO {type:'PART_OF'}`, with an Assertion like any other link. It is excluded from analytics (section 2).
  - Child points to parent (D015 → D002).
  - 23 rows are Document → Document. D015–D027, D032–D037 and D028 point at D002. **D029, D030 and D031 already point at D028** (R186–R188); D028 points at D002 (R182). Verified at the freeze; the importer rewrite is a safety net only.
  - 3 rows are Event → Event sub-events (E030 → E009 confirmed; E042, E045 → E018 speculative).
- **Hierarchy depth (ADR-007, accepted and closed at freeze):** ES 99-06-59's supplements **D029–D031 go under D028** via `PART_OF`, and D028 goes under D002. They must not point directly at D002.
  - D021 (.S06–.S08) and D025 (.S12/.S15) each bundle several supplements, which is fine to keep.
- **Query:** "all evidence from D002 or any of its sections":
```cypher
MATCH (root:Node {caseId: $caseId, id: $docId})
MATCH (d:Node {caseId: $caseId, type: 'Document'})
WHERE d = root OR EXISTS { (d)-[:RELATED_TO {caseId: $caseId, type: 'PART_OF'}]->+(root) }
MATCH (e:Evidence {caseId: $caseId})-[c:CITES_DOCUMENT {caseId: $caseId}]->(d)
RETURN d.id AS document, d.label AS title, e.id AS evidence, c.pages AS pages, e.reliability AS reliability
ORDER BY document, evidence
```
(`->+` is a quantified path pattern and needs Neo4j 5.9 or later. On older versions use `-[:RELATED_TO*1..]->` and filter the type in `WHERE`.)

## 4. Evidence reliability vs confidence (v2 notes)

The model is unchanged: `Evidence.reliability` (source and claim trust) and link `confidence` (analyst belief) are separate, and both are copied as is. Derived support is a noisy-OR over **independent sources**, computed on read only.

New scales in the seed:
- **D002:** what officers recorded or labs reported is 0.9; witness statements to deputies are 0.7; contested tracker claims are 0.6 (and one row is 0.5).
- **Book (D007):** Allyn's account is 0.6; his speculation is 0.5.
- **Mystic's own statements** (EV109 `book` 0.5; EV118, EV119 `research` 0.5): **[PROPOSED]** `sourceKind: 'user_statement'`, so the UI can label them as hers.

**Independence (ADR-010, amended 2026-12-04):**
- Each Evidence row has `sourceKey` and `independenceGroup`, copied from the seed columns `source_key` and `independence_group`. Corroboration is a noisy-OR over distinct groups, using the best reliability in each group, computed on read and never stored over seed values.
- **Consume the column. Do not hard-code groups.** In the frozen seed, all 14 book rows already share `independence_group=BOOK` (`BOOK2` is gone), and all 18 TRE/TRE1/TRE2 rows share `independence_group=TRE`.
- Excluded stubs (`excluded: true`, ADR-012) and withdrawn pairs are omitted from corroboration.
- Fallback only if a row has no group: `coalesce(independenceGroup, sourceKey, sourceUrl)`.

```cypher
// corroboration($caseId, $relIds)  -- v4: consume independenceGroup; skip excluded stubs
MATCH (a:Assertion {caseId: $caseId})
WHERE $relIds IS NULL OR a.id IN $relIds
OPTIONAL MATCH (a)-[:SUPPORTED_BY]->(e:Evidence {caseId: $caseId})
WHERE e IS NULL OR e.excluded IS NULL OR e.excluded = false
WITH a,
     CASE
       WHEN e IS NULL THEN null
       ELSE coalesce(e.independenceGroup, e.sourceKey, e.sourceUrl)
     END AS src,
     max(e.reliability) AS rel
WITH a, [x IN collect({src: src, rel: rel}) WHERE x.src IS NOT NULL] AS bySource
RETURN a.id AS id, a.status AS status, a.confidence AS confidence,
       size(bySource) AS independentSources,
       1.0 - reduce(p = 1.0, x IN bySource | p * (1.0 - x.rel)) AS derivedSupport,
       COUNT {
         (a)-[:SUPPORTED_BY]->(:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]-(:Evidence {caseId: $caseId})
         WHERE x.pairState <> 'withdrawn'
       } AS contradictingEvidence
```
This replaces the v3 corroboration query. The rest of §3.5 (sync check, status transition, purge) still applies. `SUPPORTED_BY` must never be written to an excluded stub.

**Single-source links:** 291 of the 355 links rest on one evidence row. The 'single-source' UI flag stays useful.

**Entity status (ADR-016, accepted 2026-12-04):** every entity imports as `suggested` (`statusRule: 'import_default_suggested'`). Mystic confirms entities herself. The earlier proposed rule (confirmed if any supporting evidence has reliability ≥ 0.6) is dropped. Entity status needs no sign-off and is not compared on re-import. Link statuses are unchanged: confirmed only with the sign-off.

### 4.1 Excluded sources (ADR-012)

CanAm must never be used as a source. The importer loads a case-scoped excluded-source list and **fails the import** if any usable evidence, document, entity or relationship matches it.

Starting list (case-insensitive): keys and aliases `CANAM`, `CanAm`, `Missing 411`, `Missing411`, `canammissing`; hostname `canammissing.com` and subdomains; retired ids `EV041`, `P027`, `O013`, `D014`, `R132`, `R133`, `R134`.

The only exception is `importExcludedStubs` for retired ids that withdrawn pairs still cite (today, EV041). The stub cannot `SUPPORTED_BY` anything, cannot enter corroboration or default evidence queries, and exists only so withdrawn `CONTRADICTS` edges have an endpoint.

```cypher
// importExcludedStubs($caseId, $importSource, $rows: [{id, exclusionReason, exclusionLabel, claim}])
UNWIND $rows AS row
MERGE (e:Evidence {caseId: $caseId, id: row.id})
  ON CREATE SET e.excluded = true,
                e.exclusionReason = row.exclusionReason,
                e.exclusionLabel = row.exclusionLabel,
                e.claim = row.claim,
                e.reliability = 0,
                e.importSource = $importSource,
                e.createdAt = datetime()
  ON MATCH SET  e.excluded = true,
                e.exclusionReason = row.exclusionReason
RETURN e.id AS id, e.exclusionReason AS reason
```

```cypher
// checkNoExcludedSources($caseId): must return 0 rows
MATCH (e:Evidence {caseId: $caseId})
WHERE coalesce(e.excluded, false) = false
  AND (
        e.sourceKey IN $excludedKeys
     OR e.independenceGroup IN $excludedKeys
     OR e.id IN $retiredIds
  )
RETURN e.id AS id, 'usable_evidence_from_excluded_source' AS problem
UNION
MATCH (n:Node {caseId: $caseId})
WHERE n.id IN $retiredIds
RETURN n.id AS id, 'retired_id_imported_as_node' AS problem
UNION
MATCH (a:Assertion {caseId: $caseId})
WHERE a.id IN $retiredIds
RETURN a.id AS id, 'retired_id_imported_as_assertion' AS problem
UNION
MATCH (a:Assertion {caseId: $caseId})-[:SUPPORTED_BY]->(e:Evidence {caseId: $caseId})
WHERE e.excluded = true OR e.id IN $retiredIds
RETURN a.id AS id, 'assertion_supported_by_excluded_stub' AS problem
```

## 5. Contradictions: "unresolved is a feature" design

**Mystic's decision:** unresolved contradictions are shown prominently, with visible 'unresolved' flags. They are never hidden or collapsed by default. Resolved ones are kept.

### 5.1 Model
```
(:Contradiction {id:'C18', caseId, title, state, seedStatusLabel, resolutionNote, gaps,
                 withdrawnReason, withdrawnLabel,
                 stateChangedAt, stateChangedBy, createdBy, importSource})          // system of record (topic)
(:Evidence)-[:CONTRADICTS {id, caseId, contradictionId, aspect, pairState, favoredEvidenceId?,
                           resolutionNote, withdrawnReason, createdBy, createdAt}]->(:Evidence)  // pair, lower id -> higher id
(:Evidence)-[:POSITION_IN {caseId}]->(:Contradiction)                               // every evidence row in a pair
(:Evidence | :Node{type:'Document'})-[:RESOLVES | :NARROWS {caseId, note}]->(:Contradiction)  // the settling reference
(:Contradiction)-[:CONCERNS {caseId}]->(:Node | :Assertion)                        // what gets the 'contested' badge
(:Contradiction)-[:HAS_STATE_CHANGE]->(:StateChange {from, to, actor, reason, at, evidenceIds})  // audit
```

**Why reify the topic now (v1 said a `:Contradiction` node was optional):**
- Resolution evidence must point at *the contradiction*, and a contradiction is a set of relationships, which Neo4j cannot target. That is the same problem `SUPPORTED_BY` has with links.
- The `:Contradiction` node is the system of record for state.
- `CONTRADICTS` pair edges stay for traversal and wall rendering, and they carry their own `pairState`. Within a narrowed topic, some pairs are already resolved (C11: the injured count is settled, but the cause is open).
- C34, C35, C37 and C38 now have evidence-row pairs (EV121–EV128). All inferred pairs (C27, C06, C16) are approved and are not flagged.

**States and transitions** (human-only once imported; the import uses the seed labels under the recorded sign-off, ADR-002; withdrawn is ADR-013):
- `state` / `pairState`: `unresolved | narrowed | resolved | withdrawn`.
- `unresolved → narrowed → resolved`, and `narrowed | resolved → unresolved` (reopen). `withdrawn → unresolved` (reinstate, when independent non-excluded evidence appears). `unresolved|narrowed|resolved → withdrawn` is also human and audited.
- Every change writes a `StateChange`. Nothing is ever deleted.
- **Seed label mapping:** *Resolved* → `resolved`. *Partly resolved* or *Largely resolved* or seed `narrowed` → `narrowed`. Seed `open` or *Open* (including "likely an error" and "minor") → `unresolved`, keeping `seedStatusLabel: 'open'` (C34, C35). Seed `withdrawn` → `withdrawn`. If every pair of a topic is withdrawn, the wall state is `withdrawn` even when a seed topic is still `active`/`narrowed`. In the frozen seed, C21 and CP144 are `withdrawn` in both the seed and the mapping (aligned 2026-12-04); the roll-up rule remains for any later case.
- **Analytics** can only *propose* a state change (a suggestion with provenance). It never applies one. Analytics, corroboration and GDS ignore withdrawn pairs and excluded stubs.

**Default visibility rules** (accepted, ADR-006 and ADR-013; API contract; the UI follows):
1. **Default graph payload:** a node or link is badged if and only if an `unresolved` or `narrowed` Contradiction `CONCERNS` it. The payload carries `contested: {state, contradictionIds}`. The wall renders a visible **"contested"** badge, red for unresolved and amber for narrowed. **There is no default filter that hides these.** The badge does not propagate to every node or link merely supported by contested evidence. **Withdrawn and resolved topics never badge.**
2. **Evidence panel:** an evidence row that sits in an unresolved or narrowed pair may show `evidenceContested` on that row only. Withdrawn pairs do not mark the row contested. Excluded stubs are omitted from the default evidence list.
3. **Contradictions panel:** unresolved first, then narrowed, then resolved, then withdrawn, all visible by default. **Resolved topics show as a muted "resolved" chip** with the resolving evidence or document, and carry **no badge**. **Withdrawn topics and withdrawn pairs show as a muted chip labelled "withdrawn - CanAm only"**, with no badge, same visual weight as resolved, distinct label. They are never removed from the list. The only collapse is user-initiated, and it is not remembered as a default.
4. Pairs of a resolved or withdrawn topic remain traversable, so an investigator can see the claim that lost and why, or that the source was excluded.
5. A withdrawn pair inside a still-active topic (C01, C05, C07, C18, C19, C23) is a muted withdrawn chip on that pair only and does not change the topic's badge.
6. Link status is never changed automatically. A link `CONCERNS`-ed by an unresolved topic can stay `confirmed`; the badge says it is contested.

### 5.2 Cypher
`CALL (vars) { … }` scope syntax needs Neo4j 5.23 or later. On older 5.x, write `CALL { WITH vars … }`.

```cypher
// importContradictionTopics($caseId, $importSource, $createdBy, $topics: [{id,title,state,seedStatusLabel,resolutionNote,gaps,concerns,resolvedByEvidence,resolvedByDocuments}])
UNWIND $topics AS t
MERGE (k:Contradiction {caseId: $caseId, id: t.id})
  ON CREATE SET k.title = t.title, k.state = t.state, k.seedStatusLabel = t.seedStatusLabel,
                k.resolutionNote = t.resolutionNote, k.gaps = t.gaps,
                k.withdrawnReason = t.withdrawnReason, k.withdrawnLabel = t.withdrawnLabel,
                k.createdBy = $createdBy, k.createdAt = datetime(), k.importSource = $importSource
  ON MATCH SET  k.seedDrift = coalesce(k.seedDrift, false) OR k.seedStatusLabel <> t.seedStatusLabel
WITH k, t
CALL (k, t) {
  UNWIND t.concerns AS cid
  OPTIONAL MATCH (n:Node {caseId: $caseId, id: cid})
  OPTIONAL MATCH (a:Assertion {caseId: $caseId, id: cid})
  WITH k, coalesce(n, a) AS target WHERE target IS NOT NULL
  MERGE (k)-[:CONCERNS {caseId: $caseId}]->(target)
}
CALL (k, t) {
  UNWIND t.resolvedByEvidence AS eid
  MATCH (e:Evidence {caseId: $caseId, id: eid})
  MERGE (e)-[r:RESOLVES {caseId: $caseId}]->(k)        // NARROWS instead when t.state = 'narrowed' (importer picks label)
}
CALL (k, t) {
  UNWIND t.resolvedByDocuments AS did
  MATCH (d:Node {caseId: $caseId, id: did, type: 'Document'})
  MERGE (d)-[:RESOLVES {caseId: $caseId}]->(k)
}
RETURN count(k) AS topics
```
Notes on this query:
- Cypher cannot parameterize a relationship type, so the importer runs the `RESOLVES` and `NARROWS` variants as two named queries.
- `$importSource` and the other parameters are never concatenated into the query text.

```cypher
// importContradictionPairs($caseId, $importSource, $createdBy, $rows: [{contradictionId, a, b, aspect, pairState, favored, note}])  a < b
UNWIND $rows AS row
MATCH (k:Contradiction {caseId: $caseId, id: row.contradictionId})
MATCH (ea:Evidence {caseId: $caseId, id: row.a})
MATCH (eb:Evidence {caseId: $caseId, id: row.b})
MERGE (ea)-[x:CONTRADICTS {caseId: $caseId, id: row.contradictionId + ':' + row.a + '-' + row.b}]->(eb)
  ON CREATE SET x.contradictionId = row.contradictionId, x.aspect = row.aspect, x.pairState = row.pairState,
                x.favoredEvidenceId = row.favored, x.resolutionNote = row.note,
                x.withdrawnReason = row.withdrawnReason,
                x.createdBy = $createdBy, x.createdAt = datetime(), x.importSource = $importSource
MERGE (ea)-[:POSITION_IN {caseId: $caseId}]->(k)
MERGE (eb)-[:POSITION_IN {caseId: $caseId}]->(k)
RETURN count(x) AS pairs
```

```cypher
// listAllContradictions($caseId)  -- default panel: all four states, withdrawn last, never hidden
MATCH (k:Contradiction {caseId: $caseId})
RETURN k.id AS id, k.title AS title, k.state AS state, k.seedStatusLabel AS seedLabel,
       k.resolutionNote AS note, k.gaps AS gaps,
       k.withdrawnReason AS withdrawnReason, k.withdrawnLabel AS withdrawnLabel,
       COLLECT { MATCH (k)-[:CONCERNS]->(t) RETURN {id: t.id, kind: head(labels(t)), label: coalesce(t.label, t.type)} } AS concerns,
       COLLECT { MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId, contradictionId: k.id}]->(eb:Evidence {caseId: $caseId})
                 RETURN {a: ea.id, b: eb.id, aspect: x.aspect, pairState: x.pairState,
                         withdrawnReason: x.withdrawnReason,
                         aRel: ea.reliability, bRel: eb.reliability, aSrc: ea.sourceTitle, bSrc: eb.sourceTitle,
                         aExcluded: coalesce(ea.excluded, false), bExcluded: coalesce(eb.excluded, false)} } AS pairs,
       COLLECT { MATCH (r)-[:RESOLVES|NARROWS {caseId: $caseId}]->(k) RETURN r.id } AS settledBy
ORDER BY CASE k.state
           WHEN 'unresolved' THEN 0
           WHEN 'narrowed' THEN 1
           WHEN 'resolved' THEN 2
           WHEN 'withdrawn' THEN 3
           ELSE 4
         END, k.id
```

```cypher
// listUnresolvedContradictions($caseId, $states = ['unresolved','narrowed'])  -- action view; withdrawn and resolved omitted unless passed in $states
MATCH (k:Contradiction {caseId: $caseId})
WHERE k.state IN $states
RETURN k.id AS id, k.title AS title, k.state AS state, k.seedStatusLabel AS seedLabel,
       k.resolutionNote AS note, k.gaps AS gaps,
       COLLECT { MATCH (k)-[:CONCERNS]->(t) RETURN {id: t.id, kind: head(labels(t)), label: coalesce(t.label, t.type)} } AS concerns,
       COLLECT { MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId, contradictionId: k.id}]->(eb:Evidence {caseId: $caseId})
                 WHERE x.pairState <> 'withdrawn'
                 RETURN {a: ea.id, b: eb.id, aspect: x.aspect, pairState: x.pairState,
                         aRel: ea.reliability, bRel: eb.reliability, aSrc: ea.sourceTitle, bSrc: eb.sourceTitle} } AS pairs,
       COLLECT { MATCH (r)-[:RESOLVES|NARROWS {caseId: $caseId}]->(k) RETURN r.id } AS settledBy
ORDER BY CASE k.state WHEN 'unresolved' THEN 0 WHEN 'narrowed' THEN 1 ELSE 2 END, k.id
```

```cypher
// contestedBadges($caseId): merged into the default graph payload (never filtered out).
// Resolved and withdrawn topics are excluded: muted chips in the panel, no badge on nodes or links (ADR-006, ADR-013).
MATCH (k:Contradiction {caseId: $caseId})-[:CONCERNS]->(t)
WHERE k.state IN ['unresolved','narrowed']
WITH t, collect(k.id) AS ids, collect(k.state) AS states
RETURN t.id AS id, head(labels(t)) AS kind,
       CASE WHEN 'unresolved' IN states THEN 'unresolved' ELSE 'narrowed' END AS contested, ids AS contradictionIds
// note: an :Assertion id equals its :RELATED_TO id, so the wall maps link badges by id
```

```cypher
// transitionContradictionState($caseId, $id, $from, $to, $actor, $reason, $evidenceIds)
MATCH (k:Contradiction {caseId: $caseId, id: $id})
WHERE k.state = $from AND $to IN ['unresolved','narrowed','resolved','withdrawn'] AND $from <> $to
SET k.state = $to, k.stateChangedAt = datetime(), k.stateChangedBy = $actor
CREATE (k)-[:HAS_STATE_CHANGE]->(:StateChange {caseId: $caseId, from: $from, to: $to, actor: $actor,
        reason: $reason, evidenceIds: $evidenceIds, at: datetime()})
RETURN k.id, k.state      // 0 rows -> 409 (stale state); API rejects ai/analytics actors
```

```cypher
// checkContradictionIntegrity($caseId): must return 0 rows
MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]->(eb:Evidence {caseId: $caseId})
WHERE NOT EXISTS { MATCH (:Contradiction {caseId: $caseId, id: x.contradictionId}) } OR ea.id >= eb.id
RETURN x.id AS id, 'pair_without_topic_or_bad_order' AS problem
UNION
MATCH (k:Contradiction {caseId: $caseId}) WHERE NOT k.state IN ['unresolved','narrowed','resolved','withdrawn']
RETURN k.id AS id, 'bad_state' AS problem
UNION
MATCH (ea:Evidence {caseId: $caseId})-[x:CONTRADICTS {caseId: $caseId}]->(eb:Evidence {caseId: $caseId})
WHERE x.pairState = 'withdrawn' AND coalesce(ea.excluded, false) = false AND coalesce(eb.excluded, false) = false
  AND (ea.id IN $retiredIds OR eb.id IN $retiredIds)
RETURN x.id AS id, 'withdrawn_pair_missing_excluded_stub' AS problem
```

### 5.3 The 40 contradictions (frozen seed, from contradictions.csv + contradiction_pairs.csv)

Wall states: **14 unresolved, 15 narrowed, 7 resolved, 4 withdrawn**. Pairs: **187** total, 59 unresolved, 51 narrowed, 57 resolved, 20 withdrawn (167 active + 20 withdrawn). Every pair comes from the seed's `contradiction_pairs.csv`; inferred pairs are approved and not flagged. `concerns_draft` is in `contradiction-topics.csv` (ids verified against the frozen seed).

Withdrawn topics: C21, C25, C26, C36. Withdrawn pairs also appear in C01 (5), C05 (2), C07 (1), C18 (4), C19 (2) and C23 (2). All 20 withdrawn pairs cite EV041 and load against the excluded stub. C34 and C35 keep seed label `open` and wall state `unresolved`.

Pair-count column is total (unresolved / narrowed / resolved / withdrawn).

| C | topic | wall state | pairs (U/N/R/W) | resolved or narrowed by | notes |
|---|---|---|---|---|---|
| C01 | Distance of the clothing site from the trail | narrowed | 21 (6/10/0/5) | EV090, EV094, D022, D033 | pairs cite EV041 stub |
| C02 | When the remains were found after the clothing | resolved | 12 (0/0/12/0) | EV094, EV098, D033, D037 | — |
| C03 | Day the clothing was found | resolved | 6 (0/0/6/0) | EV090, EV091, EV094, D022, D032, D033 | — |
| C04 | Cause and manner of death | narrowed | 6 (4/2/0/0) | EV099, D026 | — |
| C05 | Which theory the Sheriff's Office held | narrowed | 15 (9/4/0/2) | EV099, EV083, EV084, D026, D028, D030, D031 | pairs cite EV041 stub |
| C06 | The 1999 tracks | **unresolved** | 6 (2/4/0/0) | EV080, EV078, D028, D030, D031 | — |
| C07 | Distances: Fort Collins to the trail, and resort to the trail | **unresolved** | 6 (5/0/0/1) | — | pairs cite EV041 stub |
| C08 | Hike location given as "near Twin Lakes" | **unresolved** | 2 (2/0/0/0) | — | — |
| C09 | Size of the search | narrowed | 6 (0/6/0/0) | EV083, D028, D030 | — |
| C10 | Length of the search | resolved | 14 (0/0/14/0) | EV083, EV084, D028, D031 | — |
| C11 | The helicopter crash: injuries, day, and cause | narrowed | 5 (1/1/3/0) | EV072, EV073, D028, D029 | — |
| C12 | Whether the recovery area was searched in 1999 | narrowed | 2 (0/1/1/0) | EV072, EV078, EV080, D028, D030, D031 | — |
| C13 | Whether the finders had been in the area before | narrowed | 2 (0/2/0/0) | EV091, D032 | — |
| C14 | Spelling of a finder's first name | resolved | 3 (0/0/3/0) | EV059, EV090, D022, D032 | — |
| C15 | Group structure and how well members knew each other | narrowed | 10 (3/3/4/0) | EV064, EV060, D015, D030 | — |
| C16 | Time of day he was last seen | narrowed | 5 (3/2/0/0) | EV064, EV061, EV066, EV067, D015, D016, D023 | — |
| C17 | Where the group went first | resolved | 2 (0/0/2/0) | EV063, D015 | — |
| C18 | DNA identification | narrowed | 13 (2/1/6/4) | EV097, EV106, EV107, EV117, EV110, EV119, D035, D007 | pairs cite EV041 stub |
| C19 | Hair analysis | narrowed | 5 (0/3/0/2) | EV096, EV086, D034, D036 | pairs cite EV041 stub |
| C20 | Condition of the jacket | narrowed | 4 (0/4/0/0) | EV096, D034, D033, D024 | — |
| C21 | Clothing worn and items not recovered | **withdrawn** | 1 (0/0/0/1) | — | withdrawn - CanAm only; seed and mapping both mark C21 / CP144 withdrawn; pairs cite EV041 stub |
| C22 | Length of the trail | **unresolved** | 1 (1/0/0/0) | — | — |
| C23 | Family and volunteer access to the trail | narrowed | 4 (0/2/0/2) | EV076, EV077, D028, D030, D031 | pairs cite EV041 stub |
| C24 | Mesa Verde sighting and the Fort Collins woman | narrowed | 2 (0/2/0/0) | EV089, EV103, D015, D020 | — |
| C25 | Arlyn Atadero's location in 1999 | **withdrawn** | 1 (0/0/0/1) | — | withdrawn - CanAm only; pairs cite EV041 stub |
| C26 | Who noticed the pants had been turned right side out at the press conference | **withdrawn** | 1 (0/0/0/1) | — | withdrawn - CanAm only; pairs cite EV041 stub |
| C27 | Who first called the Sheriff | **unresolved** | 3 (3/0/0/0) | — | — |
| C28 | Description of the clothing: 1999 against 2003 | **unresolved** | 1 (1/0/0/0) | — | — |
| C29 | Shoe size and brand | **unresolved** | 4 (4/0/0/0) | — | — |
| C30 | Where Jaryd was last seen | narrowed | 4 (0/4/0/0) | EV068, EV070, D018, D028 | — |
| C31 | Number of people who started the hike | **unresolved** | 1 (1/0/0/0) | — | — |
| C32 | A trail user's early encounter (P067) | **unresolved** | 3 (3/0/0/0) | — | — |
| C33 | Seaux/Larreau's track site against the clothing site | **unresolved** | 4 (4/0/0/0) | — | — |
| C34 | Where the finders left the trail | **unresolved** | 2 (2/0/0/0) | — | seed label 'open' → wall unresolved |
| C35 | Watts's location description | **unresolved** | 1 (1/0/0/0) | — | seed label 'open' → wall unresolved |
| C36 | The contaminated scent article | **withdrawn** | 1 (0/0/0/1) | — | withdrawn - CanAm only; pairs cite EV041 stub |
| C37 | When the case closed | resolved | 2 (0/0/2/0) | EV099, EV098, D026, D037 | — |
| C38 | Age and location in the initial dispatch | resolved | 4 (0/0/4/0) | EV055, D015 | — |
| C39 | Who found the remains | **unresolved** | 1 (1/0/0/0) | — | — |
| C40 | The Texas lab's result against NCMEC's call | **unresolved** | 1 (1/0/0/0) | — | — |

## 6. Media

The `:Media` label, `DEPICTS` / `PUBLISHED_IN` / `CREDITED_TO`, and the handling of the 10 sensitive `remains-1.jpg` … `remains-10.jpg` are unchanged from v1 section 6:
- `sensitive: true` and `sensitivityReason: 'human_remains_minor'`.
- Hidden by default, with no thumbnails or previews.
- Reveal is audited.
- Excluded from exports and AI/vision pipelines.

**Accepted (ADR-008).** O001 and O005 stay as photo credits (`CREDITED_TO`). The portrait `jaryd-atadero.png` is shown (`displayDefault: 'shown'`) and is **not** marked sensitive. The UI shows a short note that it is a portrait of a child victim (optional `contentNote: 'minor_victim_portrait'`; no `sensitivityReason`). Site, jacket, and book-page photos are not sensitive by this rule. C20's jacket photos are still not Evidence rows.

**Frozen seed (23 files).** `media.csv` adds `book-p137.jpg` and `book-p138.jpg` (Kindle screenshots of D007 pp.137–138). SuperBot reported those two files missing; **both are present** under `seed/atadero/media/` in the frozen tree this proposal was built from. The importer rule (ADR-008 amendment) is still: if a listed file is absent, **warn, import metadata with `fileMissing: true`, and do not fail the import**. Do not invent a substitute file. If the files are present, import as usual with `fileMissing: false`.

## 7. Entity, evidence and ID mapping (v2 deltas only)

The rest of v1 section 7 stands: the `atadero-1999` case, seed ids verbatim with `(caseId, id)` uniqueness, `caseId` on every node and edge, `properties` as a JSON string, and `notes`. **`Object` → `Item` is accepted (ADR-004)**, with `properties.seedType = 'Object'` and the misfits flagged in `properties.misfit` as in §2.2.

**`properties` parsing:** the frozen seed uses a pipe as the main delimiter. Split on pipes first, then on a semicolon that precedes `key=`. A leftover semicolon delimiter remains on L003 and a few mixed rows (for example P002's `1999=`). A naive split on every semicolon would still break values that use a semicolon as punctuation.

**Privacy and role-first display (ADR-009, accepted):**
- Private witnesses show **by role, not by name, by default**. This includes P029 and the other private people named in D002 (hiking-group members, trail users, the fishermen).
- **P029** is a private witness. The frozen loadable files already present her under a role-first `name`, keep the TRE pseudonym "Janet" as an alias, and withhold the legal name. The importer must not re-introduce a withheld legal name from earlier proposal text, prior seed versions, memory, or `_raw/`.
- Node properties: `privacy: 'private_witness'`, `legalName`, `displayName` (role-first default title), `aliases` (for P029: `'Janet'`, `aliasKind: 'pseudonym'`), `nameRevealDefault: false`.
- Living family already marked "public role only" keep `privacy: 'public_role_only'` (P003, P005, P006). Officials and responders named in D002 (P039–P056, P075–P079) show by their recorded name, even though their seed notes say "displayed by role only" (ADR-016 §7). P030, the resort manager known as "Butch", also shows by name. Private witnesses stay role-first.
- The one CSN member whom the seed deliberately leaves unnamed stays unnamed. The importer must not add a name.
- Addresses, phone numbers and dates of birth of private people are never imported, stored or displayed.
- An explicit `privacy` column in entities.csv is still absent and remains a nice-to-have, not a blocker. The rule already applies. If `name` is already a role label, use it as `displayName` and leave `legalName` empty unless a loadable field provides it.

```cypher
// nodeDisplay($caseId, $revealNames)  -- $revealNames is false by default; turning it on is audited
MATCH (n:Node {caseId: $caseId})
RETURN n.id AS id,
       n.type AS type,
       CASE
         WHEN n.privacy = 'private_witness' AND NOT $revealNames
           THEN coalesce(n.displayName, n.label)
         ELSE coalesce(n.legalName, n.label)
       END AS displayName,
       n.privacy AS privacy,
       CASE
         WHEN n.privacy = 'private_witness' AND $revealNames THEN n.legalName
         ELSE null
       END AS legalName,
       CASE
         WHEN n.privacy = 'private_witness' AND $revealNames THEN n.aliases
         ELSE null
       END AS aliases
```
When `$revealNames` is false, `legalName` and `aliases` are not returned. After reveal, P029 is shown by her legal name only if one was imported from a loadable field, with a note that the write-up referred to her as "Janet". If the legal name was withheld, she stays under the role-first display name.

**Evidence columns:**

| column | handling |
|---|---|
| `source_type` | Adds `book`. Map to `sourceType: 'book'`. |
| `source_date` | Adds ranges like `1999-10-02 to 2006-05-08`. `sourceDate` = the start ISO date, plus **[PROPOSED]** `sourceDateEnd` and `sourceDateRaw`. |
| `source_url` | Frozen rows no longer use `file:_raw/…`. If one reappears, handle it as in section 3.7. |
| `page_locator` / `section` (ADR-007) | Consumed into `locatorDocumentId`, `locatorPages`, `locatorScanPages`, `locatorRaw` and `CITES_DOCUMENT` edges. |
| `source_key` / `independence_group` (ADR-010) | Copied into `sourceKey` and `independenceGroup`. Do not hard-code groups. |

**Relationship dates:** notes have been moved to the `notes` column (9 rows). Remaining non-strict values are ranges or circa (`c.2005`, `1999-10-02 to 1999-10-04`, `2003-06-05/06`, `1999-present`). Store a parsed start in `date` when one exists, keep `dateRaw` verbatim, and accept circa/ranges as dates rather than as notes.

**Ids:** relationship ids run through R361 with gaps (R113–R115 and R132–R134 are unused). Evidence is EV001–EV130 with gaps (EV041 is retired and exists only as an excluded stub). Documents are D001–D037 with D014 retired. **D002's meaning changed** between v1 and v2, from the ".S02 placeholder" to the whole case report.
- This is safe only because nothing has been imported yet.
- In future, a changed meaning must get a new id.

## 8. Importer checklist (frozen seed, 2026-12-04)

Make every step idempotent (MERGE on `(caseId, id)`), never overwrite status, confidence or Evidence on match, and refuse to read anything under `_raw/`. Counts below are the **frozen seed of 2026-12-04**.

1. Migrations (3.1, v1 + v4), including `:SeedImport` / `SIGNED_OFF`, `:ExcludedSource` (or equivalent list), and `excluded` / `withdrawn` properties.
2. `:Case`, then `recordSeedSignOff` (fails closed without `$signedOffBy` / `$signedOffAt`; first real import uses `--signed-off-by Mystic`). Load the excluded-source list (ADR-012).
3. **238** Nodes, all imported as `suggested` (ADR-016). Object → Item; misfits flagged; officials and responders (P039–P056, P075–P079) and P030 show by name; private witnesses get role-first `displayName` and a gated `legalName` only when the loadable seed provides one (none of the 21 private witnesses in this freeze do); never re-introduce a legal name withheld from the loadable CSVs. Then `importExcludedStubs` for EV041. Then **129** Evidence (append-only; copy `source_key` and `independence_group`; reject any excluded source and fail closed).
4. Assertions + RELATED_TO for **355** links. Skip R113–R115 and R132–R134 if they ever reappear (safety net; they are absent now). Includes 1 flip (R301) and 2 renamed reserved-name types (R282, R355). Re-parent D029–D031 → D028 only if the seed regresses (it should be a no-op).
5. `SUPPORTED_BY`: **433** to assertions and **335** to nodes. Never attach `SUPPORTED_BY` to an excluded stub.
6. Locators: consume evidence.csv `page_locator` and `section` (parsed form in `evidence-locators.csv`). 71 rows have a locator or section, including EV125 → D011.
7. **40** `:Contradiction` topics and **187** pairs from the regenerated CSVs, including 20 withdrawn pairs against the EV041 stub. Same sign-off guard as step 2 for `resolved` / `narrowed` topics. Withdrawn topics do not require that sign-off path.
8. **23** Media (remains hidden; portrait shown with a note; book pages not sensitive; O001/O005 as `CREDITED_TO`). Warn and set `fileMissing: true` if a listed file is absent; do not fail.
9. Checks: `checkAssertionSync`, `checkContradictionIntegrity` and `checkNoExcludedSources` must return 0 rows, every count is asserted, and the drift report is printed.

## 9. Questions: accepted decisions and what remains open

### Accepted by Mystic, 2026-12-01 (America/Chicago)

Full write-ups are in `/workspace/crw-proposals/docs/DECISIONS.md`.

| # | question | decision |
|---|---|---|
| Q1 | Import confirmed links as confirmed, with sign-off? | **Accepted (ADR-002, ADR-016).** Yes. Record `(:SeedImport {signedOffBy, signedOffAt, importSource})` via `--signed-off-by` / `--signed-off-at` (or env). The first real import uses `--signed-off-by Mystic`. Disputed → disputed, speculative → suggested. Fail closed without sign-off. Entities all import as `suggested`. |
| Q2 | 85-type vocabulary and `qualifier`? | **Accepted (ADR-003)**, including reserved `KNOWS`/`MENTIONED_IN` and attributes `symmetric`, `negative`, `analytic`. |
| Q3 | Object → Item, with misfits flagged? | **Accepted (ADR-004).** Misfits: X010, X007/X008/X013, X017, X019. |
| Q8 | Updates without overwriting Evidence? | **Accepted (ADR-005).** Append-only; a superseding claim gets a new id and `REVISION_OF`. |
| Q9 | O001/O005, and the portrait? | **Accepted (ADR-008).** Photo credits. Portrait shown with a note, not sensitive. |
| Q11 | Drop R113–R115? | **Accepted (ADR-011).** Closed at freeze: those ids are gone from the seed. The skip/remap is a safety net. |
| Q12 | Locator and section columns? | **Accepted (ADR-007).** Closed at freeze: `page_locator`, `section` and `source_key` are present and consumed. |
| Q13 | D029–D031 under D028? | **Accepted (ADR-007).** Closed at freeze: R186–R188 and R182 are in the seed. |
| Q14 | Private witnesses by role or by name? | **Accepted (ADR-009, ADR-016 §7).** Private witnesses (P029 and the other 20) stay role-first; name reveal gated. Officials and responders (P039–P056, P075–P079) and P030 show by recorded name. |
| Q15 | Badge only what a contradiction concerns? | **Accepted (ADR-006).** |
| Q16 | Resolved items as a muted chip, no badge? | **Accepted (ADR-006).** |
| Q19 | BOOK and BOOK2 as one source? | **Accepted (ADR-010)** and now provided by the `independence_group` column (all book rows are `BOOK`; BOOK2 is merged). TRE, TRE1 and TRE2 share `TRE`. CanAm is excluded (ADR-012), not grouped. |

### Closed at the 2026-12-04 freeze

| id | question | outcome |
|---|---|---|
| Q17 | Missing evidence rows for C34, C35, C37 and C38 (and related gaps). | **Closed.** EV121–EV128 cover those topics; EV129–EV130 are also new. All four topics have pairs. |
| Q18 | Inferred pairs: C27 EV055 vs EV003; C06 EV078 vs EV080; C16 EV064 vs EV061/EV067. | **Closed.** All inferred pairs are approved and are not flagged. |
| Q20 | Is the seed frozen for import? | **Closed.** Frozen as of 2026-12-04. Mapping CSVs regenerated. |
| Q12 / Q13 / Q11 | Locator columns; D029–D031 under D028; drop R113–R115. | **Closed.** Present / re-parented / absent in the frozen seed. |

### Remaining issues (not blockers for a signed-off import)

| item | status |
|---|---|
| C21 seed status | **Fixed.** The seed's post-freeze fix marks C21 `withdrawn`; mapping rows for C21 / CP144 were aligned on 2026-12-04. The importer has no override or tolerance: any seed-vs-mapping label disagreement fails validation (ADR-016 §9). |
| Withdrawn pairs also in C05, C19, C23 | SuperBot listed withdrawn points in C01, C07, C18 and C21 (plus fully withdrawn C25, C26, C36). The seed also withdraws pairs in C05, C19 and C23. All 20 are imported as withdrawn. |
| EV041 stubs | All 20 withdrawn pairs cite EV041, which was dropped. Import the excluded stub (ADR-012); do not resurrect CanAm as usable evidence. |
| Semicolons in `properties` | **Mostly fixed.** Pipe is the delimiter. L003 is still semicolon-delimited (`area=…;1999_owners=…`), and a few mixed rows start a new `key=` after a semicolon (for example P002's `1999=`). Split on pipes first, then on a semicolon that precedes `key=`. |
| Date field forms | **Notes-in-date is fixed** (notes have their own column). Remaining values include ranges and circa (`c.2005`, `1999-10-02 to 1999-10-04`, `2003-06-05/06`, `1999-present`). The importer should accept those as dates, not as notes. |
| `privacy` column | Still absent. Many private people already have role-first `name` values and notes saying the legal name is withheld. Not a blocker. Do not re-introduce withheld names. |
| `book-p137.jpg` / `book-p138.jpg` | Listed in `media.csv` and **present on disk** in this frozen tree, despite SuperBot's missing-file note. Importer still warns rather than fails if a listed file is later absent. |
| R134 / `source_key` / machine-readable contradictions | **Fixed** (R134 dropped with CanAm; columns and contradiction CSVs emitted). |

No vocabulary gaps remain. Sign-off at the first real import is `--signed-off-by Mystic` (ADR-016). Pending upgrades after a `--without-signoff` import remain an open item in ADR-016; there is no other mapping question blocking a signed import.

## 10. Decision record

The accepted record, including the 2026-12-04 amendments and ADR-012 / ADR-013, is:

**`/workspace/crw-proposals/docs/DECISIONS.md`**

That file is the paste-ready `docs/DECISIONS.md` for the repo (ADR-001 through ADR-013). It has not been written into the repository.
