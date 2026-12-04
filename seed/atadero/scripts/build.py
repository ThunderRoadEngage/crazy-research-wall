# Builds the Atadero seed CSVs. Re-run: python3 scripts/build.py
import csv, os, sys
OUT = os.environ.get("ATADERO_OUT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

S = {  # key: (title, url, date, type, reliability)
 'COL19': ("Unsolved mystery: Jaryd Atadero's disappearance haunts family, searchers 20 years later (Coloradoan, Miles Blumhardt; incl. timeline from Larimer County SAR report)", "https://www.coloradoan.com/story/news/2019/05/30/colorado-missing-toddler-jaryd-atadero-poudre-canyon-mountain-lion-disappearance-mystery/3708176002/", "2019-05-30", "news", 0.8),
 'AP19': ("20 years on, few answers about boy's disappearance on hike (AP, syndicated Coloradoan story)", "https://apnews.com/article/sports-nfl-1fcdce1a7dac45e8a49a5e5349f26af9", "2019-06-05", "news", 0.8),
 'WIKI': ("Death of Jaryd Atadero (Wikipedia)", "https://en.wikipedia.org/wiki/Death_of_Jaryd_Atadero", "2026 (accessed 2026-11-23)", "other", 0.6),
 'COL25': ("Father of Jaryd Atadero, whose missing persons case made worldwide headlines, has died (Coloradoan) [search-result excerpt only; page blocked fetch]", "https://www.coloradoan.com/story/news/2025/04/17/father-of-jaryd-atadero-dies-26-years-after-sons-disappearance/83126936007/", "2025-04-17", "news", 0.65),
 'DEN7': ("25 years later: How 3-year-old Jaryd Atadero's disappearance changed missing children cases in Colorado (Denver7)", "https://www.denver7.com/news/local-news/25-years-later-how-3-year-old-jaryd-ataderos-disappearance-changed-missing-children-cases-in-colorado", "2024-10", "news", 0.75),
 '9N03': ("Missing boy likely attacked by animal (9News, Paola Farer)", "https://www.9news.com/article/news/missing-boy-likely-attacked-by-animal/73-345346437", "2003-06-11", "news", 0.8),
 '9N19': ("20 years after he disappeared, what happened to Jaryd Atadero? (9News, Marc Sallinger)", "https://www.9news.com/article/news/community/20-years-after-he-disappeared-what-happened-to-jaryd-atadero/73-9e7b06e2-617a-409a-b1cc-a1c6e17c467a", "2019-10-03", "news", 0.75),
 'DP991007': ("Tracks stir debate in hunt for boy (Denver Post, Coleman Cornelius)", "https://extras.denverpost.com/news/news1007.htm", "1999-10-07", "news", 0.85),
 'DP001003': ("Missing boy's kin mark anniversary (Denver Post, Jim Hughes)", "https://extras.denverpost.com/news/news1003j.htm", "2000-10-03", "news", 0.8),
 'CNN991005': ("Search for 3-year-old Colorado boy in its third day (CNN)", "https://www.cnn.com/US/9910/05/colorado.missing.boy.01/", "1999-10-05", "news", 0.85),
 'LAT991005': ("5 Hurt as Helicopter Crashes During Search (LA Times / AP)", "https://www.latimes.com/archives/la-xpm-1999-oct-05-mn-19115-story.html", "1999-10-05", "news", 0.75),
 'LAT991007': ("Cougar Theory Is Questioned as Search for Boy Continues (LA Times / AP)", "https://www.latimes.com/archives/la-xpm-1999-oct-07-mn-19754-story.html", "1999-10-07", "news", 0.85),
 'LAT991009': ("Search Ends for Colorado Boy Missing in Mountains for a Week (LA Times / AP)", "https://www.latimes.com/archives/la-xpm-1999-oct-09-mn-20607-story.html", "1999-10-09", "news", 0.85),
 'DES991006': ("2 fishermen report seeing missing boy in mountains (Deseret News / AP)", "https://www.deseret.com/1999/10/6/19469204/2-fishermen-report-seeing-missing-boy-in-mountains/", "1999-10-06", "news", 0.85),
 'DES991007': ("Hope dwindles for 3-year-old lost in Colorado mountains (Deseret News / AP)", "https://www.deseret.com/1999/10/7/19469360/hope-dwindles-for-3-year-old-lost-in-colorado-mountains/", "1999-10-07", "news", 0.85),
 'CBS991007': ("No Service For Missing Boy (CBS News)", "https://www.cbsnews.com/news/no-service-for-missing-boy/", "1999-10-07 (as dated on page)", "news", 0.75),
 'CBS030611': ("Shredded Clothes Tell Sad Story (CBS News / AP, P. Solomon Banda)", "https://www.cbsnews.com/news/shredded-clothes-tell-sad-story-10-06-2003/", "2003-06-11", "news", 0.85),
 'PLV030609': ("Hikers in Co. Find Clothes of Missing Boy (Plainview Herald / AP)", "https://www.myplainview.com/news/article/Hikers-in-Co-Find-Clothes-of-Missing-Boy-8943975.php", "2003-06-09", "news", 0.8),
 'GT030611': ("Trying to cope (Greeley Tribune, Sherrie Peif) [search-result excerpt]", "https://www.greeleytribune.com/2003/06/11/trying-to-cope/", "2003-06-11", "news", 0.75),
 'GT071118': ("Rock solid: Loveland man continues to anchor Larimer County Search and Rescue despite a near-fatal helicopter crash (Greeley Tribune, Dan England)", "https://www.greeleytribune.com/2007/11/18/rock-solid-loveland-man-continues-to-anchor-larimer-county-search-and-rescue-despite-a-near-fatal-helicopter-crash/", "2007-11-18", "news", 0.75),
 'CREC': ("Congressional Record Vol. 146 (2000) Pt. 11, p. 16127 - JARYD ATADERO LEGACY TRAIL (H.R. 3817 floor debate)", "https://www.govinfo.gov/content/pkg/CRECB-2000-pt11/html/CRECB-2000-pt11-Pg16127.htm", "2000", "official", 0.9),
 'PLAW': ("Public Law 106-324 (H.R. 3817), approved Oct. 19, 2000", "https://www.govinfo.gov/content/pkg/PLAW-106publ324/html/PLAW-106publ324.htm", "2000-10-19", "official", 0.95),
 'CBI': ("AMBER Alert (Colorado Bureau of Investigation)", "https://cbi.colorado.gov/amber-alert", "accessed 2026-11-23", "official", 0.95),
 'USFS': ("Big South Trailhead (USDA Forest Service, Arapaho & Roosevelt NFs)", "https://www.fs.usda.gov/r02/arp/recreation/big-south-trailhead", "accessed 2026-11-23", "official", 0.95),
 'OBIT': ("Obituary information for Allyn J. Atadero (Dalton Funeral Home) [search-result excerpt; page is JS-rendered]", "https://www.daltonfh.net/obituaries/Allyn-J-Atadero?obId=42041225", "2025-04", "other", 0.65),
 'CANAM': ("Jaryd Atadero (CanAm Missing Project, David Paulides) - account relayed from Allyn Atadero", "https://www.canammissing.com/jaryd-atadero.html", "undated (c. 2010s)", "forum", 0.3),
 'TRE': ("Jaryd Atadero case page (Thunder Street Ministry / Thunder Road Engage) - USER'S OWN COMPILED WRITE-UP; cites LCSO report and Allyn Atadero's book", "https://thunderroadengage.github.io/thunder-road-engage/cases/jaryd-atadero/", "accessed 2026-11-23", "research", 0.5),
 'TRE1': ("Jaryd Atadero Full Disclosure: Part One - Theories (Thunder Street Ministry Research Team; USER'S OWN research doc, 'rough draft'; quotes LCSO Supp. Report 99-06-59.S02 and 'Missing: When the Son Sets')", "https://thunderroadengage.github.io/thunder-road-engage/assets/docs/jaryd/jaryd-atadero-full-disclosure-part-one.pdf", "2024-10-19 (PDF creation)", "research", 0.5),
 'TRE2': ("Jaryd Atadero Full Disclosure: Part Two - The Evidence (Thunder Street Ministry Research Team; USER'S OWN research doc, 'work in progress')", "https://thunderroadengage.github.io/thunder-road-engage/assets/docs/jaryd/jaryd-atadero-full-disclosure-part-two.pdf", "2026-11-20 (PDF creation)", "research", 0.5),
}

# Mystic, 2026-12-01: TRE, TRE1 and TRE2 are one independence group. source_key
# stays distinct so citations still point at the case page or the exact PDF.
INDEPENDENCE_GROUPS = {"TRE": "TRE", "TRE1": "TRE", "TRE2": "TRE"}

def independence_group(src):
    return INDEPENDENCE_GROUPS.get(src, src)

def independent_groups(*source_keys):
    """Unique independence groups for corroboration / confidence."""
    return {independence_group(k) for k in source_keys if k}

import re
E = []  # entities

def normalize_props(p):
    """Split key=value pairs on ';' or '|' only when a new key begins. Join with '|'."""
    if not p:
        return ""
    parts = re.split(r"\s*[;|]\s*(?=\w+=)", p.strip())
    out = []
    for part in parts:
        part = part.strip()
        if not part:
            continue
        if "=" not in part:
            raise ValueError("unkeyed properties field: %r" % part)
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        if "|" in k or "|" in v:
            raise ValueError("properties key/value may not contain '|': %s=%s" % (k, v))
        out.append("%s=%s" % (k, v))
    return "|".join(out)

def ent(i,t,n,p,notes=""):
    E.append([i,t,n,normalize_props(p),notes]); return i
# ---- Persons
ent("P001","Person","Jaryd J. Atadero","role=victim;born=1996-01-02;age_at_disappearance=3;hometown=Littleton CO;weight_1999=35 lb (per DOW/AP);last_seen=1999-10-02","Child victim. Treat respectfully.")
ent("P002","Person","Allyn J. Atadero","role=father;born=1958;died=2025-04-15;occupation=physical education teacher (Littleton; later Falcon Bluffs MS);1999=co-owner Poudre River Resort","Father; author of two books on the case; advocate for outdoor safety and Colorado AMBER Alert. Deceased 2025.")
ent("P003","Person","Josallyn Atadero","role=sister;age_1999=6","Was on the hike; returned safely. Living family member - public role only.")
ent("P004","Person","Arlyn Atadero","role=uncle (Allyn's twin);1999=co-owner Poudre River Resort;later=retired school administrator","Co-author credit on 'Missing: When the Son Sets' per TRE1 citations.")
ent("P005","Person","Stacie Mckissick","role=mother","Divorced from Allyn; quoted in CBS 1999. Living family member - public role only.")
ent("P006","Person","Deborah Atadero","role=Allyn's wife (married after 1999)","Quoted in 2019 coverage.")
ent("P007","Person","Gary Watts","role=hiker who found clothing 2003;from=Fort Collins","Named 'Gareth Watts' in TRE2 (see contradictions).")
ent("P008","Person","Robert (Rob) Osborne","role=hiker who found clothing 2003;from=Fort Collins;occupation=restaurant owner","")
ent("P009","Person","Bill Nelson","role=LCSO emergency services specialist / search lead 1999;rank_2000=Captain;later=undersheriff (retired)","")
ent("P010","Person","Justin Smith","role=LCSO sergeant & PIO 1999;later=Larimer County Sheriff","")
ent("P011","Person","Jim Alderden","role=Larimer County Sheriff (1999-2003)","")
ent("P012","Person","Cindy Gordon","role=LCSO deputy / spokeswoman 1999","")
ent("P013","Person","Mark Sheets","role=Larimer County SAR member; aboard crashed helicopter;residence=Loveland","Seriously injured 1999-10-03.")
ent("P014","Person","George Janson","role=Larimer County SAR manager 1999","")
ent("P015","Person","Don Davis","role=Larimer County SAR member, 2003 recovery","")
ent("P016","Person","Unidentified fisherman A","role=witness; one of two fishermen last known to see Jaryd","Not publicly identified (AP 1999).")
ent("P017","Person","Unidentified fisherman B","role=witness; one of two fishermen last known to see Jaryd","Not publicly identified (AP 1999).")
ent("P018","Person","Eloise Campanella","role=LCSO spokeswoman 2003","")
ent("P019","Person","Todd Malmsbury","role=Colorado Division of Wildlife spokesman 1999","")
ent("P020","Person","Fred Quartarone","role=Colorado Division of Wildlife 2003","")
ent("P021","Person","Jack Swanburg","role=forensics expert; retired criminologist, former Arapahoe County coroner","Commented generally in 2003 coverage; not on the case team per sources.")
ent("P022","Person","Tom Tancredo","role=U.S. Representative (CO); sponsor of H.R. 3817","")
ent("P023","Person","Mark Udall","role=U.S. Representative (CO); cosponsor of H.R. 3817","")
ent("P024","Person","Bill Clinton","role=U.S. President; approved Public Law 106-324","AP 2003 says trail 'dedicated ... by then-President Clinton'.")
ent("P025","Person","Bill Owens","role=Governor of Colorado; signed HB 02-1083 (AMBER Alert) 2002-04-01","")
ent("P026","Person","Bill Ritter","role=Governor of Colorado; Recreational Safety Awareness Week proclamation","Wikipedia only; date not given.")
ent("P027","Person","David Paulides","role=author/researcher, CanAm Missing Project / Missing 411","Low-reliability secondary source on this case.")
ent("P028","Person","Rod 'Seaux' Larreau","role=volunteer tracker (Army Ranger background per TRE) 1999","Named only in user's write-up (TRE/TRE1/TRE2); not verified in news.")
ent("P029","Person","'Janet' (pseudonym)","role=Christian Singles Network member; family friend who took the children","Pseudonym used by TRE; real name intentionally withheld.")
ent("P030","Person","Resort manager ('Butch' per TRE)","role=Poudre River Resort manager 1999; called Sheriff's Office","Coloradoan says resort manager had already called; first name only from TRE.")
ent("P031","Person","Dr. Michael Baden","role=forensic pathologist; reportedly commented on Fox News in 2003","Interview claim from TRE/TRE1 only; NOT verified - no primary source found.")
ent("P032","Person","Unidentified Fort Collins woman (hoax)","role=charged for falsely claiming she knew the abductor","Unnamed in sources.")
ent("P033","Person","Unidentified California man (false identity claim)","role=claimed to be Jaryd; arrested May 2019 for violating restraining order","Unnamed in sources; DNA excluded him.")
ent("P034","Person","Mark Miedema","role=context: 10-year-old killed by mountain lion in RMNP, 1997","Prior-incident context only.")
ent("P035","Person","Tim Dunbar","role=Executive Director, Mountain Lion Foundation (2015)","Emails to Allyn quoted in TRE1 from 'Missing: When the Son Sets'.")
ent("P036","Person","Michelle LaRue, PhD","role=Executive Director, Cougar Network (2015)","Email to Allyn quoted in TRE1 from book.")
ent("P037","Person","Unidentified Green Beret tracker","role=volunteer tracker 1999; described as a well-known Colorado author","TRE only.")
ent("P038","Person","Unidentified Mesa Verde ranger","role=reported possible sighting Oct 1999","TRE only; Denver Post 2000 confirms Mesa Verde sighting reports did not pan out.")
# ---- Locations
ent("L001","Location","Big South Trail (Jaryd Atadero Legacy Trail dedication)","length=10.4 mi one-way (USFS) / 11 mi (Coloradoan);start_elev_ft=8440;peak_elev_ft=9550;dedicated=2000-10-19","Follows the Cache la Poudre River; enters Comanche Peak Wilderness 0.5 mi from trailhead.")
ent("L002","Location","Big South Trailhead (#944)","lat=40.634227;lon=-105.807034;elev_ft=8440;access=CO Hwy 14","Public USFS coordinates.")
ent("L003","Location","Poudre River Resort","area=Poudre Canyon;1999_owners=Allyn & Arlyn Atadero","No address recorded. ~15 mi east of trail (Coloradoan).")
ent("L004","Location","Camp 2 marker area (last-seen point)","approx_trail_mile=1.25-1.5;note=TRE says Campsite #2 or #3","Last known sighting by fishermen.")
ent("L005","Location","Clothing recovery site (talus slope)","found=2003-06-04;vertical_above_trail_ft=436-550 (sources vary);slope_deg=40-45","East slope above Camp 2 per SAR report; TRE calls it the 'Crown Point mountainside'.")
ent("L006","Location","Remains recovery site","found=2003-06-14;elev_ft=9120;offset=~180 ft north and ~20 ft higher than clothing site","Per SAR report via Coloradoan.")
ent("L007","Location","Helicopter crash site (upper Big South Trail)","date=1999-10-03","")
ent("L008","Location","Cache la Poudre River (Big South)","","Dive teams searched; drowning theory.")
ent("L009","Location","Comanche Peak Wilderness","","")
ent("L010","Location","Roosevelt National Forest","","")
ent("L011","Location","Poudre Canyon / Colorado Highway 14","","Media staging (17 satellite trucks) along Hwy 14.")
ent("L012","Location","State fish hatchery (near resort)","","Stated original destination of the outing.")
ent("L013","Location","Poudre Falls","","Brief stop en route per TRE only.")
ent("L014","Location","Fort Collins-Loveland Municipal Airport","","Helicopter refueled here.")
ent("L015","Location","Rocky Mountain National Park","","Trail eventually connects; 1997 Miedema attack.")
ent("L016","Location","Littleton, Colorado","","Family's 1999 home city; group from Littleton (CNN).")
ent("L017","Location","Mesa Verde National Park","","Site of reported (unconfirmed) sighting.")
ent("L018","Location","Twin Lakes (as reported)","","LA Times/AP Oct 5 1999 placed hike 'near Twin Lakes'.")
ent("L019","Location","Peterson Lake (direction)","","TRE: Jaryd headed toward Peterson Lake direction.")
ent("L020","Location","Poudre Valley Hospital","","Sheets treated 3 days.")
ent("L021","Location","Douglas County, Colorado","","2019 arrest of false-claimant.")
# ---- Organizations
ent("O001","Organization","Larimer County Sheriff's Office (LCSO)","","Lead agency.")
ent("O002","Organization","Larimer County Search and Rescue","","")
ent("O003","Organization","Christian Singles Network","members_on_hike=11","Group Jaryd hiked with.")
ent("O004","Organization","Colorado Division of Wildlife","","Now Colorado Parks & Wildlife.")
ent("O005","Organization","NecroSearch","","Forensic recovery group, June 14 2003.")
ent("O006","Organization","Colorado Bureau of Investigation (CBI)","","Clothing/hair/DNA tests; AMBER Alert liaison.")
ent("O007","Organization","Larimer County Coroner's Office","","Signed death certificate Oct 2003. Coroner's name not verified.")
ent("O008","Organization","U.S. Air Force, F.E. Warren AFB (Cheyenne, WY)","","Supplied UH-1N helicopter and crew.")
ent("O009","Organization","USDA Forest Service (Arapaho & Roosevelt NFs)","","Land manager; trailhead sign required by PL 106-324.")
ent("O010","Organization","GeoSeis Helicopters (Fort Collins)","","Lama helicopter Oct 4 1999.")
ent("O011","Organization","Child Protection Network (local)","","Joined 2003-06-14 search.")
ent("O012","Organization","U.S. Congress","","Passed H.R. 3817.")
ent("O013","Organization","CanAm Missing Project","","Paulides; low reliability.")
ent("O014","Organization","Thunder Street Ministry (Thunder Road Engage)","","USER'S OWN research group/site.")
ent("O015","Organization","Mountain Lion Foundation","","")
ent("O016","Organization","Cougar Network","","")
ent("O017","Organization","Technical Associates (California DNA lab)","","Per TRE2 only: performed final confirming test.")
ent("O018","Organization","Unnamed Texas DNA firm","","Per TRE/TRE2: second test, delayed by Hurricane Katrina.")
ent("O019","Organization","Arapahoe County authorities","","Named in Congressional Record as part of search.")
# ---- Events
ent("E001","Event","Disappearance of Jaryd Atadero","date=1999-10-02;approx_time=11:20-12:15","")
ent("E002","Event","Group outing/hike to Big South Trail","date=1999-10-02;left_resort=~10:00 (SAR) / 9:00 decision (TRE);on_trail=10:30-10:50 (TRE)","")
ent("E003","Event","Fishermen encounter","date=1999-10-02;time=~11:30 (SAR) / ~11:20 (TRE)","Jaryd asked if there were bears in the woods.")
ent("E004","Event","Scream heard by hikers","date=1999-10-02;time=11:30-12:00 (TRE)","Characterized as playful by some, scared by others.")
ent("E005","Event","Group realizes Jaryd missing; searches ~1 hr","date=1999-10-02;time=~12:15","")
ent("E006","Event","Report to Sheriff / SAR page-out","date=1999-10-02;911=~16:00;page_Nelson=16:26;page_Janson=17:07","Resort manager called before Allyn did.")
ent("E007","Event","1999 search operation","start=1999-10-02;end=1999-10-08;searchers=~70 (AP 1999) to 200+ (2003/2019 reports)","Dogs, divers, trackers, plane, helicopters.")
ent("E008","Event","Air Force helicopter crash","date=1999-10-03;time=15:30;aboard=5;fatalities=0","")
ent("E009","Event","Track finds (lion / possible child / bear)","date=1999-10-05 to 1999-10-06","Disputed interpretation.")
ent("E010","Event","Official search suspended","date=1999-10-08 (Friday);by=Sheriff Alderden","")
ent("E011","Event","First-anniversary 'service for healing and hope'","date=2000-10-02;attendance=~50","")
ent("E012","Event","Trail dedication enacted (PL 106-324)","date=2000-10-19","")
ent("E013","Event","Colorado AMBER Alert law signed","date=2002-04-01;bill=HB 02-1083","Allyn says he was present at signing (Denver7).")
ent("E014","Event","Clothing discovered by hikers","date=2003-06-04 (a Wednesday by calendar; AP 2003-06-09 and CBS/AP 2003-06-11 say found 'Thursday')","")
ent("E015","Event","Clothing turned in to LCSO; site visited","date=2003-06-05","")
ent("E016","Event","LCSO press conference on clothing","date=2003-06-10","Alderden: consistent with predator.")
ent("E017","Event","Remains recovery search (skull cap & molar found)","date=2003-06-14;time_found=11:30","LCSO, LCSAR, DOW, NecroSearch.")
ent("E018","Event","DNA identification testing","initial=~86% (CBI);later=100% match (years later)","Timing and labs disputed.")
ent("E019","Event","Death certificate signed","date=2003-10;manner='undetermined, probable mountain lion attack'","")
ent("E020","Event","Memorial service","date=2003-11-20","Per Wikipedia (citing Coloradoan 2003-11-21).")
ent("E021","Event","Fort Collins woman charged over false abduction claims","date=unknown","")
ent("E022","Event","False claimant arrested for restraining-order violation","date=2019-05","")
ent("E023","Event","Death of Allyn Atadero","date=2025-04-15","")
ent("E024","Event","Recreational Safety Awareness Week proclamation","date=unknown (Ritter term 2007-2011)","Wikipedia only.")
ent("E025","Event","Anonymous tip to reporter of coming arrest","date=~2009","TRE only; legitimacy undetermined.")
ent("E026","Event","Mesa Verde sighting report","date=1999-10 (evening after disappearance per TRE)","Unconfirmed.")
ent("E027","Event","GeoSeis Lama helicopter attempt aborted (winds)","date=1999-10-04","")
ent("E028","Event","Clothing photos emailed to Allyn; ID confirmed","date=2003-06-05","")
# ---- Documents
ent("D001","Document","Larimer County Search and Rescue investigation report","","Quoted/summarized by Coloradoan 2019; not publicly posted.")
ent("D002","Document","LCSO Supplemental Field Incident Report 99-06-59.S02 (Sheriff's report)","","Cited by TRE1. User will provide the Sheriff's report (pending).")
ent("D003","Document","Death certificate of Jaryd Atadero","signed=2003-10;manner='undetermined, probable mountain lion attack'","")
ent("D004","Document","H.R. 3817 / Public Law 106-324","approved=2000-10-19;stat=114 Stat. 1291","")
ent("D005","Document","Colorado HB 02-1083 (AMBER Alert Plan)","signed=2002-04-01","")
ent("D006","Document","Book: Missing: The Jaryd Atadero Story (Allyn Atadero)","year=2008;publisher=Tate Publishing;isbn=978-1602477940","")
ent("D007","Document","Book: Missing: When the Son Sets: The Jaryd Atadero Story (Allyn & Arlyn Atadero)","year=2017;isbn=978-1542751391","Primary source for TRE docs.")
ent("D008","Document","NecroSearch recovery report (2003)","","Quoted in D007 via TRE1.")
ent("D009","Document","CBI DNA / lab reports","","Not public; described by family/TRE.")
ent("D010","Document","Air Force crash investigation","","Findings summarized by Greeley Tribune 2007.")
ent("D011","Document","Thunder Street Ministry case page: Jaryd Atadero","","USER'S OWN write-up.")
ent("D012","Document","Full Disclosure Part One - Theories (PDF, 9 pp.)","","USER'S OWN research doc.")
ent("D013","Document","Full Disclosure Part Two - The Evidence (PDF, 6 pp.)","","USER'S OWN research doc; includes LCSO photos.")
ent("D014","Document","Book: Missing 411 - Western United States (Paulides)","","Contains a section on the case (per CanAm page).")
# ---- Vehicles
ent("V001","Vehicle","USAF UH-1N 'Huey' helicopter (F.E. Warren AFB)","crashed=1999-10-03","Destroyed.")
ent("V002","Vehicle","Lama helicopter (GeoSeis)","date=1999-10-04","")
ent("V003","Vehicle","Search plane","dates=1999-10-05 to 10-07","")
# ---- Objects
ent("X001","Object","White Disney 'Tarzan' tennis shoes (pair)","found=2003-06-04;condition=little weathering","")
ent("X002","Object","Fleece jacket/pullover (brown/tan with patterned fleece)","found=2003-06-04;holes/punctures=yes","")
ent("X003","Object","Blue sweatpants (found inside out)","found=2003-06-04;condition=tattered, one leg largely missing","")
ent("X004","Object","Skull cap fragment","found=2003-06-14;location=crevice under shrub/tree","Human remains; handle respectfully.")
ent("X005","Object","Molar (tooth)","found=2003-06-14;location=on log above crevice","Consumed in DNA testing per TRE.")
ent("X006","Object","Hairs on clothing (light and dark)","analyzed_by=CBI","Results not public.")
ent("X007","Object","Mountain lion tracks (1999)","","Will map to Item in the app (tracks/prints, not a discrete object).")
ent("X008","Object","Small prints thought to be Jaryd's (possibly bear)","","Will map to Item in the app (tracks/prints, not a discrete object).")
ent("X009","Object","Walking stick","","Described by fishermen.")
ent("X010","Object","Jaryd Atadero Legacy Whistle program","handed_out=4,000+ by 2000","Larimer County safety program.")
ent("X011","Object","Interpretive sign at Big South Trailhead","required_by=PL 106-324","")
ent("X012","Object","Unrecovered items (underwear, blue tank top, other skeletal remains)","","Underwear and a blue tank top, plus other skeletal remains or bone fragments: TRE2 (EV054).")
ent("X013","Object","Boot print thought to be Jaryd's","date=1999-10-06","Will map to Item in the app (tracks/prints, not a discrete object).")

R = []
def rel(a,b,t,d,s,c, notes=""):
    i = "R%03d" % (len(R)+1); R.append([i,a,b,t,d,s,c,notes]); return i

EV = []
def ev(claim, sup, src, rel_override=None, page_locator="", section=""):
    t,u,d,ty,r = S[src]
    EV.append(["EV%03d"%(len(EV)+1), claim, ";".join(str(x) for x in sup), t, u, d, ty,
               rel_override if rel_override is not None else r, src, page_locator or "", section or "",
               independence_group(src)])

# relationships
r_child = rel("P001","P002","CHILD_OF","","confirmed",0.98)
r_child2 = rel("P001","P005","CHILD_OF","","confirmed",0.95)
r_sib = rel("P003","P001","SIBLING_OF","","confirmed",0.98)
r_twin = rel("P004","P002","TWIN_OF","","confirmed",0.95)
r_spouse = rel("P006","P002","SPOUSE_OF","","confirmed",0.9)
r_own1 = rel("P002","L003","CO_OWNED","1999","confirmed",0.9)
r_own2 = rel("P004","L003","CO_OWNED","1999","confirmed",0.85)
r_mem = rel("P002","O003","MEMBER_OF","1999","confirmed",0.85)
r_janet = rel("P029","O003","MEMBER_OF","1999","speculative",0.5)
r_janet2 = rel("P001","P029","IN_CARE_OF","1999-10-02","disputed",0.5)
r_lsw = rel("P001","O003","LAST_SEEN_WITH","1999-10-02","confirmed",0.9)
r_hike1 = rel("P001","E002","PARTICIPATED_IN","1999-10-02","confirmed",0.95)
r_hike2 = rel("P003","E002","PARTICIPATED_IN","1999-10-02","confirmed",0.95)
r_hike3 = rel("O003","E002","ORGANIZED","1999-10-02","confirmed",0.85)
r_hikeloc = rel("E002","L001","OCCURRED_AT","1999-10-02","confirmed",0.95)
r_hatch = rel("E002","L012","ORIGINALLY_PLANNED_FOR","1999-10-02","confirmed",0.8)
r_falls = rel("E002","L013","STOPPED_AT","1999-10-02","speculative",0.4)
r_dep = rel("E002","L003","DEPARTED_FROM","1999-10-02","confirmed",0.9)
r_fish1 = rel("P016","P001","LAST_SAW","1999-10-02","confirmed",0.85)
r_fish2 = rel("P017","P001","LAST_SAW","1999-10-02","confirmed",0.85)
r_fishE = rel("P016","E003","WITNESS_TO","1999-10-02","confirmed",0.85)
r_fishE2 = rel("P017","E003","WITNESS_TO","1999-10-02","confirmed",0.85)
r_lastloc = rel("P001","L004","LAST_SEEN_AT","1999-10-02","confirmed",0.85)
r_stick = rel("P001","X009","CARRIED","1999-10-02","confirmed",0.75)
r_scream = rel("O003","E004","REPORTED","1999-10-02","confirmed",0.75)
r_scream2 = rel("P003","E004","REPORTED","1999-10-02","confirmed",0.7)
r_disloc = rel("E001","L001","OCCURRED_AT","1999-10-02","confirmed",0.95)
r_disv = rel("P001","E001","SUBJECT_OF","1999-10-02","confirmed",0.98)
r_e5 = rel("O003","E005","CONDUCTED","1999-10-02","confirmed",0.85)
r_rep = rel("P030","E006","REPORTED_TO_SHERIFF","1999-10-02","confirmed",0.8)
r_rep2 = rel("P002","E006","REPORTED_TO_SHERIFF","1999-10-02","confirmed",0.75)
r_srch1 = rel("O001","E007","LED","1999-10","confirmed",0.95)
r_srch2 = rel("O002","E007","SEARCHED","1999-10","confirmed",0.95)
r_srch3 = rel("O004","E007","ASSISTED","1999-10","confirmed",0.85)
r_srch4 = rel("O008","E007","ASSISTED","1999-10-03","confirmed",0.9)
r_srch5 = rel("O019","E007","ASSISTED","1999-10","confirmed",0.7)
r_srchloc = rel("E007","L001","SEARCHED","1999-10","confirmed",0.95)
r_river = rel("E007","L008","SEARCHED","1999-10","confirmed",0.85)
r_nelson = rel("P009","E007","IN_CHARGE_OF","1999-10","confirmed",0.85)
r_smith = rel("P010","E007","PUBLIC_INFORMATION_OFFICER_FOR","1999-10","confirmed",0.85)
r_alder = rel("P011","O001","HEADED","1999-2003","confirmed",0.95)
r_gordon = rel("P012","O001","SPOKESPERSON_FOR","1999","confirmed",0.9)
r_nelsonO = rel("P009","O001","EMPLOYED_BY","1999-2019","confirmed",0.9)
r_smithO = rel("P010","O001","EMPLOYED_BY","1999-present","confirmed",0.9)
r_sheetsO = rel("P013","O002","MEMBER_OF","1987-2017","confirmed",0.85)
r_jansonO = rel("P014","O002","MANAGER_OF","1999","confirmed",0.85)
r_davisO = rel("P015","O002","MEMBER_OF","2003","confirmed",0.8)
r_heli = rel("V001","E008","INVOLVED_IN","1999-10-03","confirmed",0.95)
r_helio = rel("O008","V001","OPERATED","1999-10-03","confirmed",0.9)
r_sheets = rel("P013","E008","INJURED_IN","1999-10-03","confirmed",0.9)
r_crashloc = rel("E008","L007","OCCURRED_AT","1999-10-03","confirmed",0.9)
r_refuel = rel("V001","L014","REFUELED_AT","1999-10-03","confirmed",0.8)
r_hosp = rel("P013","L020","TREATED_AT","1999-10","confirmed",0.8)
r_lama = rel("V002","E027","INVOLVED_IN","1999-10-04","confirmed",0.8)
r_lamao = rel("O010","V002","OPERATED","1999-10-04","confirmed",0.8)
r_plane = rel("V003","E007","USED_IN","1999-10","confirmed",0.8)
r_trk1 = rel("X007","E009","FOUND_IN","1999-10-05","confirmed",0.85)
r_trk2 = rel("X008","E009","FOUND_IN","1999-10-05","disputed",0.6)
r_trk3 = rel("X008","P001","ATTRIBUTED_TO","1999-10-05","disputed",0.35)
r_trk4 = rel("O004","X008","ASSESSED_AS_POSSIBLE_BEAR","1999-10-06","confirmed",0.8)
r_trk5 = rel("X013","P001","ATTRIBUTED_TO","1999-10-06","disputed",0.4)
r_seaux = rel("P028","E007","TRACKED_FOR","1999-10","speculative",0.45)
r_seaux2 = rel("P028","L005","IDENTIFIED_AREA_NEAR","1999-10","speculative",0.35)
r_gb = rel("P037","E007","TRACKED_FOR","1999-10","speculative",0.35)
r_susp = rel("P011","E010","ORDERED","1999-10-08","confirmed",0.9)
r_susp2 = rel("E010","E007","ENDED","1999-10-08","confirmed",0.9)
r_mv = rel("P038","E026","REPORTED","1999-10","speculative",0.3)
r_mvloc = rel("E026","L017","OCCURRED_AT","1999-10","confirmed",0.7)
r_hoax = rel("P032","E021","CHARGED_IN","","confirmed",0.75)
r_hoaxmv = rel("P032","E026","LINKED_TO","","speculative",0.3)
r_claim = rel("P033","E022","ARRESTED_IN","2019-05","confirmed",0.8)
r_claimloc = rel("E022","L021","OCCURRED_AT","2019-05","confirmed",0.8)
r_claim2 = rel("P002","P033","OBTAINED_RESTRAINING_ORDER_AGAINST","","confirmed",0.8)
r_anniv = rel("P002","E011","ORGANIZED","2000-10-02","confirmed",0.8)
r_law1 = rel("P022","D004","SPONSORED","2000","confirmed",0.95)
r_law2 = rel("P023","D004","COSPONSORED","2000","confirmed",0.95)
r_law3 = rel("P024","D004","SIGNED","2000-10-19","confirmed",0.8)
r_law4 = rel("O012","D004","ENACTED","2000-10-19","confirmed",0.95)
r_law5 = rel("D004","L001","DEDICATES","2000-10-19","confirmed",0.98)
r_law6 = rel("D004","X011","REQUIRES","2000-10-19","confirmed",0.95)
r_law7 = rel("E012","D004","ENACTED_BY","2000-10-19","confirmed",0.95)
r_sign = rel("O009","X011","RESPONSIBLE_FOR","2000","confirmed",0.8)
r_whistle = rel("O001","X010","STARTED","2000","confirmed",0.75)
r_amb1 = rel("P025","D005","SIGNED","2002-04-01","confirmed",0.95)
r_amb2 = rel("E013","D005","ENACTED_BY","2002-04-01","confirmed",0.95)
r_amb3 = rel("P002","E013","ADVOCATED_FOR","2002","confirmed",0.7)
r_amb4 = rel("O006","D005","DESIGNATED_LIAISON_BY","2002","confirmed",0.95)
r_find1 = rel("P007","E014","DISCOVERED","2003-06-04","confirmed",0.95)
r_find2 = rel("P008","E014","DISCOVERED","2003-06-04","confirmed",0.95)
r_findloc = rel("E014","L005","OCCURRED_AT","2003-06-04","confirmed",0.95)
r_x1 = rel("X001","L005","FOUND_AT","2003-06-04","confirmed",0.95)
r_x2 = rel("X002","L005","FOUND_AT","2003-06-04","confirmed",0.95)
r_x3 = rel("X003","L005","FOUND_AT","2003-06-04","confirmed",0.95)
r_x1o = rel("X001","P001","BELONGED_TO","","confirmed",0.9)
r_x2o = rel("X002","P001","BELONGED_TO","","confirmed",0.9)
r_x3o = rel("X003","P001","BELONGED_TO","","confirmed",0.9)
r_turn = rel("P008","E015","PARTICIPATED_IN","2003-06-05","confirmed",0.85)
r_turn2 = rel("O001","E015","RECEIVED_EVIDENCE","2003-06-05","confirmed",0.9)
r_id = rel("P002","E028","CONFIRMED_CLOTHING_ID","2003-06-05","confirmed",0.85)
r_press = rel("P011","E016","SPOKE_AT","2003-06-10","confirmed",0.9)
r_hair = rel("X006","X002","FOUND_ON","2003-06","confirmed",0.8)
r_hair2 = rel("O006","X006","ANALYZED","2003","confirmed",0.8)
r_rec1 = rel("O005","E017","SEARCHED","2003-06-14","confirmed",0.85)
r_rec2 = rel("O002","E017","SEARCHED","2003-06-14","confirmed",0.9)
r_rec3 = rel("O004","E017","ASSISTED","2003-06-14","confirmed",0.8)
r_rec4 = rel("O011","E017","ASSISTED","2003-06-14","confirmed",0.75)
r_rec5 = rel("P002","E017","PRESENT_AT","2003-06-14","confirmed",0.8)
r_rec6 = rel("P015","E017","PARTICIPATED_IN","2003-06-14","confirmed",0.8)
r_recloc = rel("E017","L006","OCCURRED_AT","2003-06-14","confirmed",0.9)
r_x4 = rel("X004","L006","FOUND_AT","2003-06-14","confirmed",0.95)
r_x5 = rel("X005","L006","FOUND_AT","2003-06-14","confirmed",0.95)
r_x4id = rel("X004","P001","IDENTIFIED_AS","DNA; later 100%","confirmed",0.85)
r_dna1 = rel("O006","E018","TESTED","2003","confirmed",0.75)
r_dna2 = rel("O018","E018","TESTED","c.2005","speculative",0.4)
r_dna3 = rel("O017","E018","TESTED","c.2015","speculative",0.4)
r_dna4 = rel("D009","E018","DOCUMENTS","2003-","confirmed",0.6)
r_mix = rel("X005","D009","SUBJECT_OF","2003","disputed",0.4)
r_dc1 = rel("O007","D003","ISSUED","2003-10","confirmed",0.85)
r_dc2 = rel("D003","P001","CERTIFIES_DEATH_OF","2003-10","confirmed",0.85)
r_dc3 = rel("E019","D003","PRODUCED","2003-10","confirmed",0.85)
r_mem2 = rel("E020","P001","HONORED","2003-11-20","confirmed",0.7)
r_necro = rel("O005","D008","AUTHORED","2003","confirmed",0.55)
r_necro2 = rel("D008","E017","DOCUMENTS","2003","confirmed",0.55)
r_sar = rel("O002","D001","AUTHORED","","confirmed",0.8)
r_sar2 = rel("D001","E007","DOCUMENTS","1999","confirmed",0.8)
r_lcso = rel("O001","D002","AUTHORED","1999","confirmed",0.55)
r_book1 = rel("P002","D006","AUTHORED","2008","confirmed",0.85)
r_book2 = rel("P002","D007","AUTHORED","2017","confirmed",0.85)
r_book3 = rel("P004","D007","CO_AUTHORED","2017","confirmed",0.5)
r_af = rel("O008","D010","AUTHORED","","confirmed",0.7)
r_af2 = rel("D010","E008","DOCUMENTS","","confirmed",0.7)
r_pau = rel("P027","O013","RUNS","","confirmed",0.8)
r_pau2 = rel("P027","D014","AUTHORED","","confirmed",0.7)
r_pau3 = rel("P002","P027","MET_WITH","c.2010s","speculative",0.3,"Forum-only (CanAm); no independent confirmation of the meeting.")
r_tre1 = rel("O014","D011","PUBLISHED","2026","confirmed",0.95)
r_tre2 = rel("O014","D012","PUBLISHED","2024","confirmed",0.95)
r_tre3 = rel("O014","D013","PUBLISHED","2026","confirmed",0.95)
r_tre4 = rel("D012","D007","CITES","","confirmed",0.95)
r_tre5 = rel("D012","D002","CITES","","confirmed",0.95)
r_mlf = rel("P035","O015","LEADS","2015","confirmed",0.5)
r_mlf2 = rel("P035","P002","CORRESPONDED_WITH","2015-03","confirmed",0.5)
r_cn = rel("P036","O016","LEADS","2015","confirmed",0.5)
r_cn2 = rel("P036","P002","CORRESPONDED_WITH","2015-03","confirmed",0.5)
r_baden = rel("P031","E016","COMMENTED_ON","2003-06","speculative",0.3)
r_tip = rel("P002","E025","RECEIVED","c.2009","speculative",0.35)
r_death = rel("P002","E023","SUBJECT_OF","2025-04-15","confirmed",0.85)
r_rit = rel("P026","E024","PROCLAIMED","","confirmed",0.55)
r_trail1 = rel("L001","L009","LOCATED_IN","","confirmed",0.95)
r_trail2 = rel("L009","L010","LOCATED_IN","","confirmed",0.9)
r_trail3 = rel("L002","L001","TRAILHEAD_OF","","confirmed",0.95)
r_trail4 = rel("L001","L008","PARALLELS","","confirmed",0.9)
r_trail5 = rel("L001","L015","CONNECTS_TO","","confirmed",0.9)
r_trail6 = rel("L002","L011","ACCESSED_VIA","","confirmed",0.95)
r_trail7 = rel("L004","L001","ON","","confirmed",0.9)
r_trail8 = rel("L006","L005","NEAR","","confirmed",0.9)
r_twinlakes = rel("E001","L018","REPORTED_NEAR","1999-10-05","disputed",0.2)
r_pet = rel("P001","L019","HEADED_TOWARD","1999-10-02","speculative",0.3)
r_fam = rel("P001","L016","RESIDED_IN","1999","confirmed",0.9)
r_miede = rel("P034","L015","KILLED_BY_LION_AT","1997","confirmed",0.85)
r_unrec = rel("X012","E017","NOT_RECOVERED_IN","2003-06-14","disputed",0.5)
r_dow = rel("P019","O004","SPOKESPERSON_FOR","1999","confirmed",0.85)
r_dow2 = rel("P020","O004","EMPLOYED_BY","2003","confirmed",0.8)
r_camp = rel("P018","O001","SPOKESPERSON_FOR","2003","confirmed",0.85)
r_swan = rel("P021","E016","COMMENTED_ON","2003-06","confirmed",0.75)
r_access = rel("O001","P002","RESTRICTED_TRAIL_ACCESS_OF","1999-10","disputed",0.4)
r_comm = rel("O001","P002","LIMITED_COMMUNICATION_WITH","1999-10","disputed",0.45)
r_resp = rel("O001","E001","INVESTIGATED","1999-2003","confirmed",0.95)
r_cbiinv = rel("O006","E001","INVESTIGATED","2003","confirmed",0.75)

# evidence
ev("Jaryd (3) went missing Oct 2, 1999 hiking the Big South Trail in Roosevelt National Forest with his 6-year-old sister and 11 Christian Singles Network members; his father was not on the hike; the group had said it would only go to the fish hatchery.",
   ["P001","P002","P003","O003","E001","E002","L001","L010","L012",r_disv,r_disloc,r_lsw,r_hike1,r_hike2,r_hike3,r_hikeloc,r_hatch,r_sib,r_child,r_mem],"COL19")
ev("Poudre River Resort was owned by Allyn and his twin brother Arlyn; Allyn was divorced from the children's mother; trail 15 miles west of resort, 60 miles west of Fort Collins, trail 11 miles, 8,440 ft, Comanche Peak Wilderness.",
   ["P004","L003",r_own1,r_own2,r_twin,"L009",r_trail1],"COL19")
ev("SAR timeline: 10 a.m. group leaves resort; 11:30 two fishermen talk to Jaryd near Camp 2 and see group 50-80 ft away (last known to see him); ~12:15 group realizes he is missing and searches ~1 hr; ~4 p.m. Allyn calls 911, resort manager already had; 4:26 page to Bill Nelson; 5:07 page to SAR manager George Janson.",
   ["E003","E005","E006","P016","P017","L004","P009","P014","P030",r_fish1,r_fish2,r_fishE,r_fishE2,r_lastloc,r_e5,r_rep,r_rep2,r_dep,r_jansonO,"D001",r_sar,r_sar2],"COL19")
ev("Some hikers reported hearing a scream; Josallyn told her father it sounded like a playful scream.",["E004",r_scream,r_scream2],"COL19")
ev("Bill Nelson (later undersheriff) was in charge of the search; Justin Smith was a sergeant and the search PIO, now sheriff.",["P009","P010",r_nelson,r_smith,r_nelsonO,r_smithO],"COL19")
ev("Oct 3, 1999: Air Force Huey UH-1N from F.E. Warren AFB refueled at Fort Collins-Loveland airport, then crashed ~3:30 p.m. during low hovering search on upper Big South Trail with 4 Air Force members and SAR member Mark Sheets; all survived, two with significant injuries; Sheets spent 3 days at Poudre Valley Hospital.",
   ["V001","O008","E008","L007","L014","P013","L020",r_heli,r_helio,r_sheets,r_crashloc,r_refuel,r_hosp,r_srch4],"COL19")
ev("Oct 4, 1999: a Lama helicopter from GeoSeis Helicopters encountered swirling winds and returned to Fort Collins. Oct 5-7: 200+ trained searchers, a dozen dog teams, trackers, a dive team and a plane searched. Oct 8, 7 p.m.: search suspended.",
   ["V002","O010","E027","V003","E007","E010",r_lama,r_lamao,r_plane,r_srch2,r_river,r_susp2,"L008"],"COL19")
ev("June 4, 2003: Gary Watts and Rob Osborne found a white Tarzan tennis shoe, the other shoe, a brown fleece jacket and blue sweatpants turned inside out on a talus slope ~500 vertical feet (1,050 lateral feet) above the trail near Camp 2; jacket had apparent puncture marks; shoes little weathering.",
   ["P007","P008","E014","L005","X001","X002","X003",r_find1,r_find2,r_findloc,r_x1,r_x2,r_x3],"COL19")
ev("June 5, 2003: the hikers took photos and items to LCSO; photos emailed to Allyn, who confirmed the clothing and shoes were Jaryd's.",["E015","E028",r_turn,r_turn2,r_id,r_x1o,r_x2o,r_x3o],"COL19")
ev("June 14, 2003: LCSO, Larimer County SAR, Division of Wildlife and NecroSearch (later joined by Allyn and the local Child Protection Network) found a skull fragment in a crevice and a tooth on a log, ~180 ft north and ~20 ft higher than the clothing site, at ~9,120 ft.",
   ["E017","O005","O011","L006","X004","X005",r_rec1,r_rec2,r_rec3,r_rec4,r_rec5,r_recloc,r_x4,r_x5,r_trail8],"COL19")
ev("SAR member Don Davis recalled the skull being spotted under a shrub; initial DNA tests showed 86% likelihood; a decade later new DNA technology proved 100%.",["P015","E018",r_rec6,r_davisO,r_x4id],"COL19")
ev("CBI tests of the clothing (blood, hair) revealed little; death certificate lists manner 'undetermined, probable mountain lion attack'.",["O006","D003","X006",r_hair2,r_dc2,r_cbiinv,"D009",r_dna1,r_dna4],"COL19")
ev("Investigators questioned Allyn, group members, fishermen and the children's mother; Smith and Nelson said abduction was improbable; both believe a mountain lion killed Jaryd quickly.",["O001","O002",r_resp,r_srch1,r_srchloc],"COL19")
ev("A Fort Collins woman was charged for repeatedly and falsely claiming she knew a woman who abducted Jaryd; in May 2019 a California man who claimed to be Jaryd (DNA showed otherwise) was arrested in Douglas County for violating a restraining order.",
   ["P032","E021","P033","E022","L021",r_hoax,r_claim,r_claimloc,r_claim2],"COL19")
ev("Deborah Atadero is Allyn's wife of 16 years (as of 2019); Allyn retired as PE teacher at Falcon Bluffs Middle School.",["P006",r_spouse],"COL19")
ev("Mark Sheets was a Larimer County SAR member for 30 years until 2017; relieved manager George Janson; 13-inch gash and other injuries.",[r_sheetsO,"P013"],"COL19")
ev("Same Coloradoan reporting syndicated by AP: Watts and Osborne discovery 500 vertical feet above trail; official search called off after a week; prints found but nothing conclusive; 1991 and 1997 fatal lion attacks.",["E014","P034","L015",r_miede],"AP19")
ev("Wikipedia: born Jan 2, 1996; parents Allyn J. Atadero (1958-2025) and Stacie Mckissick; remains recovered June 14; death certificate Oct 2003; family memorial Nov 20, 2003; Gov. Bill Ritter declared Recreational Safety Awareness Week; two books by Allyn.",
   ["P005","E019","E020","P026","E024","D006","D007",r_child2,r_dc1,r_dc3,r_mem2,r_rit,r_book1,r_book2,"O007"],"WIKI")
ev("Allyn J. Atadero, 67, died April 15, 2025 (obituary, via search excerpt).",["E023",r_death],"OBIT")
ev("Coloradoan 2025: Allyn died 26 years after son's disappearance; 'next day' searchers found skull nearby; death certificate 'undetermined, probable mountain lion attack'.",["E023","D003"],"COL25")
ev("Denver7 2024: Smith (then LCSO sergeant, later sheriff) confident a mountain lion was responsible; Allyn helped push for Colorado AMBER Alert and sat with Gov. Owens at signing.",["P010",r_amb3,"E013"],"DEN7")
ev("Sheriff Jim Alderden (June 10, 2003 press conference): clues consistent with predator attack; clothing ~150 ft from where last seen, ~1.25 miles up trail; no blood; two hair types (light, dark) to be analyzed.",["P011","E016",r_press,r_alder,r_hair,"X006"],"9N03")
ev("9News 2019: 'There was never an official cause of death given'; Allyn describes recovery of cranium and tooth.",["E018"],"9N19")
ev("Denver Post Oct 7, 1999: searchers found lion tracks near prints thought to be Jaryd's ~1,000 ft up a boulder field; Sgt. Smith said cat tracks ~0.1 mile from child prints, no intersection; DOW officials said prints might be a bear's; DOW spokesman Todd Malmsbury; Deputy Cindy Gordon.",
   ["E009","X007","X008","O004","P019","P012",r_trk1,r_trk2,r_trk3,r_trk4,r_dow,r_gordon,r_srch3],"DP991007")
ev("Denver Post Oct 3, 2000: ~50 people at anniversary 'service for healing and hope'; six-day search; sighting reports at Mesa Verde and Nebraska did not pan out; Allyn said 'The sheriff thinks he drowned'; Capt. Bill Nelson quoted.",
   ["E011",r_anniv,"L017","E026",r_mvloc],"DP001003")
ev("CNN Oct 5, 1999: last seen wearing hooded sweatshirt, sweatpants and fleece jacket; hiking with 11 or 12 people in a church group from Littleton; group stayed at Poudre River Resort; hikers split into two groups; parents not on hike; Air Force helicopter crash, five aboard taken to hospital.",
   ["L016",r_fam],"CNN991005")
ev("LA Times/AP Oct 5, 1999: five injured in Air Force helicopter crash; Jaryd of Littleton disappeared 'near Twin Lakes'.",["L018",r_twinlakes],"LAT991005")
ev("LA Times/AP Oct 7, 1999: trackers said child-like prints were bear tracks; lion prints confirmed; a boot print still thought to be Jaryd's; 69 searchers Wed., scaled to 12; canyon '20 miles west of Fort Collins'.",["X013",r_trk5],"LAT991007")
ev("LA Times/AP Oct 9, 1999: Sheriff Alderden called off search Friday after a week; investigators believed he probably died of a fall or exposure; up to 70 searchers.",[r_susp,"E010"],"LAT991009")
ev("Deseret/AP Oct 6, 1999: two unidentified fishermen saw Jaryd; he asked if there were bears in the woods; described his walking stick.",["X009",r_stick,"P016","P017"],"DES991006")
ev("Deseret/AP Oct 7, 1999: nearly 70 rescuers scaled to ~12; group known as the Christian Singles Network.",["O003"],"DES991007")
ev("CBS Oct 1999: mother Stacie Mckissick quoted; Allyn: 'where the cougar prints and a little person's prints come together, the child's prints disappear'; four injured in helicopter crash; police say no evidence of abduction.",["P005"],"CBS991007")
ev("CBS/AP June 11, 2003: clothing found in Comanche Peak Wilderness several hundred feet above trail; jacket appeared intact, pants inside out with right leg missing; DOW's Fred Quartarone; forensics expert Jack Swanburg.",["P020","P021",r_dow2,r_swan],"CBS030611")
ev("AP June 9, 2003: LCSO spokeswoman Eloise Campanella; clothing ~550 feet from trail; trail dedicated to Jaryd in October 2000 by then-President Clinton; LCSO handed out whistles.",["P018",r_camp,"P024",r_law3,r_whistle],"PLV030609")
ev("Greeley Tribune June 11, 2003: clothing ~1.25 mi up and 1,000 ft off trail, 436 vertical ft on 40-45 degree slope; hikers said they had not been in the area before; area searched by helicopter for two days before crash.",["L005"],"GT030611")
ev("Greeley Tribune 2007: Air Force investigation found helicopter flew too low and slow, downdraft sank it; Sheets believes too much fuel; 11-inch gash.",["D010",r_af,r_af2],"GT071118")
ev("Public Law 106-324 (Oct 19, 2000) dedicates the Big South Trail to Jaryd Atadero's legacy, finds he was last seen the morning of Oct 2, 1999, 1.5 miles from trailhead, and requires an interpretive trailhead sign.",
   ["D004","E012","X011","O009","O012",r_law4,r_law5,r_law6,r_law7,r_sign],"PLAW")
ev("Congressional Record: Rep. Tancredo sponsored H.R. 3817; Rep. Udall cosponsor; 7-day search by volunteers, Air Force, Larimer and Arapahoe County authorities; 4,000+ Jaryd Atadero Legacy Whistles distributed.",["P022","P023","O019","X010",r_law1,r_law2,r_srch5],"CREC")
ev("CBI: Gov. Bill Owens signed AMBER Alert Plan Program HB 02-1083 on April 1, 2002, CBI as liaison.",["P025","D005",r_amb1,r_amb2,r_amb4],"CBI")
ev("USFS: Big South Trailhead lat 40.634227, lon -105.807034; 10.4 mi trail entering Comanche Peak Wilderness; access via CO 14; connects to RMNP.",["L002",r_trail3,r_trail4,r_trail5,r_trail6,"L011",r_trail2,r_trail7],"USFS")
# Kept only as the CanAm-only bundle pending Mystic's confirmation to delete (proposals §e).
# Shared claims it once supported are now cited to TRE, D002 or the book. EXCLUDE_CANAM drops this row and P027/O013/D014/R132-R134.
ev("CanAm (Paulides) relays Allyn's account: family threatened with arrest for going on trail; scent bag held Allyn's shorts; DNA 85% and tooth mixture per Ohio expert; hairs non-human, not lion; mandible, teeth, T-shirt, underwear not found; Arlyn came from California.",
   ["P027","O013","D014",r_pau,r_pau2,r_pau3],"CANAM")
# --- user's write-up
ev("User write-up timeline: 9:00 decision; group left hatchery without telling Allyn, stopped at Poudre Falls, arrived Big South 10:30 (~16.5 mi from resort); three loose groups started 10:40-10:50; Jaryd in care of family friend 'Janet'; ~11:20 lost sight; scream 11:30-noon; last seen around Campsite #2 or #3.",
   ["P029","L013","D011","O014",r_janet,r_janet2,r_falls,r_tre1,"E004"],"TRE")
ev("User write-up: Jaryd headed toward a boulder field in the direction of Peterson Lake (stated as 'less clear').",["L019",r_pet],"TRE",0.35)
ev("User write-up: resort manager 'Butch' called search and rescue immediately.",["P030"],"TRE")
ev("User write-up (allegation): sheriff refused virtually all communication with the family and threatened arrest if they aided the search; trackers turned away.",[r_comm,r_access,"P037",r_gb],"TRE",0.4)
ev("User write-up: tracker Rod 'Seaux' Larreau tracked Jaryd's last known point to a high ridge; clothing later found 35 ft north of that spot.",["P028",r_seaux,r_seaux2],"TRE",0.4)
ev("User write-up: a Mesa Verde ranger reported a boy called something like 'Gerald'; the woman volunteer who relayed it was later arrested for fabricating information.",["P038",r_mv,r_hoaxmv],"TRE",0.35)
ev("User write-up: Fox News consulted Dr. Michael Baden on lack of remains (not independently verified).",["P031",r_baden],"TRE",0.3)
ev("User write-up: ~2009 a reporter told Allyn an anonymous caller said an arrest would come; legitimacy undetermined.",["E025",r_tip],"TRE",0.3)
ev("User write-up: DNA - skull 86%; tooth destroyed; out-of-state lab saw two DNA profiles in tooth electropherogram; Texas firm delayed by Katrina; final 100% match years later.",["O018",r_dna2],"TRE",0.4)
ev("Part One quotes LCSO Supplemental Field Incident Report 99-06-59.S02 (p.5) that three DOW staff judged lion tracks older than the small prints (likely bear), and (p.6) dive teams reported 95-100% probability of detection.",
   ["D002","D012",r_lcso,r_tre2,r_tre5],"TRE1")
ev("Part One quotes 'Missing: When the Son Sets' (Allyn & Arlyn Atadero) emails (Mar 2015) from Tim Dunbar (Mountain Lion Foundation) and Michelle LaRue (Cougar Network) doubting a lion attack.",
   ["P035","P036","O015","O016",r_mlf,r_mlf2,r_cn,r_cn2,r_tre4,r_book3],"TRE1")
ev("Part One quotes the NecroSearch report (via the book): absence of stains indicates clothing removed before significant bleeding/decomposition; predation by a large carnivore, possibly mountain lion, most plausible explanation.",["D008",r_necro,r_necro2],"TRE1")
ev("Part Two: finders named Robert Osborne and 'Gareth' Watts; tooth with broken roots on a log; skull upside down under a tree; CBI 87% match; Technical Associates (California) confirmed match 16 years after; underwear and a blue tank top not recovered, as well as other skeletal remains or bone fragments.",
   ["D013","O017",r_tre3,r_dna3,"X012",r_unrec],"TRE2")


exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"sr_additions.py")).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"book_additions.py")).read())

