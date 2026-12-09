# Crazy Research Wall — Decision record

Decisions below were accepted by **Mystic** on **2026-12-01**, with freeze-day amendments and new ADRs accepted on **2026-12-04** (America/Chicago). They close the open questions in the seed-to-schema mapping proposal (`/workspace/crw-proposals/seed-mapping.md`, now v4; earlier versions are kept as `seed-mapping.v1.md`, `seed-mapping.v2.md` and `seed-mapping.v3.md`).

This file is committed as `docs/DECISIONS.md`; the mapping files it references are in `docs/seed-mapping/`.

The Atadero seed is **frozen as of 2026-12-04**. Mapping CSVs (`rel-type-map.csv`, `contradiction-pairs.csv`, `contradiction-topics.csv`, `evidence-locators.csv`) have been regenerated against that freeze (prior copies kept as `*.v2.*`). Items previously marked **Depends on seed freeze** are closed below.

Format for each entry: Status, Date, Decider, Context, Decision, Consequences. Status is Accepted unless noted. Amendments keep the original ADR number and add a dated amendment block.

---

## ADR-001: Reified assertions for relationship-level evidence

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** Neo4j cannot point a relationship at a relationship, but every `RELATED_TO` must be traceable to `Evidence` (CLAUDE.md). Two patterns were considered: reify the link as an `:Assertion` node, or store a `relationshipId` on a `:Support` node.
- **Decision:**
  1. Every investigation link is reified as `(:Node)-[:LINK_FROM]->(:Assertion)-[:LINK_TO]->(:Node)`. The `:Assertion` is the system of record.
  2. Relationship evidence is `(:Assertion)-[:SUPPORTED_BY]->(:Evidence)`. Entity evidence stays `(:Node)-[:SUPPORTED_BY]->(:Evidence)`.
  3. `:RELATED_TO` is kept as a denormalized copy with the same `id`, for the wall payload and GDS. Only named queries in `packages/cypher` write the assertion and the edge, always in the same transaction. `checkAssertionSync` must return 0 rows in CI and after every import.
  4. Endpoints are immutable. To "move" a link, reject it and create a new one. Rejected and disputed links are retained; they are never deleted to tidy the graph.
  5. Uniqueness is `(caseId, id)` on `:Node`, `:Evidence`, `:Assertion`, `:Contradiction`, `:Media`, `RELATED_TO` and `CONTRADICTS`. Seed ids are kept verbatim; new ids are UUIDv7. An id never changes meaning after import.
- **Alternatives considered:** A `:Support {targetKind, targetId}` node was rejected: it has no referential integrity, needs a property join for every traversal, and leaves orphans on delete. Dropping `:RELATED_TO` was rejected because the wall and GDS need direct edges.
- **Consequences:** Two writes per link, guarded by named queries and a sync check. Parameterized, `caseId`-scoped Cypher only.

---

## ADR-002: Relationship status mapping and recorded sign-off

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** The seed uses `confirmed` / `disputed` / `speculative`. The wall uses `suggested` / `confirmed` / `disputed` / `rejected`. The seed was compiled by Research Analyst (an agent). The question was whether confirmed seed links may import as confirmed, and how Mystic's review is recorded.
- **Decision:**
  1. Status mapping: `confirmed` → `confirmed`; `disputed` → `disputed`; `speculative` → `suggested`. `rejected` is set only by a human after import. The importer never writes `rejected`.
  2. The original seed value is kept as `seedStatus` (and the original type as `seedRelType`) and is never changed afterwards.
  3. Confirmed seed links import as `confirmed`, with Mystic's sign-off recorded. Disputed and speculative links start as `disputed` and `suggested`.
  4. Sign-off is a first-class audit record, not a comment in a commit message. On a successful seed import:
     - Create `(:SeedImport {caseId, importSource, signedOffBy, signedOffAt, importedAt, note})` and attach it with `(:Case)-[:SIGNED_OFF {caseId}]->(:SeedImport)`.
     - Denormalize `signedOffBy` and `signedOffAt` onto the `:Case`.
     - Each imported assertion and `:RELATED_TO` edge is written with `createdBy: 'investigator'` and `importSource: 'seed/atadero@b110bad'` (the frozen seed commit; ADR-016).
     - The named import query **fails closed** if any row would be written as `confirmed` (or any contradiction topic would be written as `resolved` / `narrowed`) and `$signedOffBy` / `$signedOffAt` are missing.
  5. Re-imports never overwrite `status`, `confidence`, or Evidence fields. They update `seed*` fields and set `seedDrift: true` so a human can review. AI and analytics output still starts as `suggested` only; only an explicit human action moves `suggested` → `confirmed`.
- **Consequences:** The importer takes `$signedOffBy` and `$signedOffAt` as CLI flags `--signed-off-by` / `--signed-off-at` (or env; see seed-mapping.md §1, ADR-016). A database already holding an earlier seed import must emit a drift report rather than silently applying re-scores. The first real import of the frozen seed uses `--signed-off-by Mystic` and a `--signed-off-at` on or after 2026-12-01, with `importSource` pinned to `seed/atadero@b110bad`.

---

## ADR-003: Controlled vocabulary and the `qualifier` property

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** The v2 seed has 142 distinct `rel_type` values. The wall uses a single `:RELATED_TO` with a controlled `type` property. The v2 proposal folded those 142 types into 85 wall types, putting role and variant detail in a `qualifier` property and keeping the verbatim seed type as `seedRelType`.
- **Decision:**
  1. The **85-type vocabulary** and the **`qualifier`** property are approved, plus the reserved unused types `KNOWS` and `MENTIONED_IN` from CLAUDE.md.
  2. `qualifier` is a short snake_case token (or empty). `seedRelType` is stored on both the assertion and the `:RELATED_TO` edge.
  3. Direction is never flipped on import, except for listed exact inverses, which are flagged (`seedDirectionFlipped: true`). The only current exception is `DOCUMENTED_IN` (R301) → `DOCUMENTS` with the endpoints reversed.
  4. Schema relationship labels are reserved and must never appear as `type` values: `RELATED_TO`, `CONTRADICTS`, `SUPPORTED_BY`, `LINK_FROM`, `LINK_TO`, `CONCERNS`, `RESOLVES`, `NARROWS`, `SIGNED_OFF`, `CITES_DOCUMENT`, `PART_OF_CASE`. The seed's `CONTRADICTS` (R355) maps to wall type `CONFLICTS_WITH`. The seed's `RELATED_TO` (R282) maps to `ASSOCIATED_WITH`.
  5. Each vocabulary entry carries attributes `symmetric`, `negative` and `analytic`. Negative types (`NOT_RECOVERED_IN`, `NOT_BELONGING_TO`) and structural types (`PART_OF`, `analytic: false`) are excluded from GDS projections.
  6. The enum lives in `packages/shared` as a zod enum. New types are added only by a later ADR.
