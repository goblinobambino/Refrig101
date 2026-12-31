"""Builds app/data/buttweld.js and tools/evidence/buttweld.json from the downloaded sources. usage: make.py scratch root"""
import sys,re,csv,json,html,ast
S,ROOT=sys.argv[1:3]; W=S+'/buttweld'; Q=S+'/src/quetzal/repo/tablez/'
NPS='1/8 1/4 3/8 1/2 3/4 1 1-1/4 1-1/2 2 2-1/2 3 3-1/2 4 5 6 8 10 12 14 16 18 20 24'.split()
def num(s): return sum(ast.literal_eval(a)/ast.literal_eval(b or '1') for a,_,b in (x.partition('/') for x in re.split(r'[\s-]+',s.strip())))
KEY={num(n):n for n in NPS}
DN=dict(zip('6 8 10 15 20 25 32 40 50 65 80 90 100 125 150 200 250 300 350 400 450 500 600'.split(),NPS))
SIZES=NPS[3:]
seen={}   # (table,row,key) -> [ {src,printed,unit,x} ]
def add(t,r,k,src,printed,unit='in'):
    v=num(printed); v=v/25.4 if unit=='mm' else v
    seen.setdefault((t,r,k),[]).append(dict(src=src,printed=printed,unit=unit,x=v))
# ---- Matco-Norca (parsed from the PDF text)
T=open(W+'/dl/pace/p.txt').read().replace('”','"').replace('’',"'")
a=T.index('Nominal Pipe Size      Long Rad.'); b=T.index('All dimensions given',a); n=0
for l in T[a:b].splitlines():
    m=re.match(r'\s*([\d/-]+)"\s+(.*)',l)
    if not m or m[1] not in SIZES: continue
    v=m[2].split(); assert len(v)==6,l; n+=1
    for (t,k),p in zip([('bw-90lr','A'),('bw-90sr','A'),('bw-45','B'),('bw-tee','C'),('bw-tee','M'),('bw-cap','E')],v):
        if p!='-': add(t,m[1],k,'matco',p)
assert n==20
a=T.index('Reducing Outlet Tees      Concentric'); b=T.index('All dimensions given',a)
P=T[a:b].replace('6" X 2-      5.62','6" X 2-1/2"      5.62'); n=0
for m in re.finditer(r'([\d/-]+)" X ([\d/-]+)"\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)',P):
    r=m[1]+'x'+m[2]; assert m[1] in SIZES and m[2] in SIZES,r; n+=1
    add('bw-redtee',r,'C','matco',m[3]); add('bw-redtee',r,'M','matco',m[4])
    for t in('bw-conc','bw-ecc'): add(t,r,'H','matco',m[5])
print('matco pairs',n)
# ---- Anvil handbook p.57 (typed from the page picture, fractions as printed)
AN=SIZES[:15]
for t,k,v in [('bw-90lr','A','1 1/2|1 1/8|1 1/2|1 7/8|2 1/4|3|3 3/4|4 1/2|5 1/4|6|7 1/2|9|12|15|18'),
  ('bw-90sr','A','||1|1 1/4|1 1/2|2|2 1/2|3|3 1/2|4|5|6|8|10|12'),
  ('bw-45','B','5/8|7/16|7/8|1|1 1/8|1 3/8|1 3/4|2|2 1/4|2 1/2|3 1/8|3 3/4|5|6 1/4|7 1/2'),
  ('bw-tee','C','1|1 1/8|1 1/2|1 7/8|2 1/4|2 1/2|3|3 3/8|3 3/4|4 1/8|4 7/8|5 5/8|7|8 1/2|10')]:
    v=v.split('|'); assert len(v)==15
    for r,p in zip(AN,v):
        if p:
            add(t,r,k,'anvil',p)
            if t=='bw-tee': add(t,r,'M','anvil',p)
