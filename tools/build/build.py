import json
from d43 import rows
R='/home/user/frostline/'; E='https://www.engineeringtoolbox.com/'
txt=lambda c:' '.join(c).replace('−','-').strip()
def save(mid,mod,ev):
    open(f'{R}app/data/{mid}.js','w').write('export default '+json.dumps(mod,indent=1,ensure_ascii=False)+';\n')
    json.dump(ev,open(f'{R}tools/evidence/{mid}.json','w'),indent=1,ensure_ascii=False); print(mid,len(ev))
# ------------------------------------------------------------ supports
fr=lambda s:(int(s.split('-')[0]) if '-' in s else 0)+(lambda a,b:int(a)/int(b))(*s.split('-')[-1].split('/'))
fr2=lambda s: fr(s) if '/' in s else float(s)
U=dict(iiar='https://web.iiar.org/iiar/standards/iiar_2/IIAR_PR2.pdf',iiar14='https://www.scribd.com/document/379090753/IIAR-PR2',sts='https://www.stsindustrial.com/faqs/pipe-supports/pipe-hanger-spacing',etb=E+'piping-support-d_362.html',ashrae='https://handbook.ashrae.org/Handbooks/R22/IP/R22_Ch02/R22_ch02_ip.aspx')
etb={}
for k,r in rows('dl/piping-support-d_362.html'):
    c=[txt(x) for x in r]
    if len(c)==6 and c[0][:1].isdigit(): etb[c[0].replace(' ','-')]=dict(w=c[1],g=c[2],rod=c[5])
assert len(etb)==17
ev=[]
def put(t,row,key,printed,seen,unit):
    v=fr2(printed); v=int(v) if v==int(v) else v
    t['rows'].setdefault(row,{})[key]=v
    ev.append(dict(table=t['id'],row=row,key=key,value=v,seen=[dict(src=s,url=U[s],printed=p,unit=unit,**({'asPrinted':n} if n else {})) for s,p,n in seen]))
S={'key':'S','label':'Max support spacing','unit':'ft'}; ROD={'key':'ROD','label':'Min hanger rod','unit':'in'}
def etbseen(n,key): 
    r=etb.get(n); return [('etb',r['w'] if key=='S' else r['rod'],'water column' if key=='S' else 'second rod column (column headings on the page are garbled)')] if r else []
t1=dict(id='iiar2',name='Ammonia steel pipe, NPS 4 and smaller',std='IIAR 2 Table F.1, public review draft',cls='',drawing='',dims=[S,ROD],rows={},sources=['iiar','ashrae','etb'],check='one-source',
 note='From the public review draft of IIAR 2, not the final printed standard. IIAR says its table is adapted from MSS SP-58 and leaves out seismic, thermal and other dynamic loads. The spans match the water-filled column of a general trade table, where that table lists the size. The ASHRAE ammonia chapter is tighter: hangers no more than 8 to 10 ft apart depending on pipe size, and one within 2 ft of any change in direction. Use the tighter figure unless the job spec says otherwise. Straight pipe only: valves, flanges and risers need their own support.')
for label,sizes,s,rod in [('Up to 1',['1/8','1/4','3/8','1/2','3/4','1'],'7','3/8'),('1 1/4–1 1/2',['1-1/4','1-1/2'],'9','3/8'),('2',['2'],'10','3/8'),('2 1/2',['2-1/2'],'11','1/2'),('3',['3'],'12','1/2'),('4',['4'],'14','5/8')]:
    for n in sizes:
        put(t1,n,'S',s,[('iiar',s,f'row "{label}"')]+etbseen(n,'S'),'ft'); put(t1,n,'ROD',rod,[('iiar',rod,f'row "{label}"')]+etbseen(n,'ROD'),'in')