- **Consequences:** Importer and UI validate `type` against the enum. Symmetric types are stored once, in seed direction, and queried undirected.
- **Amendment (2026-12-04, freeze close):** `rel-type-map.csv` was regenerated against the frozen seed. The approved 85-type list still covers every remaining seed type (140 distinct `rel_type` values; `RUNS` and `TESTED` left with the dropped links). Every approved wall type is still used. No vocabulary gaps. Freeze-dependent work on this ADR is **closed**.

---

## ADR-004: Seed `Object` maps to wall `Item`, with misfits flagged

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** The wall's working model uses `Item` as an entity `type`. The seed uses `Object` (prefix `X`). Some seed objects are not physical items.
- **Decision:**
  1. Seed `type=Object` maps to wall `Node.type = 'Item'`. Keep `properties.seedType = 'Object'`.
  2. The following misfits are flagged in `properties.misfit` (and remain `Item` until a later ADR adds a type):
     - `X010` — programme (Jaryd Atadero Legacy Whistle program); `misfit: 'program'`
     - `X007`, `X008`, `X013` — tracks and prints; `misfit: 'trace'`
     - `X017` — animal scat samples; `misfit: 'trace'`
     - `X019` — bloodhound "Emily"; `misfit: 'animal'`
  3. No new entity types (`Trace`, `Animal`, `Program`) are added now.
- **Consequences:** The wall and GDS treat these as `Item` nodes. The inspector can show the misfit flag. A later ADR may introduce extra types once more cases exist.

---

## ADR-005: Evidence is append-only

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** CLAUDE.md forbids silently overwriting Evidence. The Sheriff's report (D002) and later sources re-score and add claims. The question was how those updates land without clobbering existing rows.
- **Decision:**
  1. Report findings and any later source are added as **new Evidence rows**. Existing Evidence is never overwritten in place: not `claim`, source fields, `reliability`, or locator fields.
  2. The v2 seed already follows this for D002: the original 54 evidence rows were left untouched and new D002 (and book) rows were added. That is the required pattern.
  3. If a claim must be superseded, create a new Evidence id and link it with `(:Evidence)-[:REVISION_OF {caseId, reason, createdAt}]->(:Evidence)` pointing at the earlier row. The earlier row stays in the graph.
  4. The importer refuses in-place changes to existing Evidence on re-import, emits a drift report, and applies only new ids. Assertion `status` and `confidence` are likewise write-once on create (see ADR-002).
- **Consequences:** Reliability re-scores after a new primary source become new rows (or an explicit revision), never an update. The wall can show both the original claim and the later reading.

---

## ADR-006: Contradictions are first-class nodes, and unresolved is a feature

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** Mystic decided that unresolved contradictions are a feature: the wall must show them prominently, with visible flags, and must never hide or collapse them by default. A topic can be resolved, narrowed or still open, and some topics do not yet have evidence-row pairs.
- **Decision:**
  1. `(:Contradiction {id, caseId, title, state, seedStatusLabel, resolutionNote, gaps})` is the system of record for each topic (C01–C40 and later). `state` is `unresolved | narrowed | resolved`.
  2. Pairs are `(:Evidence)-[:CONTRADICTS {id, caseId, contradictionId, aspect, pairState, favoredEvidenceId, resolutionNote, withdrawnReason}]->(:Evidence)`, stored lower id → higher id and queried undirected. A pair may have its own `pairState` inside a narrowed topic. As of the 2026-12-04 amendment, `pairState` and topic `state` also allow `withdrawn` (ADR-013).
  3. Settling references are `(:Evidence|:Node {type:'Document'})-[:RESOLVES|NARROWS {caseId, note}]->(:Contradiction)`.
  4. `(:Contradiction)-[:CONCERNS {caseId}]->(:Node|:Assertion)` lists what the topic is about.
  5. State changes are human-only, audited with `(:StateChange)`, and reopenable (`resolved|narrowed` → `unresolved`). Analytics may only suggest a change. Nothing is deleted.
  6. **Badge rule (accepted):** the default graph payload badges a node or link if and only if an `unresolved` or `narrowed` Contradiction `CONCERNS` it. The badge is "contested", red for unresolved and amber for narrowed. It does **not** propagate to every node or link merely supported by contested evidence.
  7. **Resolved display (accepted):** resolved topics appear in the contradictions panel as a muted "resolved" chip, with the resolving evidence or document, and carry **no** badge on nodes or links. They are never removed from the list. Pairs stay traversable so an investigator can see the claim that lost and why.
  8. Default views list unresolved first, then narrowed, then resolved. There is no default filter that hides unresolved or narrowed items. Any collapse is user-initiated and is not remembered as a default.
  9. Link `status` is never changed automatically because a contradiction exists. A confirmed link can still be badged as contested.
