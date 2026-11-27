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
    p=direct(*center,(bearing+270)%360,width/2-margin); p=direct(*p,(bearing+180)%360,length/2-margin); out=[p]
    for i in range(lanes):
        p=direct(*p,(bearing+(0 if i%2==0 else 180))%360,length-2*margin);out.append(p)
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
