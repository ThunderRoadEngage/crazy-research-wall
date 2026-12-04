# Book D007 'Missing: When the Son Sets' (Allyn & Arlyn Atadero, 2017) - user-provided Kindle screenshot(s).
# Exec'd by build.py after sr_additions.py. Uses setE/setR/n from sr_additions.
S['BOOK'] = ("Missing: When the Son Sets: The Jaryd Atadero Story (Allyn & Arlyn Atadero) - Allyn's first-person account; Kindle screenshots of pp.316-318 and p.320 provided by user",
             "isbn:978-1542751391 (no public URL; user screenshot on file)", "2017", "book", 0.6)
setE("D007","Book: Missing: When the Son Sets: The Jaryd Atadero Story (Allyn & Arlyn Atadero)",
     "year=2017;isbn=978-1542751391;pages_cited=137-138, 316-318, 320 (Kindle screenshots from user)",
     "Primary source for TRE docs. p.320 contains Allyn's account of the 2014 Technical Associates result and the start of 'A Sister's Perspective' by Josallyn Atadero.")
e=getE("O017"); e[4]="Final confirming DNA work per D007 p.320 (Jan 2014) and TRE2. Book also says Allyn later learned the firm did a DNA test for Kobe Bryant years before; not verified, not used."
setE("P003",None,"role=sister|age_1999=6|note=co-contributor to D007 ('A Sister's Perspective')",None)
ent("P080","Person","Marc (surname unknown)","role=Technical Associates staff (DNA)","Named only by first name in D007 p.320.")
ent("E042","Event","Technical Associates phones Allyn with DNA result (2014-01-22)","date=2014-01-22;result='beyond a reasonable doubt, it was Jaryd' (per Allyn);percentage=none stated","Allyn's account in D007 p.320. Not in the Sheriff's report (case closed 2004-12-20).")
n["marc_emp"]=rel("P080","O017","EMPLOYED_BY","2014","speculative",0.6)
n["marc_call"]=rel("P080","E042","PARTICIPATED_IN","2014-01-22","speculative",0.6)
n["allyn_call"]=rel("P002","E042","PARTICIPATED_IN","2014-01-22","speculative",0.6)
n["call_dna"]=rel("E042","E018","PART_OF","2014-01-22","speculative",0.6)
n["josa_book"]=rel("P003","D007","CONTRIBUTED_TO","2017","confirmed",0.6)
setR(r_x4id,"confirmed",0.8,"2003-10-24",notes="CBI 88.6% exclusion, one locus; coroner ruling by 2004-12-20; Technical Associates 'beyond a reasonable doubt' 2014-01-22 per D007 p.320 (no percentage stated).")
ev("D007 p.320 (note dated 'January 7, 2104' [sic; clearly 2014], from 'Marc' to Allyn): 'We seem to have a fairly large amount of DNA, but with inhibitory substances', to be cleaned up before amplifying and typing.",
   ["D007","P080","O017",n["marc_emp"],r_dna3],"BOOK")
ev("D007 p.320 (Allyn's account): Marc called him on January 22, 2014 and said 'beyond a reasonable doubt, it was Jaryd.' No percentage or lab report is given on the page.",
   ["E042",n["marc_call"],n["allyn_call"],n["call_dna"],r_x4id],"BOOK")
ev("D007 p.320: after Allyn's account, a section titled 'A Sister's Perspective' by Josallyn Atadero begins.",["P003",n["josa_book"]],"BOOK")
ev("User statement (Mystic, 2026-11-27), attributed to D007 with no page cited yet: the DNA was retested two more times by two different firms, and only one came back as a positive match for Jaryd. The other firm is likely the Texas firm in TRE.",
   ["O018",r_dna2],'BOOK',0.5)

