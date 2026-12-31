import json,re,sys
from d43 import rows
W='dl/'; P=json.load(open('pipe.json')); E='https://www.engineeringtoolbox.com/'
frac={'¼':'1/4','½':'1/2','¾':'3/4','1⁄8':'1/8','1⁄4':'1/4','3⁄8':'3/8','1⁄2':'1/2','3⁄4':'3/4'}
def nps(s):
    s=re.sub(r'\[.*?\]','',s).strip()
    for a,b in frac.items(): s=s.replace(a,b)
    return re.sub(r'\s*[+ ]\s*','-',s)
KN={z['nps'] for z in P['sizes']}
num=lambda s: float(re.match(r'\s*([\d.]+)',s).group(1)) if re.match(r'\s*[\d.]*\d',s) else None
wall={}; od={}; wt={}   # (nps,sch,src)->value
join=lambda c:' '.join(c).strip()
# d_43
t=0; ids={}
for k,r in rows(W+'steel-pipes-dimensions-d_43.html'):
    if k=='TABLE': t+=1; continue
    n=nps(join(r[0]))
    if n not in KN: continue
    if t==1:
        od[n,'d_43']=num(join(r[1])); L=[]
        assert len(r[2])==len(r[3])==len(r[4])==len(r[5]),n
        for a,b,c,w in zip(*r[2:6]):
            names=[x for x in (a,b) if x.strip('.')]; ss=c.strip('.')
            for s in names+([ss] if ss else []): wall[n,s,'d_43']=float(w)
            L.append((names+([ss] if ss else []),float(w)))
        ids[n]=L
    elif t==2:
        assert len(r[5])==len(ids[n]),(n,len(r[5]))
        for (s,w),x in zip(ids[n],r[5]): wt.setdefault(n,[]).append(('d_43',s,w,float(x)))
# d_1337
H='10 20 30 STD 40 60 XS 80 100 120 140 160 XXS'.split()
for k,r in rows(W+'nominal-wall-thickness-pipe-d_1337.html'):
    if k=='TABLE': continue
    n=nps(join(r[0]))
    if n in KN and len(r)==15:
        od[n,'d_1337']=num(join(r[1]))
        for h,c in zip(H,r[2:]):
            if num(join(c)) is not None: wall[n,h,'d_1337']=num(join(c))
# d_305 (walls printed to 2 decimals)
for k,r in rows(W+'ansi-steel-pipes-d_305.html'):
    if k=='TABLE': continue
    n=nps(join(r[0]))
    if n in KN and len(r)>=12:
        od[n,'d_305']=num(join(r[1])); wall[n,'40','d_305']=num(join(r[3])); wt.setdefault(n,[]).append(('d_305',['40'],None,num(join(r[10]))))
# wikipedia
hdr=None; seen={}
for k,r in rows('../web/wiki_Nominal_Pipe_Size.html'):
    if k=='TABLE': hdr=None; continue
    c=[join(x) for x in r]
    if c and c[0].startswith('Sch. '): hdr=[re.sub(r'\[.*?\]','',re.sub('Sch\\. ?','',x)).strip() for x in c]; continue
    n=nps(c[0]) if c else None
    if n in KN and hdr and re.match(r'^\d+$',c[1]):
        x=c[2:]
        if len(x)==len(hdr)+1: od[n,'wikipedia']=num(x[0]); x=x[1:]
        assert len(x)==len(hdr),(n,len(x),hdr)
        for h,v in zip(hdr,x):
            v=num(v)
            if v is None: continue
            for s in re.split(r'[\s/]+',h):
                s={'Std.':'STD','5s':'5S','10s':'10S','40s':'40S','80s':'80S'}.get(s,s)
                wall[n,s,'wikipedia']=v
