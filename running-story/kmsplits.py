# Recompute 1 km splits from the records (when the watch laps are manual intervals) and pull out short fast intervals (sprints)
# usage: python3 -I kmsplits.py <fit> <data.js>   -> rewrites DATA.laps as 1 km splits (+ the tail if >= 100 m) and adds DATA.sprints and DATA.reps (interval reps)
import sys,json,fitdecode
fit,dj=sys.argv[1],sys.argv[2]
rec=[];laps=[]
with fitdecode.FitReader(fit) as fr:
    for f in fr:
        if not isinstance(f,fitdecode.FitDataMessage):continue
        g=lambda k:f.get_value(k) if f.has_field(k) else None
        if f.name=='record' and g('distance') is not None:rec.append((g('timestamp').timestamp(),g('distance')))
        elif f.name=='lap':laps.append({'d':g('total_distance') or 0,'t':g('total_timer_time') or 0,'trig':str(g('lap_trigger')),'int':str(g('intensity'))})
t0=rec[0][0]
def t_at(d):
    for (ta,da),(tb,db) in zip(rec,rec[1:]):
        if da<=d<=db and db>da:return ta+(tb-ta)*(d-da)/(db-da)-t0
    return rec[-1][0]-t0
tot=rec[-1][1];L=[];prev=0;k=1
while k*1000<=tot:tk=t_at(k*1000);L.append([1000,round(tk-prev,2)]);prev=tk;k+=1
tail=tot-(k-1)*1000
if tail>=100:L.append([round(tail,1),round(rec[-1][0]-t0-prev,2)])
avg=(rec[-1][0]-t0)/(tot/1000);SP=[];cum=0
for l in laps:
    if 'manual' in l['trig'] and 60<=l['d']<=400 and l['t']>0 and l['t']/(l['d']/1000)<avg*.7:SP.append({'start':round(cum),'dist':round(l['d']),'sec':round(l['t'],1)})
    cum+=l['d']
# interval sessions (active laps between recovery laps, e.g. 500m x 10): the reps themselves, for the splits page
REPS=[[round(l['d'],1),round(l['t'],1)] for l in laps if l['int']=='active' and l['d']>=100] if any(l['int']=='recovery' for l in laps) else []
s=open(dj).read()     # data.js = 'const DATA={...};' + extra lines (DATA.breaks=...); keep them and append the overrides
s+='\nDATA.laps='+json.dumps(L)+';\nDATA.sprints='+json.dumps(SP,ensure_ascii=False)+';\nDATA.reps='+json.dumps(REPS)+';\n'
open(dj,'w').write(s)
print('km splits',[(round(a),round(b)) for a,b in L],'sprints',SP,'reps',REPS)
