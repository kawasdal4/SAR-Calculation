"""Independent WGS-84 reference calculations; standard library only."""
import math
A=6378137.0; F=1/298.257223563; B=(1-F)*A; NM=1852.0

def direct(lat,lon,bearing,d_nm):
    a1=math.radians(bearing); p1=math.radians(lat); l1=math.radians(lon); tu=(1-F)*math.tan(p1); cu=1/math.sqrt(1+tu*tu); su=tu*cu
    s1=math.atan2(tu,math.cos(a1)); sa=cu*math.sin(a1); c2a=1-sa*sa; u=c2a*(A*A-B*B)/(B*B)
    aa=1+u/16384*(4096+u*(-768+u*(320-175*u))); bb=u/1024*(256+u*(-128+u*(74-47*u))); sig=d_nm*NM/(B*aa)
    for _ in range(100):
        ss=math.sin(sig); cs=math.cos(sig); c2=math.cos(2*s1+sig); ds=bb*ss*(c2+bb/4*(cs*(-1+2*c2*c2)-bb/6*c2*(-3+4*ss*ss)*(-3+4*c2*c2))); nxt=d_nm*NM/(B*aa)+ds
        if abs(nxt-sig)<1e-13: sig=nxt; break
        sig=nxt
    ss=math.sin(sig); cs=math.cos(sig); two=2*s1+sig; tmp=su*ss-cu*cs*math.cos(a1); p2=math.atan2(su*cs+cu*ss*math.cos(a1),(1-F)*math.sqrt(sa*sa+tmp*tmp))
    lam=math.atan2(ss*math.sin(a1),cu*cs-su*ss*math.cos(a1)); c=F/16*c2a*(4+F*(4-3*c2a)); l=lam-(1-c)*F*sa*(sig+c*ss*(math.cos(two)+c*cs*(-1+2*math.cos(two)**2)))
    return math.degrees(p2),((math.degrees(l1+l)+540)%360)-180

def inverse(lat1,lon1,lat2,lon2):
    p1=math.radians(lat1); p2=math.radians(lat2); L=math.radians(lon2-lon1); u1=math.atan((1-F)*math.tan(p1)); u2=math.atan((1-F)*math.tan(p2)); su1,cu1,su2,cu2=math.sin(u1),math.cos(u1),math.sin(u2),math.cos(u2); lam=L
    for _ in range(100):
        sl,cl=math.sin(lam),math.cos(lam); ss=math.sqrt((cu2*sl)**2+(cu1*su2-su1*cu2*cl)**2)
        if ss==0:return 0.,0.,0.
        cs=su1*su2+cu1*cu2*cl; sig=math.atan2(ss,cs); sa=cu1*cu2*sl/ss; c2a=1-sa*sa; c2m=0 if c2a<1e-15 else cs-2*su1*su2/c2a; c=F/16*c2a*(4+F*(4-3*c2a)); nxt=L+(1-c)*F*sa*(sig+c*ss*(c2m+c*cs*(-1+2*c2m*c2m)))
        if abs(nxt-lam)<1e-13:lam=nxt;break
        lam=nxt
    u=c2a*(A*A-B*B)/(B*B); aa=1+u/16384*(4096+u*(-768+u*(320-175*u))); bb=u/1024*(256+u*(-128+u*(74-47*u))); ds=bb*ss*(c2m+bb/4*(cs*(-1+2*c2m*c2m)-bb/6*c2m*(-3+4*ss*ss)*(-3+4*c2m*c2m))); d=B*aa*(sig-ds)/NM
    return d,math.degrees(math.atan2(cu2*math.sin(lam),cu1*su2-su1*cu2*math.cos(lam)))%360,math.degrees(math.atan2(cu1*math.sin(lam),-su1*cu2+cu1*su2*math.cos(lam)))%360

def rectangle(center,length,width,bearing):
    lat,lon=center; out=[]
    for x,y in [(-length/2,-width/2),(length/2,-width/2),(length/2,width/2),(-length/2,width/2)]:
        p=direct(lat,lon,bearing+(180 if x<0 else 0),abs(x)) if x else (lat,lon)
        out.append(direct(*p,bearing+(90 if y>0 else 270),abs(y)))
    return out

