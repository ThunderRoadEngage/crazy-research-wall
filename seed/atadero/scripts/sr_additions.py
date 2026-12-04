# Sheriff's report (D002) additions. Exec'd by build.py before writing.
# Source: user-provided LCSO public-release file (transcription 95 pp; scan 109 pp).
# Page cites "D002 p.N" = transcription PDF page; "D002 scan p.N" = scan PDF page.
# PRIVACY: no addresses, phones, DOBs, SSNs or DL numbers of private people are recorded here.
S['SR'] = ("LCSO case report 99-09573 (missing person) with Emergency Services report 99-06-59, supplements, CBI lab reports and statements - PUBLIC RELEASE copy provided by user (transcription checked against scan)",
           "user-provided LCSO public-release copy (no public URL; not in the load set)", "1999-10-02 to 2006-05-08", "official", 0.9)
SRW = 0.7   # what a witness told deputies (statement, not established fact)
SRT = 0.6   # contested claim recorded in the report (e.g. a tracker's opinion)

def getE(i): return next(e for e in E if e[0]==i)
def setE(i, name=None, props=None, notes=None):
    e=getE(i)
    if name is not None: e[2]=name
    if props is not None: e[3]=normalize_props(props)
    if notes is not None: e[4]=notes
def setR(rid, status=None, conf=None, date=None, notes=None):
    r=next(x for x in R if x[0]==rid)
    while len(r)<8: r.append("")
    if status is not None: r[5]=status
    if conf is not None: r[6]=conf
    if date is not None: r[4]=date
    if notes is not None: r[7]=notes

# ---------- updates to existing entities
setE("D002","LCSO case report 99-09573 (Sheriff's report, public release; includes ES 99-06-59)",
     "case=99-09573;related_case=99-06-59 (Emergency Services search/rescue);incident_type=MISSING PERSON;occurred=1999-10-02 11:30;reported=14:19;lead=Inv. M. Rairdon;closed=2004-12-20 (information report);pages=95 transcription / 109 scan",
     "User-provided. Transcription is main text; key facts checked against scan (see README). PII of private people deliberately excluded.")
setE("P016","Witness – fisherman A (last known to see Jaryd)","role=fisherman;one of two fishermen last known to see Jaryd","Named in the Sheriff's report (D002 pp.2,13,36-40); news called the fishermen unidentified. Assessed credible, no criminal involvement (D002 p.40). Displayed by role only.")
setE("P017","Witness – fisherman B (last known to see Jaryd)","role=fisherman;one of two fishermen last known to see Jaryd","Named in the Sheriff's report (D002 pp.2,13,36-40). Displayed by role only.")
setE("P029","Witness – group member made responsible for the children","role=Christian Singles Network member;made responsible for Jaryd and his sister by his father on 1999-10-02 (D002 pp.4,63)","TRE uses the pseudonym 'Janet'. Real name withheld from loadable files. Displayed by role only.")
setE("P028","Rod 'Seaux' Larreau","role=tracker, Universal Tracking Services (1999 search)","Named in D002 as ROD LARREAU / 'SEAUX' / LAREAUX (pp.55-56,67,72-75). Army Ranger background per TRE only.")
setE("P007","Gary (Gareth) Watts","role=hiker who found clothing 2003-06-04;from=Fort Collins","Legal name GARETH WATTS in D002 (pp.33-36; confirmed on scan); 'Gary' in news and in Osborne's use.")
setE("P030","Resort manager ('Butch' per TRE)","role=Poudre River Resort manager","D002 does not name who placed the first call to the Sheriff (see C27).")
setE("P009","Bill (W.) Nelson","role=LCSO Lt., Emergency Services; Incident Commander 1999-10-02 to 10-04; Major by 2003","D002 99-06-59 report author (pp.47-59).")
setE("P013","Mark Sheets","role=LCSAR SAR manager; flight observer injured in crash 1999-10-03","")
setE("L005","Clothing recovery site (talus slope)","trail_distance=approx 1.25 mi then 0.12 mi east up slope (D002 p.35)|elevation=approx 9,160 ft (p.35)|distance_from_lsp=approx 1,050 ft (p.88)|left_trail=just past camp marker 2 (p.42, Osborne p.82) or right of Camp 1 (Watts p.84)","GPS taken 2003-06-06 by Sgt Cook and Maj. Nelson (p.35); coordinates not in the release.")
setE("L006","Remains recovery site","distance_from_clothing=approx 150 ft (D002 p.88)","Skull cap and molar found 2003-06-14 by LCSAR members (p.88; scan p.101).")
setE("L007","Helicopter crash site (on trail approx 1/4 mi north of campsite #1)","crash=1999-10-03|time_nelson=15:30|time_root=15:20","D002 p.52; confirmed on scan p.53.")
setE("L004","Camp 2 marker area (last-seen point, LSP)","utm=324966 (ES clue log, D002 p.58)|flagged_by=P062","Fishermen's last sighting and scream area per clue log.")
setE("X001","Child's tennis shoes, white with blue trim (pair)","found=2003-06-04;brand='2XS Sport' (CBI form);size='11 1/2' (child) per D002 pp.41,89;father described Wal-Mart 'Tarzan' style (p.52);1999 description 'size child's 10' (p.48)","See C29.")
setE("X002","Fleece pullover, brown/buckskin with southwestern pattern","found=2003-06-04|label='Capet Club' per CBI form (p.89)|condition=holes|lab_note=CBI: damage not consistent with torn fabric (p.91)","1999 descriptions: 'yellow and grey southwest design' (p.22), 'brownish yellow southwest fleece' (p.48).")
setE("X003","Blue sweatpants with red cuff","found=2003-06-04;one leg missing (p.42);white substance unidentified (p.91)","1999 descriptions said grey sweat pants (pp.22,48); see C28.")
setE("X006","Hairs on clothing and skull cap (CBI packets #2 human, #3 non-human)","analyzed_by=CBI (S. Murphy, completed 2003-06-20)","CBI: Caucasian head hairs and fragments, and hairs of non-human origin; species not identified in D002 (pp.45,91; scan p.93).")
setE("X005","Molar (tooth)","found=2003-06-14;root broken off, appeared to have no marrow (D002 p.43)","CBI: DNA mixture below interpretation criteria (p.93).")
setE("D009","CBI lab reports (D99-3870 hairs/serology; M03-0413 DNA)","","Included in D002 (pp.85-94; scan pp.93-95,103). Electropherograms sent to Allyn 2006 (p.47).")

