# ===== palet bersama =====
INK=C('#17181c',.5); BLK=C('#22242a',.55); GRY=C('#5b6068',.5); LGR=C('#c9ccd2',.5); WHT=C('#eef0f2',.45)
CHR=C('#c4c8cf',.22,1.,0,4); STL=C('#8b9098',.35,1.,0,4); DST=C('#4a4e56',.45,.8,0,4)
WOOD=C('#9a6236',.6,0,0,2); WDK=C('#6b4024',.6,0,0,2); RUB=C('#1b1b1d',.85); PCB=C('#1f7a4a',.5); GLD=C('#d8a93a',.3,1.)
SKIN=C('skin',.55,0,0,6); SHIRT=C('shirt',.85,0,0,1); TEAM=C('team',.7,0,0,1); GLOVE=C('glove',.5,0,0,6); PANTS=C('pants',.85,0,0,1); SHOE=C('shoe',.6); HAIR=C('hair',.6,0,0,7)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(max(0,min(1,(x-a)/(b-a))))
G=lambda x,s:math.exp(-x*x/(2*s*s))

# ===== kepala =====
def headpt(t,q):
    th=t-.42*math.sin(t); ph=q*PI; y=.56*math.cos(ph); lo=max(0,-y/.56); up=max(0,y/.56)
    s=math.sin(ph)**(.86 if y>0 else .70)
    rx=.43*s*(1-.17*lo**1.7+.0*up); rz=(.47*s)*(1-.16*lo**2.2)
    c=math.cos(th); sn=math.sin(th)
    x=sn*rx; z=c*(rz if c>0 else rz*1.04)+(.085*lo**1.5 if c>0 else .02*lo)
    if c>0:
        f=c**.8
        z+=f*(.10*G(x,.05+.03*lo)*smooth(.15,-.14,y)*smooth(-.24,-.17,y)+.035*G(x,.055)*G(y+.15,.04)+.02*(G(x-.065,.03)+G(x+.065,.03))*G(y+.17,.03)
            +.02*G(y-.125,.035)*smooth(.34,.24,abs(x))-.04*(G(x-.185,.08)+G(x+.185,.08))*G(y-.03,.05)+.022*(G(x-.185,.052)+G(x+.185,.052))*G(y-.03,.03)
            +.035*G(x,.10)*G(y+.295,.034)-.014*G(x,.11)*G(y+.298,.010)+.035*G(x,.12)*G(y+.46,.06)+.022*(G(x-.25,.08)+G(x+.25,.08))*G(y+.11,.09))
    return Vector((x,y,z)),th
def headmesh(nu,nv,off=None,mat=SKIN,cull=False):
    v=[];f=[]; A=[]
    for k in range(nv+1):
        for i in range(nu+1):
            t=-PI+TAU*i/nu; q=min(max(k/nv,1e-4),1-1e-4); p,th=headpt(t,q)
            a=0
            if off:
                n=Vector((p.x/.18,p.y/.31,p.z/.22)).normalized(); a=off(th,p); p=p+n*a
            v.append(p);A.append(a)
    W=nu+1
    for k in range(nv):
        for i in range(nu):
            q=[k*W+i,(k+1)*W+i,(k+1)*W+i+1,k*W+i+1]
            if cull and max(A[j] for j in q)<-.012: continue
            f.append(q)
    return v,f
def huv(p,i=0):
    u=p.x+.5 if (p.z>-.02 and abs(p.x)<.405) else (.004 if p.x<0 else .996)
    return (u,p.y/1.2+.5)
def ears(M,sub=2):
    for s in (-1,1):
        ball(M,.1,SKIN,s*.432,-.01,-.05,(.42,1.15,.72),sub,ry=-s*.35)
        if sub>1: ball(M,.055,SKIN,s*.455,-.085,-.035,(.5,1,.8),1)
for nm,nu,nv in (('head',44,38),('headlo',26,20)):
    M=Model(); v,f=headmesh(nu,nv); M.raw(v,f,SKIN,180); ears(M,2 if nm=='head' else 1)
    # samakan normal di jahitan belakang
    finish(nm,M,uv=huv,dist=.2,strength=.7)

def hairline(front,temple=.12,nape=-.34):
    def h(th):
        a=abs(th)
        return front+(temple-front)*smooth(.45,1.0,a)+(-.10-temple)*smooth(1.0,1.42,a)+(nape+.10)*smooth(1.5,1.95,a)
    return h
def hair(name,front,T,top,amp,freq,temple=.12,nape=-.34,sweep=0,spike=0,part=None):
    H=hairline(front,temple,nape)
    for suf,nu,nv in (('',60,40),('lo',30,20)):
        def off(th,p):
            e=p.y-H(th)-(.03*noise.noise(Vector((th*6,2,0))) if suf=='' else 0)
            m=smooth(-.015,.075,e)
            d=Vector((p.x*freq,p.y*freq*.35,p.z*freq*.6))
            nz=noise.noise(d)*amp+noise.noise(d*2.3)*amp*.5
            nz+=.0045*math.sin(th*46+p.y*9+sweep*40*p.x)*smooth(.05,.3,e)   # garis sisiran halus
            if spike: nz+=abs(noise.noise(Vector((p.x*9,p.y*3,p.z*9))))*spike*smooth(.1,.4,p.y)
            if part is not None: nz-=.024*G(p.x-part,.016)*smooth(.1,.3,p.y)*smooth(-.25,.05,p.z)   # garis belahan (x negatif = kanan orangnya)
            vol=T+(top-T)*smooth(.1,.5,p.y)+sweep*p.x*smooth(.15,.4,p.y)
            earcut=.06*G(th-1.6,.18)*G(p.y,.12)+.06*G(th+1.6,.18)*G(p.y,.12)
            return -.03+(.03+vol+nz-earcut)*m
        M=Model(); v,f=headmesh(nu,nv,off,HAIR,True); M.raw(v,f,HAIR,180); finish('hair_'+name+suf,M,dist=.12,strength=.8)
hair('cepak',.36,.018,.028,.004,14,temple=.2,nape=-.28)
hair('botak',.45,.014,.022,.003,14,temple=.28,nape=-.26)
hair('pendek',.31,.026,.042,.01,10,nape=-.3)
hair('jabrik',.30,.038,.055,.022,8,spike=.1)
hair('poni',.19,.045,.075,.018,8,temple=.05,nape=-.36)
hair('belah',.29,.035,.068,.012,9,sweep=.07,nape=-.34)
hair('belahkanan',.38,.022,.05,.006,12,temple=.21,nape=-.29,sweep=.06,part=-.11)
hair('gondrong',.27,.07,.09,.035,6,temple=.06,nape=-.5)
M=Model(); CAP=C('cap',.85,0,0,1)
def capoff(th,p): return -.03+.085*smooth(.17,.2,p.y+.02*abs(math.cos(th)))+.02*smooth(.3,.55,p.y)
v,f=headmesh(48,30,capoff,CAP,True); M.raw(v,f,CAP,70)
v=[];f=[];n=16
for lay in (0,1):
    for i in range(n+1):
        a=(i/n-.5)*2.0
        for r,dy in ((.40,0),(.60,-.012),(.80,-.05)):
            rr=r if r<.5 else r*(1-.16*abs(a)**2.2); v.append((math.sin(a)*rr*1.0,.215+dy-.05*abs(a)**2*(r/.8)+lay*.022,math.cos(a)*rr*1.0+.04))
W=3*(n+1)
for i in range(n):
    for k in range(2):
        a=i*3+k; f.append([a,a+1,a+4,a+3]); b=W+a; f.append([b,b+3,b+4,b+1])
    a=i*3+2; f.append([a,W+a,W+a+3,a+3])
for a in (0,1): f.append([a,W+a,W+a+1,a+1]); b=n*3+a; f.append([b,b+1,W+b+1,W+b])
M.raw(v,f,CAP,60); ball(M,.03,CAP,0,.635,0,(1,.6,1),2)
tube(M,[(math.sin(a/24*TAU)*.463,.2,math.cos(a/24*TAU)*.505) for a in range(24)],.013,C('#2b2a2a',.8,0,0,1),6,True)
finish('hair_topi',M,dist=.15)
M=Model(); FR=C('#d8dce2',.2,.8)
for s in (-1,1):
    pts=[]
    for k in range(20):
        a=k/20*TAU; pts.append((s*.185+math.copysign(abs(math.cos(a))**.6,math.cos(a))*.115,.025+math.copysign(abs(math.sin(a))**.7,math.sin(a))*.068,.55-.30*abs(s*.185+math.cos(a)*.11)**1.6))
    tube(M,pts,.011,FR,6,True); tube(M,[(s*.295,.05,.49),(s*.40,.05,.36),(s*.455,.04,0),(s*.44,-.01,-.09)],.01,FR,6)
tube(M,[(-.07,.04,.54),(0,.055,.56),(.07,.04,.54)],.011,FR,6)
finish('kacamata',M,ao=False)

# ===== badan =====
# HD: lipatan kain & otot (dipakai lewat loft(..., fn=...))
def kerut(a,y,amp,fr,seed=0): return amp*noise.noise(Vector((math.cos(a)*1.6+seed,y*fr,math.sin(a)*1.6)))
def bajuF(a,y,s,c):
    k=1+(kerut(a,y,.045,7)*G(y+.78,.12)+kerut(a,y,.016,11,3))*(1-smooth(-.86,-.95,y))-.11*smooth(-.86,-1.0,y)          # kerutan dekat pinggang (baju dimasukkan)
    k+=.035*G(y+.2,.12)*max(0,c)**2*(1-.6*abs(s))                            # dada
    k+=.025*G(y+.25,.12)*max(0,-c)**2*abs(s)**.5                             # tulang belikat
    k+=.045*G(y+.12,.1)*abs(s)**3*kerut(a,y*3,1,4,7)                         # lipatan ketiak
    return k