def parallel_sweep(center,length,width,spacing,bearing):
    """Small independent PS waypoint construction from Fig 5-6 geometry rules."""
    lanes=math.floor(width/spacing); margin=(width-(lanes-1)*spacing)/2 if lanes>1 else width/2
    inset=spacing/2
    p=direct(*center,(bearing+270)%360,width/2-margin); p=direct(*p,(bearing+180)%360,length/2-inset); out=[p]
    for i in range(lanes):
        p=direct(*p,(bearing+(0 if i%2==0 else 180))%360,length-2*inset);out.append(p)
        if i<lanes-1:p=direct(*p,(bearing+90)%360,spacing);out.append(p)
    return out

def plane(point,origin):
    d,az,_=inverse(*origin,*point); a=math.radians(az); return d*math.sin(a),d*math.cos(a)

def area(poly):return abs(sum(poly[i][0]*poly[(i+1)%len(poly)][1]-poly[(i+1)%len(poly)][0]*poly[i][1] for i in range(len(poly))))/2

def clip(subject,clipper):
    out=subject[:]; orient=1 if sum(clipper[i][0]*clipper[(i+1)%len(clipper)][1]-clipper[(i+1)%len(clipper)][0]*clipper[i][1] for i in range(len(clipper)))>=0 else -1
    for i,c in enumerate(clipper):
        d=clipper[(i+1)%len(clipper)]; inp=out;out=[]
        def side(p):return orient*((d[0]-c[0])*(p[1]-c[1])-(d[1]-c[1])*(p[0]-c[0]))
        def cross(p,q):
            rx=q[0]-p[0];ry=q[1]-p[1];sx=d[0]-c[0];sy=d[1]-c[1];den=rx*sy-ry*sx
            if abs(den)<1e-14:return q
            t=((c[0]-p[0])*sy-(c[1]-p[1])*sx)/den;return p[0]+t*rx,p[1]+t*ry
        if not inp:break
        prev=inp[-1]
        for cur in inp:
            if side(cur)>=-1e-10:
                if side(prev)<-1e-10:out.append(cross(prev,cur))
                out.append(cur)
            elif side(prev)>=-1e-10:out.append(cross(prev,cur))
            prev=cur
    return out

def csc(s,va,l):
    speed=s*va/(l+s); hours=(l+s)/va
    return {'vessel_speed_kts':speed,'cycle_hours':hours,'cycle_minutes':60*hours,'advance_nm':speed*hours}

def vector_sum(vectors):
    east=sum(m*math.sin(math.radians(b)) for b,m in vectors)
    north=sum(m*math.cos(math.radians(b)) for b,m in vectors)
    return {'magnitude':math.hypot(east,north),'bearing_deg_t':math.degrees(math.atan2(east,north))%360}

def csc_schedule(segments, track_start, track_end, tas_kts, vessel_speed_kts, turn_minutes=0, phase_minutes=0):
    """Independent straight-segment/midpoint schedule; no turn-radius model."""
    track_bearing=inverse(track_start['lat'],track_start['lng'],track_end['lat'],track_end['lng'])[1]
    rows=[]; prior=0.; search_leg=0
    for seg in segments:
        d,brg,_=inverse(seg['from']['lat'],seg['from']['lng'],seg['to']['lat'],seg['to']['lng'])
        angle=abs((brg-track_bearing+90)%180-90)
        if abs(angle-90)<=.5:
            search_leg+=1
            midpoint=direct(seg['from']['lat'],seg['from']['lng'],brg,d/2)
            minute=phase_minutes+(prior+d/2)/tas_kts*60+max(0,search_leg-1)*turn_minutes
            vessel=direct(track_start['lat'],track_start['lng'],track_bearing,vessel_speed_kts*minute/60)
            sep,rel,_=inverse(midpoint[0],midpoint[1],vessel[0],vessel[1])
            relative=math.radians(rel-track_bearing)
            rows.append({'leg':search_leg,'expectedCrossingTimeMinutes':minute,'aircraftMidpoint':{'lat':midpoint[0],'lng':midpoint[1]},'vesselPosition':{'lat':vessel[0],'lng':vessel[1]},'alongTrackDifferenceNm':sep*math.cos(relative),'crossTrackDifferenceNm':sep*math.sin(relative),'separationNm':sep,'status':'CSC_OPERATIONAL_MISMATCH' if sep>.0002 else 'CSC_THEORETICAL_PASS'})
        prior+=d
    return rows