# ---------- new documents (report sections)
docs = [
 ("D015","LCSO 99-09573 original report (Inv. M. Rairdon #8809)","approved=2000-06-26;pp=1-16","Witness list and 1999-10-02/05 interviews."),
 ("D016","LCSO 99-09573.S01 (Inv. R. Russell #8005)","dated=1999-10-15;pp=16-20","Re-interviews."),
 ("D017","LCSO 99-09573.S02 (Inv. R. Russell)","dated=1999-10-21;p=20","Trail user's (P067) note left on the fishermen's car."),
 ("D018","LCSO 99-09573.S03 (Deputy E.J. Fawcett #8406)","dated=1999-10-31;pp=21-26","First deputy on scene; bloodhound; black cloth."),
 ("D019","LCSO 99-09573.S04 (Rairdon)","dated=2000-06-19;p=27","Status changed to information report; case in suspense."),
 ("D020","LCSO 99-09573.S05 (Rairdon)","dated=2000-09-18;pp=28-29","Hinton interview; CSN tip checked and cleared."),
 ("D021","LCSO 99-09573.S06-.S08 (Rairdon) NCMEC lead referrals","dated=2002-06-24, 2003-01-22, 2003-05-09;pp=30-32","Leads referred to NJ, VA and UT agencies."),
 ("D022","LCSO 99-09573.S09 (Inv. J. Sullivan #0005)","dated=2003-06-05;pp=33-35","Clothing report and 2003-06-06 site visit."),
 ("D023","LCSO 99-09573.S10 (Inv. K. Maul #9109)","dated=2003-06-11;pp=36-40","Fishermen interviews of 1999-10-04/05."),
 ("D024","LCSO 99-09573.S11 (Cpl. D. Gilliam #8728)","dated=2003-06-19;pp=41-43","Clothing collection; remains handling; CBI delivery."),
 ("D025","LCSO 99-09573.S12/.S15 (Rairdon) CBI submittal and results","dated=2003-06-17, 2003-07-14;pp=44-45",""),
 ("D026","LCSO 99-09573 supplement 0014 - case disposition","approved=2004-12-20;pp=45-46","DNA summary, manner/cause, NCIC deletion, closure (scan p.47)."),
 ("D027","LCSO 99-09573 supplement re electropherograms","dated=2006-05-08;pp=46-47",""),
 ("D028","LCSO Emergency Services report 99-06-59 (Lt. W. Nelson #7905)","dated=1999-11-17;approved=2000-02-16;pp=47-59","Search narrative and Landmark/Clue Log with UTM refs (pp.57-58)."),
 ("D029","LCSO 99-06-59.S01 (ES Specialist R. Root #9324)","pp=59-63","Crash triage; Lama flight; river search."),
 ("D030","LCSO 99-06-59.S02 (Cpl. D. Griffith #8527)","approved=1999-12-07;pp=63-69","Re-interviews; IC from 10/5. Cited by TRE1."),
 ("D031","LCSO 99-06-59.S03 (ES Specialist J. Lynxwiler #9216)","approved=2000-02-10;pp=70-80","Dive/ops chief narrative. Transcription header wrongly repeats Griffith; scan p.72 shows .S03/Lynxwiler."),
 ("D032","Voluntary written statements of Rob Osborne and Gareth Watts","dated=2003-06-05;pp=82-84",""),
 ("D033","LCSO letter to CBI, 2nd submittal (Inv. Rairdon)","dated=2003-06-17;p=88",""),
 ("D034","CBI lab report D99-3870 hairs & fibers (S. L. Murphy)","completed=2003-06-20;pp=91-92 (scan p.93)",""),
 ("D035","CBI lab report M03-0413 DNA (K. L. Humphreys)","completed=2003-10-24 (scan; transcription says Oct 21);pp=93-94 (scan p.95)",""),
 ("D036","CBI lab report D99-3870 scat hairs (S. L. Murphy)","completed=1999-11-16;scan p.103 only","Not in transcription."),
 ("D037","LCSO news release: CBI issues results of DNA tests on human remains","dated=2003-10-24;scan p.101 only","Not in transcription."),
]
for d in docs: ent(d[0],"Document",d[1],d[2],d[3])