# Badan dari MakeHuman/MPFB (CC0): tools/manusia.json dibuat tools/manusia.py (satu mesh skinned: kemeja + jeans, lengan digulung)
_MH=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'manusia.json')))
DENIM=PANTS; BELT=C('#1b1612',.45,0,0,6)
_MM={'shirt':SHIRT,'jeans':DENIM,'belt':BELT,'skin':SKIN}
def onsurf(V,F,x,y,off=.012):
    # titik (x,y) di depan permukaan badan: tembak sinar dari depan
    t=[];[t.extend([(q[0],q[k],q[k+1]) for k in range(1,len(q)-1)]) for q in F]
    bv=BVHTree.FromPolygons(V,t); h=bv.ray_cast(Vector((x,y,2)),Vector((0,0,-1)),5)
    return (x,y,(h[0].z if h[0] else .2)+off)

def fist(S):
    box(S,.17,.19,.15,SKIN,0,.02,0,.06,3)
    for k in range(4):
        x=-.066+k*.044; tube(S,[(x,.07,-.05),(x,.135,-.02),(x,.14,.055),(x,.07,.095),(x,.015,.07)],.03,SKIN,8)
    tube(S,[(.095,-.03,.02),(.11,.03,.075),(.05,.06,.125),(-.02,.06,.125)],.03,SKIN,8)
M=Model() # lengan bawah + kepalan bersarung jari terbuka; asal = siku, ujung kepalan y=.5
loft(M,[(-.07,.04,.04),(-.04,.075,.075),(0,.088,.088),(.1,.1,.098),(.22,.09,.085),(.34,.068,.066),(.42,.062,.07)],SKIN,32,sub=3,fn=lambda a,y,s,c:1+.09*G(y-.1,.08)*max(0,s)**1.5+.04*G(y-.14,.1)*max(0,c))
S=Model(); fist(S); T=TR(0,.5,0); sb=Model()
gl=lambda c: GLOVE if (c.y<.06 and not (c.x>.06 and c.y>.0)) or c.z<-.03 else SKIN
blend(sb,S,SKIN,.016,3,900,gl); M.merge(sb,T)
loft(M,[(.315,.075,.075),(.325,.088,.088),(.40,.09,.092),(.43,.088,.09),(.44,.07,.075)],GLOVE,32,sub=2); box(M,.06,.05,.03,WHT,0,.37,.092,.008,1)
finish('farm',M,dist=.16)
M=Model() # tangan terbuka untuk penonton/wasit dipakai kepalan juga
# badan utuh (skinned): satu mesh, bobot tulang dari MakeHuman. Tulang: 0 pinggul, 1 dada, 2/3 lengan atas, 4/5 paha, 6/7 betis
def kulit(_s):
    d=_MH['kulit'+_s]; V=d['v']; J=d['j']; Wt=d['w']; RR=d['R']
    pts=[(V[i],V[i+1],V[i+2]) for i in range(0,len(V),3)]
    sk=[(tuple(J[i*4:i*4+4]),tuple(Wt[i*4:i*4+4])) for i in range(len(pts))]
    M=Model(); M.raw(pts,d['f'],[_MM[m] for m in d['m']],70,skin=sk)
    VV=[Vector(p) for p in pts]; FF=d['f']
    def fr(k):
        r=RR[k]; X,Y,Z,O=Vector(r[0:3]),Vector(r[3:6]),Vector(r[6:9]),Vector(r[9:12])
        m=Matrix.Identity(4)
        for c,vv in enumerate((X,Y,Z,O)):
            for rr in range(3): m[rr][c]=vv[rr]
        return m
    top=2.4; LAN=C('team',.6,0,0,1)
    M.bi=1
    for s in (-1,1): tube(M,[onsurf(VV,FF,s*.12,top+.02,.014),onsurf(VV,FF,s*.08,top-.17,.014),onsurf(VV,FF,s*.02,top-.34,.014)],.011,LAN,5)
    cz=onsurf(VV,FF,0,top-.45,.02)[2]
    box(M,.15,.2,.014,WHT,0,top-.45,cz,.012); box(M,.05,.07,.006,C('skin',.5),-.03,top-.43,cz+.01,.003,1); box(M,.12,.03,.006,LAN,0,top-.375,cz+.009,.002,1); box(M,.05,.012,.005,GRY,.035,top-.42,cz+.009,.001,1); box(M,.05,.012,.005,GRY,.035,top-.45,cz+.009,.001,1)
    M.bi=0; bz=onsurf(VV,FF,0,1.36+.21,.0)[2]; box(M,.1,.075,.02,GLD,0,1.36+.21,bz+.005,.01)
    for b,k in ((2,'ua0'),(3,'ua1')):
        T=fr(k); Ti=T.inverted(); loc=[Ti@VV[i] for i in range(len(VV)) if sk[i][0][0]==b and sk[i][1][0]>.9]
        ye=max(v.y for v in loc); rr=sorted(math.hypot(v.x,v.z) for v in loc if v.y>ye-.05)[-1]
        M.bi=b
        loft(M,[(ye-.06,rr*.98,rr*.98),(ye-.035,rr*1.06,rr*1.06),(ye-.005,rr*1.05,rr*1.05),(ye+.01,rr*.96,rr*.96)],SHIRT,28,T=T,sub=2)
        loft(M,[(ye-.08,rr*.85,rr*.85),(ye+.02,.1,.1),(.5,.09,.09),(.56,.075,.075),(.58,.03,.03)],SKIN,24,T=T)
    M.bi=None; M.bind=RR
    finish('kulit'+_s,M,dist=.3)
for _s in ('','_gemuk','_kurus'):
    if 'kulit'+_s in _MH: kulit(_s)
M=Model() # sepatu: asal = mata kaki, telapak di y=-.09
SOLE=C('#e9e6df',.7)
def sole(y0,y1,k,mt): loft(M,[(y0,.105*k,.21*k,2.6,0,.09),(y0+.01,.115*k,.222*k,2.6,0,.09),(y1-.008,.115*k,.222*k,2.6,0,.09),(y1,.105*k,.21*k,2.6,0,.09)],mt,24)
sole(-.09,-.045,1,SOLE); loft(M,[(-.05,.105,.205,2.6,0,.09),(-.01,.1,.19,2.4,0,.085),(.03,.088,.14,2.2,0,.04),(.07,.08,.1,2,0,.0),(.10,.075,.085)],SHOE,24)
for k in range(3): tube(M,[(-.06,.005+k*.018,.20-k*.045),(0,.035+k*.02,.195-k*.045),(.06,.005+k*.018,.20-k*.045)],.009,WHT,5)
finish('shoe',M,dist=.2)
# penonton (ringan)
M=Model()
loft(M,[(.0,.12,.16,2,0,.04),(.1,.12,.16,2,0,.02),(.14,.1,.11),(.6,.12,.13),(.95,.17,.17)],PANTS,9,TR(-.17)); loft(M,[(.0,.12,.16,2,0,.04),(.1,.12,.16,2,0,.02),(.14,.1,.11),(.6,.12,.13),(.95,.17,.17)],PANTS,9,TR(.17))
loft(M,[(.85,.3,.2,2.4),(1.05,.335,.225,2.4),(1.6,.36,.23,2.4),(2.0,.42,.225,2.4),(2.12,.34,.17,2.2),(2.2,.16,.13)],SHIRT,14); loft(M,[(2.15,.12,.115),(2.4,.13,.125)],SKIN,9); finish('fan',M,dist=.3,rays=24)
M=Model(); loft(M,[(-.1,.07,.07),(0,.125,.125),(.3,.12,.12)],SHIRT,9); loft(M,[(.28,.09,.09),(.55,.085,.085),(.85,.06,.06)],SKIN,9); ball(M,.1,SKIN,0,.95,0,(.9,1.15,.7),1); finish('fanarm',M,dist=.2,rays=24)

# ===== barang =====
KEYC=C('#e6e4dc',.5); KEYD=C('#6c717b',.5); KEYR=C('#d9483b',.5)
def keycap(M,w,x,y,z,mt): box(M,w,.055,.088,mt,x,y,z,.012,1,taper=.82)
def keyboard(M,x0=-9,x1=9,drop=0,base=True):
    W,D=1.56,.56
    a,b=max(-W/2,x0),min(W/2,x1)
    box(M,b-a,.05,D,BLK,(a+b)/2,.03,0,.016); box(M,b-a-.05,.02,D-.07,INK,(a+b)/2,.06,.0,.004,1)
    rows=[[.088]*14+[0,.088,.088],[.088]*13+[.13,0,.088,.088],[.12]+[.088]*12+[.1,0,.088,.088],[.15]+[.088]*11+[.17,0,.088,.088],[.12,.1,.1,.52,.1,.1,.12,.1,0,.088,.088]]
    for r,row in enumerate(rows):
        x=-W/2+.045
        for k,w in enumerate(row):
            if not w: x+=.035; continue
            cx=x+w/2; x+=w+.0065
            if cx<x0+.03 or cx>x1-.03 or cx>W/2-.03 or random.random()<drop: continue
            mt=KEYR if (r==0 and k==0) else KEYD if (w>.089 or k>13 or (r==0 and k in(4,5,6,7))) and not w>.4 else KEYC
            keycap(M,w-.004,cx,.083,-.2+r*.1,mt)