for big,sm,h in [('3/4','3/8 1/2','1 1/2'),('1','3/8 1/2 3/4','2'),('1-1/4','1/2 3/4 1','2'),('1-1/2','1/2 3/4 1 1-1/4','2 1/2'),('2','3/4 1 1-1/4 1-1/2','3'),
  ('2-1/2','1 1-1/4 1-1/2 2','3 1/2'),('3','1-1/4 1-1/2 2 2-1/2','3 1/2'),('3-1/2','1-1/4 1-1/2 2 2-1/2 3','4'),('4','1-1/2 2 2-1/2 3 3-1/2','4'),
  ('5','2 2-1/2 3 3-1/2 4','5'),('6','2-1/2 3 3-1/2 4 5','5 1/2'),('8','3-1/2 4 5 6','6'),('10','4 5 6 8','7'),('12','5 6 8 10','8')]:
    for s in sm.split(): add('bw-conc',f'{big}x{s}','H','anvil',h)
# ---- Weldbend cap page
import subprocess
B=subprocess.run(['pdftotext','-layout',W+'/dl/wb/76.pdf','-'],capture_output=True,text=True).stdout; std,xs=B.split('SCHEDULE XS'); walls={}
def wb(txt):
    o={}
    for m in re.finditer(r'(?:^|\s)((?:\d+ )?\d+/\d+|\d+)\s+(\d+\.\d\d)\s+(\d+\.\d+)\s+(0\.\d{3})\s+(\d+\.\d\d)\s',txt): 
        r=KEY.get(num(m[1])); 
        if r: o[r]=(m[2],m[4],m[5])
    return o
s,x=wb(std),wb(xs); assert set(s)==set(x)==set(SIZES),(set(SIZES)-set(s),set(SIZES)-set(x))
for r in SIZES:
    assert s[r][2]==x[r][2]; add('bw-cap',r,'E','weldbend',s[r][2])
    for t in('bw-cap','bw-90lr','bw-90sr','bw-45','bw-tee'): add(t,r,'OD','weldbend',s[r][0])
# ---- engineeringtoolbox
H=open(W+'/butt-weld-fittings-dimensions-d_1127.html').read(); H=H[H.index('<h1'):]
H=re.sub(r'</t[dh]>','|',H); H=re.sub(r'</tr>','##',H); H=re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',H)))
def sect(a,b): 
    i=H.index(a); return [[c.strip() for c in l.split('|')][:4] for l in H[i:H.index(b,i)].split('##') if re.match(r'\s*[\d /]+\|',l)]
for tabs,(a,b) in {('L',):('Nominal Pipe Size','1 inch ='),('T',):('Fittings - Straight Tees','Your Short')}.items():
    rs=sect(a,b); assert len(rs)==12,(tabs,len(rs))
    for r,od,p,q in rs:
        r=KEY[num(r)]
        if tabs==('L',):
            add('bw-90lr',r,'A','etb',p); add('bw-45',r,'B','etb',q); add('bw-90lr',r,'OD','etb',od); add('bw-45',r,'OD','etb',od)
        else: add('bw-tee',r,'C','etb',p); add('bw-tee',r,'M','etb',q); add('bw-tee',r,'OD','etb',od)
# ---- quetzal (mm)
rd=lambda f:csv.DictReader(open(Q+f,encoding='utf-8-sig'),delimiter=';')
g=lambda s:DN.get(s.strip()[2:])
for t,f in (('bw-90lr','LR90'),('bw-90sr','SR90')):
    for r in rd(f'Elbow_SCH-40_{f}.csv'):
        z=g(r['PSize'])
        if z in SIZES[2:]: add(t,z,'A','quetzal',r['BendRadius'],'mm')   # 1/2 and 3/4 rows are just 1.5 x size, not B16.9
        if z in SIZES: add(t,z,'OD','quetzal',r['OD'],'mm')
        if t=='bw-90lr' and z in SIZES: add('bw-45',z,'OD','quetzal',r['OD'],'mm'); add('bw-cap',z,'OD','quetzal',r['OD'],'mm'); add('bw-tee',z,'OD','quetzal',r['OD'],'mm')
only=set(); done=set()
for r in rd('Tee_SCH-STD.csv'):
    z,y=g(r['PSize']),g(r['PSizeBranch'])
    if not z or not y or z not in SIZES or (z,y) in done: continue
    done.add((z,y))
    t,row=('bw-tee',z) if z==y else ('bw-redtee',f'{z}x{y}')
    add(t,row,'C','quetzal',r['C'],'mm'); add(t,row,'M','quetzal',r['M'],'mm')