# ---------- new people (names only as in D002, in role)
ppl = [
 ("P039","Michael Rairdon","role=LCSO investigator #8809; case lead 99-09573"),
 ("P040","R. Russell","role=LCSO investigator #8005"),
 ("P041","Earl J. Fawcett","role=LCSO deputy #8406; first deputy on scene 1999-10-02"),
 ("P042","J. Sullivan","role=LCSO investigator #0005; took clothing report 2003-06-05"),
 ("P043","K. Maul","role=LCSO investigator #9109; interviewed fishermen 1999"),
 ("P044","Dan Gilliam","role=LCSO corporal/criminalist #8728; evidence collection 2003"),
 ("P045","Bob (R.) Root","role=LCSO Emergency Services Specialist #9324"),
 ("P046","Don Griffith","role=LCSO corporal/ES #8527; Incident Commander from 1999-10-05"),
 ("P047","J. (Jim) Lynxwiler","role=LCSO Emergency Services Specialist #9216; dive strike team leader / operations chief"),
 ("P048","Roger Weir","role=LCSAR SAR manager 1999"),
 ("P049","Craig Krumwiede","role=lion tracker brought in by DOW 1999-10-06/07"),
 ("P050","Dave Clarkson","role=DOW official 1999"),
 ("P051","Jim Jackson","role=DOW officer 1999"),
 ("P052","Al Nelson","role=Jefferson County deputy; bloodhound/cadaver dog handler 1999"),
 ("P053","Sheri L. Murphy","role=CBI laboratory agent/criminalist"),
 ("P054","Kevin L. Humphreys","role=CBI laboratory agent-in-charge (DNA)"),
 ("P055","Dianne Fairman","role=Larimer County Coroner's investigator 2003"),
 ("P056","Doug Grimm","role=LCSAR member 1999"),
 ("P057","Witness – hiking group member A (lead group)","role=hiking group member 1999-10-02 (lead group)"),
 ("P058","Witness – hiking group member B (lead group)","role=hiking group member 1999-10-02 (lead group)"),
 ("P059","Witness – hiking group member C (lead group)","role=hiking group member 1999-10-02 (lead group)"),
 ("P060","Witness – hiking group member D","role=hiking group member 1999-10-02"),
 ("P061","Witness – hiking group member E","role=hiking group member 1999-10-02"),
 ("P062","Witness – hiking group member F (informal leader)","role=hiking group member 1999-10-02;described as informal leader"),
 ("P063","Witness – hiking group member G","role=hiking group member 1999-10-02"),
 ("P064","Witness – hiking group member H","role=hiking group member 1999-10-02"),
 ("P065","Witness – hiking group member I","role=group member 1999-10-02"),
 ("P066","Witness – hiking group member J (did not hike)","role=group member 1999-10-02 (did not hike per D002 p.11)"),
 ("P067","Witness – trail user (fisher/runner)","role=trail user 1999-10-02 (fisher/runner);left a note on the fishermen's car"),
 ("P068","Witness – trail user (met the father on the trail)","role=trail user 1999-10-02;met the father on the trail"),
 ("P069","Witness – trail user (hiked with a dog) A","role=trail user 1999-10-02 (hiked with a dog);listed witness"),
 ("P070","Witness – trail user (hiked with a dog) B","role=trail user 1999-10-02 (hiked with a dog);listed witness"),
 ("P071","Witness – trail user (searched with a dog)","role=trail user 1999-10-02;searched with a dog"),
 ("P072","Witness – trail user (fishing)","role=trail user 1999-10-02 (fishing)"),
 ("P073","Director, Christian Singles Network","role=director, Christian Singles Network"),
 ("P074","Witness – volunteer who turned in a black cloth","role=volunteer who turned in a black cloth 1999-10-30"),
 ("P075","Kyle Vandegraf","role=USAF flight surgeon; injured in crash 1999-10-03"),
 ("P076","Joe Alcraft","role=USAF pilot; injured in crash 1999-10-03"),
 ("P077","Larry Mason","role=EMT aboard USAF helicopter; injured 1999-10-03"),
 ("P078","Sean Stevens","role=USAF co-pilot; injured in crash 1999-10-03"),
 ("P079","Robert Cook","role=LCSO sergeant; took GPS at clothing site 2003-06-06"),
]
for p in ppl: ent(p[0],"Person",p[1],p[2],"Named in the Sheriff's report (D002); displayed by role only in loadable files. No personal identifiers recorded.")

orgs = [
 ("O020","Universal Tracking Services","role=volunteer tracking group 1999"),
 ("O021","Tom Brown-affiliated tracking team (New Jersey)","role=trackers on site 1999-10-11 to 10-13"),
 ("O022","Jefferson County Sheriff's Office","role=bloodhound/cadaver dog team 1999"),
 ("O023","Larimer County Dive Rescue Team (LCDRT)","role=river search 1999"),
 ("O024","Air Force Rescue Coordination Center (AFRCC)","role=helicopter request 1999-10-02"),
 ("O025","National Center for Missing & Exploited Children (NCMEC)","role=case entry and lead referrals"),
]
for o in orgs: ent(o[0],"Organization",o[1],o[2],"")

ent("L022","Location","May Creek Bridge","on=Big South Trail|searched_to=1999-10-02 by group members","D002 pp.7,22.")
ent("L023","Location","Boulder field (approx 200 yd upstream of campsite #5)","bloodhound_scent=pooled 1999-10-08|cadaver_dog_interest=yes","D002 pp.25,57,71.")
ent("L024","Location","Larreau 'encounter zone' (east slope, between campsite #1 and trailhead/ICP)","utm=332967 (clue log, p.58)|above_lsp=approx 1,200 ft (p.67)|slope=65% (p.75)","Downstream of crash site per Lynxwiler (p.74).")
ent("L025","Location","West-bank flood plain across from campsite #2","area=approx 5 acres (D002 p.77)","Area of Tom Brown trackers' claimed prints.")

ent("E029","Event","Bloodhound 'Emily' trail and river alerts (1999-10-08)","handler=Al Nelson (Jefferson Co.)","D002 pp.24-25.")
ent("E030","Event","Larreau track claim and DOW re-examination (1999-10-05/06)","","D002 pp.55-56,67,74-75.")
ent("E031","Event","Tom Brown-affiliated trackers' west-bank print claim (1999-10-12/13)","","D002 pp.68,77-78.")
ent("E032","Event","Black cloth turned in (1999-10-30) - not Jaryd's","","D002 pp.25-26.")
ent("E033","Event","Animal scat collected and analyzed (1999-10-07, 10-30; CBI 1999-11-16)","","D002 pp.76,80,85; scan p.103.")
ent("E034","Event","Case changed to information report, in suspense (2000-06-19)","","D002 p.27.")
ent("E035","Event","NCMEC lead referrals (2002-2003)","","D002 pp.30-32.")
ent("E036","Event","CBI hair/serology analysis (completed 2003-06-20)","","D002 pp.45,91-92.")
ent("E037","Event","Case disposition and closure (2004-12-20); NCIC entry deleted 2004-12-14","","D002 pp.45-46; scan p.47.")
ent("E038","Event","Electropherograms requested and mailed to Allyn (2006-05)","","D002 pp.46-47.")
ent("E039","Event","Family escorted to last-seen point (1999-10-05)","","D002 p.55.")
ent("E040","Event","Final river search (1999-10-22)","","D002 pp.63,79.")
ent("E041","Event","Trail user's note on the fishermen's car (1999-10-02)","","D002 pp.15,20.")

ent("X014","Object","Scent articles (1999; first set probably contaminated)","","D002 p.55: underwear used was actually the father's; new items obtained.")
ent("X015","Object","Black cloth (section of a man's black T-shirt)","found=1999-10-30 near Hwy 14 bridge culvert","Not Jaryd's per family member (D002 p.25).")
ent("X016","Object","White substance on sweatpants","","CBI: not chemically consistent with waistband elastic or shoe trim; not identified (D002 pp.45,91-92).")
ent("X017","Object","Animal scat samples (1999)","","Hairs from scat: all non-human (CBI 1999-11-16, scan p.103).")
ent("X018","Object","Child's socks found on riverbank (1999-10-04)","","Turned over to investigations; no stated link to Jaryd (D002 p.73).")
ent("X019","Object","Bloodhound 'Emily' (Jefferson Co. SO)","","Search dog.")
ent("X020","Object","CBI DNA electropherograms","","Sent by CBI 2006-05-04; mailed to Allyn 2006-05-08 (D002 p.47).")