def arc_schedule(segments, track_start, track_end, tas_kts, vessel_speed_kts, radius_nm, phase_minutes=0):
    """Independent turn-arc timing model: each connector is replaced by
    quarter-arc + straight reposition + quarter-arc. Quarter-arc chord = r*sqrt(2)
    at (incoming heading +/- 45 deg by turn direction); straight length is the
    WGS-84 inverse of the constructed chord endpoints (mirrors the declared
    production trajectory model; built ONLY from direct/inverse here)."""
    track_bearing=inverse(track_start['lat'],track_start['lng'],track_end['lat'],track_end['lng'])[1]
    bearings=[inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng']) for s in segments]
    rows=[]; prior=0.; search_leg=0
    chord=radius_nm*math.sqrt(2)
    for idx,(seg,meas) in enumerate(zip(segments,bearings)):
        d,brg,_=meas
        angle=abs((brg-track_bearing+90)%180-90)
        if abs(angle-90)<=.5:
            search_leg+=1
            midpoint=direct(seg['from']['lat'],seg['from']['lng'],brg,d/2)
            minute=phase_minutes+(prior+d/2)/tas_kts*60
            vessel=direct(track_start['lat'],track_start['lng'],track_bearing,vessel_speed_kts*minute/60)
            sep,rel,_=inverse(midpoint[0],midpoint[1],vessel[0],vessel[1])
            relative=math.radians(rel-track_bearing)
            rows.append({'leg':search_leg,'expectedCrossingTimeMinutes':minute,'aircraftMidpoint':{'lat':midpoint[0],'lng':midpoint[1]},'vesselPosition':{'lat':vessel[0],'lng':vessel[1]},'alongTrackDifferenceNm':sep*math.cos(relative),'crossTrackDifferenceNm':sep*math.sin(relative),'separationNm':sep,'status':'CSC_OPERATIONAL_MISMATCH' if sep>.0002 else 'CSC_THEORETICAL_PASS'})
            prior+=d
        else:
            S=d
            if S<2*radius_nm:
                prior+=S; continue
            theta=bearings[idx-1][1] if idx>0 else brg
            phi=bearings[idx+1][1] if idx+1<len(bearings) else brg
            psi=brg
            t1=(psi-theta+360)%360; t2=(phi-psi+360)%360
            s1=45 if t1==90 else -45
            s2=45 if t2==90 else -45
            a1=direct(seg['from']['lat'],seg['from']['lng'],(theta+s1)%360,chord)
            a2=direct(seg['to']['lat'],seg['to']['lng'],(psi+s2+180)%360,chord)
            straight=inverse(a1[0],a1[1],a2[0],a2[1])[0]
            prior+=math.pi*radius_nm+straight
    return rows

def parallel_sweep_invariants(waypoints, segments, length_nm, width_nm, spacing_nm, bearing_deg):
    """Rotation/multi-location invariants (prompt §4/§4.1): lane count, leg
    length, connector spacing, parallelism, waypoint count. Independent."""
    lanes=math.floor(width_nm/spacing_nm)
    legs=segments[::2]; connectors=segments[1::2]
    leg_lengths=[inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])[0] for s in legs]
    conn_lengths=[inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])[0] for s in connectors]
    leg_dev=[]
    for s in legs:
        az=inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])[1]
        fold=abs((az-bearing_deg+180)%360-180) # 0 = searah, 180 = berlawanan
        leg_dev.append(min(fold,180-fold))
    return {'laneCount':len(legs),'expectedLaneCount':lanes,'waypointCount':len(waypoints),
        'expectedWaypointCount':2*lanes,'maxLegLengthDeltaNm':max(abs(x-(length_nm-spacing_nm)) for x in leg_lengths),
        'maxConnectorSpacingDeltaNm':max(abs(x-spacing_nm) for x in conn_lengths),
        'maxLegParallelismDevDeg':max(leg_dev)}