# ---- D007 pp.316-318 (user transcription of Kindle screenshots), Allyn's account
# pp.316-318 use the same BOOK source key as p.320 (one work).
setE("O018","University of Northern Texas (as named in book)","role=DNA lab that received the cranium 2005 via NCMEC (D007 pp.316-318)",
     "Likely University of North Texas Center for Human Identification; unverified. Earlier TRE label: 'Texas DNA firm'.")
e=getE("P006"); e[4]="Quoted in 2019 coverage. Called 'Debbie' in D007 (pp.316, 318); included in her role as Allyn's wife only."
ent("P081","Person","Dr. Anthony Bruno","role=DNA/electropherogram expert consulted by Allyn on the ORIGINAL 2003 CBI electropherograms only (not the UNT or Technical Associates tests)","Full name and scope per user (Mystic, 2026-11-27); D007 p.316 says he could read the electropherograms but could not perform a new test. Book places his review before June 2005, while D002 p.47 has CBI sending the electropherograms 2006-05-04 - timing unreconciled.")
ent("P082","Person","Jim (surname unknown)","role=NCMEC representative (per D007)","Met Allyn June 2005; relayed 'It's him!' call (D007 pp.316,318).")
ent("E043","Event","Dr. Anthony Bruno reviews original 2003 CBI electropherograms for Allyn","date=before 2005-06 (per D007 p.316 sequence)","Allyn's account.")
ent("E044","Event","Missing Children's Week meeting at Colorado Capitol (2005-06)","date=2005-06","Allyn and Debbie met NCMEC's Jim, who offered a further test (D007 p.316).")
ent("E045","Event","Cranium sent to 'University of Northern Texas' lab (2005)","date=2005 (after June)","D007 p.317.")
ent("E046","Event","Testing delayed by Hurricane Katrina (2005-08-29 onward)","","D007 p.317, Allyn's account.")
ent("E047","Event","Lab tells Allyn 'we've exhausted all of our efforts' (late May, year not stated, presumably 2006)","","D007 p.317.")
ent("E048","Event","NCMEC's Jim calls next day: 'It's him!' (basis not given)","date=c.2006|sequence=day after E047","D007 p.318; Allyn doubted it.")
ent("E049","Event","Debbie Atadero's request to Gov. Bill Owens for help (per Allyn's account)","date=c.2005-06","D007 p.318: Allyn wondered whether the call came because of this request, after waiting almost a year. Allyn's account only.")
b={}
b["bruno"]=rel("P081","E043","CONDUCTED","c.2005","speculative",0.6)
b["bruno2"]=rel("P002","P081","CONSULTED","c.2005","speculative",0.6)
b["bruno3"]=rel("E043","X020","REVIEWED","c.2005-06","speculative",0.6,"Original 2003 CBI data only.")
b["bruno4"]=rel("E043","D035","REVIEWED_DATA_FROM","2003","speculative",0.6,"CBI lab report M03-0413.")
b["bruno_mix"]=rel("P081","X005","ASSESSED_MIXTURE_OF_2+_INDIVIDUALS","c.2005","speculative",0.5)
b["ncmec_jim"]=rel("P082","O025","EMPLOYED_BY","2005","speculative",0.6)
b["mcw1"]=rel("P002","E044","PARTICIPATED_IN","2005-06","speculative",0.6)
b["mcw2"]=rel("P006","E044","PARTICIPATED_IN","2005-06","speculative",0.6)
b["mcw3"]=rel("P082","E044","PARTICIPATED_IN","2005-06","speculative",0.6)
b["send1"]=rel("P002","E045","SENT_EVIDENCE_IN","2005","speculative",0.6)
b["send2"]=rel("X004","O018","SENT_TO","2005","speculative",0.6)
b["send3"]=rel("O025","E045","ARRANGED","2005","speculative",0.6)
b["kat"]=rel("E046","E045","DELAYED","2005-08/2006","speculative",0.6)
b["exh"]=rel("O018","E047","REPORTED","c.2006-05","speculative",0.6,"Late May, year unstated in the book, presumably 2006.")
b["him"]=rel("P082","E048","REPORTED","c.2006","disputed",0.4,"Day after E047 (late May, year unstated, presumably 2006).")
b["him2"]=rel("E048","E047","CONTRADICTS","c.2006","disputed",0.6)
b["owens"]=rel("P006","E049","REQUESTED","c.2005","speculative",0.5)
b["owens2"]=rel("P025","E049","PETITIONED_IN","c.2005","speculative",0.4)
# DNA test sequence
seq1=rel("O006","E018","TESTED_FIRST","2003-10-24","confirmed",0.95)
seq2=rel("O018","E018","TESTED_SECOND","2005-2006","disputed",0.4,"Lab reported efforts exhausted (no result); NCMEC verbally relayed 'It's him!' with no basis (D007 pp.317-318).")
seq3=rel("O017","E018","TESTED_THIRD","2014-01","speculative",0.6,"Per D007 p.320.")
b["s12"]=rel("E045","E018","PART_OF","2005-2006","speculative",0.6)
ev("D007 p.316 (Allyn quoting Dr. Bruno): no or partial DNA profiles are not unusual after long environmental exposure; a single locus can be used for parentage testing at reduced discriminating power, 'consistent with the 88.6% number you were told.' Dr. Bruno could read electropherograms but could not perform a new test.",
   ["P081","E043",b["bruno"],b["bruno2"],b["bruno3"],seq1],"BOOK")