# ---------- relationships
n = {}
def R_(k,*a): n[k]=rel(*a); return n[k]
n["lcso_d2"]=r_lcso; setR(r_lcso,date="1999-2006")
# D029-D031 are ES supplements: nest under D028 (the 99-06-59 parent), which itself is under D002.
_es_children=("D029","D030","D031")
for d in [x[0] for x in docs if x[0] not in ("D034","D035","D036")+_es_children]:
    R_("part_"+d,d,"D002","PART_OF","","confirmed",0.98)
for d in _es_children:
    R_("part_"+d,d,"D028","PART_OF","","confirmed",0.98)
for d in ("D034","D035","D036"):
    R_("cbi_"+d,"O006",d,"AUTHORED","","confirmed",0.95); R_("part_"+d,d,"D002","PART_OF","","confirmed",0.95)
R_("tre_cites_s02","D012","D030","CITES","","confirmed",0.9)
auth = [("P039","D015"),("P040","D016"),("P040","D017"),("P041","D018"),("P039","D019"),("P039","D020"),("P039","D021"),
        ("P042","D022"),("P043","D023"),("P044","D024"),("P039","D025"),("P039","D026"),("P039","D027"),("P009","D028"),
        ("P045","D029"),("P046","D030"),("P047","D031"),("P039","D033"),("P053","D034"),("P054","D035"),("P053","D036"),("P018","D037")]
for a,d in auth: R_("auth_"+d+a,a,d,"AUTHORED","","confirmed",0.95)
R_("osb_st","P008","D032","GAVE_STATEMENT","2003-06-05","confirmed",0.95)
R_("wat_st","P007","D032","GAVE_STATEMENT","2003-06-05","confirmed",0.95)
for p in ("P039","P040","P041","P042","P043","P044","P045","P046","P047","P079"): R_("emp_"+p,p,"O001","EMPLOYED_BY","","confirmed",0.95)
for p in ("P048","P056"): R_("sar_"+p,p,"O002","MEMBER_OF","1999","confirmed",0.9)
for p in ("P050","P051"): R_("dow_"+p,p,"O004","EMPLOYED_BY","1999","confirmed",0.9)
R_("krum","P049","E030","ASSESSED","1999-10-06","confirmed",0.9)
R_("krum2","P049","O004","ASSISTED","1999-10","confirmed",0.85)
R_("anel","P052","O022","EMPLOYED_BY","1999","confirmed",0.9)
R_("anel2","P052","X019","HANDLED","1999-10-08","confirmed",0.9)
R_("emily","X019","E029","PARTICIPATED_IN","1999-10-08","confirmed",0.9)
R_("emilyloc","E029","L023","OCCURRED_AT","1999-10-08","confirmed",0.85)
R_("jeffco","O022","E007","ASSISTED","1999-10","confirmed",0.95)
for p in ("P053","P054"): R_("cbi_"+p,p,"O006","EMPLOYED_BY","","confirmed",0.95)
R_("fair","P055","O007","EMPLOYED_BY","2003","confirmed",0.95)
R_("fair2","P055","X004","HELD_CUSTODY_OF","2003-06-16","confirmed",0.9)
R_("gil_x","P044","E015","COLLECTED_EVIDENCE_IN","2003-06-06","confirmed",0.95)
R_("gil_cbi","P044","O006","DELIVERED_EVIDENCE_TO","2003-06-17","confirmed",0.9)
R_("sul","P042","E015","PARTICIPATED_IN","2003-06-05/06","confirmed",0.95)
R_("cook","P079","L005","RECORDED_GPS_OF","2003-06-06","confirmed",0.9)
R_("nel_gps","P009","L005","RECORDED_GPS_OF","2003-06-06","confirmed",0.9)
R_("fawc","P041","E007","SEARCHED","1999-10-02","confirmed",0.95)
R_("fawc2","P041","P016","LOCATED","1999-10-02","confirmed",0.85)
R_("maul","P043","P016","INTERVIEWED","1999-10-04","confirmed",0.95)
R_("maul2","P043","P017","INTERVIEWED","1999-10-05","confirmed",0.95)
n["fishE3"]=r_fishE; setR(r_fishE,"confirmed",0.9); setR(r_fishE2,"confirmed",0.9)
R_("root","P045","E008","RESPONDED_TO","1999-10-03","confirmed",0.95)
R_("root2","P045","E040","LED","1999-10-22","confirmed",0.9)
R_("lynx","P047","O023","LED","1999-10","confirmed",0.9)
R_("lcdrt","O023","E007","SEARCHED","1999-10","confirmed",0.95)
R_("lcdrt2","O023","E040","SEARCHED","1999-10-22","confirmed",0.95)
R_("grif","P046","E007","IN_CHARGE_OF","1999-10-05 to 10-08","confirmed",0.95)
R_("weir","P048","E039","ESCORTED","1999-10-05","confirmed",0.9)
R_("nel_esc","P009","E039","ESCORTED","1999-10-05","confirmed",0.9)
R_("fam_esc","P002","E039","PARTICIPATED_IN","1999-10-05","confirmed",0.9)
R_("esc_loc","E039","L004","OCCURRED_AT","1999-10-05","confirmed",0.9)
R_("afrcc","O024","E007","ASSISTED","1999-10-02/03","confirmed",0.9)
for p in ("P075","P076","P077","P078"): R_("crash_"+p,p,"E008","INJURED_IN","1999-10-03","confirmed",0.9)
for p in ("P075","P076","P078"): R_("af_"+p,p,"O008","MEMBER_OF","1999","confirmed",0.85)
R_("seaux_org","P028","O020","MEMBER_OF","1999","confirmed",0.9)
R_("seaux_ev","P028","E030","REPORTED","1999-10-05","confirmed",0.9)
R_("seaux_loc","E030","L024","OCCURRED_AT","1999-10-05/06","confirmed",0.85)
R_("grimm","P056","E030","PARTICIPATED_IN","1999-10-06","confirmed",0.9)
R_("lynx_e30","P047","E030","ASSESSED","1999-10-06","confirmed",0.9)
R_("dow_e30","O004","E030","ASSESSED","1999-10-06","confirmed",0.9)
R_("e30_e9","E030","E009","PART_OF","1999-10","confirmed",0.9)
R_("tb","O021","E031","REPORTED","1999-10-12","confirmed",0.9)
R_("tbloc","E031","L025","OCCURRED_AT","1999-10-12/13","confirmed",0.9)
R_("tb2","P047","E031","ASSESSED","1999-10-13","confirmed",0.9)
R_("tbP","X013","E031","RELATED_TO","1999-10","speculative",0.3)
R_("rest","P074","E032","REPORTED","1999-10-30","confirmed",0.9)
R_("rest2","X015","E032","SUBJECT_OF","1999-10-30","confirmed",0.9)
R_("rest3","X015","P001","NOT_BELONGING_TO","1999-10-30","confirmed",0.8)
R_("scat","X017","E033","SUBJECT_OF","1999","confirmed",0.95)
R_("scat2","O006","E033","ANALYZED","1999-11-16","confirmed",0.95)
R_("scat3","P056","X017","COLLECTED","1999-10-30","confirmed",0.9)
R_("scat4","P047","X017","COLLECTED","1999-10-07","confirmed",0.9)
R_("susp00","P039","E034","RECORDED","2000-06-19","confirmed",0.95)
R_("ncmec","O025","E035","REFERRED_LEADS_IN","2002-2003","confirmed",0.95)
R_("ncmec2","O025","E001","LISTED","1999","confirmed",0.9)
R_("hair_ev","O006","E036","CONDUCTED","2003-06-20","confirmed",0.95)
R_("hair_x","X006","E036","SUBJECT_OF","2003","confirmed",0.95)
R_("ws","X016","X003","FOUND_ON","2003","confirmed",0.95)
R_("ws2","X016","E036","SUBJECT_OF","2003","confirmed",0.95)
R_("hair_m","P053","E036","CONDUCTED","2003-06","confirmed",0.95)
R_("dna_h","P054","E018","CONDUCTED","2003-10","confirmed",0.95)
R_("close","O001","E037","RECORDED","2004-12-20","confirmed",0.98)
R_("close2","O007","E037","RULED_MANNER_IN","2004","confirmed",0.9)
R_("close3","E037","D026","DOCUMENTED_IN","2004-12-20","confirmed",0.98)
R_("ep","P002","E038","REQUESTED","2006-05","confirmed",0.95)
R_("ep2","O006","X020","SENT","2006-05-04","confirmed",0.95)
R_("ep3","X020","E038","SUBJECT_OF","2006-05","confirmed",0.95)
R_("scent","X014","E007","USED_IN","1999-10","confirmed",0.9)
R_("socks","X018","L008","FOUND_AT","1999-10-04","confirmed",0.85)
R_("socks2","P047","X018","FOUND","1999-10-04","confirmed",0.9)
R_("horn","P067","E041","PARTICIPATED_IN","1999-10-02","confirmed",0.85)
R_("horn2","P067","E007","REPORTED_TO_SHERIFF","1999-10-02","speculative",0.4)
R_("bauer","P068","P002","MET_WITH","1999-10-02","confirmed",0.7)
R_("hint","P071","E005","ASSISTED","1999-10-02","confirmed",0.7)
R_("hint2","P072","E002","WITNESS_TO","1999-10-02","confirmed",0.6)
R_("stoner","P069","E002","WITNESS_TO","1999-10-02","confirmed",0.6)
R_("kraus","P070","E002","WITNESS_TO","1999-10-02","confirmed",0.6)
R_("lw","P073","O003","LEADS","1999","confirmed",0.9)
R_("rest_mem","P074","E007","VOLUNTEERED_IN","1999-10","confirmed",0.8)
R_("bridge","L022","L001","ON","","confirmed",0.95)
R_("bf","L023","L001","NEAR","","confirmed",0.9)
R_("enc","L024","L001","NEAR","","confirmed",0.9)
R_("wb","L025","L008","ACROSS","","confirmed",0.9)
R_("jan_search","P029","L022","SEARCHED_TO","1999-10-02","confirmed",0.8)
for p in ("P057","P058","P059","P060","P061","P062","P063","P064"):
    R_("hike_"+p,p,"E002","PARTICIPATED_IN","1999-10-02","confirmed",0.9)