ev("User write-up: members of the Atadero family posed as a birdwatching group and were allowed on the trail.",[r_access],"TRE",0.4)

# Proposal (a), applied 2026-12-01: new rows for C34, C35, C37, C38. Existing rows left as they are.
# Reliability 0.9 for what an officer wrote; 0.7 for a witness statement recorded in D002; 0.5 for TRE.
ev("D002 p.82 (Osborne's written statement): they hiked past camp 2, then climbed east; the clothing was found after about 20 minutes, the items within about 30 ft of each other.",
   ["D032","P008","R089","R097","L004","E014"],"SR",0.7, page_locator="D002 p.82", section="D032")
ev("D002 p.84 (Watts's written statement, handwriting checked against the scan p.86): they stayed on the main trail up to \"Camp I\", then bushwhacked up and to the right of Camp I; the items were within about 20 ft.",
   ["D032","P007","R088","R219","E014"],"SR",0.7, page_locator="D002 p.84 (scan p.86)", section="D032")
ev("D002 p.42 (Cpl. Gilliam, S11): the clothing was found \"a short distance after camp marker number 2\", up the side \"several hundred feet.\"",
   ["D024","P044","L004","L005","E014"],"SR",0.9, page_locator="D002 p.42", section="D024")
ev("D002 p.34 (Inv. Sullivan, S09): Watts said they had hiked \"in the area of the Big South Trail around Cameron Pass.\"",
   ["D022","P042","P007","L001","L002","L011"],"SR",0.7, page_locator="D002 p.34", section="D022")