M=Model(); keyboard(M); box(M,.2,.02,.03,GRY,.6,.062,-.255,.004,1); box(M,.02,.012,.012,C('#7dff9a',.4,0,2.5,0),.62,.07,-.257,.002,1); finish('keyboard',M,dist=.12)
M=Model(); keyboard(M,drop=.45); finish('keyboard2',M,dist=.12)
for nm,a,b in (('kb_l',-9,-.04),('kb_r',-.04,9)):
    M=Model(); keyboard(M,a,b,.55); 
    e=-.04; s=1 if nm=='kb_l' else -1
    box(M,.05,.012,.4,PCB,e+s*.02,.05,0,.002,1,rz=.15)
    M2=Model(); M2.merge(M,TR(.4 if nm=='kb_l' else -.4)); finish(nm,M2,dist=.12)
M=Model(); keycap(M,.095,0,0,0,C('tint',.5)); finish('keycap',M,ao=False)

SCR=C('#0d1524',.15,0,0,0)
def monitor(M,broken=False):
    box(M,1.36,.84,.07,BLK,0,.86,0,.03); box(M,1.0,.5,.09,INK,0,.86,-.06,.04)
    box(M,1.28,.74,.012,C('#0b0f18',.12,0,0,0) if broken else C('#2f6fb8',.15,0,.55,0),0,.875,.034,.004,1)
    if not broken:
        z=.042; E=lambda c,e=.7:C(c,.3,0,e,0)
        box(M,1.28,.05,.004,E('#e8edf5'),0,.53,z,0,1); box(M,.6,.42,.004,E('#f7f8fa',.75),-.22,.9,z,0,1); box(M,.6,.05,.005,E('#e0554a'),-.22,1.085,z+.001,0,1)
        for k in range(6): box(M,.5-.07*(k%3),.02,.005,E('#8d97a8'),-.23-.035*(k%3),1.02-k*.05,z+.001,0,1)
        box(M,.36,.28,.005,E('#1f2937',.5),.36,.93,z+.002,0,1)
        for k in range(5): box(M,.04,.05+.04*((k*7)%4),.006,E(['#ffcf3f','#5cf08a','#ff6f61','#6fb8ff','#ffcf3f'][k]),.24+k*.06,.84+.02*((k*7)%4),z+.003,0,1)
        for k in range(5): box(M,.04,.03,.005,E(['#ffcf3f','#5cf08a','#ff6f61','#6fb8ff','#c9a0ff'][k]),-.58+k*.06,.53,z+.001,0,1)
    else:
        for k in range(11):
            a=k/11*TAU+random.random()*.3; L=.2+random.random()*.35
            box(M,.008,L,.004,C('#cfd8e6',.2,0,.1,0),.12+math.sin(a)*L/2,.92+math.cos(a)*L/2*.7,.042,0,1,rz=-a)
        box(M,.16,.12,.004,C('#dfe6f2',.3,0,.1,0),.12,.92,.041,0,1,rz=.5)
    box(M,.1,.03,.01,LGR,0,.475,.04,.003,1); box(M,.13,.42,.07,GRY,0,.3,-.09,.02,rx=-.06); cyl(M,.31,.035,GRY,0,.018,-.04,b=.012,n=28)
M=Model(); monitor(M); finish('monitor',M,dist=.35)
M=Model(); monitor(M,True); finish('monitor2',M,dist=.35)
M=Model(); M.raw([(-.1,0,-.07),(.12,0,-.04),(-.02,0,.11),(-.1,.012,-.07),(.12,.012,-.04),(-.02,.012,.11)],[[0,1,2],[5,4,3],[0,3,4,1],[1,4,5,2],[2,5,3,0]],C('#9fc4e8',.08,.1,0,0),20); finish('shard',M,ao=False)

def cpu(M,openp=False):
    box(M,.56,1.06,1.0,BLK,0,.56,0,.025)
    box(M,.5,1.0,.03,INK,0,.56,.505,.02)
    for k in range(9): box(M,.40,.022,.03,DST,0,.18+k*.045,.52,.006,1)
    box(M,.42,.09,.02,LGR,0,.93,.522,.008); box(M,.42,.09,.02,GRY,0,.81,.522,.008); box(M,.3,.008,.01,INK,-.03,.93,.534,0,1)
    cyl(M,.04,.02,CHR,.15,.68,.525,rx=PI/2,b=.006); cyl(M,.018,.01,C('#6fffa0',.3,0,3,0),-.02,.68,.526,rx=PI/2,b=.002,n=10); cyl(M,.018,.01,C('#ff5a3c',.3,0,2,0),-.09,.68,.526,rx=PI/2,b=.002,n=10)
    for k in range(2): box(M,.07,.025,.01,INK,-.16+k*.09,.62,.524,.002,1)
    if openp:
        box(M,.02,.94,.88,PCB,.285,.56,0,.004,1,rz=.03); cyl(M,.15,.06,INK,.31,.7,-.1,rz=PI/2); 
        for k in range(6): box(M,.03,.05,.14,DST,.35,.7+.09*math.cos(k*TAU/6),-.1+.09*math.sin(k*TAU/6),.004,1,rx=-k*TAU/6)
        for k in range(3): box(M,.08,.5,.02,C(['#2a7de1','#d9483b','#2a7de1'][k],.5),.32,.6,.18+k*.06,.003,1)
        box(M,.06,.1,.3,GLD,.31,.25,.1,.01,1)
    else:
        box(M,.012,.92,.86,DST,.284,.57,0,.006,1); 
        for k in range(8): box(M,.016,.02,.3,INK,.288,.72+k*.032,-.15,.003,1)
    box(M,.46,.96,.02,STL,0,.56,-.505,.004,1); cyl(M,.14,.03,INK,.03,.8,-.515,rx=PI/2); 
    for k in range(4): box(M,.22,.02,.01,DST,-.05,.45-k*.07,-.518,.002,1)
    for x in(-.2,.2):
        for z in(-.4,.4): cyl(M,.05,.05,RUB,x,.02,z)
M=Model(); cpu(M); finish('cpu',M,dist=.35)
M=Model(); cpu(M,True); finish('cpu2',M,dist=.35)
M=Model(); box(M,.02,.9,.84,DST,0,0,0,.005,1); 
for k in range(8): box(M,.026,.02,.3,INK,0,.15+k*.032,-.15,.003,1)
finish('panel',M,ao=False)
M=Model(); box(M,.05,.34,.34,INK,0,0,0,.03); cyl(M,.14,.054,DST,rz=PI/2); cyl(M,.05,.07,LGR,rz=PI/2)
for k in range(7): box(M,.03,.1,.05,LGR,.015,.09*math.cos(k*TAU/7),.09*math.sin(k*TAU/7),.006,1,rx=-k*TAU/7)
finish('fan_pc',M,dist=.1)
M=Model(); box(M,.36,.02,.1,PCB,0,0,0,.002,1)
for k in range(7): box(M,.035,.03,.05,INK,-.14+k*.046,.015,.012,.003,1)
box(M,.34,.022,.012,GLD,0,0,-.045,.001,1); finish('ram',M,ao=False)

def printer(M,op=False):
    box(M,1.14,.42,.86,WHT,0,.25,0,.05); box(M,1.08,.16,.8,LGR,0,.5,-.01,.04); box(M,.74,.12,.1,INK,0,.28,.40,.01)
    if not op: box(M,1.0,.05,.72,WHT,0,.6,-.03,.02); box(M,.7,.02,.45,C('#fbfbf7',.8),0,.31,.52,.003,1,rx=.12); box(M,.78,.02,.3,LGR,0,.25,.50,.008,1)
    else:
        box(M,.9,.05,.6,INK,0,.57,-.03,.01); cyl(M,.06,.9,DST,0,.6,.1,rz=PI/2); cyl(M,.05,.9,GRY,0,.6,-.1,rz=PI/2)
        box(M,.62,.02,.4,C('#fbfbf7',.8),.02,.72,.05,.002,1,rx=-.9,rz=.1)
    box(M,.3,.05,.16,GRY,.36,.60,.31,.01,rx=.3); box(M,.14,.02,.08,C('#8fe0c0',.2,0,.8,0),.32,.63,.31,.003,1,rx=.3)
    for k,c in enumerate(('#3fc96b','#e24a3a','#4a8be0')): cyl(M,.018,.02,C(c,.4,0,.6,0),.42+k*.05,.625,.32,rx=.3,b=.004,n=10)
    box(M,.6,.36,.03,LGR,0,.74,-.36,.012,rx=-.35); box(M,.5,.3,.012,C('#fbfbf7',.8),0,.8,-.345,.002,1,rx=-.35)
    box(M,1.0,.1,.02,LGR,0,.1,.432,.01); box(M,.2,.02,.03,GRY,0,.12,.44,.006,1)
M=Model(); printer(M); finish('printer',M,dist=.35)
M=Model(); printer(M,True); finish('printer2',M,dist=.35)
M=Model(); box(M,1.0,.05,.72,WHT,0,0,0,.02); box(M,.1,.03,.05,GRY,-.3,-.02,-.36,.005,1); box(M,.1,.03,.05,GRY,.3,-.02,-.36,.005,1); finish('lid',M,ao=False)
M=Model(); cyl(M,.07,.62,INK,0,0,0,rz=PI/2); cyl(M,.05,.7,C('#2a8fd0',.4),rz=PI/2); finish('toner',M,ao=False)

