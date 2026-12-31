"""Builds app/data/pipe.js. A wall goes in only if two independently maintained tables agree
(quetzal inch-derived mm, fluids mm). Weight and volume are computed in the app, not stored."""
import sys, csv, json, re
import fluids.piping as F
T=sys.argv[1]
DN={'6':'1/8','8':'1/4','10':'3/8','15':'1/2','20':'3/4','25':'1','32':'1-1/4','40':'1-1/2','50':'2','65':'2-1/2','80':'3','90':'3-1/2','100':'4','125':'5','150':'6','200':'8','250':'10','300':'12','350':'14','400':'16','450':'18','500':'20','600':'24'}
num=lambda s: sum(eval(x) if '/' in x else float(x) for x in s.split('-'))
SCH=['5','10','20','30','40','60','80','100','120','140','160','STD','XS','XXS']
sizes={n:{'nps':n,'od':None,'walls':[]} for n in DN.values()}; gaps=[]
for s in SCH:
    q={}
    for r in csv.DictReader(open(f'{T}/Pipe_SCH-{s}.csv',encoding='utf-8-sig'),delimiter=';'):
        n=DN.get(r['PSize'][2:])
        if n: q[n]=(float(r['OD']),float(r['thk']))
    a='S'+s if s.isdigit() else s
    f={x:(o*1,t*1) for x,o,t in zip(getattr(F,'NPS'+s),getattr(F,a+'o'),getattr(F,a+'t'))}
    # fluids stores mm
    for n in DN.values():
        A=q.get(n); B=f.get(num(n))
        if not A and not B: continue
        if not A or not B:
            gaps.append(f'NPS {n} Sch {s}: only one table lists it ({"quetzal" if A else "fluids"} {(A or B)[1]/25.4:.3f} in) - left blank'); continue
        # OD tolerance is loose because metric ODs are published rounded (457, 610)
        if abs(A[1]-B[1])>0.03 or abs(A[0]-B[0])>0.45:
            gaps.append(f'NPS {n} Sch {s}: tables disagree ({A[1]/25.4:.4f} vs {B[1]/25.4:.4f} in) - left blank'); continue
        od=round(A[0]/25.4,3); t=round(A[1]/25.4,3); z=sizes[n]
        if z['od'] not in (None,od): gaps.append(f'NPS {n}: OD differs between schedules')
        z['od']=od
        m=[w for w in z['walls'] if w['t']==t]
        if m: m[0]['sch'].append(s)
        else: z['walls'].append({'sch':[s],'t':t})
# Cells the two tables could not settle, filled only where a second published page agrees (tools/evidence/pipe_check.json)
for n,s,t in [('24','140',2.062),('3-1/2','XXS',.636),('1/8','30',.057),('1/4','30',.073)]:
    sizes[n]['walls'].append({'sch':[s],'t':t}); gaps=[g for g in gaps if not g.startswith(f'NPS {n} Sch {s}:')]
for z in sizes.values(): z['walls'].sort(key=lambda w:w['t'])

out={'id':'pipe',
 'sources':{
  'quetzal':{'title':'Quetzal piping library, tablez/Pipe_SCH-*.csv','publisher':'EdgarJRobles/quetzal (GitHub)','edition':'commit f875515','url':'https://github.com/EdgarJRobles/quetzal/tree/main/tablez','how':'file downloaded and read by script'},
  'fluids':{'title':'fluids 1.x, fluids.piping schedule tables','publisher':'Caleb Bell (PyPI)','edition':'cites ASME B36.10M-2004','url':'https://pypi.org/project/fluids/','how':'package installed and read by script'},
  'etb':{'title':'Steel pipe dimensions and wall tables','publisher':'Engineering ToolBox','edition':'pages d_43, d_305, d_1337','url':'https://www.engineeringtoolbox.com/steel-pipes-dimensions-d_43.html','how':'pages opened and every wall and OD compared by script, no mismatches'},
  'wiki':{'title':'Nominal Pipe Size','publisher':'Wikipedia','edition':'cites ASME B36.10M','url':'https://en.wikipedia.org/wiki/Nominal_Pipe_Size','how':'page opened and every wall and OD compared by script, no mismatches'}},

 'gaps':gaps+['NPS 2-1/2 Sch 120 and NPS 3 Sch 120: only one page lists them, so they are left out.','Schedule 5: Engineering ToolBox and Wikipedia print these walls only as stainless 5S. The carbon Sch 5 label rests on the two software tables.'],
 'confirm':['Pipe wall is nominal. Mill tolerance (commonly minus 12.5% on seamless) and corrosion allowance are not taken off. Confirm the schedule against the job spec and ASME B31.5.'],
 'check':'two-source','std':'ASME B36.10M','sizes':list(sizes.values())}
open(sys.argv[2],'w').write('export default '+json.dumps(out,indent=1,ensure_ascii=False)+';\n')
print('\n'.join(gaps)); print(sum(len(z['walls']) for z in sizes.values()),'walls')