ev("Thunder Street case page: \"The case was officially closed in 2003.\"",
   ["D011","E037"],"TRE",0.5, page_locator="case page, timeline / closing paragraph; no PDF page")
ev("D002 p.3 (original 99-09573 narrative): the page described a missing \"five year old.\"",
   ["D015","P001"],"SR",0.9, page_locator="D002 p.3", section="D015")
ev("D002 p.22 (Fawcett, S03): he was paged about a lost \"five year old\" on the Big South Trail \"approximately mile marker 74.\"",
   ["D018","P041","P001"],"SR",0.9, page_locator="D002 p.22", section="D018")
ev("D002 p.47 (ES 99-06-59 synopsis, Nelson): a \"5 1/2 year old\" boy missing from the Poudre / Big South area.",
   ["D028","P009","P001"],"SR",0.9, page_locator="D002 p.47", section="D028")

# C06 (Mystic, 2026-12-04): D007 pp.137-138 confirm Larreau's account to Allyn. The pages do not say the lion tracks were "much older."
ev("D007 pp.137-138 (Allyn's first-person account): at a gathering, Allyn overheard someone tell the sheriff about small shoeprints crossing mountain lion prints; searchers spoke to the media about a possible tragic conclusion. The sheriff walked away from Seaux (Larreau, the man who had given Allyn a map a few nights earlier). Larreau told Allyn: 'I was on the east side of the trail, and I was following the prints of a small shoe, which could be your son's. As I followed the trail, the shoeprints disappeared at the intersection of mountain lion prints.' On p.138 Larreau continued: 'I wish the sheriff would have stayed and listened to the rest of the story about what I found. I followed the tracks of the mountain lion for a long distance, and that cat never saw your son. There was no blood, clothes, dragging marks, or any sign of a struggle. I guarantee you, that cat never saw your son.' These pages do not say the lion tracks were 'much older'; Mystic's earlier recollection that Larreau said they were older is not stated here. Disputed where this conflicts with the Sheriff's report framing.",
   ["D007","P002","P028","P011","E030"],"BOOK",0.6, page_locator="D007 pp.137-138")