FAB=C('#2f3d58',.9,0,0,1)
def chairbase(M):
    for k in range(5):
        a=k/5*TAU; box(M,.07,.05,.46,BLK,math.sin(a)*.24,.13,math.cos(a)*.24,.02,ry=a,rx=.08)
        x,z=math.sin(a)*.46,math.cos(a)*.46
        for o in(-.028,.028): cyl(M,.05,.035,RUB,x+math.cos(a)*o,.05,z-math.sin(a)*o,ry=a,rz=PI/2,b=.01,n=14)
        cyl(M,.018,.06,CHR,x,.1,z,n=8)
    cyl(M,.07,.1,BLK,0,.15,0); cyl(M,.04,.3,BLK,0,.32,0); cyl(M,.026,.3,CHR,0,.52,0)
def seat(M): box(M,.86,.15,.82,FAB,0,0,0,.07,4); box(M,.6,.04,.5,BLK,0,-.09,0,.015)
def back(M):
    S=Model(); box(S,.8,.82,.12,FAB,0,0,0,.06,4)
    for v,f,m,a,g in S.parts: M.parts.append(([Vector((p.x*(1-.1*p.y),p.y,p.z+.35*p.x*p.x+.10*math.sin(p.y*2.4))) for p in v],f,m,a,g))
    box(M,.1,.7,.04,BLK,0,-.28,-.1,.015,rx=.06)
def kursi(M):
    chairbase(M); seat(M2:=Model()); M.merge(M2,TR(0,.76,0)); B=Model(); back(B); M.merge(B,TR(0,1.32,-.4,rx=-.1))
    for s in(-1,1): box(M,.05,.3,.06,BLK,s*.47,.88,-.02,.015); box(M,.09,.05,.42,RUB,s*.47,1.04,.02,.022); box(M,.12,.04,.06,BLK,s*.42,.71,-.02,.01)
M=Model(); kursi(M); finish('kursi',M,dist=.4)
M=Model(); chairbase(M); finish('kursi_kaki',M,dist=.25)
M=Model(); seat(M); finish('kursi_duduk',M,ao=False)
M=Model(); back(M); finish('kursi_sandar',M,ao=False)

PET=C('#4aa3e8',.08,0,0,0); CAPB=C('#1d5fc4',.45)
def galon(M,k=1):
    p=[(.0,.0),(.34,.0),(.40,.03),(.415,.08)]
    for i in range(4): y=.14+i*.17; p+=[(.415,y),(.39,y+.025),(.39,y+.05),(.415,y+.075)]
    p+=[(.415,.86),(.39,.95),(.28,1.05),(.14,1.11),(.115,1.14),(.115,1.22)]
    lathe(M,p,PET,28,glass=True,caps=False)
    lathe(M,[(0,.02),(.33,.02),(.385,.06),(.385,.78*k),(0,.78*k)],C('#2f86d6',.06,0,0,0),24,glass=True,caps=False)
    cyl(M,.135,.12,CAPB,0,1.23,0); tube(M,[(.40,.50,-.0),(.5,.52,0),(.5,.68,0),(.40,.70,0)],.028,C('#3f93dc',.3),8); box(M,.02,.3,.36,WHT,-.413,.5,0,.006,1); box(M,.024,.09,.28,CAPB,-.414,.52,0,.004,1)
M=Model(); galon(M); finish('galon',M,ao=False)
M=Model(); S=Model(); galon(S)
for v,f,m,a,g in S.parts: M.parts.append(([Vector((p.x*(1.12-.5*math.exp(-((p.y-.5)/.2)**2))+.05*math.sin(p.y*9),p.y*.62,p.z*(1.1+.25*math.exp(-((p.y-.5)/.2)**2)))) for p in v],f,m,a,g))
finish('galon2',M,ao=False)

M=Model() # palu godam
loft(M,[(0,.05,.05),(.03,.062,.07,2.4),(.12,.055,.062,2.4),(.9,.046,.055,2.4),(1.5,.05,.06,2.4)],WOOD,16); loft(M,[(.0,.066,.074,2.4),(.02,.07,.078,2.4),(.34,.06,.068,2.4),(.36,.055,.062,2.4)],RUB,16)
box(M,.5,.26,.27,DST,0,1.46,0,.05,3)
for s in(-1,1): cyl(M,.145,.10,STL,s*.29,1.46,0,rz=PI/2,b=.03,n=8)
box(M,.07,.03,.08,WOOD,0,1.6,0,.01); finish('palu',M,dist=.2)
M=Model(); loft(M,[(0,.05,.05),(.1,.06,.065),(.62,.05,.055),(.66,.03,.02),(.75,.012,.01)],WOOD,10); finish('gagang',M,ao=False)
BAM=C('#c9a04e',.5,0,0,2); BA2=C('#8e6a2c',.6,0,0,2)
M=Model()
lathe(M,[(0,0),(.1,.0),(.115,.02),(.112,.28),(.125,.31),(.112,.34),(.11,.66),(.125,.69),(.11,.72),(.112,1.1),(.126,1.13),(.112,1.16),(.112,1.46),(.1,1.5),(0,1.5)],BAM,18,caps=False); box(M,.045,.5,.06,INK,0,.95,.1,.015); box(M,.13,.03,.13,BA2,0,1.49,0,.01)
for k in range(3): tube(M,[(math.sin(a/14*TAU)*.121,.1+k*.05,math.cos(a/14*TAU)*.121) for a in range(14)],.014,C('#d9483b',.7,0,0,1),6,True)
finish('kentongan',M,dist=.2)
M=Model() # stempel ACC
box(M,.92,.14,.62,RUB,0,.07,0,.02); box(M,1.0,.26,.7,C('#c9302c',.35),0,.26,0,.07,3); box(M,.7,.12,.45,C('#a02522',.35),0,.42,0,.05,3)
lathe(M,[(.09,.44),(.1,.5),(.065,.6),(.06,.75),(.1,.92),(.16,1.06),(.17,1.18),(.12,1.3),(0,1.33)],WOOD,22); box(M,.5,.1,.01,WHT,0,.27,.352,.004,1); finish('stempel',M,dist=.3)
M=Model() # raket nyamuk listrik
YL=C('#ffc928',.4); GRN=C('#2fae5f',.45)
loft(M,[(0,.04,.04),(.02,.055,.05,2.6),(.2,.06,.055,2.6),(.44,.05,.045,2.6),(.56,.075,.045,2.6),(.66,.09,.035,2.6)],YL,16); box(M,.05,.07,.03,C('#e0392f',.4),0,.40,.05,.01); cyl(M,.014,.012,C('#ff5a3c',.3,0,4,0),0,.5,.052,rx=PI/2,b=.002,n=8)
ov=lambda k,a,b:[(math.sin(i/30*TAU)*a*k,1.08+math.cos(i/30*TAU)*b*k,0) for i in range(30)]
tube(M,ov(1,.34,.44),.035,GRN,8,True); tube(M,[(-.06,.64,0),(-.12,.7,0)],.03,GRN,6); tube(M,[(.06,.64,0),(.12,.7,0)],.03,GRN,6)
for i in range(-7,8):
    x=i*.043; h=.42*math.sqrt(max(0,1-(x/.33)**2)); box(M,.008,2*h,.006,CHR,x,1.08,0,0,1)
for i in range(-9,10):
    y=i*.043; w=.32*math.sqrt(max(0,1-(y/.43)**2)); box(M,2*w,.008,.006,CHR,0,1.08+y,.008,0,1)
finish('raket',M,dist=.1)
M=Model() # APAR
RED=C('#cf1f1f',.28)
lathe(M,[(0,0),(.2,0),(.235,.025),(.24,.05),(.24,.82),(.22,.93),(.14,1.0),(.07,1.03),(.07,1.08)],RED,26); lathe(M,[(.242,.3),(.2435,.3),(.2435,.62),(.242,.62)],C('#f3f0e6',.6),26,caps=False); lathe(M,[(.2438,.5),(.245,.5),(.245,.57),(.2438,.57)],INK,26,caps=False)
cyl(M,.06,.1,CHR,0,1.12,0); box(M,.06,.03,.3,INK,0,1.2,.06,.01,rx=.1); box(M,.06,.03,.28,INK,0,1.28,.07,.01,rx=-.2); cyl(M,.04,.03,WHT,.07,1.12,0,rz=PI/2)
tube(M,[(0,1.12,.05),(0,1.16,.2),(0,1.05,.31),(0,.8,.32),(0,.55,.30)],.03,RUB,8); cyl(M,.03,.22,RUB,0,.45,.3,r2=.05); finish('apar',M,dist=.25)

# ===== benda lempar =====
bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bmesh.ops.bevel(bm,geom=bm.verts[:],offset=.3505,segments=1,affect='VERTICES'); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.001)
ins=bm.faces[:]; col={}
pent=[f for f in bm.faces if len(f.verts)==5]; pc=[f.calc_center_median().normalized() for f in pent]
bmesh.ops.inset_individual(bm,faces=ins,thickness=.028,depth=0); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=2,use_grid_fill=True)
V=[v.co.normalized() for v in bm.verts]; bm.verts.ensure_lookup_table(); inner=set()
F=[[v.index for v in f.verts] for f in bm.faces]; mt=[]
for q in F:
    c=sum((V[i] for i in q),Vector()).normalized(); d=min((c-p).length for p in pc); mt.append(C('#1a1a1e',.4,0,0,6) if d<.33 else C('#f2f1ec',.4,0,0,6))
