import json,re,csv,ast,math
B='/tmp/claude-0/s/098160206037/scratchpad/flanges/'; Q='/tmp/claude-0/s/098160206037/scratchpad/src/quetzal/repo/tablez/'
def num(s):
    s=str(s).strip(); m=re.match(r'^(\d+)[ -]+(\d+)/(\d+)',s)
    if m: return int(m[1])+int(m[2])/int(m[3])
    m=re.match(r'^(\d+)/(\d+)',s)
    if m: return int(m[1])/int(m[2])
    return float(re.match(r'^\d*\.?\d+',s)[0])
NPS='1/2 3/4 1 1-1/4 1-1/2 2 2-1/2 3 3-1/2 4 5 6 8 10 12 14 16 18 20 24'.split(); N12=NPS[:15]; N3=NPS[:8]
DN=dict(zip(NPS,'15 20 25 32 40 50 65 80 90 100 125 150 200 250 300 350 400 450 500 600'.split()))
# --- Engineering ToolBox: rows straight from the saved pages
def etb(f,ncol):
    t=open(B+'dl/'+f,encoding='utf8',errors='replace').read(); out=[]
    for tb in re.findall(r'<table.*?</table>',t,re.S):
        r={}
        for tr in re.findall(r'<tr.*?</tr>',tb,re.S):
            c=[re.sub(r'\s+',' ',re.sub(r'<[^>]+>','',x)).strip() for x in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>',tr,re.S)]
            if len(c)==ncol and c[0].replace(' ','-') in NPS: r[c[0].replace(' ','-')]=c
        if len(r)>=15: out.append(r)
    return out
e464=etb('flanges-bolts-dimensions-d_464.html',6); E464={150:e464[0],300:e464[1]}
E30={150:etb('asme-carbon-stainless-steel-flanges-d_301.html',6)[0],300:etb('asme-carbon-stainless-steel-flanges-d_302.html',6)[0]}
# --- Anvil Pipe Fitters Handbook pp 58, 59, 61: read off the page images
A=lambda s:dict(zip(NPS,s.split()))
AO={150:A('3-1/2 3-7/8 4-1/4 4-5/8 5 6 7 7-1/2 8-1/2 9 10 11 13-1/2 16 19'),300:A('3-3/4 4-5/8 4-7/8 5-1/4 6-1/8 6-1/2 7-1/2 8-1/4 9 10 11 12-1/2 15 17-1/2 20-1/2')}
AWN={150:A('1-7/8 2-1/16 2-3/16 2-1/4 2-7/16 2-1/2 2-3/4 2-3/4 2-13/16 3 3-1/2 3-1/2 4 4 4-1/2'),300:A('2-1/16 2-1/4 2-7/16 2-9/16 2-11/16 2-3/4 3 3-1/8 3-3/16 3-3/8 3-7/8 3-7/8 4-3/8 4-5/8 5-1/8')}
ASO={150:A('5/8 5/8 11/16 13/16 7/8 1 1-1/8 1-3/16 1-1/4 1-5/16 1-7/16 1-9/16 1-3/4 1-15/16 2-3/16'),300:A('7/8 1 1-1/16 1-1/16 1-3/16 1-5/16 1-1/2 1-11/16 1-3/4 1-7/8 2 2-1/16 2-7/16 2-5/8 2-7/8')}
ABL={150:A('7/16 1/2 9/16 5/8 11/16 3/4 7/8 15/16 15/16 15/16 15/16 1 1-1/8 1-3/16 1-1/4'),300:A('9/16 5/8 11/16 3/4 13/16 7/8 1 1-1/8 1-3/16 1-1/4 1-3/8 1-7/16 1-5/8 1-7/8 2')}
AK={150:A('2-3/8 2-3/4 3-1/8 3-1/2 3-7/8 4-3/4 5-1/2 6 7 7-1/2 8-1/2 9-1/2 11-3/4 14-1/4 17 18-3/4 21-1/4 22-3/4 25 29-1/2'),300:A('2-5/8 3-1/4 3-1/2 3-7/8 4-1/2 5 5-7/8 6-5/8 7-1/4 7-7/8 9-1/4 10-5/8 13 15-1/4 17-3/4 20-1/4 22-1/2 24-3/4 27 32')}
AD={150:A('1/2 1/2 1/2 1/2 1/2 5/8 5/8 5/8 5/8 5/8 3/4 3/4 3/4 7/8 7/8 1 1 1-1/8 1-1/8 1-1/4'),300:A('1/2 5/8 5/8 5/8 3/4 5/8 3/4 3/4 3/4 3/4 3/4 3/4 7/8 1 1-1/8 1-1/8 1-1/4 1-1/4 1-1/4 1-1/2')}
AN={150:A('4 4 4 4 4 4 4 4 8 8 8 8 8 12 12 12 16 16 20 20'),300:A('4 4 4 4 4 8 8 8 8 8 8 12 12 16 16 20 20 24 24 24')}
AS={150:A('2-1/4 2-1/2 2-1/2 2-3/4 2-3/4 3-1/4 3-1/2 3-1/2 3-1/2 3-1/2 3-3/4 4 4-3/4 4-1/2 4-3/4 5-1/4 5-1/4 5-3/4 6-1/4 6-3/4'),300:A('2-1/2 3 3 3-1/4 3-1/2 3-1/4 4 4-1/4 4-1/4 4-1/2 4-3/4 4-3/4 5-1/2 6-1/4 6-3/4 7 7-1/2 7-3/4 8 9')}
# --- Quetzal
def quet(k):
    try: rows=list(csv.DictReader(open(Q+f'Flange_ASME-{k}lb.csv'),delimiter=';'))
    except FileNotFoundError: return {}
    inv={'DN'+v:n for n,v in DN.items()}; return {inv[r['PSize']]:r for r in rows if r['PSize'] in inv}
QF={(t,c):quet(f'{t}-RF-{c}') for t in('WN','SO','SW','BL') for c in(150,300)}
# --- GitHub sets
app=open(B+'git/piperef/assets/app.js',encoding='utf8').read()
RFp=dict(re.findall(r"'([^']+)':([\d.]+)",re.search(r'const RF=\{(.*?)\}',app)[1]))
fl=app[app.index('const FL={'):]; PR={}
for c in(150,300):
    blk=fl[fl.index(f"'{c}':{{nps:N20"):]; g=lambda k:dict(zip(NPS,re.search(k+r':\[(.*?)\]',blk)[1].split(',')))
    PR[c]={k:g(' '+k) for k in('O','tf','BC','Y')}; so=app[app.index('const FLSO={'):]; PR[c]['SO']=dict(zip(NPS,re.search(f"'{c}':\\[(.*?)\\]",so)[1].split(',')))
HU={}
for r in csv.DictReader(open(B+'git/stainless-flange-fitting-standards-cad/datasets/asme_b16_5_2025_flange_dimensions.csv',encoding='utf-8-sig')): HU[r['type_code'],r['pn_or_class'],r['nps']]=r
def pyd(f,pat):
    for n in ast.parse(open(f).read()).body:
        if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')==pat: return ast.literal_eval(n.value)
CAD={c:pyd(B+'git2/cad-setup/flange_data.py',f'CLASS_{c}_RF_WN') for c in(150,300)}
WP=B+'git/digitalmodel/src/digitalmodel/cad/generators/standards.py'; WM={c:pyd(WP,f'_WN_{c}') for c in(150,300)}; WNUT=pyd(WP,'_HEAVY_HEX_NUT')
OB=list(csv.DictReader(open(B+'git/oet-datasets/scripts/bolting.b165/input/observations.csv')))
TF={(r['key'],r['field']):r['text'] for r in OB if r['source']=='texasflange'}; EE={r['key']:r['text'] for r in OB if r['source']=='engineersedge' and r['item']=='nut' and r['field']=='F'}
# --- sources
gh='https://github.com/'
S={
 'etb464':('ASME/ANSI B16.5 Flanges and Bolt Dimensions, Class 150 to 2500 (d_464)','Engineering ToolBox','edition not stated','https://www.engineeringtoolbox.com/flanges-bolts-dimensions-d_464.html','Page opened; Class 150 and 300 steel tables read by script.'),
 'etb301':('Carbon and Stainless Steel Flanges, ASME/ANSI Class 150 (d_301)','Engineering ToolBox','B16.5-1996','https://www.engineeringtoolbox.com/asme-carbon-stainless-steel-flanges-d_301.html','Page opened; bolt hole diameters read by script.'),
 'etb302':('Carbon and Stainless Steel Flanges, ASME/ANSI Class 300 (d_302)','Engineering ToolBox','B16.5-1996','https://www.engineeringtoolbox.com/asme-carbon-stainless-steel-flanges-d_302.html','Page opened; bolt hole diameters read by script.'),
 'anvil':('Pipe Fitters Handbook, pages 58, 59 and 61 (steel flange pages)','Anvil / ASC Engineered Solutions','page marks APFH-12.11 and APFH-4.13','https://s3.us-east-1.amazonaws.com/anvilintl.com-newprod/resources/literature/ASC-HB-Pipe-Fitters-Handbook-v01.pdf','PDF opened; tables read off the page images. States that the 1/16 in raised face is included in Y and in blind flange thickness, and that stud lengths are for the 1/16 in raised face. Face-to-hub tables stop at 12 in.'),
 'quetzal':('Quetzal flange tables (Flange_ASME-*-RF CSV files)','EdgarJRobles/quetzal on GitHub','commit f875515; mm','https://github.com/EdgarJRobles/quetzal/tree/f875515/tablez','CSV files read by script. Hobby CAD data with some typing errors, so only used as a second witness.'),
 'piperef':('Pipe Ref flange data (assets/app.js)','piperef-project on GitHub','commit d55b7ed; inch tables','https://github.com/piperef-project/piperef/blob/d55b7ed2005f15e38613cff780fc5306d29eb3b7/assets/app.js','Data arrays read by script. Its length through hub includes the raised face.'),
 'cadsetup':('Raised-face weld neck flange table (flange_data.py)','Offshore47/cad-setup on GitHub','commit be0c3e6; mm','https://github.com/Offshore47/cad-setup/blob/be0c3e6d8e952ddffbbc058f4e1330622a2c1f4a/flange_data.py','Data file read by script. Its thickness and hub length include the raised face.'),
 'huabo':('ASME B16.5-2025 flange dimensions (CSV)','Huabo Pipe Industry (flange maker) on GitHub','B16.5-2025; mm','https://github.com/xhwang070-lang/stainless-flange-fitting-standards-cad/blob/1b8fd86d9cbf37ddaeea0919631f7e170494a0b0/datasets/asme_b16_5_2025_flange_dimensions.csv','CSV read by script. Its thickness and hub length do NOT include the raised face; used to check that our figures are exactly one raised face bigger.'),
 'wermac':('Weld neck flange dimensions and heavy hex nut dimensions (ASME B18.2.2)','Wermac, as copied in vamseeachanta/digitalmodel on GitHub','commit dcd529c','https://github.com/vamseeachanta/digitalmodel/blob/dcd529c3957d73d01154097c33478bf7b0b4a435/src/digitalmodel/cad/generators/standards.py','The copy was read by script; the Wermac page itself was not opened. Flange thickness and hub length there do NOT include the raised face.'),
 'engedge':('Heavy hex nut table (ASME B18.2.2)','Engineers Edge, as copied in Triya-Labs/oet-datasets on GitHub','commit c9ee2dc','https://github.com/Triya-Labs/oet-datasets/blob/c9ee2dc33907237d7f24c8900b51265f96213365/scripts/bolting.b165/input/observations.csv','The copy was read by script; the Engineers Edge page itself was not opened.'),
 'texasflange':('Bolt and Stud Dimensions for ASME B16.5 Flanges','Texas Flange, as copied in Triya-Labs/oet-datasets on GitHub','commit c9ee2dc','https://github.com/Triya-Labs/oet-datasets/blob/c9ee2dc33907237d7f24c8900b51265f96213365/scripts/bolting.b165/input/observations.csv','The copy was read by script (rows marked 1/16 raised face); the Texas Flange page itself was not opened.'),
 'nwfast':('24 in Class 300 raised face slip-on flange, product page','Northwest Fastener & Supply','edition not stated','https://www.northwestfastener.com/24-300-raised-face-slip-on-flange-carbon-steel-a105.html','Seen in a web search result only (24 in, Class 300 slip-on); page not opened.'),
}
tables=[];ev=[];log=[];gaps=[]
def cell(t,n,k,v,seen,unit='in',tol=.0325):
    """seen: (src, printed, unit, basis). Keep v only if two independent publishers agree on the same basis."""
    pub=lambda s:'etb' if s.startswith('etb') else s
    ok=set();out=[]
    for s,p,u,*b in seen:
        if p in(None,''): continue
        x=num(p)/(25.4 if u=='mm' else 1); d=abs(x-v); good=d<=tol and not b
        if good: ok.add(pub(s))
        elif not b: log.append(f'DISSENT {t} {n} {k} v={v} {s}:{p}{u} d={d:.3f}')
        if b and abs(x+.0625-v)>.03: log.append(f'RF-CHECK {t} {n} {k} v={v} {s}:{p}{u} +rf={x+.0625:.3f}')
        out.append({'src':s,'url':S[s][3],'printed':str(p),'unit':u,**({'basis':b[0]} if b else {})})
    if len(ok)<2: log.append(f'NULL {t} {n} {k} v={v} {[(o["src"],o["printed"]) for o in out]}'); return None
    ev.append({'table':t,'row':n,'key':k,'value':v,'seen':out}); return v
NORF='raised face not included'; q=lambda t,c,n,k:QF.get((t,c),{}).get(n,{}).get(k)
def O(t,c,n,ty): return cell(t,n,'O',num(E464[c][n][1]),[('etb464',E464[c][n][1],'in'),('anvil',AO[c].get(n),'in'),('quetzal',q(ty,c,n,'D'),'mm'),('piperef',PR[c]['O'][n],'in')],tol=.011)
def K(t,c,n,ty): return cell(t,n,'K',num(E464[c][n][5]),[('etb464',E464[c][n][5],'in'),('anvil',AK[c][n],'in'),('quetzal',q(ty,c,n,'df'),'mm'),('piperef',PR[c]['BC'][n],'in')],tol=.011)
def T(t,c,n,ty):
    w=lambda x,d,own: None if x is None else f'{x}'+('' if ty==own else f' ({d})')
    cad=CAD[c][n]['flange_thickness']; s=[('anvil',w(ABL[c].get(n),'blind flange table','BL'),'in'),('quetzal',q(ty,c,n,'t'),'mm'),('cadsetup',w(cad,'weld neck table','WN'),'mm')]
    if c==300 and n=='24' : s.append(('nwfast','2.75'+('' if ty=='SO' else ' (slip-on)'),'in'))
    h=HU.get((ty,f'CLASS{c}',n)); s+=[('huabo',h and h['C_thickness_mm'],'mm',NORF),('piperef',PR[c]['tf'][n],'in',NORF)]
    if ty=='WN': s.append(('wermac',WM[c][n][1],'in',NORF))
    if ty=='SO' and c==150 and n=='24': s.append(('quetzal',q('WN',c,n,'t')+' (weld neck table)','mm'))
    return cell(t,n,'T',round(cad/25.4+1e-9,2),s,tol=.0125)
def Y(t,c,n,ty):
    h=HU.get((ty,f'CLASS{c}',n)); hh=('huabo',h and h['H_height_mm'],'mm',NORF)
    if ty=='WN': return cell(t,n,'Y',num(PR[c]['Y'][n]),[('piperef',PR[c]['Y'][n],'in'),('anvil',AWN[c].get(n),'in'),('quetzal',q('WN',c,n,'T1'),'mm'),('cadsetup',CAD[c][n]['hub_length'],'mm'),hh,('wermac',WM[c][n][4],'in',NORF)],tol=.0165)
    s=[('piperef',PR[c]['SO'][n],'in'),('anvil',ASO[c].get(n),'in')]
    if ty in('SO','SW'):
        x=q(ty,c,n,'T1'); 
        if x is None and ty=='SO' and c==150 and n=='24': x=q('SW',c,n,'T1')+' (socket weld file)'
        s.append(('quetzal',x,'mm'))
    if c==300 and n=='24' and ty=='SO': s.append(('nwfast','4.19','in'))
    return cell(t,n,'Y',num(PR[c]['SO'][n]),s+[hh],tol=.0165)
STD='ASME B16.5'
RFN='T and Y are measured to the gasket face, so they INCLUDE the 1/16 in raised face. Newer B16.5 editions and some supplier sheets print them without it, 1/16 in less. '
FACE='T is the minimum in the standard; a real flange can be a little thicker. Steel flanges only, not cast iron.'
def add(tid,name,c,dr,dims,rows,note):
    used={s['src'] for e in ev if e['table']==tid for s in e['seen']}
    if c==150: used.discard('nwfast')
    tables.append(dict(id=tid,name=name,std=STD,cls=str(c),drawing=dr,dims=dims,rows=rows,sources=[k for k in S if k in used],check='two-source',note=note))
dO={'key':'O','label':'Flange outside diameter','unit':'in'};dT={'key':'T','label':'Flange thickness, raised face included','unit':'in'};dK={'key':'K','label':'Bolt circle diameter','unit':'in'}
kinds=[('wn','WN','Weld neck flange',NPS,'Length through hub, gasket face to weld end','Y is the takeoff from gasket face to weld bevel; allow for gasket and root gap yourself. Order the bore to match the pipe schedule.'),
 ('so','SO','Slip-on flange',NPS,'Length through hub, gasket face to back of hub','Y is the length of the flange, not the takeoff: the pipe end is set back inside the face. Set-back and welds are per the weld procedure.'),
 ('thd','TH','Threaded flange',N12,'Length through hub, gasket face to back of hub','Y is the length of the flange, not the takeoff: work out make-up from the thread engagement table.'),
 ('sw','SW','Socket weld flange',N3,'Length through hub, gasket face to back of hub','Y is the length of the flange, not the takeoff: the pipe stops at the socket shoulder less the gap. Socket depth is not listed here; measure it.'),
 ('blind','BL','Blind flange',NPS,None,'')]
for c in(150,300):
    for id_,ty,name,sz,yl,nt in kinds:
        t=f'fl-{id_}-{c}'; rows={}
        for n in sz:
            r={'O':O(t,c,n,ty),'T':T(t,c,n,ty)}
            if yl: r['Y']=Y(t,c,n,ty)
            r['K']=K(t,c,n,ty); rows[n]=r
        dims=[dO,dT]+([{'key':'Y','label':yl+', raised face included','unit':'in'}] if yl else [])+[dK]
        add(t,name,c,f'fl-{id_}',dims,rows,(RFN if yl else RFN.replace('T and Y are','T is').replace('they INCLUDE','it INCLUDES').replace('print them','print it'))+(nt+' ' if nt else '')+FACE)
    t=f'fl-bolts-{c}'; rows={}
    for n in NPS:
        e=E464[c][n]; bd=e[3]; hd=E30[c][n]; r={}
        r['BD']=cell(t,n,'BD',num(bd),[('etb464',bd,'in'),('anvil',AD[c][n],'in'),('texasflange',TF.get((f'{n}|{c}','dia')),'in')],tol=.006)
        r['N']=cell(t,n,'N',int(e[2]),[('etb464',e[2],'count'),('anvil',AN[c][n],'count'),('quetzal',q('WN',c,n,'n'),'count')],tol=0)
        a,tf=AS[c][n],TF[f'{n}|{c}','length']; assert set([num(a)])
        if num(a)==num(tf): r['SL']=cell(t,n,'SL',num(a),[('anvil',a,'in'),('texasflange',tf,'in')],tol=0)
        else: r['SL']=None; log.append(f'SL DISAGREE {t} {n} anvil {a} texas {tf}'); gaps.append(f'{n} in Class {c} stud length is blank: the Anvil handbook says {a} in, Texas Flange says {tf} in. Measure the joint, or check the standard or your supplier.')
        r['WR']=cell(t,n,'WR',WNUT[bd][0],[('wermac',WNUT[bd][0],'in'),('engedge',EE[bd],'in')],tol=.001)
        r['K']=K(t,c,n,'WN')
        r['HD']=cell(t,n,'HD',num(hd[4]),[('etb301' if c==150 else 'etb302',hd[4],'in'),('quetzal',q('WN',c,n,'f'),'mm'),('huabo',HU['WN',f'CLASS{c}',n]['L_bolt_hole_mm'],'mm'),('cadsetup',CAD[c][n]['bolt_hole_diameter'],'mm')],tol=.011)
        r['O']=O(t,c,n,'WN'); r['T']=T(t,c,n,'WN')
        r['R']=cell(t,n,'R',num(RFp[n]),[('piperef',RFp[n],'in'),('quetzal',q('WN',c,n,'drf'),'mm'),('cadsetup',CAD[c][n]['rf_diameter'],'mm'),('huabo',HU['WN',f'CLASS{c}',n]['d1_rf_od_mm'],'mm')],tol=.0165)
        assert abs(r['HD']-r['BD']-.125)<1e-9 and r['K']+r['HD']<r['O'] and r['R']<r['K']-r['HD']+.01 and r['N']%4==0,(n,c,r)
        rows[n]=r
    add(t,'Flange bolting',c,'fl-bolts',[{'key':'BD','label':'Stud or bolt diameter','unit':'in'},{'key':'N','label':'Number of studs (bolt holes)','unit':'count'},{'key':'SL','label':'Stud length for 1/16 in raised face, points not counted','unit':'in'},{'key':'WR','label':'Wrench size, HEAVY hex nut','unit':'in'},dK,{'key':'HD','label':'Bolt hole diameter','unit':'in'},dO,dT,{'key':'R','label':'Raised face diameter','unit':'in'}],rows,
     'Stud length is for two steel flanges of the same class, each with a 1/16 in raised face, and a flat gasket (the sources do not give the gasket thickness). It is a stud with two nuts, not a headed machine bolt, which is shorter. It is measured thread to thread: the pointed ends are extra, as Wermac and ASTM F704 describe. Some lists run 1/4 in or more longer than this. Wrench size is across the flats of a HEAVY hex nut (ASME B18.2.2), the usual nut on B7 studs; regular hex nuts are smaller. T includes the raised face.')
gaps+=['Threaded flanges over 12 in are left out: the hub length could not be matched in two sources for threaded flanges.',
 'Socket weld flanges stop at 3 in, where the Anvil handbook and the 2025 table stop. The depth of the socket is not listed.',
 'Pipe bores of slip-on and socket weld flanges, hub diameters, flange weights and bolt torque are not listed.',
 'Lap joint, reducing, orifice, flat-face and ring-type-joint flanges are not listed. Neither are the classes above 300.']
confirm=['Stud length changes with the gasket, a ring-type joint, flat or tongue-and-groove faces, spacers or line blinds, washers, and wafer or lug valves between the flanges. Measure the joint before you order studs.',
 'Gasket type and material for ammonia: job spec, checked against ASME B31.5 and CSA B52.',
 'Stud and nut grade: job spec. Low-temperature lines may need a low-temperature grade instead of plain B7 studs with 2H nuts. Check ASME B31.5 and CSA B52.',
 'Flange material and class for the design pressure and lowest temperature: job spec and ASME B31.5. This app does not give pressure ratings.',
 'Ammonia plants also use tongue-and-groove flanges, and oval or square refrigeration flanges made by the valve maker. ASME B16.5 dimensions do not fit those. Use the manufacturer\'s drawing.',
 'Whether threaded, slip-on or socket weld flanges are allowed on the line: job spec, CSA B52 and ASME B31.5.',
 'Bolting steel to a cast iron valve or pump: these tables do not cover cast iron flanges (ASME B16.1). Check facing, gasket and bolting with the manufacturer.',
 'Wrench size: check the nut in your hand. One bolt chart (Engineering ToolBox) lists 1-3/4 in for a 1-1/8 in heavy hex bolt head; the two heavy hex nut tables used here both say 1-13/16 in.',
 'All dimensions against the edition of ASME B16.5 named in the job spec. The standard itself was not available to check against.']
src={k:dict(zip(('title','publisher','edition','url','how'),v)) for k,v in S.items()}
used={s for t in tables for s in t['sources']}; assert used==set(src),set(src)-used
data=dict(id='flanges',sources=src,gaps=gaps,confirm=confirm,tables=tables)
out='// Built by script together with tools/evidence/flanges.json. Do not hand-edit numbers.\nexport default {\n'
for k in('id','sources','gaps','confirm'): out+=f' {k}:{json.dumps(data[k],indent=1) if k!="id" else json.dumps(data[k])},\n'
out+=' tables:[\n'
for t in tables:
    m={k:v for k,v in t.items() if k not in('rows',)}
    out+='  {'+','.join(f'{k}:{json.dumps(v)}' for k,v in m.items())+',\n   rows:{\n'+',\n'.join(f'    {json.dumps(n)}:{json.dumps(r)}' for n,r in t['rows'].items())+'}},\n'
out+=' ]};\n'
open('/home/user/frostline/app/data/flanges.js','w').write(out)
import os; os.makedirs('/home/user/frostline/tools/evidence',exist_ok=True)
json.dump(ev,open('/home/user/frostline/tools/evidence/flanges.json','w'),indent=0)
print('\n'.join(log)); print(len(ev),'cells',len(tables),'tables')