for r in rd('Reduct_SCH-STD.csv'):
    for y in r['PSize2'].split('>'):
        z,y2=g(r['PSize']),g(y)
        if z and y2:
            for t in('bw-conc','bw-ecc'): add(t,f'{z}x{y2}','H','quetzal',r['H'],'mm')
# ---- GoSurvey
G=open(W+'/dl/gh/GoSurvey/src/document/src/StandardPipePartTables.hpp').read()
block=lambda n:G[G.index(n):G.index('};',G.index(n))]
rows=lambda n:[re.findall(r'[\d.]+',l) for l in re.findall(r'\{([\d., ]+)\}',block(n))]
tee={}; red={}
for r in rows('kButtWeld[]'):
    z=KEY.get(float(r[0])); tee[float(r[0])]=r[4]; red[float(r[0])]=r[5]
    if not z: continue
    for (t,k),p in zip([('bw-90lr','A'),('bw-90sr','A'),('bw-45','B'),('bw-tee','C'),('',''),('bw-cap','E')],r[1:]):
        if t and float(p): add(t,z,k,'gosurvey',p)
    add('bw-tee',z,'M','gosurvey',r[4])
for a,b,m in rows('kReducingTees[]'):
    z,y=KEY.get(float(a)),KEY.get(float(b))
    if z and y: add('bw-redtee',f'{z}x{y}','M','gosurvey',m); add('bw-redtee',f'{z}x{y}','C','gosurvey',tee[float(a)])
for a,b in re.findall(r'\{([\d.]+), \{([\d., ]+)\}\}',block('kReducers[]')):
    for c in b.split(','):
        z,y=KEY.get(float(a)),KEY.get(float(c))
        if z and y:
            for t in('bw-conc','bw-ecc'): add(t,f'{z}x{y}','H','gosurvey',red[float(a)])
# ---- calcbasis, piperef (single size tables; reducer length is by large end)
C=open(W+'/dl/gh/calcbasis/packages/calcbasis-mechanical/src/calcbasis_mechanical/piping/p118_buttweld_fittings.py').read()
cs=ast.literal_eval(re.search(r'SIZES = (\(.*?\n\))',C,re.S)[1]); cd=ast.literal_eval(re.search(r'DIMENSIONS_IN = (\{.*?\n\})',C,re.S)[1])
J=open(W+'/dl/gh/piperef/assets/app.js').read(); i=J.index('const BWN='); J=J[i:J.index('};',i)]
pn=re.findall(r"'([^']+)'",J.split('];')[0]); arr=lambda k:re.search(r'\b'+k+r':\[([^\]]*)\]',J)[1].split(',')
pairs=[k for k in list(seen) if k[0] in('bw-conc','bw-ecc')]
for src,get in (('calcbasis',lambda i:{z:str(v) for z,v in zip(cs,cd[i]) if v}),('piperef',lambda i:{z:v for z,v in zip(pn,arr(i)) if v!='null'})):
    ks=dict(zip('abcdef',(['elbow_90_long_radius','elbow_90_short_radius','elbow_45_long_radius','tee','cap','reducer'] if src=='calcbasis' else ['lr90','sr90','lr45','tee','cap','red'])))
    for q,(t,keys) in dict(a=('bw-90lr','A'),b=('bw-90sr','A'),c=('bw-45','B'),d=('bw-tee','CM'),e=('bw-cap','E')).items():
        for z,p in get(ks[q]).items():
            if z in SIZES:
                for k in keys: add(t,z,k,src,p)
    h=get(ks['f'])
    for t,r,k in pairs:
        z=r.split('x')[0]
        if z in h: add(t,r,k,src,h[z])