M=Model(); M.parts.append(([v*.36 for v in V],F,mt,180,False)); bm.free(); finish('bola',M,ao=False)
M=Model(); box(M,.82,.02,1.1,C('#fbfaf4',.85),0,0,0,.004,1); z=.012
box(M,.5,.006,.07,C('#c9302c',.7),0,z,-.42,0,1)
for k in range(9): box(M,.62-.16*(k%3==2),.004,.016,GRY,-.0-.08*(k%3==2),z,-.28+k*.06,0,1)
cyl(M,.11,.006,C('#c9302c',.7),.2,z,.36,n=20,b=.001); cyl(M,.085,.008,C('#fbfaf4',.8),.2,z,.36,n=20,b=.001); box(M,.16,.01,.04,C('#c9302c',.7),.2,z,.36,0,1,ry=.3); finish('sp',M,ao=False)
LEA=C('#6b3f22',.5,0,0,6); LE2=C('#4a2a16',.5,0,0,6)
M=Model(); box(M,1.06,.72,.3,LEA,0,.36,0,.06,3); box(M,1.08,.36,.32,LE2,0,.56,.005,.05,3); tube(M,[(-.2,.72,0),(-.2,.86,0),(-.12,.9,0),(.12,.9,0),(.2,.86,0),(.2,.72,0)],.035,LE2,8)
for s in(-1,1): box(M,.09,.16,.03,GLD,s*.28,.42,.17,.012)
for s in(-1,1): box(M,.05,.72,.31,LE2,s*.4,.36,0,.015,1)
finish('tas',M,dist=.25)
def laptop(M,hack=True):
    AL=C('#aab0ba',.35,.7,0,4); box(M,1.04,.04,.7,AL,0,.02,0,.015); box(M,.92,.008,.34,INK,0,.042,-.08,.003,1); box(M,.3,.006,.18,LGR,0,.042,.21,.004,1)
    for r in range(4):
        for k in range(12): box(M,.06,.012,.065,BLK,-.41+k*.0745,.048,-.2+r*.08,.004,1)
    S=Model(); box(S,1.04,.68,.03,AL,0,.34,0,.014); box(S,.95,.58,.01,C('#07130c',.2,0,0,0),0,.35,.014,.003,1)
    for k in range(9): w=.2+.5*((k*37)%10)/10; box(S,w,.022,.004,C('#39ff88',.3,0,1.6,0),-.43+w/2,.58-k*.052,.021,0,1)
    M.merge(S,TR(0,.04,-.35,rx=-.25))
M=Model(); laptop(M); finish('laptop',M,dist=.25)
M=Model() # gorengan
def lump(c): 
    n=noise.noise(c*5)*.06+noise.noise(c*13)*.035; return c*(1+n/.2)
for k in range(3): ball(M,.2,C(['#d98c2b','#c97a1f','#e0a040'][k],.45,0,0,6),-.26+k*.26,.1+.1*(k%2),.06*(k-1),(1.1,.6,.9),3,lump,ry=k)
for k in range(2): tube(M,[(-.1+k*.2,.22,.1),(-.06+k*.2,.3,.16),(-.02+k*.22,.36,.26)],.022,C('#3f9a3a',.4),6)
finish('gorengan',M,dist=.2)
M=Model(); S=Model(); ORG=C('#e0862f',.8,0,0,8); OR2=C('#b8601a',.8,0,0,8); CRM=C('#f6e6cf',.85,0,0,8)
ball(S,.27,ORG,0,.36,-.12,(.82,.85,1.5)); ball(S,.24,ORG,0,.42,.2,(.85,.95,1)); ball(S,.24,ORG,0,.68,.42,(1.05,.95,.95)); ball(S,.1,ORG,0,.62,.6,(1.1,.75,.9))
for s in(-1,1):
    loft(S,[(0,.075,.05),(.1,.05,.035),(.17,.012,.01)],ORG,8,TR(s*.14,.84,.4,rz=-s*.3))
    tube(S,[(s*.13,.34,.28),(s*.15,.2,.42),(s*.14,.06,.5)],.07,ORG,8); tube(S,[(s*.15,.32,-.36),(s*.18,.18,-.42),(s*.16,.06,-.34)],.08,ORG,8)
tube(S,[(0,.42,-.48),(0,.55,-.7),(.05,.78,-.8),(.1,.98,-.74)],.05,ORG,8)
def catc(c):
    if (c.y<.13) or (c.z>.5 and c.y<.66) or (c.y<.36 and c.z>.1 and abs(c.x)<.14): return CRM
    if math.sin(c.z*22+c.x*2)>.35 and c.y>.4 and abs(c.x)<.5: return OR2
    return ORG
blend(M,S,ORG,.028,4,2200,catc)
for s in(-1,1): ball(M,.045,C('#b8e04a',.1,0,.3,0),s*.1,.715,.605,(1,1.1,.6),2); ball(M,.024,INK,s*.1,.715,.63,(.5,1.5,.5),1)
ball(M,.025,C('#e07a7a',.4),0,.665,.695,(1.2,.8,.7),1)
for s in(-1,1):
    for k in range(3): tube(M,[(s*.05,.63-k*.015,.66),(s*.2,.65-k*.035,.68),(s*.3,.65-k*.055,.64)],.004,WHT,4)
finish('kucing',M,dist=.15,strength=.6)
CB=C('#c2905a',.9,0,0,5)
def kardus(M,w=1,h=.8,d=.8):
    box(M,w,h,d,CB,0,h/2,0,.012,1); box(M,w+.006,.012,d*.2,C('#dcc598',.35),0,h+.001,0,.002,1)
    for s in(-1,1): box(M,w*.0+.012,h*.22,d*.2,C('#dcc598',.35),s*w/2,h*.89,0,.002,1)
    for k in range(3): box(M,.1,.1,.006,INK,w*.22+k*.12-.12,h*.25,d/2+.001,0,1)
    box(M,w*.34,h*.3,.006,WHT,-w*.2,h*.55,d/2+.001,0,1); 
    for k in range(3): box(M,w*.24,.02,.008,GRY,-w*.2,h*.63-k*.07,d/2+.001,0,1)
M=Model(); kardus(M); finish('kardus',M,dist=.3)

# ===== ring & arena =====
M=Model() # tiang ring
cyl(M,.16,2.9,C('tint',.35),0,1.45,0,b=.04,n=24); cyl(M,.2,.1,CHR,0,.05,0); cyl(M,.19,.08,CHR,0,2.92,0,b=.03); ball(M,.13,CHR,0,3.0,0,(1,.7,1),3)
for y in(.75,1.45,2.15): cyl(M,.05,.46,CHR,.23,y,0,rz=PI/2); cyl(M,.05,.46,CHR,0,y,.23,rx=PI/2)
finish('tiang',M,dist=.3)
M=Model(); box(M,.34,.42,.34,C('tint',.45,0,0,6),0,0,0,.12,4); box(M,.2,.05,.35,WHT,0,0,.003,.01,1); finish('bantalan',M,ao=False)
M=Model() # bel meja ring
box(M,.9,.06,.6,WOOD,0,.03,0,.02); lathe(M,[(.33,.1),(.33,.14),(.3,.2),(.2,.27),(.06,.3),(0,.3)],GLD,28); cyl(M,.03,.06,STL,0,.32,0); box(M,.05,.05,.4,WDK,.4,.1,.1,.015,rx=.4); finish('bel',M,ground=True)
M=Model() # bangku pojok
cyl(M,.36,.1,C('tint',.45,0,0,6),0,.72,0,b=.04); 
for k in range(4): a=k/4*TAU+.78; tube(M,[(math.sin(a)*.2,.7,math.cos(a)*.2),(math.sin(a)*.34,0,math.cos(a)*.34)],.03,CHR,8)
tube(M,[(math.sin(a/20*TAU)*.27,.35,math.cos(a/20*TAU)*.27) for a in range(20)],.02,CHR,6,True); finish('bangku',M,ground=True)
def wheel(M,x,y,z,r=.5,w=.34):
    S=Model(); lathe(S,[(r*.62,-w/2),(r*.92,-w/2),(r,-w/2+.06),(r,w/2-.06),(r*.92,w/2),(r*.62,w/2)],RUB,26); cyl(S,r*.64,w*.8,STL,b=.03,n=24); cyl(S,r*.2,w*.95,CHR,b=.02,n=14)
    for k in range(5): a=k/5*TAU; cyl(S,r*.06,w*.9,INK,math.sin(a)*r*.4,0,math.cos(a)*r*.4,n=8,b=.01)
    M.merge(S,TR(x,y,z,rz=PI/2))
GLS=C('#16222f',.06,.2,0,0); LMP=C('#fff3cf',.15,0,.5,0); RLM=C('#d8281f',.2,0,.35,0)
M=Model() # mobil box
box(M,2.3,.25,6.0,INK,0,.72,.1,.05); CABW=C('#f1f3f6',.28)
S=Model(); box(S,2.5,1.9,1.9,CABW,0,0,0,.16,4)
for v,f,m,a,g in S.parts: M.parts.append(([Vector((p.x*(1-.05*max(0,p.y)),p.y+1.75,p.z+2.15-(.38*max(0,p.y+.05) if p.z>0 else 0))) for p in v],f,m,a,g))
box(M,2.14,.78,.04,GLS,0,2.12,2.90,.02,rx=-.36)
for s in(-1,1): box(M,.04,.66,1.0,GLS,s*1.225,2.15,2.0,.02,rz=s*.045); box(M,.05,.06,.22,INK,s*1.26,1.65,1.75,.015); box(M,.1,.34,.22,INK,s*1.42,2.2,2.75,.05); box(M,.42,.2,.06,LMP,s*.88,1.25,3.10,.03); box(M,.3,.22,.04,RLM,s*.95,.9,-3.1,.02)
box(M,2.4,.28,.16,GRY,0,.82,3.12,.06); box(M,1.2,.2,.05,INK,0,1.2,3.11,.02); box(M,.6,.16,.03,WHT,0,.84,3.21,.008)
box(M,2.7,2.6,4.1,C('#f6f7f9',.4),0,2.25,-1.0,.06); 
for k in range(13):
    for s in(-1,1): box(M,.03,2.4,.08,C('#e6e8ec',.45),s*1.352,2.25,-2.8+k*.3,.008,1)