t2=dict(id='iiar2-2014',name='Ammonia steel pipe, larger sizes (2014 edition)',std='IIAR 2-2014 Table F.1, unofficial copy',cls='',drawing='',dims=[S,ROD],rows={},sources=['iiar14','ashrae','etb'],check='one-source',
 note='From an unofficial copy of the 2014 edition, so treat it as a guide until checked against the real book. IIAR says any span over 12 ft on NPS 4 and larger must be confirmed for concentrated, seismic, thermal and other dynamic loads. The ASHRAE ammonia chapter is tighter: no more than 8 to 10 ft apart, and one within 2 ft of any change in direction.')
for n,s,rod in [('5','16','5/8'),('6','17','3/4'),('18','28','1-1/4'),('20','30','1-1/4')]:
    put(t2,n,'S',s,[('iiar14',s,f'row "{n}"')]+etbseen(n,'S'),'ft')
    if n=='18': t2['rows'][n]['ROD']=None
    else: put(t2,n,'ROD',rod,[('iiar14',rod,f'row "{n}"')]+etbseen(n,'ROD'),'in')
B='Horizontal straight pipe, standard weight or heavier, up to 750 °F. Worked out for 2,300 psi bending stress and 0.1 in sag, insulated pipe. Not for spans with valves, flanges or other concentrated loads. This is the power piping code, not the refrigeration code.'
sts={'1':(7,9),'2':(10,13),'3':(12,15),'4':(14,17),'6':(17,21),'8':(19,24),'12':(23,30),'16':(27,35),'20':(30,39),'24':(32,42)}
T=[t1,t2]
for i,(tid,nm,lab,nt) in enumerate([('b311-water','Steel pipe full of liquid (power piping code)','Max spacing, water-filled',' Pipe full of water: use this one for liquid lines.'),('b311-gas','Steel pipe carrying gas (power piping code)','Max spacing, steam, gas or air',' Dry gas only: a suction or relief line that can hold liquid, oil or frost weighs more.')]):
    t=dict(id=tid,name=nm,std='ASME B31.1 Table 121.5-1',cls='',drawing='',dims=[{'key':'S','label':lab,'unit':'ft'}],rows={},sources=['sts','etb'],check='two-source',note=B+nt)
    for n,v in sts.items():
        e=etb[n]['wg'[i]]; assert int(e)==v[i]; put(t,n,'S',str(v[i]),[('sts',str(v[i]),''),('etb',e,'water steel' if i==0 else 'steam steel')],'ft')
    T.append(t)
for i,(tid,nm,lab) in enumerate([('trade-water','Steel pipe full of liquid, in-between sizes','Max spacing, water-filled'),('trade-gas','Steel pipe carrying steam, in-between sizes','Max spacing, steam-filled')]):
    t=dict(id=tid,name=nm,std='General trade table, no standard named',cls='',drawing='',dims=[{'key':'S','label':lab,'unit':'ft'}],rows={},sources=['etb'],check='one-source',note='Only the sizes the B31.1 table above does not list. The page does not say which standard it comes from. Not for spans with valves, flanges or other concentrated loads.')
    for n,r in etb.items():
        if n not in sts: put(t,n,'S',r['wg'[i]],[('etb',r['wg'[i]],'')],'ft')
    T.append(t)