src=['d_43','d_1337','d_305','wikipedia']
print({s:(sum(k[1]==s for k in od),sum(k[2]==s for k in wall)) for s in src})
mis=[];rnd=[];un=[];miss=[];nW=nO=cmpn=0;two=0; ssonly=[]
alias={'5':['5','5S'],'10':['10'],'40':['40','40S'],'80':['80','80S']}
for z in P['sizes']:
    n=z['nps']; nO+=1; have=set()
    for s in src:
        v=od.get((n,s))
        if v is not None:
            cmpn+=1
            if abs(v-z['od'])>.0011: mis.append(dict(nps=n,what='od',pipe=z['od'],source=s,printed=v))
    for w in z['walls']:
        for s in w['sch']:
            have.add(s); nW+=1; ok=set(); basis=set()
            for a in src:
                v=wall.get((n,s,a)); b=s
                if v is None and s in('5','10') : v=wall.get((n,s+'S',a)); b=s+'S'
                if v is None: continue
                cmpn+=1; tol=.0055 if a=='d_305' else .0011; d=round(abs(v-w['t']),4)
                if d>tol: mis.append(dict(nps=n,what='wall',sch=s,sourceSch=b,pipe=w['t'],source=a,printed=v))
                else:
                    ok.add('etb' if a!='wikipedia' else a); basis.add(b)
                    if a!='d_305' and d>1e-6: rnd.append(f'NPS {n} Sch {s}: pipe.js {w["t"]}, {a} {v}')
            two+=len(ok)==2
            if not ok: un.append(f'NPS {n} Sch {s} {w["t"]}')
            if basis=={s+'S'}: ssonly.append(f'NPS {n} Sch {s}')
    ts={w['t'] for w in z['walls']}
    sset={k[1] for k in wall if k[0]==n}
    for s in sorted(sset):
        base=s[:-1] if s.endswith('S') and s[:-1].isdigit() else s
        if s in have or (base!=s and base in have and any(abs(wall.get((n,s,a),9)-w['t'])<.0016 for a in src for w in z['walls'] if base in w['sch'])): continue
        pr={a:wall[n,s,a] for a in src if (n,s,a) in wall}
        miss.append(dict(nps=n,sch=s,printed=pr,stainlessOnly=s!=base,wallInFileUnderOtherSchedule=any(abs(v-t)<.0016 for v in pr.values() for t in ts)))
miss.sort(key=lambda q:q['stainlessOnly'])
# weights
W_=[]
for z in P['sizes']:
    for a,ss,w,x in wt.get(z['nps'],[]):
        m=[q for q in z['walls'] if set(q['sch'])&{s.rstrip('S') if s[:-1].isdigit() else s for s in ss} and (w is None or abs(q['t']-w)<.0016)]
        if not m: continue
        c=10.69*(z['od']-m[0]['t'])*m[0]['t']; W_.append(dict(nps=z['nps'],sch=m[0]['sch'],source=a,printed=x,formula=round(c,3),pct=round(100*(c-x)/x,2)))
W_.sort(key=lambda q:-abs(q['pct']))
# internal arithmetic: does the source's own wall/od/metal area back up its weight?
w43=[q for q in W_ if q['source']=='d_43']; w305=[q for q in W_ if q['source']=='d_305']
ge=[dict(nps='24',sch='140',value=2.062,why='Engineering ToolBox d_1337 and Wikipedia both print 2.062; the fluids table gives 2.0618. Only quetzal (2.62) differs. Two publishers agree: can be filled.'),
 dict(nps='3-1/2',sch='XXS',value=0.636,why='Wikipedia prints 0.636 and quetzal gives 0.636. Engineering ToolBox d_1337 leaves the cell empty.'),
 dict(nps='1/8',sch='30',value=0.057,why='Wikipedia prints 0.057 and fluids gives 0.057. Engineering ToolBox does not list it.'),
 dict(nps='1/4',sch='30',value=0.073,why='Wikipedia prints 0.073 and fluids gives 0.073. Engineering ToolBox does not list it.')]
out=dict(checked=dict(sizes=nO,walls=nW,comparisons=cmpn,wallsConfirmedByBothPublishers=two,weights=len(W_)),mismatches=mis,missing=miss,weightWorstPct=W_[0]['pct'],
 weightWorstPctBySource=dict(d_43=w43[0]['pct'],d_305=w305[0]['pct']),weightOver1Pct=[q for q in W_ if abs(q['pct'])>1],
 weightNote='The 6.21% is a misprint on the source page, not in pipe.js: d_305 prints 78.00 lb/ft for NPS 16 Sch 40, while the same publisher prints 82.77 on d_43 (formula 82.85).',
 gapEvidence=ge,unconfirmedByTheseSources=un,sourcePrintsOnlyStainlessSchedule=ssonly,roundingOnly=rnd,
 notes=['Weight formula 10.69*(od-wall)*wall, pipe.js od and wall. pct = (formula - printed)/printed.',
 'Walls within 0.0011 in count as agreeing (Wikipedia truncates sixteenths, e.g. 0.593 for 0.594). d_305 prints walls to 2 decimals, so it is a coarse check only.',
 'd_1336 was opened but only covers 26-60 in welded pipe and its weights are in a picture, so it checks nothing here.','d_43 covers NPS 1/8 to 18; NPS 20 and 24 rest on d_1337, d_305 and Wikipedia.','d_43, d_1337 and d_305 are one publisher (Engineering ToolBox).'],
 sources={'d_43':E+'steel-pipes-dimensions-d_43.html','d_1337':E+'nominal-wall-thickness-pipe-d_1337.html','d_305':E+'ansi-steel-pipes-d_305.html','wikipedia':'https://en.wikipedia.org/wiki/Nominal_Pipe_Size'})
json.dump(out,open('/home/user/frostline/tools/evidence/pipe_check.json','w'),indent=1,ensure_ascii=False)
for k,v in out.items(): print(k,':'); [print('   ',x) for x in v] if isinstance(v,list) else print('   ',v)