def appendix_q(x_nm, de_nm, y_nm, dd_nm, zta_nm2, fs, sweep_widths_nm,
               speeds_kts, times_hours, assigned_s_nm, printed):
    """Independent Appendix Q F/V sample chain; inputs are explicit manual values."""
    e2 = x_nm*x_nm + de_nm*de_nm + y_nm*y_nm
    e = math.sqrt(e2)
    ro = fs*e
    ao = 4*ro*ro + 2*ro*dd_nm
    co = zta_nm2/ao
    so = [w/co for w in sweep_widths_nm]
    efforts = [v*t*w for v,t,w in zip(speeds_kts,times_hours,sweep_widths_nm)]
    calculated_zta = sum(efforts)
    zr = calculated_zta/e2
    a = [v*t*s for v,t,s in zip(speeds_kts,times_hours,assigned_s_nm)]
    at = sum(a)
    radius = (math.sqrt(dd_nm*dd_nm+4*at)-dd_nm)/4
    values = {
        'facilityEffortsNm2': efforts, 'totalEffortNm2': calculated_zta,
        'e2Nm2': e2, 'eNm': e, 'zr': zr, 'zrc': zr, 'fs': fs,
        'roNm': ro, 'aoNm2': ao, 'co': co,
        'soNm': so, 'assignedSNm': list(assigned_s_nm), 'facilityAreasNm2': a,
        'totalAdjustedAreaNm2': at, 'adjustedRadiusNm': radius,
        'adjustedLengthNm': 2*radius+dd_nm, 'adjustedWidthNm': 2*radius,
    }
    printed_by_key = {
        'facilityEffortsNm2': [('Q-10', x) for x in printed.get('effortsNm2', [])],
        'totalEffortNm2': [('Q-10', printed.get('totalEffortNm2'))],
        'e2Nm2': [('Q-9', printed.get('e2Nm2'))],
        'eNm': [('Q-9', printed.get('eAtQ9Nm')), ('Q-11', printed.get('eAtQ11Nm'))],
        'zr': [('Q-11', printed.get('zr'))],
        'zrc': [('Q-11', printed.get('zrc'))],
        'fs': [('Q-11', printed.get('fsNormal'))],
        'roNm': [('Q-11', printed.get('roNm'))],
        'aoNm2': [('Q-11', printed.get('aoNm2'))],
        'co': [('Q-11', printed.get('co'))],
        'soNm': [('Q-11', x) for x in printed.get('soNm', [])],
        'assignedSNm': [('Q-11', x) for x in printed.get('assignedSNm', [])],
        'facilityAreasNm2': [('Q-11', x) for x in printed.get('adjustedAreasNm2', [])],
        'totalAdjustedAreaNm2': [('Q-11', printed.get('totalAdjustedNm2'))],
        'adjustedRadiusNm': [('Q-11', printed.get('adjustedRadiusNm'))],
        'adjustedLengthNm': [('Q-12', printed.get('adjustedLengthNm'))],
        'adjustedWidthNm': [('Q-12', printed.get('adjustedWidthNm'))],
    }
    registry = []
    for key, result in values.items():
        references = printed_by_key.get(key, [])
        if isinstance(result, list):
            for idx, independent in enumerate(result):
                page, source = references[idx] if idx < len(references) else ('', None)
                registry.append({'field': key, 'index': idx+1, 'iamsarPrintedValue': source,
                    'independentRecalculatedValue': independent,
                    'difference': independent-source if source is not None else None,
                    'roundedDisplayValue': round(independent, max(0, len(str(source).partition('.')[2])) if source is not None else 6) if source is not None else None,
                    'sourcePage': page, 'unit': 'NM2' if 'Nm2' in key or 'Area' in key or 'Effort' in key else ('NM' if 'Nm' in key else 'dimensionless'),
                    'reviewStatus': ('REVIEW_REQUIRED' if abs(independent-source)>0.5*10**(-max(0,len(str(source).partition('.')[2])))+1e-10 else 'PASS') if source is not None else 'NOT_VALIDATED'})
        else:
            for idx, (page, source) in enumerate(references or [('', None)], start=1):
                registry.append({'field': key, 'index': idx, 'iamsarPrintedValue': source,
                    'independentRecalculatedValue': result,
                    'difference': result-source if source is not None else None,
                    'roundedDisplayValue': round(result, max(0, len(str(source).partition('.')[2])) if source is not None else 6) if source is not None else None,
                    'sourcePage': page, 'unit': 'NM2' if 'Nm2' in key or 'Area' in key or 'Effort' in key else ('NM' if 'Nm' in key else 'dimensionless'),
                    'reviewStatus': ('REVIEW_REQUIRED' if abs(result-source)>0.5*10**(-max(0,len(str(source).partition('.')[2])))+1e-10 else 'PASS') if source is not None else 'NOT_VALIDATED'})
    return {**values, 'registry': registry}