for p in ("P065","P066"): R_("grp_"+p,p,"O003","MEMBER_OF","1999","confirmed",0.75)
R_("wd_flag","P062","L004","FLAGGED","1999-10-02","confirmed",0.9)
R_("wd_scream","P062","E004","REPORTED","1999-10-02","confirmed",0.85)
R_("jan_scream","P029","E004","REPORTED","1999-10-02","confirmed",0.8)

# ---------- updates to existing relationships (status/confidence after D002)
setR(r_janet,"confirmed",0.85); setR(r_janet2,"confirmed",0.85)
setR(r_falls,"confirmed",0.85)
setR(r_fish1,"confirmed",0.9); setR(r_fish2,"confirmed",0.9)
setR(r_lastloc,"confirmed",0.8)
setR(r_rep,"disputed",0.45)
setR(r_seaux,"confirmed",0.9); setR(r_seaux2,"disputed",0.2)
setR(r_trk2,"confirmed",0.85); setR(r_trk3,"disputed",0.15); setR(r_trk4,"confirmed",0.95)
setR(r_access,"disputed",0.3); setR(r_comm,"disputed",0.4)
setR(r_dna1,"confirmed",0.95); setR(r_dna4,"confirmed",0.95); setR(r_mix,"confirmed",0.9)
setR(r_x4id,"confirmed",0.8,"2003-10-24",notes="CBI 88.6% exclusion, one locus; coroner ruling by 2004-12-20. Later updated from the book.")
setR(r_hair2,"confirmed",0.95); setR(r_lcso,"confirmed",0.98,"1999-2006")
setR(r_nelson,"confirmed",0.95,"1999-10-02 to 1999-10-04",notes="Incident commander (IC)."); setR(r_sheets,"confirmed",0.95)
setR(r_srch3,"confirmed",0.95); setR(r_srch4,"confirmed",0.95); setR(r_crashloc,"confirmed",0.95)
setR(r_mv,"speculative",0.3)
setR(r_lama,"confirmed",0.9); setR(r_lamao,"confirmed",0.9)