# ---- web search extracts (query held sizes only, never values)
add('bw-redtee','14x6','M','pipingworld','238','mm'); add('bw-redtee','14x6','M','aienginear','9.38')
for r,p in {'20x12':'13.62','24x14':'16.00','24x12':'15.62','24x10':'15.12'}.items(): add('bw-redtee',r,'M','pipingengineer',p)
# ================= decide
RANK=['matco','weldbend','anvil','etb','gosurvey','calcbasis','piperef','quetzal','pipingengineer','aienginear','pipingworld']
MAKER={'matco','weldbend','anvil'}; BYEND={'calcbasis','piperef'}
OLD={('bw-90lr','3/4','A'):'anvil',('bw-45','3/4','B'):'anvil'}      # older-edition figure, reported in the note
data={}; ev=[]; dropped=[]; weak={}
for (t,r,k),v in seen.items():
    v.sort(key=lambda e:RANK.index(e['src']))
    w=[e for e in v if e['src']!=OLD.get((t,r,k))]
    # a length keyed only by the big end does not prove that the pair exists
    pw=[e for e in w if not(t in('bw-conc','bw-ecc') and e['src'] in BYEND)]
    base=w[0]; val=round(next(e for e in v if e['src']=='quetzal')['x'],3) if k=='OD' else round(base['x'],2) if base['unit']=='in' and base['src']!='etb' else None
    if val is None: dropped.append((t,r,k,'no inch print',v)); continue
    bad=[e for e in w if abs(e['x']-val)>0.0305]
    if bad: dropped.append((t,r,k,'DISAGREE',v)); data.setdefault(t,{}).setdefault(r,{})[k]=None; continue
    if len({e['src'] for e in pw})<2 or (t=='bw-redtee' and len(w)<2): dropped.append((t,r,k,'ONE WITNESS',v)); continue
    data.setdefault(t,{}).setdefault(r,{})[k]=val
    if k!='OD' and not MAKER&{e['src'] for e in w}: weak.setdefault(t,{})[r]=1
    ev.append(dict(table=t,row=r,key=k,value=val,seen=[dict(src=e['src'],url=None,printed=e['printed'],unit=e['unit']) for e in v]))
for t in data:   # OD alone is not a fitting
    data[t]={r:c for r,c in data[t].items() if set(c)-{'OD'}}
ev=[e for e in ev if e['row'] in data[e['table']]]
for d in dropped: print(d[:4],[(e['src'],e['printed'],e['unit']) for e in d[4]])
if len(sys.argv)>3: print({t:(len(r),sum(x is None for c in r.values() for x in c.values())) for t,r in data.items()}); print(weak); sys.exit()
exec(open(W+'/build/text.py').read())
for e in ev:
    for s_ in e['seen']: s_['url']=sources[s_['src']]['url']
order=lambda r:[-0 if False else NPS.index(x) if i==0 else -NPS.index(x) for i,x in enumerate(r.split('x'))]
tables=[]
for t,name,dims,note in TABLES:
    rows={r:{k['key']:data[t][r].get(k['key']) for k in dims if k['key'] in data[t][r]} for r in sorted(data[t],key=order)}
    used=[s_ for s_ in RANK if any(e['table']==t and any(q['src']==s_ for q in e['seen']) for e in ev)]
    tables.append(dict(id=t,name=name,std='ASME B16.9',cls='',drawing=t,dims=dims,rows=rows,sources=used,check='two-source',note=note(weak.get(t,{}))))
out=dict(id='buttweld',sources=sources,gaps=gaps,confirm=confirm,tables=tables)
def js(o):
    s=json.dumps(o,ensure_ascii=False,indent=1); return re.sub(r'\{\s+("[A-Z]+": [^{}\[\]]*?)\s+\}',lambda m:'{'+re.sub(r'\s*\n\s*',' ',m[1])+'}',s)
open(ROOT+'/app/data/buttweld.js','w').write('// Built by script from the sources listed below. Do not edit by hand.\nexport default '+js(out)+';\n')
import os; os.makedirs(ROOT+'/tools/evidence',exist_ok=True)
json.dump(ev,open(ROOT+'/tools/evidence/buttweld.json','w'),ensure_ascii=False,indent=0)
for t in tables: print(t['id'],len(t['rows']),'rows',sum(v is not None for r in t['rows'].values() for v in r.values()),'cells; software only:',list(weak.get(t['id'],{})))