ev("D007 p.138 (Allyn's first-person account): at the emergency press conference that followed, the sheriff said a tracker had found a little boy's tracks that disappeared where they intersected a mountain lion's, publicly framing a possible lion attack. Allyn then told the media the tracker had reassured him the lion never saw his son. Disputed where this conflicts with the Sheriff's report framing.",
   ["D007","P002","P011","P028","O001","E030"],"BOOK",0.6, page_locator="D007 p.138")

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"seed_postprocess.py")).read())

# write
def w(name, header, rows):
    with open(os.path.join(OUT,name),"w",newline="") as f:
        c=csv.writer(f, quoting=csv.QUOTE_MINIMAL); c.writerow(header); c.writerows(rows)
w("entities.csv",["id","type","name","properties","notes"],E)
w("relationships.csv",["id","from_id","to_id","rel_type","date","status","confidence","notes"],R)
w("evidence.csv",["id","claim","supports","source_title","source_url","source_date","source_type","reliability","source_key","page_locator","section","independence_group"],EV)

# contradictions.csv flags withdrawn items so they stay out of active analysis.
# Text remains in contradictions.md. Status phrase is Mystic's 2026-12-01 ruling.
WITHDRAWN_STATUS = "withdrawn - sole source was CanAm (excluded per Mystic, 12/1/2026); reinstate if independent evidence emerges"
WITHDRAWN_CONTRADICTIONS = {"C21", "C25", "C26", "C36"}
WITHDRAWN_BULLETS = {
    "C01": '"500+ ft, over two miles from the trailhead"',
    "C07": "resort-to-trail 20 mi",
    "C18": '85% DNA figure; "Ohio expert"',
}
CONTRADICTION_STATUS = {
    "C06": ("unresolved", "The book (EV129, EV130) confirms Larreau and the sheriff saw the same intersection of tracks but differ on its meaning. Pair EV129 vs EV078 and EV130 vs EV078; also EV078 vs EV080 (DOW bear finding stands). Mystic's earlier recollection that Larreau said the lion tracks were older is not stated on pp.137-138."),
    "C34": ("open", "Paired EV121 vs EV122 and EV123 vs EV122. Open until the clothing-site GPS is in hand."),
    "C35": ("open", "Minor. EV124 (Cameron Pass wording) paired with L002/L011 geography."),
    "C37": ("resolved", "Official closure 12/20/2004 (EV099). EV125's 2003 date is the DNA announcement, not the disposition."),
    "C38": ("resolved", "Early dispatch errors. He was 3 (EV001); place of occurrence is MM 76 (EV055). EV126-EV128 record the wording."),
}
import re as _re
_crows = []
_md = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "contradictions.md"), encoding="utf-8").read()
for m in _re.finditer(r"^## (C\d+)\.\s+(.*)$", _md, _re.M):
    cid, title = m.group(1), m.group(2).strip()
    if cid in WITHDRAWN_CONTRADICTIONS:
        st, notes = "withdrawn", WITHDRAWN_STATUS
    elif cid in CONTRADICTION_STATUS:
        st, notes = CONTRADICTION_STATUS[cid]
        if cid in WITHDRAWN_BULLETS:
            notes = (notes + " Withdrawn bullet(s): %s. %s" % (WITHDRAWN_BULLETS[cid], WITHDRAWN_STATUS)).strip()
    elif cid in WITHDRAWN_BULLETS:
        st, notes = "active", "Withdrawn bullet(s): %s. %s" % (WITHDRAWN_BULLETS[cid], WITHDRAWN_STATUS)
    else:
        st, notes = "active", ""
    _crows.append([cid, title, st, notes])