# ---------- evidence (D002 page cites)
def evs(claim, sup, rel_override=None): ev(claim, sup, 'SR', rel_override)
evs("D002 p.1: LCSO case 99-09573, MISSING PERSON, place Highway 14 MM 76; occurred 1999-10-02 11:30, reported 14:19, deputy arrived 14:53; cross-referenced to Emergency Services case 99-06-59. Report approved 2000-06-26 (Inv. M. Rairdon).",
    ["D002","D015","P039",n["lcso_d2"],n["part_D015"],n["auth_D015P039"],n["emp_P039"]])
evs("D002 pp.16-32: supplements .S01-.S08 by Inv. R. Russell (10/15/99, 10/21/99), Deputy E.J. Fawcett (10/31/99) and Inv. Rairdon (6/19/00, 9/18/00, 6/24/02, 1/22/03, 5/9/03).",
    ["D016","D017","D018","D019","D020","D021","P040","P041",n["part_D016"],n["part_D017"],n["part_D018"],n["part_D019"],n["part_D020"],n["part_D021"],
     n["auth_D016P040"],n["auth_D017P040"],n["auth_D018P041"],n["auth_D019P039"],n["auth_D020P039"],n["auth_D021P039"],n["emp_P040"],n["emp_P041"]])
evs("D002 pp.33-47: supplements .S09 (Inv. J. Sullivan, 6/5/03), .S10 (Inv. K. Maul, 6/11/03), .S11 (Cpl. D. Gilliam, 6/19/03), .S12/.S15 (Rairdon, 6/17/03, 7/14/03), supplement 0014 (approved 12/20/2004) and a 5/8/2006 supplement.",
    ["D022","D023","D024","D025","D026","D027","P042","P043","P044",n["part_D022"],n["part_D023"],n["part_D024"],n["part_D025"],n["part_D026"],n["part_D027"],
     n["auth_D022P042"],n["auth_D023P043"],n["auth_D024P044"],n["auth_D025P039"],n["auth_D026P039"],n["auth_D027P039"],n["emp_P042"],n["emp_P043"],n["emp_P044"]])
evs("D002 pp.47-80: Emergency Services report 99-06-59 by Lt. W. Nelson (dated 11/17/99, approved 2/16/00) with supplements .S01 (ES Spec. R. Root), .S02 (Cpl. D. Griffith, approved 12/7/99) and .S03 (ES Spec. J. Lynxwiler, approved 2/10/00). Scan p.72 shows the .S03/Lynxwiler header that the transcription renders as Griffith.",
    ["D028","D029","D030","D031","P045","P046","P047",n["part_D028"],n["part_D029"],n["part_D030"],n["part_D031"],n["auth_D028P009"],n["auth_D029P045"],n["auth_D030P046"],n["auth_D031P047"],n["emp_P045"],n["emp_P046"],n["emp_P047"]])
evs("D002 pp.82-94: voluntary statements of Rob Osborne and Gareth Watts (6/5/03), Rairdon's 6/17/03 letter to CBI, and CBI lab reports D99-3870 (hairs, S. L. Murphy, completed 6/20/03) and M03-0413 (DNA, K. L. Humphreys). Scan p.103 adds a 11/16/99 CBI scat-hair report and scan p.101 a 10/24/03 LCSO news release, neither in the transcription.",
    ["D032","D033","D034","D035","D036","D037","P053","P054",n["part_D032"],n["part_D033"],n["part_D034"],n["part_D035"],n["part_D036"],n["part_D037"],n["cbi_D034"],n["cbi_D035"],n["cbi_D036"],
     n["auth_D033P039"],n["auth_D034P053"],n["auth_D035P054"],n["auth_D036P053"],n["auth_D037P018"],n["osb_st"],n["wat_st"],n["cbi_P053"],n["cbi_P054"]])
evs("D002 pp.2-3: the witness list names the hiking group (P029, P057-P066), the two fishermen (P016, P017), and trail users (P067-P072). Names are withheld from loadable files; entities are displayed by role.",
    ["P016","P017","P057","P058","P059","P060","P061","P062","P063","P064","P065","P066","P067","P068","P069","P070","P071","P072",
     n["hike_P057"],n["hike_P058"],n["hike_P059"],n["hike_P060"],n["hike_P061"],n["hike_P062"],n["hike_P063"],n["hike_P064"],n["stoner"],n["kraus"],n["hint2"]])
evs("D002 p.4: the group member later made responsible for the children (P029) told deputies the father asked her to be responsible after she offered; eight adults and two children started; last seen around 11:30-12:00 near marker No. 3; she heard a cry while thinking he was with the group ahead. D002 p.63 (Griffith): she was responsible for both children.",
    ["P029",r_janet2,n["jan_scream"]],SRW)
evs("D002 pp.7,11 (CSN director P073; group members P065 and P066 by phone): the outing was a Christian Singles Network group; P066 did not hike.",
    ["P073",n["lw"],r_janet,n["grp_P065"],n["grp_P066"]],SRW)
evs("D002 pp.9,11,13: group members told deputies they went to Poudre Falls first, then took a spur-of-the-moment hike at the next trailhead; no specific plan.",[r_falls],SRW)
evs("D002 pp.5-8 (statements of P057, P058, P063, P064): starts given as about 10:40, 10:50 and 11:00; P057 last saw Jaryd 11:20-11:30; group members described each other as strangers ('all of them were strangers', p.8).",
    ["E002","P057","P058","P063","P064"],SRW)
evs("D002 p.7 and S01 p.19 (P062): heard a child scream between 12:00 and 1:00 near Campsite #3, about 15 min before the rock field; he flagged the last-seen and scream spots (p.50).",
    [n["wd_scream"],n["wd_flag"],"E004"],SRW)
evs("D002 pp.36-40 (Maul, interviews 10/4-5/99): fisherman B (P017) said the boy walked with them about half a mile and they stopped about 12:00 at about 1.5 mi with the boy ~10 min ahead of the group on the main trail; fisherman A (P016) said a woman yelled 'JARYD don't get out of sight' and they peeled off about noon at ~1.5 mi. Maul judged them credible, no criminal involvement.",
    [r_fish1,r_fish2,n["maul"],n["maul2"],n["fishE3"],r_fishE,r_fishE2,"E003"],SRW)