ev("D007 p.316 (Allyn's account): after Dr. Bruno's explanation, Allyn understood that the DNA mixture from the tooth contained DNA of two or more individuals. This is Allyn's reading; CBI's report says only 'a mixture... below criteria necessary for interpretation' (D002 p.93).",
   [b["bruno_mix"],r_mix],"BOOK",0.5)
ev("D007 p.316: in June 2005, at Colorado Missing Children's Week at the Colorado Capitol, Allyn and his wife Debbie met a man (Jim) from NCMEC who said he could arrange another test through the 'University of Northern Texas'.",
   ["P082","E044",b["ncmec_jim"],b["mcw1"],b["mcw2"],b["mcw3"],b["send3"]],"BOOK")
ev("D007 p.317: Allyn sent the cranium; after a couple of months he was told it was in line; Hurricane Katrina (Aug 29, 2005) delayed things; he called monthly.",
   ["E045","E046","O018",b["send1"],b["send2"],b["kat"],b["s12"],seq2],"BOOK")
ev("D007 p.317: in late May (year not stated, presumably 2006) Allyn was told 'You need to quit calling... we've exhausted all of our efforts.'",
   ["E047",b["exh"],r_dna2],"BOOK")
ev("D007 p.318: the next afternoon, Jim from NCMEC called and said 'It's him!' but did not know how they reached that conclusion; Allyn did not believe him.",
   ["E048",b["him"],b["him2"]],"BOOK")
ev("D007 p.318 (Allyn's account): Allyn wondered whether the call came because Debbie had asked Governor Owens for help after waiting almost a year.",
   ["E049",b["owens"],b["owens2"]],"BOOK",0.5)
ev("D007 p.320 (with pp.316-318): sequence per the book - CBI 2003 (88.6%, single locus), the Texas lab 2005-06 (no result; NCMEC verbal 'It's him!'), Technical Associates Jan 2014 ('beyond a reasonable doubt', no percentage).",
   [seq3],"BOOK")
ev("User statement (Mystic, 2026-11-27): Dr. Bruno is Dr. Anthony Bruno; he consulted with Allyn on the original (2003 CBI) DNA electropherograms only, not on the later UNT or Technical Associates tests. Per the user, no public reports of the UNT or Technical Associates results exist.",
   ["P081",b["bruno4"],b["bruno3"],seq2,seq3],'TRE2',0.5)
ev("User statement (Mystic, 2026-11-27): the '16 years after' figure in Full Disclosure Part Two should be 15, counted from the 1999 disappearance to the 2014 Technical Associates result.",
   [r_dna3],'TRE2',0.5)