w("contradictions.csv", ["id", "title", "status", "notes"], _crows)

# contradiction_pairs.csv — proposal (b) applied 2026-12-04. Source file plus revisions.
# pair_state=withdrawn rows stay out of active analysis (CanAm / EV041).
_pairs_src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "contradiction_pairs_source.csv")
_pairs = list(csv.DictReader(open(_pairs_src, encoding="utf-8")))
_pair_fields = ["id","contradiction_id","topic","topic_state","evidence_a","evidence_b","aspect","pair_state","favored_evidence","resolved_by_evidence","resolved_by_documents","resolution_note"]

def _set_pair(rows, a, b, **kw):
    found=False
    for r in rows:
        ids={r["evidence_a"], r["evidence_b"]}
        if ids=={a,b} and (not kw.get("cid") or r["contradiction_id"]==kw.get("cid")):
            for k,v in kw.items():
                if k=="cid": continue
                r[k]=v
            found=True
    return found

# C27: reword EV055 vs EV003 note
_ok=_set_pair(_pairs, "EV055", "EV003", cid="C27",
    aspect="official reported-at 14:19 (D002) vs ~4 p.m. 911 call in the Coloradoan SAR timeline (EV003)",
    pair_state="unresolved",
    resolution_note="Real ~1h40m clock-time conflict, not a data error. Fawcett was paged at 14:25 (EV068), which fits 14:19 better than 4 p.m.")