S_='Read through web search extracts of the page; the page itself could not be opened from here.'
save('supports',dict(id='supports',sources={
 'iiar':dict(title='IIAR 2 public review draft PR2, Appendix F (informative), Table F.1 Recommended Maximum Spacing of Hangers and Minimum Rod Size',publisher='International Institute of All-Natural Refrigeration',edition='Public review draft, adapted from MSS SP-58-2018',url=U['iiar'],how=S_+' The same rows came back in four separate searches.'),
 'iiar14':dict(title='IIAR 2-2014 Table F.1 (unofficial copy, posted under the title "IIAR PR2")',publisher='IIAR, copy hosted on Scribd',edition='2014, adapted from MSS SP-58-2009',url=U['iiar14'],how=S_+' NPS 5 and 6 came back in two searches, NPS 18 and 20 in one.'),
 'ashrae':dict(title='ASHRAE Refrigeration Handbook, Chapter 2 Ammonia Refrigeration Systems',publisher='ASHRAE',edition='2022, I-P',url=U['ashrae'],how=S_+' Used only for the "8 to 10 ft" and "within 2 ft" wording in the notes.'),
 'sts':dict(title='Pipe Hanger Spacing: B31.1 Support Span Chart by Size',publisher='STS Industrial',edition='cites ASME B31.1 Table 121.5-1',url=U['sts'],how=S_),
 'etb':dict(title='Horizontal Pipe Hanger Supports - Spacing and Rod Size',publisher='Engineering ToolBox',edition='web page, names no standard',url=U['etb'],how='Page downloaded and its table read by script.')},
 gaps=['ASME B31.5 and CSA B52: neither support table could be opened, so no number here comes from the refrigeration code or the Canadian code.',
 'IIAR 2 spacing for NPS 8, 10, 12, 14, 16 and 24: those rows never showed in anything we could read. The B31.1 or general table shows instead, under its own name.',
 'NPS 18 hanger rod: IIAR 2-2014 copy says 1-1/4 in, the general table says 1 in. Left blank.',
 'NPS 3-1/2: no source lists it. Left blank.',
 'Hanger rod size for NPS 8 to 16 and NPS 24: no source tied to a named standard was readable. Left blank.',
 'NPS 2-1/2: the draft and the 2014 copy both say 11 ft, but one search said another IIAR draft shows 10 ft. 11 ft is shown because two IIAR texts and the general table agree.'],
 confirm=['Check spacing and rod size against ASME B31.5, CSA B52, the printed IIAR 2 and the job spec before hanging pipe. The job spec wins if it is tighter.',
 'These are bare maximums for straight pipe. Insulation, frost and ice, valves, flanges, wind, seismic and hot gas thermal movement all call for closer supports.',
 'The B31.1 numbers are from the power piping code. They are not refrigeration code values.'],tables=T),ev)
# ------------------------------------------------------------ expansion
raw={}
for k,r in rows('dl/thermal-expansion-steam-pipes-d_358.html'):
    c=[txt(x) for x in r]
    if len(c)==11:
        try: raw[int(c[1])]=c[3]
        except ValueError: pass
assert raw[-60]=='-0.428' and raw[212]=='1.610',raw
z=(float(raw[60])+float(raw[80]))/2
X=dict(etb=E+'thermal-expansion-steam-pipes-d_358.html',vic='https://assets.victaulic.com/assets/uploads/literature/26.02.pdf',grin='https://www.grinnell.com/e-catalog/IH-1000-M-Mechanical-Installation-Handbook/files/basic-html/page401.html',ee='https://www.engineersedge.com/heat_transfer/thermal_expansion_of_metal_pipe_15701.htm',b313='https://epcland.com/pipe-expansion-loops/')
vic={-40:'-0.288',-20:'-0.145',0:'0',20:'0.148',32:'0.230',40:'0.300',60:'0.448',80:'0.580',220:'1.680'}
for k,v in vic.items(): assert float(v)==float(raw[k]),k
cross={-40:[('grin','-0.30','-0.83')],-20:[('grin','-0.15','-0.68'),('ee','-0.12','-0.65')],0:[('grin','0.00','-0.53')],20:[('grin','0.15','-0.38')],40:[('grin','0.30','-0.23')],60:[('grin','0.46','-0.07')],100:[('ee','0.76','0.23'),('b313','0.23','0.23')],200:[('b313','0.99','0.99')],300:[('b313','1.82','1.82')]}
ev=[];ro={}
for T0 in sorted([k for k in raw if -60<=k<=300]+[70]):
    v=0 if T0==70 else round(float(raw[T0])-z,3); ro[str(T0)]={'E':v}
    seen=[dict(src='etb',url=X['etb'],printed=raw[q],unit='in',asPrinted=f'in/100 ft from 0 °F, at {q} °F') for q in ([60,80] if T0==70 else [T0,60,80])]
    if T0 in vic: seen.insert(1,dict(src='vic',url=X['vic'],printed=vic[T0],unit='in',asPrinted=f'in/100 ft from 0 °F, at {T0} °F'))
    e=dict(table='cs',row=str(T0),key='E',value=v,seen=seen,how=f'printed value at {T0} °F minus {z:.3f} (midway between the printed 60 °F and 80 °F values)')
    if T0 in cross:
        e['crossCheck']=[dict(src=s,url=X[s],printed=p,from70=f) for s,p,f in cross[T0]]
        for c in e['crossCheck']: d=abs(float(c['from70'])-v); assert d<=.031,(T0,c,v); print(T0,v,c['src'],c['from70'],round(d,3))
    ev.append(e)