evs("D002 p.13 (Russell/Maul re-interview): the fishermen (P016, P017) put the last sighting at 11:45-11:50 and said they had seen no sign of bears, wildcats or lions that year.",["E003",r_stick],SRW)
evs("D002 pp.22-23 (Fawcett): paged 14:25; on the 16:00 sweep the last-seen point was flagged at about Campsite 2 where the trail forks around a rock pile; he located one fisherman near Campsite 5; no child tracks past May Creek Bridge other than the sister's.",
    [n["fawc"],n["fawc2"],r_lastloc,"L022",n["bridge"]])
evs("D002 p.23 (Fawcett): P029 and Jaryd's sister had hiked to May Creek Bridge, then hiked out and hitchhiked to Poudre River Resort to tell the family.",[n["jan_search"]],SRW)
evs("D002 p.58 (ES Landmark/Clue Log): Campsite #2 UTM 324966 is the scream area and fishermen's last-seen point; 'possible child prints and cougar prints located by tracker SEAUX' at UTM 332967.",["L004","L024",r_trail7,n["enc"]])
evs("D002 pp.24-25 (Fawcett): on 10/8/99 Jefferson County Deputy Al Nelson's bloodhound EMILY went from Campsite 3 east up a drainage to a boulder field with strong pooled scent, back to the trail above Campsite 4, lost scent at a drop above the river, and alerted twice on the river in cadaver mode.",
    ["E029","P052","X019","O022",n["anel"],n["anel2"],n["emily"],n["emilyloc"],n["jeffco"],"L023",n["bf"]])
evs("D002 p.52 (Nelson, confirmed on scan p.53): the Warren AFB helicopter was assigned campsites #1-#5, then boulder fields and side drainages; it crashed 10/3/99 at 15:30 on the trail about a quarter mile north of campsite #1. Root (p.60) gives 15:20.",
    [r_crashloc,"L007",r_srch4,"O024",n["afrcc"],r_heli])
evs("D002 pp.60-61 (Root): five patients - Mark Sheets (LCSAR observer), Kyle Vandegraf (flight surgeon), Joe Alcraft (pilot), Larry Mason (EMT), Sean Stevens (co-pilot); three flown to PVH, two by ground.",
    ["P075","P076","P077","P078",n["crash_P075"],n["crash_P076"],n["crash_P077"],n["crash_P078"],n["af_P075"],n["af_P076"],n["af_P078"],r_sheets,n["root"],r_hosp])
evs("D002 p.61 and p.65 (Root, Griffith): on 10/4/99 a Geo-Seis Lama flew the Big South drainage and May Creek/Crown Point area; nothing found.",[r_lama,r_lamao,"E027"])
evs("D002 p.55 (Nelson): scent articles in use were probably contaminated; a pair of underwear was actually the father's; new scent items were collected. p.77: a further pair was handed over 10/10/99 by a relative.",["X014",n["scent"]])
evs("D002 p.55 (Nelson): on 10/5/99 the Sheriff and Nelson met the family; Nelson and SAR manager Roger Weir escorted Allyn and three family members to the last-seen point at campsite #2. IC role passed to Don Griffith.",
    ["E039","P048",n["weir"],n["nel_esc"],n["fam_esc"],n["esc_loc"],n["sar_P048"],n["grif"],r_access])
evs("D002 pp.68,76 (Griffith, Lynxwiler): the Tom Brown trackers were allowed in 10/11-13 although 'the trail was still closed'; civilian volunteers were kept out of the restricted area (p.77); family 'becoming difficult' at the ICP 10/4 (p.73).",[r_access,r_comm,"O021"])
evs("D002 pp.55-56, 74-75 (Nelson, Lynxwiler): Rod Larreau ('SEAUX', Universal Tracking Services) reported child-size prints meeting lion tracks on a 65% east slope downstream of the crash site and said the small prints disappeared there; Lynxwiler and LCSAR's Doug Grimm could not agree; no attack sign. [Note: the family disputes the conclusion of a lion attack, not Larreau's report of the intersection; book pp.137-138 (EV129) confirm Larreau reported the intersection.]",
    ["E030","O020","P056",n["seaux_org"],n["seaux_ev"],n["seaux_loc"],n["grimm"],n["sar_P056"],n["lynx_e30"],n["e30_e9"],r_seaux,r_trk2],SRT)
evs("D002 p.67 (Griffith; confirmed on scan p.69): Larreau's tracks went upslope above the crash site, about 1,200 ft above the last-seen point. Placement is not the clothing site (see C33).",[r_seaux2,"L024"])
evs("D002 pp.56,67,76 (Nelson, Griffith, Lynxwiler): DOW's lion tracker Craig Krumwiede (with DOW's Dave Clarkson and Officer Jim Jackson) said the 'child' tracks were a ~300 lb black bear's going up and down; lion tracks found higher up were a ~90-95 lb female's, not associated; no kill or burial site.",
    ["P049","P050","P051",n["krum"],n["krum2"],n["dow_P050"],n["dow_P051"],n["dow_e30"],r_trk3,r_trk4,r_srch3,"X007","X008"])
evs("D002 pp.68,77-78 (Griffith, Lynxwiler): Tom Brown-affiliated New Jersey trackers claimed Jaryd's prints on the west-bank flood plain across from campsite #2 (10/12/99); LCSO judged them not definitive (possibly a searcher's); they also reported a ~180-200 lb male lion and elk carcasses on the west side.",
    ["E031","L025",n["tb"],n["tbloc"],n["tb2"],n["wb"]],SRT)
evs("D002 pp.78-79: the west-bank prints could not be followed more than ~50 yards; it is not stated whether these are the same 'boot print' reported in 1999 news.",[n["tbP"],"X013"],0.5)
evs("D002 p.57 and p.68 (Nelson, Griffith): search called off 10/8/99 at 17:00; POD '95 percent or better', some areas approaching 100%; more than 70 personnel on 10/6 (p.67).",[r_susp,r_susp2,"E010",r_srch1,r_srch2])
evs("D002 pp.63,79 (Root, Lynxwiler): final river search 10/22/99 by the dive team, river 60% ice-covered; 75% POD in the areas covered (Root's summary says at least 95% overall).",
    ["E040","O023",n["root2"],n["lcdrt"],n["lcdrt2"],n["lynx"],r_river])
evs("D002 pp.25-26 (Fawcett): on 10/30/99 a volunteer (P074) turned in a black cloth near the Hwy 14 bridge; a family member said it was not Jaryd's (a section of a man's black T-shirt).",
    ["E032","X015","P074",n["rest"],n["rest2"],n["rest3"],n["rest_mem"]],SRW)