if not _ok:
    raise SystemExit("C27 EV055 vs EV003 pair missing from source")

# C06 overall topic is unresolved after the book pages
for r in _pairs:
    if r["contradiction_id"]=="C06":
        r["topic_state"]="unresolved"

# Flag CanAm / EV041 pairs withdrawn (includes C25, C26, C36)
for r in _pairs:
    if r["evidence_a"]=="EV041" or r["evidence_b"]=="EV041" or r["contradiction_id"] in {"C21","C25","C26","C36"}:
        r["pair_state"]="withdrawn"
        if r["contradiction_id"] in {"C21","C25","C26","C36"}:
            r["topic_state"]="withdrawn"
        note="withdrawn - sole source was CanAm (excluded per Mystic, 12/1/2026); reinstate if independent evidence emerges"
        r["resolution_note"]=(r["resolution_note"]+"; " if r["resolution_note"] else "")+note

def _add_pair(cid, topic, topic_state, a, b, aspect, pair_state, favored="", resolved_by_ev="", resolved_by_doc="", note=""):
    _pairs.append({
        "contradiction_id": cid, "topic": topic, "topic_state": topic_state,
        "evidence_a": a, "evidence_b": b, "aspect": aspect, "pair_state": pair_state,
        "favored_evidence": favored, "resolved_by_evidence": resolved_by_ev,
        "resolved_by_documents": resolved_by_doc, "resolution_note": note,
    })