box(M,2.6,.08,4.0,LGR,0,3.57,-1.0,.02); box(M,.04,2.4,.03,GRY,0,2.25,-3.06,.004,1)
for s in(-1,1): tube(M,[(s*.5,1.2,-3.1),(s*.5,3.3,-3.1)],.025,CHR,6); box(M,.014,.5,2.4,C('#e2482f',.4),s*1.37,2.2,-1.0,.004,1); box(M,.014,.2,2.4,C('#ffc928',.4),s*1.37,1.75,-1.0,.004,1)
for x in(-1.1,1.1): wheel(M,x,.5,2.1); wheel(M,x,.5,-1.9)
finish('truk',M,dist=.8,ground=True)
M=Model(); SIL=C('tint',.22,.35) # mobil keluarga
box(M,2.1,.8,4.6,SIL,0,.85,0,.22,4); S=Model(); box(S,1.96,.85,3.2,SIL,0,0,0,.16,4)
for v,f,m,a,g in S.parts: M.parts.append(([Vector((p.x*(1-.1*max(0,p.y)),p.y+1.6,p.z*(1-.22*max(0,p.y+.2))-.25)) for p in v],f,m,a,g))
S=Model(); box(S,2.0,.46,2.7,GLS,0,0,0,.1,3)
for v,f,m,a,g in S.parts: M.parts.append(([Vector((p.x*(1-.1*max(0,p.y+.05)),p.y+1.62,p.z*(1-.2*max(0,p.y+.2))-.25)) for p in v],f,m,a,g))
box(M,1.7,.5,.05,GLS,0,1.6,1.13,.02,rx=-.55); box(M,1.7,.45,.05,GLS,0,1.62,-1.78,.02,rx=.3)
for z in(-1.0,.25): 
    for s in(-1,1): box(M,.04,.5,.09,SIL,s*.985,1.62,z,.01,rz=s*.09)
for s in(-1,1): box(M,.45,.17,.12,LMP,s*.75,1.0,2.28,.04); box(M,.2,.35,.1,RLM,s*.9,1.05,-2.28,.03); box(M,.18,.16,.12,SIL,s*1.12,1.35,.85,.05); box(M,.03,.04,.18,CHR,s*1.06,1.08,-.2,.01); box(M,.03,.04,.18,CHR,s*1.06,1.08,-1.2,.01)
box(M,1.0,.2,.05,INK,0,.85,2.31,.02); box(M,.5,.14,.03,WHT,0,.65,2.33,.006); box(M,2.0,.18,4.5,INK,0,.42,0,.05)
for x in(-.95,.95): wheel(M,x,.42,1.45,.42,.28); wheel(M,x,.42,-1.4,.42,.28)
finish('mobil',M,dist=.6,ground=True)
M=Model() # forklift
FY=C('#f5a81c',.35); box(M,1.5,.8,2.2,FY,0,.85,-.2,.12,3); box(M,1.5,.9,.6,DST,0,.95,-1.2,.16,3); box(M,.7,.14,.6,INK,0,1.4,-.4,.05); box(M,.7,.6,.12,INK,0,1.75,-.72,.05,rx=-.12)
for x in(-.62,.62):
    tube(M,[(x,1.2,.75),(x,2.9,.45),(x,2.95,.3),(x,2.95,-.8),(x,2.9,-.95),(x,1.2,-1.15)],.045,INK,8); box(M,.1,3.1,.14,DST,x*.75,1.65,1.1,.015); box(M,.16,.06,1.3,STL,x*.6,.18,1.75,.02)
for k in range(5): box(M,1.2,.04,.05,INK,0,2.95,-.65+k*.22,.01,1)
box(M,1.1,.1,.08,DST,0,3.1,1.1,.02); box(M,1.1,.6,.06,DST,0,.55,1.2,.02); cyl(M,.05,2.2,CHR,0,1.4,1.05); tube(M,[(0,1.2,.5),(0,1.65,.3)],.03,INK,6); tube(M,[(math.sin(a/16*TAU)*.17,1.67+math.cos(a/16*TAU)*.08,.29+math.cos(a/16*TAU)*.15) for a in range(16)],.022,INK,6,True)
cyl(M,.07,.14,C('#ff7a1a',.2,0,1.2,0),0,3.05,-.2)
for x in(-.75,.75): wheel(M,x,.4,.65,.4,.28); wheel(M,x,.32,-1.0,.32,.24)
finish('forklift',M,dist=.6,ground=True)
M=Model(); S=Model(); YD=C('#ffd02e',.35); OD=C('#ff8419',.4) # bebek karet
ball(S,.75,YD,0,.5,0,(.85,.72,1.15)); ball(S,.48,YD,0,1.25,.5); ball(S,.25,YD,0,.75,-.85,(.8,.7,1),rx=-.5); 
for s in(-1,1): ball(S,.35,YD,s*.58,.6,-.05,(.4,.7,1.2))
blend(M,S,YD,.07,5,1400); box(M,.4,.1,.36,OD,0,1.18,1.0,.05,3); box(M,.34,.07,.3,OD,0,1.1,.97,.03,3)
for s in(-1,1): ball(M,.07,INK,s*.22,1.38,.88,(1,1.2,.6),2); ball(M,.025,WHT,s*.23,1.42,.93,sub=1)
finish('bebek',M,dist=.4)
M=Model(); LF=C('#3f8f3a',.6); LF2=C('#2f7330',.6); TRK=C('#8a6440',.8,0,0,2) # palem
for k in range(10): y=k*.42; x=.09*(k/3)**1.6; cyl(M,.2-.006*k,.44,TRK,x,y+.2,0,r2=.235-.006*k,b=.02,n=12,rz=-.05*k*.5)
tx=.09*3**1.6
for k in range(9):
    a=k/9*TAU; pts=[]; 
    for i in range(7): r=i/6*2.3; pts.append((r,.55*math.sin(i/6*2.6)-.12*r*r*.55,0))
    v=[];f=[]
    for i,(r,h,_) in enumerate(pts):
        w=.34*math.sin(min(1,(i+.6)/6.2)*PI)**.7; 
        for s,dy in((-1,-.12),(0,.03),(1,-.12)): v.append((math.cos(a)*r-math.sin(a)*w*s,h+dy*w*3,math.sin(a)*r+math.cos(a)*w*s))
    n0=len(v); v+=[(p[0],p[1]-.012,p[2]) for p in v]
    for i in range(6):
        for j in(0,1): q=[i*3+j,i*3+j+1,i*3+j+4,i*3+j+3]; f.append(q); f.append([n0+z for z in q[::-1]])
    M.raw(v,f,LF if k%2 else LF2,60,TR(tx,4.25,0))
for k in range(4): ball(M,.16,C('#6b4a1f',.7,0,0,2),tx+.2*math.cos(k*1.6),4.08,.2*math.sin(k*1.6),sub=2)
finish('palem',M,dist=.5,ground=True)
M=Model(); ORC=C('#ff6a1a',.45); box(M,.62,.05,.62,ORC,0,.03,0,.02); lathe(M,[(.24,.05),(.16,.36)],ORC,22,caps=False); lathe(M,[(.16,.36),(.105,.6)],C('#f4f4f0',.35),22,caps=False); lathe(M,[(.105,.6),(.045,.88),(.03,.9),(0,.9)],ORC,22,caps=False); finish('kerucut',M,ground=True)
M=Model() # meja + payung? meja plastik warung
TB=C('#d63a34',.35); box(M,1.9,.08,1.9,TB,0,1.2,0,.04); 
for x in(-.75,.75):
    for z in(-.75,.75): box(M,.12,1.18,.12,TB,x,.6,z,.03,rz=-x*.08,rx=z*.08)
cyl(M,.11,.26,C('#c9302c',.25),.5,1.37,.4,r2=.09); cyl(M,.1,.2,C('#f3ead2',.4),-.4,1.34,-.3); cyl(M,.3,.03,WHT,-.2,1.255,.35,r2=.34); 
for k in range(3): ball(M,.13,C('#d98c2b',.45,0,0,6),-.28+k*.12,1.34,.35+.06*(k%2),(1,.6,.8),2,lump)
finish('meja',M,dist=.5,ground=True)
M=Model() # warung
WP=C('#a8713f',.65,0,0,2)
for k in range(9): box(M,.9,1.4,.08,WP if k%2 else WOOD,-3.6+k*.9,.7,.7,.01,1)
box(M,8.4,.12,1.7,WDK,0,1.46,.05,.03); box(M,8.1,3.6,.12,C('#7fb7a6',.8,0,0,2),0,1.8,-.75,.01,1)
for s in(-1,1): box(M,.14,4.4,.14,WDK,s*4.1,2.2,.85,.02); box(M,.14,3.6,.14,WDK,s*4.1,1.8,-.7,.02)
for y in(2.2,3.0): box(M,7.6,.06,.4,WDK,0,y,-.48,.01,1)
random.seed(3)
for r,y in enumerate((2.23,3.03)):
    x=-3.5
    while x<3.5:
        c=random.choice(['#e2482f','#ffc928','#2f86d6','#3f9a3a','#f3ead2','#8a4fc0','#ff8fb0']); w=.18+random.random()*.14; h=.3+random.random()*.3
        (cyl(M,w/2,h,C(c,.3),x,y+h/2,-.45,n=12) if random.random()<.5 else box(M,w,h,.2,C(c,.4),x,y+h/2,-.45,.02,1)); x+=w+.08