evs("D002 pp.73,76,80,85 and scan p.103: socks found on the riverbank 10/4/99 and two scat samples (Lynxwiler 10/7, Grimm 10/30) went to investigations; CBI (S. Murphy, 11/16/99): all hairs from the scat are of non-human origin.",
    ["E033","X017","X018",n["scat"],n["scat2"],n["scat3"],n["scat4"],n["socks"],n["socks2"]])
evs("D002 p.27: on 6/19/00 the case status was changed to INFORMATION REPORT and placed in suspense.",["E034",n["susp00"]])
evs("D002 p.16 and pp.30-32: Jaryd entered in CCIC/NCIC and NCMEC; NCMEC leads referred to agencies in New Jersey (2002), Virginia (2003) and Utah (2003).",["E035","O025",n["ncmec"],n["ncmec2"]])
evs("D002 p.11: leads from 10/5/99 (Mesa Verde, Columbia, Louisiana, Michigan, Fort Collins, Longmont) were checked, 'none of them panning out'.",[r_mv,"E026"])
evs("D002 pp.34-35 (Sullivan; confirmed on scan p.36): Watts reported the find 6/5/03 at 10:30; site visit 6/6/03 found the area ~1.25 mi on the trail plus 0.12 mi east up a mountain, ~9,160 ft; Sgt Cook and Maj. Nelson took GPS; no remains found that day.",
    ["L005","P079",n["cook"],n["nel_gps"],n["emp_P079"],n["sul"],r_findloc,r_turn2,r_x1,r_x2,r_x3])
evs("D002 pp.82-84 (statements): Osborne wrote they went past camp 2 and climbed east about 20 min; items within about 30 ft; they had hiked Big South on 3 prior occasions. Watts wrote they bushwhacked up and right of 'Camp I'; items within 20 ft.",
    ["D032",r_find1,r_find2,r_turn],SRW)
evs("D002 pp.41-43 (Gilliam): shoe white with blue trim, brand '2XS', size 11 1/2, near new; second shoe in a V of rocks; pants 25 ft away; hairs bundled by location; remains delivered to CBI 6/17/03.",
    ["X001",n["gil_x"],n["gil_cbi"],r_x1o])
evs("D002 p.43 (Gilliam): on 6/16/03 the skull portion and one tooth were held by Coroner's investigator Dianne Fairman; the tooth's root was broken off and appeared to have no marrow.",["P055","X005",n["fair"],n["fair2"],r_x5,r_x4])
evs("D002 p.88 (Rairdon letter; confirmed on scan p.90): clothing found ~1,050 ft from where Jaryd was last seen; LCSAR members found a skull cap and molar ~150 ft from the clothing on 6/14/03; Coroner identified them as a child's.",["L006",r_x4,r_recloc,r_rec2,r_trail8])
evs("D002 p.89 (CBI request form): items include 2XS Sport shoes size 11 1/2 blue & white, blue sweatpants with red cuff, and a 'Capet Club' brown fleece pullover with southwestern pattern.",["X002","X003",r_x2o,r_x3o])
evs("D002 pp.45,91-92 (CBI D99-3870, scan p.93): no blood or semen on shoes, pants, pullover; Caucasian head hairs and fragments, and hairs of non-human origin, both collected; damage to pants and pullover 'not consistent with fabric that has been torn'; white substance on pants not chemically consistent with the waistband or shoe trim.",
    ["X006","X016","E036",r_hair,r_hair2,n["hair_ev"],n["hair_x"],n["ws"],n["ws2"],n["hair_m"]])
evs("D002 pp.93-94 (CBI M03-0413; scan p.95, completed Oct 24, 2003): molar DNA was a mixture below interpretation criteria; skull gave a male profile consistent with offspring of Stacy McKissick and Allyn Atadero at the single locus D8S1179 (other loci no result); 88.6% of potential parents excluded.",
    [r_dna1,r_dna4,r_mix,n["dna_h"],"E018","D009","X004"])
evs("D002 scan p.101 (LCSO news release 10/24/03, PIO Eloise Campanella): remains found June 14, 2003; Sheriff Alderden: DNA 'significantly degraded' but with the clothing 'we are convinced that the remains are those of Jaryd Atadero'.",[r_x4id,"E017",r_camp])
evs("D002 pp.45-46 (supplement 0014, approved 12/20/2004; confirmed on scan p.47): Coroner ruled manner Undetermined; causes '(a) Undetermined, (b) Probable mountain lion attack, (c) Manner: Probable accident'; NCIC entry deleted 12/14/04; 'no foul play suspected'; closed as information report.",
    ["E037",n["close"],n["close2"],n["close3"],r_resp,r_dc1])
evs("D002 pp.46-47: in 2006 Allyn requested the DNA electropherograms; LCSO and the Coroner's Office did not have them; CBI sent them 5/4/06 and they were mailed to him 5/8/06.",["E038","X020",n["ep"],n["ep2"],n["ep3"]])
evs("D002 pp.15,17,20 (trail users P067 and P068; Russell S02): they met the group near campsites 7-8 and later the father; P067 left a note on the fishermen's car asking them to hang onto the boy; they said they were told calling police was the father's responsibility.",
    ["E041",n["horn"],n["horn2"],n["bauer"],r_rep,r_rep2],SRW)
evs("D002 pp.28-29 (P071, 9/18/00 supplement): P071 and P072 started about 12:00-12:15; about 1 pm she met Jaryd's sister and a crying woman and searched with their dog to past the bridge.",[n["hint"]],SRW)
evs("D002 p.29: a CSN member raised by the network director (P073) was found accounted for (with a second group at another trail and at Sunday worship); not a suspect. That member's name is withheld.",[n["lw"]])
evs("D002 pp.48,52 (Nelson): 1999 description - grey sweat pants, white shoes 'size child's 10' (Tarzan style from Wal-Mart per father), sleeveless blue hooded sweatshirt, brownish-yellow southwest fleece jacket.",["X001","X002","X003"],SRW)
ev("TRE1 cites 'Supplemental Field Incident Report 99-06-59.S02' - in D002 this is Cpl. D. Griffith's supplement (pp.63-69), whose DOW/bear and 95%+ POD statements match TRE1's quotes.",[n["tre_cites_s02"]],'TRE1')