save('expansion',dict(id='expansion',sources={
 'etb':dict(title='Piping Materials - Temperature Heat Expansion and Cooling Contraction (carbon and carbon molybdenum steel column)',publisher='Engineering ToolBox',edition='web page, names no standard',url=X['etb'],how='Page downloaded and its table read by script.'),
 'vic':dict(title='26.02 Calculating and Accommodating Pipe Line Thermal Growth',publisher='Victaulic',edition='manufacturer design data',url=X['vic'],how='Read through web search extracts; the PDF could not be opened from here. Its -40, -20, 0, 20, 32, 40, 60, 80 and 220 °F values are identical to the table used.'),
 'grin':dict(title='Mechanical Products Installation Handbook IH-1000M, thermal movement table',publisher='Grinnell',edition='cites ASME B31.9, 0.00000633 in/in/°F',url=X['grin'],how='Read through web search extracts. Cross-check only.'),
 'ee':dict(title='Thermal Expansion of Metal Pipe',publisher='Engineers Edge',edition='attributed to ASHRAE Fundamentals 2019 in one extract',url=X['ee'],how='Read through web search extracts. Cross-check only.'),
 'b313':dict(title='Pipe expansion loops, carbon steel growth from 70 °F',publisher='EPCLand',edition='says it is derived from ASME B31.3 Appendix C',url=X['b313'],how='Read through web search extracts. Cross-check only, warm side only.')},
 gaps=['The ASME B31.5 expansion table could not be opened, so these are not B31.5 numbers.',
 'The -60 °F row has only one published table behind it. Every other row from -40 to 80 °F is the same in two publishers.',
 'Colder than -60 °F is left blank. The same table goes colder, but a trade article quoting ASME gives about 1.08 in per 100 ft from 70 to -100 °F where the table gives 1.21 in. They disagree, so neither is shown. If the ASME figure is right, this app slightly overstates shrink at the cold end.',
 'Published tables differ by up to 0.03 in per 100 ft on the rows compared, about 1/32 in. On a 300 ft run that is about 3/32 in.'],
 confirm=['Confirm pipe growth, loops, guides and anchors against ASME B31.5 and the job spec. The designer sets the design temperatures.',
 'Carbon steel only. Stainless moves about half as much again as carbon steel in the same published table.'],
 tables=[dict(id='cs',name='Carbon steel pipe growth and shrink',std='Published manufacturer and web tables, not a B31 code table',cls='',drawing='',dims=[{'key':'E','label':'Growth per 100 ft from 70 °F','unit':'in'}],rows=ro,sources=['etb','vic','grin','ee','b313'],check='computed',
 note=f'The published table starts at 0 °F. We moved the zero to 70 °F by taking off {z:.3f} in, which is halfway between its 60 °F and 80 °F values. Minus means the pipe gets shorter. Values are inches per 100 ft of straight, unrestrained carbon steel pipe.')]),ev)
print(json.dumps(ro))