- **Alternatives considered:** Storing state only on pair edges was rejected, because resolution evidence could not attach and topics without pairs would vanish. Hiding resolved contradictions was rejected; the audit trail must stay visible. Badging every node supported by contested evidence was rejected; it would flood the wall (EV001 alone supports 20 items).
- **Consequences:** Named queries `listUnresolvedContradictions`, `listAllContradictions`, `contestedBadges` and `transitionContradictionState` (seed-mapping.md §5.2) are the API contract. Topic and pair CSVs were regenerated at the 2026-12-04 freeze.
- **Amendment (2026-12-04, Mystic):** see also **ADR-013**. `state` and `pairState` gain `withdrawn`. Withdrawn contradictions and withdrawn pairs stay visible as a muted chip labelled "withdrawn - CanAm only", with no contested badge, listed after resolved. A topic whose every remaining pair is withdrawn is itself `withdrawn` (C21; the seed's later post-freeze fix marks C21 `withdrawn`, and the C21 / CP144 mapping rows were aligned — ADR-016 §9). Inferred pairs (C27, C06, C16) and the C34/C35/C37/C38 evidence rows are approved and imported. Freeze-dependent work on this ADR is **closed**.

---

## ADR-007: Document hierarchy and page locators

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** D002 is the Sheriff's report (LCSO 99-09573, with ES 99-06-59). Its sections and supplements are documents D015–D037. Evidence cites D002 (and D007) by page. The seed currently links ES supplements D029–D031 (`99-06-59.S01`–`.S03`) straight to D002, although they belong to D028 (the ES report). evidence.csv has no locator columns yet.
- **Decision:**
  1. D015–D037 are `:Node {type:'Document'}`. Hierarchy is `RELATED_TO {type:'PART_OF'}`, child → parent, with an Assertion like any other link, and is excluded from GDS (ADR-003).
  2. **D029, D030 and D031 go under D028** via `PART_OF`, and D028 goes under D002. They must not point directly at D002. D021 and D025 may continue to bundle several supplements. Until the seed itself is updated, the importer rewrites those three parent links.
  3. Page citations live on the Evidence row: `locatorDocumentId`, `locatorPages`, `locatorScanPages`, `locatorRaw`. An edge `(:Evidence)-[:CITES_DOCUMENT {caseId, pages, scanPages, role}]->(:Node {type:'Document'})` points at the primary document (`role:'primary'`) and, when given, at each section (`role:'section'`). A row may cite more than one section.
  4. **evidence.csv will gain locator and section columns** (Research Analyst). The importer consumes those columns when present and does not parse claim text to invent locators. Until the columns land, the importer may use `evidence-locators.csv` only for rows that map unambiguously to one section, and must leave the rest unset rather than guess.
  5. `source_url` values that point at `file:_raw/…` are stored as `sourceUrl: null`, `sourceRef: 'D002'`, `sourceAccess: 'restricted_local'`. The API and UI never resolve, serve or upload anything under `_raw/`. Book rows similarly get `sourceRef: 'D007'` and an `isbn` property, with `sourceUrl: null`.
- **Consequences:** "Everything from Griffith's supplement" is a single traversal. Local raw-file paths never become resolvable URLs.
- **Amendment (2026-12-04, freeze close):** The frozen seed now emits `page_locator`, `section` and `source_key`. The importer **consumes those columns** (and `evidence-locators.csv` as the parsed form). It does not invent locators from claim text. D029–D031 already `PART_OF` D028 (R186–R188) and D028 `PART_OF` D002 (R182); the importer rewrite is a safety net only and should be a no-op. No `source_url` in the loadable CSVs still points at `file:_raw/…`. Freeze-dependent work on this ADR is **closed**.

---

## ADR-008: Media sensitivity

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** The seed includes 21 images from the case page: a portrait, two site photos, eight jacket photos, and ten photos of a child's remains. CLAUDE.md requires sensitive media to be flagged and hidden by default. The meaning of O001 (LCSO) and O005 (NecroSearch) on media rows, and whether the portrait is sensitive, was open.
- **Decision:**
  1. Media is a separate `:Media` label, never projected by GDS.
  2. The ten files `remains-1.jpg` … `remains-10.jpg` are `sensitive: true`, `sensitivityReason: 'human_remains_minor'`, `displayDefault: 'hidden'`. No thumbnails or previews are generated (including no blurred previews). Reveal is an explicit per-item click-through, audited (who, when). Sensitive media is excluded from exports, share links, and AI or vision pipelines. Captions may be used as text.
  3. The portrait `jaryd-atadero.png` is **shown** (`displayDefault: 'shown'`). It is not marked sensitive. The UI shows a short note that it is a portrait of a child victim (`sensitivityReason` is omitted; a non-blocking `contentNote: 'minor_victim_portrait'` may be stored for the caption).
  4. Site and jacket photos are not sensitive by this rule.
  5. O001 and O005 in `media.csv` stay as **photo credits**: `(:Media)-[:CREDITED_TO {caseId}]->(:Node)`.
- **Consequences:** The API returns only metadata for sensitive files unless the caller passes `reveal=true`. Logs never include file content. Provenance and rights remain undocumented; the files are private research reference only.
- **Amendment (2026-12-04):** The frozen `media.csv` lists 23 files (the original 21 plus `book-p137.jpg` and `book-p138.jpg`, Kindle screenshots of D007). Book pages are not sensitive. If a listed media file is missing on disk, the importer **warns, imports the metadata with `fileMissing: true`, and does not fail the import**. It must not invent a substitute file. (SuperBot reported those two book pages missing; both are present under `seed/atadero/media/` in the frozen tree this proposal was built from. The warn-not-fail rule still stands if they later go missing.)

---

## ADR-009: Private-witness display is role-first, with gated name reveal

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** D002 names group members, trail users and the fishermen. P029 was previously listed under the write-up's pseudonym "Janet"; the official record names her. Living family and private people should appear only in their public or case roles. No addresses, phone numbers or DOBs are stored or shown.
- **Decision:**
  1. Private witnesses show **by role, not by name, by default**. This includes P029 and the other private people named in D002 (hiking-group members, trail users, the fishermen).
  2. Each such node carries:
     - `privacy: 'private_witness'`
     - `legalName` — the name as recorded (not shown by default)
     - `displayName` — a role-first label used as the default wall and inspector title (for example, "hiking-group member, in care of the children")
     - `aliases` — including, for P029, `'Janet'` with `aliasKind: 'pseudonym'` (the name used in the TRE write-up)
     - `nameRevealDefault: false`
  3. The legal name is revealed only after an explicit, per-node action, which is audited. The default payload and search hits must not include `legalName` when reveal is off. After reveal, P029 is shown by her legal name, with a note that the write-up referred to her as "Janet".
  4. Public officials, publicly identified family in their public role, and other public figures are not gated. Living family already marked "public role only" keep `privacy: 'public_role_only'` and still appear only in that role in exports.
  5. The one CSN member whom the seed deliberately leaves unnamed stays unnamed. The importer must not add a name.
  6. Addresses, phone numbers and dates of birth of private people are never imported, stored or displayed. The importer must not read `seed/atadero/_raw/`.
- **Consequences:** API graph payloads use `displayName` for private witnesses. A `revealNames` flag is off by default and is audited when turned on. See seed-mapping.md §7 for the display query.
- **Amendment (2026-12-04, freeze close):** The frozen loadable CSVs already present many private people under role-first `name` values (for example P029 is a role label; the notes keep the TRE pseudonym "Janet" and state that the real name is withheld from loadable files). The importer must **not** re-introduce a withheld legal name from earlier proposal text, prior seed versions, memory, or `seed/atadero/_raw/`. If `name` is already a role label, use it as `displayName` and leave `legalName` empty unless a loadable field provides it. A dedicated `privacy` column is still absent and remains a nice-to-have, not a blocker. The rule itself is unchanged.
- **Amendment (2026-12-04, Mystic, see ADR-016 §7):** Officials and responders named in D002 (P039–P056, P075–P079) show by their recorded name even though their seed notes say "displayed by role only"; P030 shows by name. Private witnesses (P029 and the other private people above) stay role-first. A `privacy` column is still not required.

---

## ADR-010: Source independence, and BOOK and BOOK2 count as one source

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** Corroboration must count independent sources, not evidence rows. Many rows share a source (for example EV001–EV016 are all COL19). `BOOK` and `BOOK2` are two keys in `build.py` for the same book (Allyn's *Missing: When the Son Sets*, D007, different page ranges).
- **Decision:**
  1. Each Evidence row has `sourceKey` (from build.py: `COL19`, `SR`, `BOOK`, `BOOK2`, and so on) and `independenceGroup`. Corroboration, computed on read and never stored over seed values, is a noisy-OR over distinct `independenceGroup`s, using the best reliability in each group.
  2. **`BOOK` and `BOOK2` share an independence group**, `D007`. They count as one independent source.
  3. `Evidence.reliability` (source and claim trust) and link `confidence` (analyst belief) stay separate. Confidence is never overwritten with a derived value.
- **Not decided in this ADR (superseded 2026-12-04):** whether CanAm grouped with Allyn, and whether TRE, TRE1 and TRE2 share a group. Settled in the amendment below and in ADR-012.
- **Consequences:** The corroboration query in seed-mapping.md §4 uses `independenceGroup`.
- **Amendment (2026-12-04, Mystic):**
  1. Corroboration **consumes the seed's `independence_group` column**. It must not hard-code source groups. `BOOK`/`BOOK2` and `TRE`/`TRE1`/`TRE2` are covered by that column (the frozen seed emits `independence_group=BOOK` on all 14 book rows, with `BOOK2` merged away, and `independence_group=TRE` on all 18 TRE/TRE1/TRE2 rows). The only fallback, if the column is missing on a row, is `coalesce(independenceGroup, sourceKey, sourceUrl)`.
  2. CanAm is **not** an independence group. It is an excluded source (ADR-012) and must never enter corroboration.
  3. The frozen seed emits `source_key` and `independence_group`. Freeze-dependent work on this ADR is **closed**.

---

## ADR-011: Drop duplicate DNA-test links R113–R115

- **Status:** Accepted
- **Date:** 2026-12-01 (America/Chicago)
- **Decider:** Mystic
- **Context:** After the book pages were added, the DNA-test sequence was modelled as `TESTED_FIRST` (R358, CBI), `TESTED_SECOND` (R359, Texas / UNT) and `TESTED_THIRD` (R360, Technical Associates). The earlier generic `TESTED` links R113, R114 and R115 have the same endpoints and duplicate those claims.
- **Decision:**
  1. **Drop R113, R114 and R115.** The sequence links R358, R359 and R360 are the keepers.
  2. Until the seed itself removes them, the importer skips creating those three assertions and remaps any `evidence.supports` entry of R113, R114 or R115 to R358, R359 or R360 respectively, so no supporting evidence is lost.
  3. After the freeze, `rel-type-map.csv` and the importer counts will be regenerated without those three rows. No `duplicateOf` property is needed.
- **Consequences:** Pre-freeze relationship counts included R113–R115; post-freeze counts do not.
- **Amendment (2026-12-04, freeze close):** R113, R114 and R115 are **absent** from the frozen seed, as are any `supports` entries pointing at them. The importer skip/remap is a safety net only and should be a no-op. Freeze-dependent work on this ADR is **closed**.

---


## ADR-012: Excluded sources (CanAm must never be used)

- **Status:** Accepted
- **Date:** 2026-12-04 (America/Chicago)
- **Decider:** Mystic
- **Context:** Mystic ruled that CanAm (David Paulides / Missing 411) must never be used as a source. The frozen seed dropped EV041, P027, O013, D014 and R132–R134. Some contradictions that rested only on CanAm are kept visible as withdrawn (ADR-013), and their pairs still refer to the retired evidence id EV041.
- **Decision:**
  1. The wall keeps a case-scoped excluded-source list, starting with CanAm. Matching is case-insensitive on keys, aliases, titles and hostnames:
     - keys and aliases: `CANAM`, `CanAm`, `Missing 411`, `Missing411`, `canammissing`
     - hostnames: `canammissing.com` and subdomains
     - retired seed ids that must not re-enter as usable graph objects: `EV041`, `P027`, `O013`, `D014`, `R132`, `R133`, `R134`
  2. The importer **rejects** any evidence, document, entity or relationship that carries an excluded source key, independence group, URL, title alias, or retired id, and **fails the import** with an exclusion report. It must not silently drop the row and continue, and it must not import the row as usable evidence or a usable node.
  3. The one exception is a **stub** Evidence node for a retired id that a withdrawn contradiction pair still cites (today, EV041). The stub is created by a named query (`importExcludedStubs`) with `excluded: true`, `exclusionReason: 'CANAM'`, `exclusionLabel: 'withdrawn - CanAm only'`. A stub:
     - may be an endpoint of a `CONTRADICTS` / `POSITION_IN` edge for a withdrawn pair
     - must not `SUPPORTED_BY` any Assertion or Node
     - must not enter corroboration or default evidence queries
     - must not be treated as an independent source
  4. Adding or removing an excluded source is a human decision, recorded as an amendment to this list. Reinstating a withdrawn contradiction requires independent, non-excluded evidence (ADR-013).
- **Alternatives considered:** Silently skipping excluded rows was rejected, because a reintroduced CanAm source could vanish without an audit. Deleting withdrawn contradictions that cite EV041 was rejected; Mystic wants them visible as withdrawn.
- **Consequences:** `packages/cypher` gains `EXCLUDED_SOURCES` (or an equivalent `:ExcludedSource` node list), `importExcludedStubs`, and a CI check that no non-stub Evidence, Node or Assertion is backed by an excluded source. See seed-mapping.md §4.1 and §5.2.

---

## ADR-013: Withdrawn contradiction state ("withdrawn - CanAm only")

- **Status:** Accepted
- **Date:** 2026-12-04 (America/Chicago)
- **Decider:** Mystic
- **Context:** After CanAm was excluded (ADR-012), some contradiction topics and some points inside still-open topics rested only on that source. Mystic wants those items to stay visible as `withdrawn - CanAm only`, not hidden or deleted. This amends the state model in ADR-006.
- **Decision:**
  1. Topic `state` and pair `pairState` are `unresolved | narrowed | resolved | withdrawn`. The seed label is kept in `seedStatusLabel` (or the pair's `seedPairState`). Wall mapping: seed `open` → `unresolved` (keep label `open`); seed `withdrawn` → `withdrawn`.
  2. A withdrawn topic or pair carries `withdrawnReason: 'canam_only'` and a display label **"withdrawn - CanAm only"**. Other future reasons may be added; the display label follows the reason.
  3. **Visibility:** withdrawn items stay in the contradictions panel by default. They render as a muted chip with the withdrawn label (same visual weight as a resolved chip, distinct text). They are listed last: unresolved, then narrowed, then resolved, then withdrawn. There is no default filter that hides them.
  4. **No contested badge:** `contestedBadges` includes only `unresolved` and `narrowed` topics. Withdrawn and resolved topics never badge nodes or links. A withdrawn pair inside a still-active topic (C01, C05, C07, C18, C19, C23) is a muted chip on that pair only and does not change the topic's badge.
  5. **Topic roll-up:** if every pair of a topic is withdrawn, the topic itself is `withdrawn`, even when the seed still marks it `active` / `narrowed`. In the frozen seed, C21, C25, C26 and C36 are all `withdrawn` in the seed and the mapping (C21 / CP144 were aligned after the post-freeze seed fix; ADR-016 §9). The roll-up rule still applies if a later seed topic remains `active`/`narrowed` while every pair is withdrawn. Mixed topics keep their non-withdrawn state.
  6. **Analytics, corroboration and GDS** ignore withdrawn pairs and excluded stubs. Link `status` is never changed automatically because a pair was withdrawn.
  7. **Reinstate** is a human, audited transition `withdrawn → unresolved` when independent, non-excluded evidence appears. `unresolved|narrowed|resolved → withdrawn` is also human and audited. Nothing is deleted.
  8. Fully withdrawn topics in this freeze: C21, C25, C26, C36. Withdrawn pairs also appear inside C01, C05, C07, C18, C19 and C23. All 20 withdrawn pairs cite EV041 and are loaded against the EV041 stub (ADR-012).
- **Alternatives considered:** Dropping CanAm-only contradictions was rejected. Treating withdrawn as a synonym of resolved was rejected, because it would imply the underlying claim was settled rather than that the source was excluded.
- **Consequences:** Update `listAllContradictions` (default panel), keep `listUnresolvedContradictions` as the action view (`unresolved` and `narrowed` only), extend `transitionContradictionState` and `checkContradictionIntegrity` to allow `withdrawn`, and sort withdrawn last. Cypher is in seed-mapping.md §5.2.

## ADR-014: Graph wall UI uses React Flow, practicality first

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decider:** Mystic

**Context.** The wall must be interactive and editable by hand (drag, connect, edit nodes and links) with an appealing interface. Candidates were React Flow (xyflow), Sigma.js/graphology and Cytoscape.js. A single case is a few hundred nodes.

**Decision.** Build the main graph wall on **React Flow**. Favor practicality and investigator usability over decoration. A Maltego-style look is fine; a literal corkboard or "wall" theme is optional polish only and must never get in the way of usability.

**Consequences.**
- Nodes are React components (entity cards with type icon, label, status, contested badge and evidence count).
- If performance becomes a real problem on large cases, Cytoscape.js is the fallback; Mystic accepts drawn shapes instead of cards.
- A separate read-only Sigma.js overview view (whole network, community detection overlays) may be added later, reading the same API payload. It is not in scope now.
- The graph payload from the API stays library-agnostic so the view layer can change without schema changes.

---
## Index of earlier questions

| id | topic | ADR | outcome |
|---|---|---|---|
| Q1 | Import confirmed links as confirmed, with sign-off? | ADR-002 | Accepted: yes, with a recorded `SeedImport` sign-off. |
| Q2 | 85-type vocabulary and `qualifier`? | ADR-003 | Accepted. |
| Q3 | Object → Item, with misfits flagged? | ADR-004 | Accepted. |
| Q8 | D002 updates without overwriting Evidence? | ADR-005 | Accepted: append-only; revisions get a new id. |
| Q9 | O001/O005 credits, and the portrait? | ADR-008 | Accepted: credits; portrait shown with a note, not sensitive. |
| Q11 | Drop R113–R115? | ADR-011 | Accepted; **closed at freeze** — those ids are gone from the seed. |
| Q12 | Locator and section columns? | ADR-007 | Accepted; **closed at freeze** — `page_locator`, `section` and `source_key` are present and consumed. |
| Q13 | D029–D031 under D028? | ADR-007 | Accepted; **closed at freeze** — R186–R188 and R182 are in the seed. |
| Q14 | Private witnesses by role or by name? | ADR-009 | Accepted: role first; name reveal gated. Frozen seed withholds many legal names from loadable files; importer must not re-introduce them. |
| Q15 | Badge only what a contradiction concerns? | ADR-006 | Accepted. |
| Q16 | Resolved items as a muted chip, no badge? | ADR-006 | Accepted. Withdrawn uses the same muted-chip treatment, with a withdrawn label (ADR-013). |
| Q17 | Missing evidence rows for C34, C35, C37, C38? | ADR-006 | **Closed at freeze.** EV121–EV128 (and EV129–EV130) are in the seed; all four topics have pairs. |
| Q18 | Inferred pairs (C27, C06, C16)? | ADR-006 | **Closed at freeze.** All inferred pairs are approved and no longer flagged. |
| Q19 | BOOK and BOOK2 as one source? CanAm with Allyn? TRE grouping? | ADR-010, ADR-012 | BOOK grouping accepted and now provided by `independence_group` (BOOK2 merged). TRE, TRE1 and TRE2 share `TRE`. CanAm is excluded, not grouped. |
| Q20 | Is the seed frozen? | — | **Closed.** Frozen as of 2026-12-04. Mapping CSVs regenerated. |

New ADRs of 2026-12-04: **ADR-012** (excluded sources / CanAm) and **ADR-013** (withdrawn contradiction state).

Seed-fix items, rechecked against the frozen seed (not ADRs):

| item | frozen-seed status |
|---|---|
| R134 confirmed on forum-only evidence | **Fixed by exclusion.** R134, EV041 and the other CanAm rows were dropped (ADR-012). |
| Notes in `date` fields (R112, R114, R342, …) | **Fixed.** Relationship `notes` is now its own column (9 rows have notes). Date values are dates, ranges, or circa (`c.2005`, `1999-10-02 to 1999-10-04`, `1999-present`). The importer should accept circa and ranges rather than treat them as notes. |
| Semicolons inside `properties` | **Mostly fixed.** The seed now uses a pipe as the property delimiter. A leftover semicolon key delimiter remains on L003 (`area=…;1999_owners=…`) and a few mixed rows still start a new `key=` after a semicolon (for example P002's `1999=`). The importer should split on pipes first, then on a semicolon that precedes `key=`. |
| `source_key` column | **Fixed.** Emitted, with `independence_group`. |
| Seed contradictions machine-readable | **Fixed.** `contradictions.csv` (40) and `contradiction_pairs.csv` (187) are in the seed and are the source of the regenerated mapping CSVs. |
| `privacy` column | **Still absent.** Role-first names and notes cover the rule for many people; a column would still help. Not a blocker. |
| C21 seed status vs wall state | **Fixed.** The seed's post-freeze fix (2026-12-04) marks C21 `withdrawn`; the mapping rows for C21 / CP144 were aligned on 2026-12-04 and the importer has no override or tolerance any more (ADR-016 §9). |

---

## ADR-015: Neo4j 5.26 Community as the supported baseline (no Enterprise-only features)

- **Status:** Accepted (Mystic, 2026-12-08)
- **Date:** 2026-12-04 (America/Chicago)
- **Decider:** Mystic
- **Context:** `docker/docker-compose.yml` pins `neo4j:5.26-community` (the Neo4j 5 LTS line) with the GDS Community plugin. CLAUDE.md asks for GDS Community algorithms and no Enterprise-only features unless a decision says so, but no ADR fixed the database edition. Several schema features are Enterprise-only: property existence constraints, node and relationship key constraints, and property type constraints. seed-mapping.md (v1 §3, edition note) already assumed required properties would be enforced outside the database.
- **Decision:**
  1. The supported baseline is **Neo4j 5.26 Community** plus **GDS Community**. Everything in `packages/cypher` (migrations, queries, analytics) must run on it.
  2. Migrations use only Community schema features: single and composite property **uniqueness** constraints on nodes and relationships (relationship uniqueness needs 5.7+), and range indexes on node and relationship properties. `(caseId, id)` composite uniqueness implements ADR-001 §5.
  3. **Not used:** property existence constraints, node/relationship key constraints, property type constraints, and other Enterprise-only features (role-based access control, multiple user databases, online backup). Required-ness and property types are enforced in the zod schemas in `packages/shared` and in the named, parameterized queries in `packages/cypher`, which validate input and fail closed before any write.
  4. Cypher may use 5.x syntax available on 5.26 (`COUNT {}` / `COLLECT {}` subqueries, quantified path patterns, `CALL (vars) {}` scope).
  5. Moving to Enterprise, or to a newer major version, needs a later ADR. Enterprise-only constraints may then be added as new migrations, alongside (not instead of) the zod checks.
- **Consequences:** The database will not stop a write that omits a required property; only the query layer does. All business writes must therefore go through the named queries (already a hard rule), and integration tests run against the pinned Community image in CI. `packages/cypher/migrations/001_constraints.cypher` carries a header comment stating this.

---

## ADR-016: Seed import sign-off mechanism, unsigned imports, and import-time inferences

- **Status:** Accepted
- **Date:** 2026-12-04 (America/Chicago)
- **Decider:** Mystic
- **Context:** ADR-002 requires a recorded sign-off before confirmed seed links (and resolved / narrowed contradiction topics) are imported, and says re-imports never overwrite status. It does not say how the sign-off reaches the importer, what happens when it is absent, or how re-imports treat rows imported earlier without one. The importer (`packages/importer`, `pnpm import:atadero`) also has to make choices that no other accepted ADR fixes: entity `status` (seed-mapping §4 marked a reliability rule [PROPOSED]), which people are private witnesses (there is still no `privacy` column, ADR-009 amendment), and how D002 rows without a URL are labelled. Proposed on 2026-12-04; Mystic answered the open questions "Yes to all" the same day, with the changes to §6 and §7 below.
- **Decision:**
  1. **Sign-off input.** `--signed-off-by <name> --signed-off-at <ISO date>` (or `CRW_SEED_SIGNED_OFF_BY` / `CRW_SEED_SIGNED_OFF_AT`; flags win). `signedOffAt` must be a valid date on or after 2026-12-01. It is recorded by `recordSeedSignOff` as `(:SeedImport)` + `(:Case)-[:SIGNED_OFF]->` + an `(:AuditEvent {action: 'seed.sign_off'})`, in the **same transaction** as every imported row. No sign-off file is kept in the repo. The first real import of the frozen seed uses `--signed-off-by Mystic` with `--signed-off-at` on or after 2026-12-01.
  2. **No sign-off: refuse.** Without a sign-off the importer fails closed (exit 2) before any write, because confirmed links and resolved / narrowed contradictions would otherwise be written. Entities never need the sign-off (§6).
  3. **`--without-signoff` (explicit opt-in).** Confirmed links are written as `suggested`; resolved / narrowed topics and pairs as `unresolved`. Each keeps its seed value (`seedStatus`, `seedWallState` / `seedWallPairState`) and carries `signOffPending: true`; settling `RESOLVES` / `NARROWS` edges are not written for pending topics. One `(:AuditEvent {action: 'seed.import_unsigned'})` is recorded. The report lists every downgraded id. Entities are not downgraded (they are all `suggested` anyway).
  4. **No silent upgrade.** A later signed import never changes a pending row's status or state (ADR-002 §5). It records the `SeedImport` and lists the rows as `pendingUpgrades` in the report.
  5. **Drift and import source.** Re-imports compare incoming seed values with what is stored and report `{kind, id, field, stored, incoming}`. They set only `seedDrift: true` (+ `seedDriftAt`) on drifted Nodes, Assertions, Contradictions, pairs and Media; they do **not** rewrite `seed*` fields (stricter than ADR-002 §5, so the next run still shows the drift) and never touch Evidence (ADR-005). `importSource` is the constant `seed/atadero@b110bad` (the frozen seed commit), so shallow CI clones and local checkouts agree; `-dirty` is appended when any of the ten named input files has uncommitted changes against HEAD. One `SeedImport` per `(caseId, importSource)`.
  6. **Entity status (amended by Mystic, 2026-12-04).** Every entity imports as `suggested` (`statusRule: 'import_default_suggested'`); Mystic confirms entities herself. The reliability ≥ 0.6 rule from seed-mapping §4 is dropped. Entity status needs no sign-off, is never downgraded, and is not compared on re-import (after import it belongs to human review). Link statuses are unchanged: confirmed only with the sign-off, `disputed` stays, `speculative` → `suggested`, never `rejected`.
  7. **Witness privacy (ADR-009 amendment, Mystic 2026-12-04; no `privacy` column needed).**
     - **Officials and responders show by legal name** (ADR-009 §4). The 23 people named in D002 as officials or responders (P039–P056, P075–P079) are public even though their seed notes say "displayed by role only": `label` is the recorded name, no `legalName` gate, `privacyBasis: 'official_or_responder_public'`. This is an explicit id list (`PUBLIC_OFFICIALS_RESPONDERS`), not a role-text inference; validation fails if a listed id is not a role-only Person in the seed.
     - **P030** (the Poudre River Resort manager known as "Butch") shows by name. It was never gated; a regression test keeps it that way.
     - **Private witnesses stay role-first.** A Person whose `name` is already a role label (starts with "Witness", equals its `role`, or the notes say the real name is withheld) is `private_witness` with `displayName = label = name` and no `legalName` (P029 and the other hiking-group members, trail users, fishermen, the CSN director and the volunteer: 21 in the frozen seed). Any other Person whose notes say "displayed by role only" is `private_witness` with `displayName` = the first `role` segment and the recorded `name` as the gated `legalName` (none in the frozen seed). `label` equals `displayName` for private witnesses so no default query can leak a legal name.
     - Notes saying "public role only" / "in her role as … only" give `public_role_only` (P003, P005, P006). A pseudonym named in notes (`pseudonym 'Janet'`) becomes an alias.
  8. **D002 rows without a public URL** (`source_key = SR`) get `sourceRef: 'D002'`, `sourceAccess: 'restricted_local'`, `sourceUrl: null`, with the seed text kept as `sourceNote`.
  9. **Seed vs mapping labels.** The stale C21 / CP144 seed labels in `contradiction-topics.csv` / `contradiction-pairs.csv` were aligned with the frozen seed (`withdrawn`). There is no tolerance for stale labels: any disagreement between seed and mapping fails validation.
  10. **Object → Item misfits.** The six ADR-004 flags stay (X007, X008, X010, X013, X017, X019).
- **Consequences:** The import is a single write transaction (all or nothing), followed by `checkAssertionSync`, `checkContradictionIntegrity`, `checkNoExcludedSources` and a database frozen-count check (the report also shows database node statuses). CI imports into `ci-atadero` twice with a CI-only signer and fails if the second run writes anything or reports drift. **Open item:** rows imported with `--without-signoff` stay pending after a later signed import; applying them needs a separate, human, audited transition (bulk "apply sign-off" action or per-row review), which is not built.

---

## ADR-017: Wall layout persistence and hand edits of cards

- **Status:** Accepted
- **Date:** proposed 2026-12-05; accepted 2026-12-07 (America/Chicago)
- **Decider:** Mystic
- **Context:** The React Flow wall (ADR-014) lets investigators drag and pin cards, edit a card's label and notes, and change link status by hand. Positions must survive reloads, per case and per node. CLAUDE.md requires every write to go through the API and named, `caseId`-scoped queries, never to overwrite seed fields, and to audit human decisions. There is no authentication yet.
- **Decision:**
  1. **Layout is view state, stored apart from the entity.** One `(:WallLayout {caseId, nodeId, x, y, pinned, createdAt, updatedAt, updatedBy})` per card per case, attached as `(:Node)-[:HAS_LAYOUT {caseId}]->(:WallLayout)`, unique on `(caseId, nodeId)` (migration `003_wall_layout.cypher`). A drag never touches the `:Node`, its `seed*` fields or its `updatedAt`, and the re-import drift check never sees layout. There is one shared layout per case (no per-user layouts yet). Position saves record `updatedBy` but are not audit events (they are frequent and carry no claim).
  2. **`pinned` is a UI lock:** a pinned card is not draggable and is skipped by "Re-layout". It is not a claim about the entity.
  3. **Initial layout is computed client-side and deterministically** (type zones plus barycentre ordering, `apps/web/src/wall/layout.ts`) for any card without a saved position. It is not stored until a human moves a card or runs Re-layout with an actor set.
  4. **Card edits** (`PATCH /cases/:caseId/nodes/:nodeId`) may change only `label` and investigator notes (`investigatorNotes`, separate from the seed `notes` copy). The first label edit keeps the previous label as `originalLabel`; `seed*` fields, `notes`, `status`, `privacy` and `legalName` are never written. For a private witness the label edit also sets `displayName`, so the role-first title stays the only displayed name (ADR-009, ADR-016 §7). Each edit writes an `(:AuditEvent {action: 'node.card_edit', targetKind: 'Node', actorKind: 'human', actorId, from, to, fields, reason, at})` in the same transaction; `from`/`to` hold the label only, never notes text.
  5. **Link status** changes go only through `changeLinkStatus` (existing status machine, human actor, audited). The API refuses a non-human `actorKind` before the query layer, which refuses again.
  6. **Actor until auth exists:** every write carries an explicit, self-declared `actor` string (non-empty, single line, max 200). It is recorded but is not a security boundary; real authentication and per-user identity are future work.
- **Alternatives considered:** Storing `wallX`/`wallY`/`pinned` on `:Node` (simpler, but mixes view state into the entity, bumps `updatedAt` on every drag and risks colliding with seed drift checks). Per-user layouts (deferred until there is auth). Server-side layout (unnecessary; the client layout is fast and deterministic).
- **Consequences:** `getWallLayout`, `saveWallPositions` (fails closed on unknown node ids, writes nothing), `editNodeCard`, `getNodeDetail`, `getLinkDetail` and `listEvidenceSummaries` are added to `packages/cypher/queries/wall.ts`. The graph payload (`GraphPayload`) is unchanged; layout is a separate read. Test cleanup deletes `:WallLayout` with the other case labels.
- **Acceptance (2026-12-07, Mystic):** accepted as written after the PR #5 review. One shared layout per case for now; per-investigator layouts are deferred until authentication exists. Link status changes now also require a reason for `rejected` / `disputed` (ADR-018 §2).

---

## ADR-018: Entity review status, review reasons and the default wall view

- **Status:** Accepted
- **Date:** 2026-12-07 (America/Chicago)
- **Decider:** Mystic
- **Context:** ADR-016 §6 imports every entity as `suggested` and says Mystic confirms entities herself, but there was no way to do that on the wall. Rejecting or disputing a link took an optional reason, so the audit trail could record a decision without saying why. The wall opened on the whole 238-card graph (fit view), which is hard to read. Mystic accepted four changes in the PR #5 review.
- **Decision:**
  1. **Entity status is human-only and audited.** `changeNodeStatus` (`packages/cypher/queries/nodes.ts`, `POST /cases/:caseId/nodes/:nodeId/status`) uses the same status machine as links (`NODE_STATUS_TRANSITIONS` = `LINK_STATUS_TRANSITIONS`, `evaluateNodeStatusTransition` in `packages/shared/src/rules.ts`): `suggested → confirmed | disputed | rejected`, `confirmed ↔ disputed`, either → `rejected`; `rejected` is terminal; nothing returns to `suggested`; no auto-confirm. Only a human actor may change it: the API refuses `ai` / `analytics` with 403 before the query layer, which refuses again. The status read, the transition check, the `status` / `updatedAt` / `updatedBy` write and an `(:AuditEvent {action: 'node.status_change', targetKind: 'Node', actorKind, actorId, from, to, reason, at})` all happen in one transaction. `seed*` fields, `statusRule`, `notes`, label and privacy are never written; re-imports still do not compare entity status (ADR-016 §6). Node detail returns the entity's audit trail (status changes and card edits).
  2. **Reasons are required to reject or dispute** a link or an entity: trimmed, non-empty, at most 1000 characters, enforced by zod in the API route and again in the shared input schemas used by the query layer (`ChangeLinkStatusInput`, `ChangeNodeStatusInput`). Confirming keeps the reason optional. The reason is stored on the AuditEvent and shown in the detail panel history. Earlier audit rows without a reason stay readable (`reason: null`). The UI shows an inline reason box whose submit stays disabled until a reason is entered.
  3. **Default view focuses the victim.** With no saved viewport (none is stored yet), the wall opens zoomed on Jaryd Atadero (P001, seed `role=victim`) and his direct neighbours over visible links. Because the graph payload carries no role (ADR-014 keeps it unchanged), the client finds him by the case's known victim id and name (`findVictimFocus`, `apps/web/src/wall/focus.ts`) and falls back to fit view if no match. "Fit view" stays one click away and "Focus victim" returns to the default view.
  4. **Collapsible type groups are deferred** to a separate future PR; they are not part of this decision. (Now ADR-019, accepted 2026-12-08.)
- **Consequences:** `AUDIT_ACTIONS` gains `node.status_change`; `NodeDetail` gains `audit`; `LinkAuditEntry` is now an alias of the shared `AuditEntry`. Callers of `changeLinkStatus` that rejected or disputed without a reason now get `VALIDATION_FAILED`. A per-case victim setting (e.g. a `focusNodeId` on `:Case`) would replace the client-side hint if more cases are added; not decided here.

---

## ADR-019: Collapsible type zones on the wall

- **Status:** Accepted
- **Date:** 2026-12-08 (America/Chicago)
- **Decider:** Mystic
- **Context:** The Atadero wall has 238 cards in six type zones (Organizations, People, Events, Locations, Items & vehicles, Documents). ADR-018 §4 deferred collapsible type groups to a separate PR, and Mystic wants them. Two earlier decisions limit what collapsing may do: ADR-006 §8 says unresolved and narrowed contradictions are never hidden and any collapse is user-initiated, and ADR-009 says private witnesses show by role, never by name. ADR-014 keeps the API payload library-agnostic, and ADR-017 makes card positions one shared layout per case.
- **Decision:**
  1. **Web layer only.** Collapse is a view over the unchanged `{nodes, edges}` payload. The API, the queries and the stored layout are not touched. The pure logic is in `apps/web/src/wall/zones.ts` and `mapping.ts` and is unit-tested.
  2. **Zone header:** each zone header shows its name, member count and a collapse/expand toggle. The toggle is a real button with `aria-expanded`, so it works from the keyboard. The toolbar adds **Collapse all** and **Expand all**.
  3. **Group card:** a collapsed zone becomes one compact card in the zone's place, centred on its members' stored positions. It shows the member count, counts by entity status, contested members (unresolved and narrowed), the number of links inside the zone, and how many cards are hidden by a type filter. The card shows the contested badge (red for unresolved, amber for narrowed) when any member, or any link hidden inside the zone, is concerned by a live contradiction. It shows **counts only, never labels**, so an aggregate cannot reveal a private witness's name. Clicking the card or its Expand button expands the zone. Group cards cannot be dragged and are never persisted.
  4. **Bundled edges:** links between two visible cards are drawn as before. Links touching a collapsed zone are replaced by one aggregate edge per (collapsed zone, visible card) pair and one per (collapsed zone, collapsed zone) pair. Each carries a "N links" label (single-link bundles are labelled only when emphasized) and is styled by its strongest status, in the order disputed > confirmed > suggested > rejected, so disputed bundles show amber. A bundle gets a red or amber halo if any of its links is contested. Rejected links are counted only when the rejected filter is on, and type-filtered ends are left out. Links with both ends in the same collapsed zone are dropped from the canvas and counted on the group card. Clicking a bundle expands its collapsed end(s).
  5. **Collapsed contradictions open automatically.** Selecting a contradiction expands every zone holding a concerned node or an endpoint of a concerned link. This is a normal, saved expansion. The contradictions panel is unaffected. Selecting a node or link from the detail or contradictions panel also expands its zone(s), and so does **Focus victim** (for the victim and the focus neighbours it zooms to).
  6. **Search:** zones holding live search hits are drawn open without changing the saved state, so typing a query does not rewrite the user's collapse choices. While a zone is open only for search, its header says "search" and its toggle is disabled. Pressing **Enter** in search keeps those zones open (saved) and zooms to the hits.
  7. **Persistence:** the collapse state is saved per browser and per case in `localStorage` under `crw.wall.collapsedZones.v1:<caseId>`. It is never sent to the API. Missing or corrupt values fall back to all zones expanded, which is also the default. Collapsing only hides cards, so expanding restores the stored or computed positions exactly. Re-layout still works and persists only real cards.
  8. **Initial view:** the victim-focused default (ADR-018 §3) respects a saved collapse state. When the victim's zone is collapsed, the initial fit uses its group card in his place instead of expanding the zone. **Focus victim** expands what it needs.
- **Alternatives considered:** Server-side or per-user collapse state was rejected because there is no auth yet and the state is view-only, not a claim. Compacting the wall horizontally when zones collapse was rejected because it would move other zones' cards and break "expanding restores positions exactly". Auto-expanding and saving on every search keystroke was rejected because a one-letter query would expand most zones permanently.
- **Consequences:** The collapse state is not in the API payload or the shared layout, so two investigators may see different collapse states for the same case. React Flow gets two derived element kinds, `zoneGroup` nodes and `bundle` edges. They are never persisted, never selectable as entities, and the detail panel never fetches them. Measured in headless Chrome on Atadero: collapse-all takes about 25–45 ms to commit and 40–90 ms to paint; expand-all takes about 30–55 ms and 95–160 ms.
- **ADR-006 §8 note:** that ADR says collapse is user-initiated and not remembered as a default. Here a user's collapse choice is remembered per browser, but nothing is collapsed by default. Contested items stay flagged on the group card, and selecting any contradiction expands what it concerns. Confirmed by Mystic on acceptance (below).
- **Acceptance (2026-12-08, Mystic):** Mystic merged PR #6 and accepted this ADR, deciding two points:
  1. **ADR-006 §8 reading confirmed.** Remembering a user's own collapse choices per browser, with nothing ever collapsed by default, fits ADR-006 §8: every collapse is user-initiated, and the default stays all zones expanded.
  2. **Group-card contested badge keeps counting hidden links.** The badge on a group card counts contested links hidden inside the collapsed zone (both ends in it), as well as contested members, as in §3.

  The other points in this ADR stand as written and were not reopened: Enter in search saving the expansion (§6), the initial victim view respecting a saved collapse (§8), not compacting the wall when zones collapse, and no per-investigator collapse state until auth exists.