# C06 book pairs (EV078 vs EV080 already in the source; kept narrowed toward EV080)
_add_pair("C06","The 1999 tracks","unresolved","EV129","EV078",
    "Larreau to Allyn (book pp.137-138): cat never saw the boy, no sign of a struggle, vs the Sheriff's report framing",
    "unresolved", note="Book confirms Larreau reported the same intersection; they differ on its meaning.")
_add_pair("C06","The 1999 tracks","unresolved","EV130","EV078",
    "sheriff's emergency press conference (book p.138) publicly framed a possible lion attack vs the Sheriff's report framing",
    "unresolved", note="Same intersection of tracks; they differ on its meaning.")

# C34, C35, C37, C38 from proposal (a)
_add_pair("C34","Where the finders left the trail","open","EV121","EV122",
    "Osborne: past camp 2, then east vs Watts: up to Camp I, then bushwhacked right",
    "open", note="Open until the clothing-site GPS is in hand.")
_add_pair("C34","Where the finders left the trail","open","EV123","EV122",
    "Gilliam: short distance after camp marker number 2 vs Watts: Camp I",
    "open", note="Open until the clothing-site GPS is in hand.")
_add_pair("C35","Watts's location description","open","EV124","EV040",
    "Watts hiked 'in the area of the Big South Trail around Cameron Pass' vs USFS Big South trailhead in Poudre Canyon / CO 14",
    "open", note="Probably loose phrasing. Open, minor.")