for k in range(6): 
    cyl(M,.34,.04,WHT,-2.9+k*1.15,1.55,.1,r2=.38)
    for j in range(4): ball(M,.13,C(['#d98c2b','#c97a1f','#e0a040'][(k+j)%3],.45,0,0,6),-2.9+k*1.15+.14*math.cos(j*1.6),1.63+.02*j,.1+.14*math.sin(j*1.6),(1.1,.6,.9),2,lump)
for k in range(7):  # kopi/jajanan renceng
    for j in range(6): box(M,.2,.17,.03,C(['#c9302c','#6b3f22','#2f7a4a'][k%3],.3),-3.2+k*1.05,3.75-j*.18,.75,.01,1,ry=.1*math.sin(j*3+k))
n=16
for k in range(n): box(M,9.2/n+.004,.07,2.5,C('#f2efe6',.8,0,0,1) if k%2 else C('#2f8f55',.8,0,0,1),-4.6+(k+.5)*9.2/n,4.25,.35,.01,1,rx=.22)
for k in range(n): box(M,9.2/n-.02,.26,.04,C('#f2efe6',.8,0,0,1) if k%2 else C('#2f8f55',.8,0,0,1),-4.6+(k+.5)*9.2/n,3.87,1.56,.015,2)
finish('warung',M,dist=.6,ground=True)
M=Model() # rak gudang
OBL=C('#1f5fb0',.4); ORB=C('#ff7a1a',.4)
for x in(-4.6,-1.55,1.55,4.6):
    for z in(-.6,.6): box(M,.12,4.6,.12,OBL,x,2.3,z,.01,1)
    for k in range(4): box(M,.05,.05,1.5,OBL,x,.6+k*1.1,0,.005,1,rx=.7 if k%2 else -.7)
for y in(.2,1.75,3.3):
    for z in(-.6,.6): box(M,9.3,.14,.08,ORB,0,y,z,.01,1)
    box(M,9.2,.05,1.2,C('#b98a55',.8,0,0,2),0,y+.08,0,.005,1)
random.seed(11)
for y in(.31,1.86,3.41):
    x=-4.4
    while x<3.9:
        w=.7+random.random()*.5; h=.6+random.random()*.6
        if abs(x+w/2+1.55)<w/2+.12 or abs(x+w/2-1.55)<w/2+.12: x+=.16
        S=Model(); r=random.random()
        if r<.62: kardus(S,w,h,.9)
        elif r<.82: cpu(S); w=.62
        else: printer(S); w=1.2
        M.merge(S,TR(x+w/2,y,.05,ry=(random.random()-.5)*.12)); x+=w+.07
finish('rak',M,dist=.5,rays=24)
M=Model() # drum & palet? tong sampah untuk pojok
kardus(M,1.2,.82,1.2); S=Model(); kardus(S,1.05,.78,1.1); M.merge(S,TR(.04,.83,-.03,ry=.14)); finish('tumpuk',M,ground=True)
M=Model() # tumpukan galon (kolam)
CR=C('#2f6fc4',.5); 
for x in(-.48,.48): box(M,.09,1.42,1.0,CR,x,.71,0,.02)
for y in(.06,.7,1.38): box(M,1.05,.08,1.0,CR,0,y,0,.02)
for y in(.12,.76):
    cyl(M,.27,.52,C('#57a9ea',.12),-.0,y+.27,.1,n=20,b=.05)
finish('krat',M,ground=True)

# ===== meja raksasa =====
M=Model() # mug kopi
lathe(M,[(0,0),(1.75,0),(1.95,.1),(2.0,.3),(2.0,4.4),(1.93,4.5),(1.83,4.42),(1.8,4.2),(1.8,3.55)],C('tint',.18),56); lathe(M,[(0,3.6),(1.81,3.6)],C('#2a1408',.08),40,caps=False)
tube(M,[(1.9,3.7,0),(2.6,3.75,0),(3.15,3.3,0),(3.3,2.5,0),(3.1,1.6,0),(2.6,1.1,0),(1.9,1.1,0)],.28,C('tint',.18),14); finish('mug',M,dist=1.2,ground=True)
M=Model() # pensil
S=Model(); loft(S,[(0,.3,.3,2),(.1,.34,.34,2),(.7,.34,.34,2)],C('#e58a8a',.7),16); lathe(S,[(.36,.7),(.38,.75),(.38,1.3),(.36,1.35)],GLD,20); lathe(S,[(.36,1.35),(.36,10.5),(.3,10.6)],C('#f2b632',.35),6,ang=20); lathe(S,[(.33,10.5),(.1,11.7)],C('#e3bd8a',.7,0,0,2),18); lathe(S,[(.1,11.7),(.02,12.0),(0,12.02)],INK,12); M.merge(S,TR(0,.33,0,rx=PI/2)); finish('pensil',M,dist=.5,ground=True)
M=Model() # mouse raksasa
S=Model(); ball(S,1.6,BLK,0,.2,0,(1,.75,1.65),4); 
v,f,m,a,g=S.parts[0]; M.parts.append(([Vector((p.x*(1-.06*abs(p.z)),max(0,p.y),p.z)) for p in v],f,m,a,g)); box(M,.05,.06,2.0,INK,0,1.35,-1.3,.01,1,rx=-.33); cyl(M,.28,.22,DST,0,1.28,-1.35,rz=PI/2,b=.06)
tube(M,[(0,.3,-2.5),(.2,.22,-4),(1.5,.2,-6),(1,.2,-9),(3,.2,-12)],.16,INK,8); finish('mouse',M,dist=.6,ground=True)
M=Model() # tempelan kertas & klip
for k,(c,a) in enumerate((('#ffe36b',.1),('#ff9ec4',-.12),('#8fe3ff',.2))): box(M,3.4,.05,3.4,C(c,.9),.2*k,.03+k*.055,.15*k,.01,1,ry=a)
for k in range(4): box(M,2.2-.5*(k%2),.01,.1,C('#3a3f4a',.8),.1-.2*(k%2),.2,-.7+k*.5,0,1,ry=.2)
finish('tempel',M,ground=True)
M=Model() # tanaman pot
lathe(M,[(0,0),(1.5,0),(1.6,.1),(2.0,3.0),(2.1,3.05),(2.1,3.4),(1.9,3.4),(1.85,3.0),(0,3.0)],C('#d9d4c8',.7),36,caps=False); lathe(M,[(0,3.05),(1.85,3.0)],C('#3a2718',.95,0,0,8),24,caps=False)
random.seed(5)
for k in range(17):
    a=k*2.4; L=3.2+random.random()*2.6; lean=.35+.75*random.random(); v=[];f=[]; N=8
    for i in range(N+1):
        t=i/N; r=math.sin(t*lean*1.5)*L*.75; h=3+math.sin(t*(PI/2+.25))*L*(1.1-lean*.4); w=.62*math.sin(min(1,t*.96+.04)*PI)**.8+.03
        for s in(-1,0,1): v.append((math.cos(a)*r-math.sin(a)*w*s,h-(.14 if s==0 else 0),math.sin(a)*r+math.cos(a)*w*s))
    n0=len(v); v+=[(p[0],p[1]-.03,p[2]) for p in v]
    for i in range(N):
        for j in(0,1): q=[i*3+j,i*3+j+1,i*3+j+4,i*3+j+3]; f.append(q); f.append([n0+z for z in q[::-1]])
    M.raw(v,f,C(['#3f8a3f','#2f7436','#56a048'][k%3],.4),70)
finish('tanaman',M,dist=1.5,ground=True)
M=Model() # lampu meja
LB=C('#20242c',.35,.3); lathe(M,[(0,0),(3.2,0),(3.4,.15),(3.3,.5),(1,.75),(0,.8)],LB,40); tube(M,[(0,.7,0),(0,15,-1.5)],.28,CHR,12); ball(M,.6,LB,0,15,-1.5,sub=2); tube(M,[(0,15,-1.5),(0,22,9)],.28,CHR,12); ball(M,.5,LB,0,22,9,sub=2)
S=Model(); lathe(S,[(.7,2.2),(1.0,2.0),(1.5,1.2),(3.1,-1.4),(3.15,-1.5),(3.0,-1.45),(1.4,1.1),(0,1.2)],LB,40,caps=False); lathe(S,[(0,-.9),(1.2,-.9),(1.5,-.4),(1.1,.6)],C('#fff2cf',.4,0,3.5,0),24,caps=False); M.merge(S,TR(0,20.6,9.8,rx=-.25)); finish('lampu',M,dist=1,ground=True)
M=Model() # stapler
S1=C('#c9302c',.3); box(M,1.5,.35,6.4,INK,0,.2,0,.12,3); box(M,1.2,.3,6.0,STL,0,.75,.1,.06,rx=.04); box(M,1.5,.9,6.2,S1,0,1.45,0,.3,4,rx=.07); box(M,1.4,1.3,1.0,S1,0,.9,-2.7,.25,3); finish('stapler',M,dist=.8,ground=True)
M=Model() # buku tumpuk
y=0
for k,(c,w) in enumerate((('#27456b',8.4),('#a83a32',7.6),('#d9a53a',7.9))):
    S=Model(); h=1.0+.25*(k%2); box(S,w,.1,6,C(c,.55,0,0,1),0,.05,0,.03,1); box(S,w,.1,6,C(c,.55,0,0,1),0,h,0,.03,1); box(S,.12,h,6,C(c,.55,0,0,1),-w/2+.06,h/2,0,.03,1); box(S,w-.3,h-.18,5.7,C('#efe8d6',.9),.05,h/2,0,.02,1); M.merge(S,TR(0,y,0,ry=[.05,-.12,.16][k])); y+=h+.06
finish('buku',M,dist=.7,ground=True)

M=Model() # sepeda Ardi (z ke depan)
FR=C('tint',.32,.15); TIRE=C('#1b1b1f',.85); SEAT=C('#2a221c',.6)
def roda(z):
    tube(M,[(0,.66+math.cos(i/32*TAU)*.6,z+math.sin(i/32*TAU)*.6) for i in range(32)],.06,TIRE,8,True)
    tube(M,[(0,.66+math.cos(i/32*TAU)*.53,z+math.sin(i/32*TAU)*.53) for i in range(32)],.022,CHR,6,True)
    for k in range(12):
        a=k/12*TAU; tube(M,[(.03*(1 if k%2 else -1),.66,z),(0,.66+math.cos(a)*.52,z+math.sin(a)*.52)],.006,CHR,4)
    cyl(M,.05,.14,GRY,0,.66,z,rz=PI/2,b=.01,n=12)
roda(-1.02); roda(1.02)
BB=(0,.6,-.05); ST=(0,1.33,-.42); HT=(0,1.36,.72); HB=(0,1.1,.8)
tube(M,[BB,ST],.045,FR,10); tube(M,[BB,HB],.05,FR,10); tube(M,[ST,HT],.04,FR,10); tube(M,[HB,HT],.055,FR,10)
for s in(-1,1):
    tube(M,[(s*.06,BB[1],BB[2]),(s*.07,.66,-1.02)],.025,FR,8); tube(M,[(s*.04,ST[1]-.04,ST[2]),(s*.07,.66,-1.02)],.022,FR,8); tube(M,[(s*.03,HB[1],HB[2]),(s*.07,.66,1.02)],.03,FR,8)
tube(M,[ST,(0,1.45,-.47)],.025,CHR,8); box(M,.2,.07,.38,SEAT,0,1.49,-.5,.03,taper=.8)
tube(M,[HT,(0,1.56,.68)],.028,CHR,8); tube(M,[(-.34,1.58,.62),(-.2,1.58,.68),(.2,1.58,.68),(.34,1.58,.62)],.022,CHR,8)
for s in(-1,1): cyl(M,.035,.13,TIRE,s*.36,1.58,.61,rz=PI/2,b=.01,n=10)
cyl(M,.11,.03,GRY,.07,BB[1],BB[2],rz=PI/2,b=.005,n=20)
for s,a in((1,0),(-1,PI)):
    e=(s*.11,BB[1]+math.sin(a+.4)*.2,BB[2]+math.cos(a+.4)*.2); tube(M,[(s*.09,BB[1],BB[2]),e],.018,CHR,6); box(M,.12,.03,.07,TIRE,e[0]+s*.06,e[1],e[2],.01)
box(M,.34,.24,.26,C('#c79a55',.75),0,1.32,1.02,.03); cyl(M,.03,.03,C('#ffd23a',.3,.6),.22,1.6,.66,b=.008,n=12)
box(M,.1,.06,.03,C('#ff3b30',.3,0,2),0,1.0,-1.25,.01)
finish('sepeda',M,dist=.3,ground=True)

import random as _r; rand=_r.uniform; _r.seed(7)
# ---------- barang baru: sapu, payung, tong sampah, papan tulis, kipas angin ----------
M=Model() # sapu ijuk (gagang di bawah, ijuk di ujung atas)
PLS=C('#2f8f5b',.4); IJK=C('#3a2a1c',.9,0,0,3)
loft(M,[(0,.032,.032),(.02,.036,.036),(1.55,.03,.03),(1.58,.02,.02)],PLS,12); cyl(M,.05,.04,C('#e04a2f',.4),0,1.0-.98,0,b=.01,n=12)
box(M,.34,.12,.12,C('#d6382c',.4),0,1.62,0,.03)
for i in range(46):
    a=i/46; x=(a-.5)*.32+rand(-.01,.01); z=rand(-.05,.05); tube(M,[(x*.7,1.66,z*.7),(x*1.2+rand(-.03,.03),1.95+rand(-.03,.04),z*1.3)],.012,IJK,4)
finish('sapu',M,dist=.15)
M=Model() # payung lipat
UMB=C('#2c3b8f',.55,0,0,1); tube(M,[(0,.24,0),(0,.12,0),(.01,.04,0),(.05,-.01,0),(.1,-.02,0),(.15,.01,0),(.17,.06,0),(.16,.1,0)],.032,WDK,10)
cyl(M,.012,1.05,CHR,0,.72,0,b=.003,n=10); loft(M,[(.28,.04,.04),(.32,.09,.09,2.7),(.7,.11,.11,2.7),(1.05,.07,.07,2.7),(1.2,.02,.02,2.7)],UMB,8); box(M,.06,.12,.03,UMB,.08,.62,.03,.01); cyl(M,.012,.08,CHR,0,1.26,0,b=.003,n=8)
finish('payung',M,dist=.15)
M=Model() # tong sampah seng
TIN=C('#c3c8ce',.38,.45,0,4); lathe(M,[(.3,0),(.31,.02),(.38,.9),(.4,.92),(.39,.95),(0,.95)],TIN,28,caps=False)
for y in(.25,.5,.75): tube(M,[(math.cos(i/28*TAU)*(.32+y*.075),y,math.sin(i/28*TAU)*(.32+y*.075)) for i in range(28)],.012,TIN,6,True)
lathe(M,[(0,1.06),(.2,1.04),(.4,.98),(.42,.95),(0,.95)],TIN,28,caps=False); tube(M,[(-.1,1.06,0),(-.08,1.12,0),(.08,1.12,0),(.1,1.06,0)],.015,TIN,6)
for s in(-1,1): tube(M,[(s*.38,.78,-.07),(s*.45,.8,0),(s*.38,.78,.07)],.014,TIN,6)
box(M,.2,.03,.2,C('#f4f0e0',.7),.12,1.02,.05,.01,rz=.3); box(M,.07,.02,.22,C('#f2d23a',.6),-.15,1.0,-.06,.01,ry=.5)
finish('tong',M,dist=.25)
M=Model() # papan tulis kecil berbingkai
box(M,1.4,.92,.035,C('#f7f8f4',.12,0,0,0),0,.5,0,.01); 
for x,y,w,h in((0,.04,1.46,.06),(0,.96,1.46,.06),(-.72,.5,.06,.98),(.72,.5,.06,.98)): box(M,w,h,.06,C('#aeb4bb',.3,.8,0,4),x,y,0,.012)
box(M,.6,.04,.08,C('#aeb4bb',.3,.8,0,4),0,.06,.05,.01)
for i,(c,y) in enumerate((('#d6382c',.78),('#2f6fe0',.62),('#2f6fe0',.5),('#1a1a1a',.38))):
    tube(M,[(-.55+k*.11,y+math.sin(k*1.7+i)*.03,.02) for k in range(9 if i else 6)],.008,C(c,.4),4)
box(M,.24,.02,.025,C('#d6382c',.4),.35,.09,.09,.008)
finish('papan',M,dist=.2)
M=Model() # kipas angin berdiri
CHR=C('#dfe2e6',.3,.2,0,0)
FAN=C('#f2f2ee',.35); lathe(M,[(.34,0),(.35,.03),(.3,.07),(.06,.09),(0,.09)],FAN,28); cyl(M,.025,1.05,CHR,0,.6,0,b=.005,n=10)
box(M,.14,.16,.24,FAN,0,1.2,-.05,.05); cyl(M,.1,.12,FAN,0,1.24,.1,rx=PI/2,b=.03,n=20)
for r in(.38,.27,.15): tube(M,[(math.cos(i/32*TAU)*r,1.24+math.sin(i/32*TAU)*r,.24) for i in range(32)],.008,CHR,4,True)
tube(M,[(math.cos(i/32*TAU)*.39,1.24+math.sin(i/32*TAU)*.39,.12) for i in range(32)],.01,CHR,4,True)
for k in range(12): a=k/12*TAU; tube(M,[(math.cos(a)*.39,1.24+math.sin(a)*.39,.12),(math.cos(a)*.38,1.24+math.sin(a)*.38,.24),(0,1.24,.29)],.006,CHR,4)
for k in range(3): a=k/3*TAU; box(M,.12,.3,.01,C('#6fb4e8',.2,0,0,0),math.cos(a)*.17,1.24+math.sin(a)*.17,.19,.04,rz=a-PI/2,glass=True)
cyl(M,.05,.04,C('#6fb4e8',.3),0,1.24,.2,rx=PI/2,b=.01,n=14)
finish('kipas',M,dist=.25)

CHR=C('#c4c8cf',.22,1.,0,4)