_add_pair("C37","When the case closed","resolved","EV125","EV099",
    "Thunder Street case page: officially closed in 2003 vs official closure 12/20/2004",
    "resolved", favored="EV099", resolved_by_ev="EV099", resolved_by_doc="D026",
    note="Official closure 12/20/2004; the 2003 date is the DNA announcement, not the disposition.")
_add_pair("C37","When the case closed","resolved","EV125","EV098",
    "write-up 'closed in 2003' vs the 10/24/2003 DNA news release",
    "resolved", favored="EV099", resolved_by_ev="EV099;EV098", resolved_by_doc="D026;D037",
    note="EV098 is identification (10/24/2003), not closure.")
_add_pair("C38","Age and location in the initial dispatch","resolved","EV126","EV001",
    "original narrative 'five year old' vs age 3",
    "resolved", favored="EV001", note="Early dispatch error. He was 3.")
_add_pair("C38","Age and location in the initial dispatch","resolved","EV127","EV001",
    "Fawcett paged about a lost 'five year old' vs age 3",
    "resolved", favored="EV001", note="Early dispatch error. He was 3.")
_add_pair("C38","Age and location in the initial dispatch","resolved","EV128","EV001",
    "Nelson synopsis '5 1/2 year old' vs age 3",
    "resolved", favored="EV001", note="Early dispatch error. He was 3.")
_add_pair("C38","Age and location in the initial dispatch","resolved","EV127","EV055",
    "Fawcett 'approximately mile marker 74' vs face sheet MM 76",
    "resolved", favored="EV055", resolved_by_ev="EV055", resolved_by_doc="D015",
    note="Early dispatch error. Place of occurrence is MM 76.")

_pair_rows=[]
for i,r in enumerate(_pairs,1):
    _pair_rows.append([
        "CP%03d"%i, r["contradiction_id"], r["topic"], r["topic_state"],
        r["evidence_a"], r["evidence_b"], r["aspect"], r["pair_state"],
        r.get("favored_evidence") or "", r.get("resolved_by_evidence") or "",
        r.get("resolved_by_documents") or "", r.get("resolution_note") or "",
    ])
w("contradiction_pairs.csv", _pair_fields, _pair_rows)

# validate
eids={e[0] for e in E}; rids={r[0] for r in R}
assert len(eids)==len(E) and len(rids)==len(R)
bad=[(r[0],x) for r in R for x in r[1:3] if x not in eids]
sup=set(); badev=[]
for e in EV:
    for x in e[2].split(";"):
        if x and x not in eids|rids: badev.append((e[0],x))
        if x: sup.add(x)
uns=sorted((eids|rids)-sup)
prop_err=[]
prop_semi=re.compile(r"=[^|]*;\s*\w+=")
for e in E:
    p=e[3]
    if not p: continue
    if prop_semi.search(p):
        prop_err.append((e[0],"semicolon used as key=value delimiter", p[:120]))
    for part in p.split("|"):
        if "=" not in part or part.startswith("=") or part.endswith("=") and part.count("=")==1 and not part.split("=")[1]:
            # allow empty values, flag missing '='
            pass
        if "=" not in part:
            prop_err.append((e[0],part))
        elif "|" in part.split("=",1)[1]:
            prop_err.append((e[0],part))
date_re=re.compile(r"^(?:c\.\s*)?(?:\d{4}(?:-\d{4}|-\d{2}(?:-\d{2})?)?)(?:(?:\s+to\s+|/)(?:c\.\s*)?(?:\d{4}(?:-\d{4}|-\d{2}(?:-\d{2})?)?|\d{2}(?:-\d{2})?))?(?:-present)?$|^(?:c\.\s*)?\d{4}s$|^\d{4}-$|^\d{4}-present$")
date_err=[]
for r in R:
    while len(r)<8: r.append("")
    d=(r[4] or "").strip()
    if d and not date_re.match(d):
        date_err.append((r[0],d))
raw_err=[]
banned=["Janice McQuain","JANICE MCQUAIN","Geoffrey Ruckel","David Ruckel","Steven Kovarovics","Sharon Hallett","Monique VanRhyn","Brent Essing","Lori Williams","Wendell Day","Jane Oliver","Laura Tucker","Jeanine DeVito","Carolyn Easthope","Melanie Horn","Bradley Bauer","Ryan Stoner","Hanna Kraus","Shirley Hinton","Andy Hinton","Linda Williams","Patricia Restelli"]
name_err=[]
for label,rows in (("entities",E),("relationships",R),("evidence",EV)):
    for row in rows:
        for cell in row:
            if not isinstance(cell,str): continue
            if "_raw/" in cell or "_raw\\" in cell:
                raw_err.append((label,row[0],cell[:80]))
            for nm in banned:
                if nm in cell:
                    name_err.append((label,row[0],nm))
ig_err=[]
for e in EV:
    src = e[8] if len(e)>8 else ""
    ig = e[11] if len(e)>11 else ""
    expected = independence_group(src)
    if len(e)<12 or not ig or ig != expected:
        ig_err.append((e[0], src, ig, expected))
print("entities",len(E),"rels",len(R),"evidence",len(EV))
print("bad rel refs",bad); print("bad ev refs",badev); print("unsupported",uns)
print("prop errors",prop_err); print("date errors",date_err)
print("raw-path errors",raw_err); print("private-name errors",name_err)
print("independence_group errors",ig_err)
# contradictions.csv: 40 rows; C21, C25, C26, C36 withdrawn; no leftover CanAm graph when excluded
cx_err=[]
if len(_crows)!=40:
    cx_err.append(("count", len(_crows)))
_expected_w = {"C21","C25","C26","C36"}
_got_w = {r[0] for r in _crows if r[2]=="withdrawn"}
if _got_w != _expected_w:
    cx_err.append(("withdrawn", sorted(_got_w)))
if EXCLUDE_CANAM:
    leftover = [e[0] for e in E if e[0] in {"P027","O013","D014"}]
    leftover += [r[0] for r in R if r[0] in {"R132","R133","R134"}]
    leftover += [e[0] for e in EV if e[0]=="EV041" or (len(e)>8 and e[8]=="CANAM")]
    if leftover:
        cx_err.append(("canam leftover", leftover))
print("contradictions", len(_crows), "withdrawn", sorted(_got_w), "errors", cx_err)
# contradiction pairs
pair_err=[]
eids_ev={e[0] for e in EV}
need=[("C06","EV129","EV078"),("C06","EV130","EV078"),("C06","EV078","EV080"),
      ("C34","EV121","EV122"),("C34","EV123","EV122"),("C35","EV124","EV040"),
      ("C37","EV125","EV099"),("C38","EV126","EV001"),("C38","EV127","EV055"),
      ("C27","EV055","EV003")]
have={(r[1], frozenset((r[4],r[5]))) for r in _pair_rows}
for cid,a,b in need:
    if (cid, frozenset((a,b))) not in have:
        pair_err.append(("missing", cid, a, b))
for r in _pair_rows:
    st=r[7]
    if st=="withdrawn":
        continue
    for ev in (r[4], r[5]):
        if ev not in eids_ev:
            pair_err.append(("bad ev", r[0], ev))
    if "EV041" in (r[4], r[5]):
        pair_err.append(("active CanAm pair", r[0]))
n_pairs=len(_pair_rows)
n_wd=sum(1 for r in _pair_rows if r[7]=="withdrawn")
print("pairs", n_pairs, "withdrawn", n_wd, "active", n_pairs-n_wd, "errors", pair_err)
if prop_err or date_err or raw_err or name_err or bad or badev or ig_err or cx_err or pair_err:
    raise SystemExit("validation failed")
