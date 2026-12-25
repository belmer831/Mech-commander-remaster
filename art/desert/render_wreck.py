"""Abandoned interceptor. Bake the two solids and a flush debris layer."""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).parent))
from render_ruins import *

cream=mat('sun-faded ivory','ad8e77','fce5c0',7,.13,.78,.19)
scarlet=mat('peeling vermilion','772629','d94923',8,.24,.6,.32)
glass=mat('crazed glass','122434','496882',6,.25,.28)
glint=mat('sky reflection','788697','bdd5d7',4,.25,.25)
# X runs from the turbine bay toward the nose. Y points into the yard.
def hull(name,sections,m):
    vs=[];fs=[]
    for i,(x,w,bottom,h) in enumerate(sections):
        for y,t in [(-.68,0),(-1,.3),(-.96,.67),(-.6,.96),(0,1),(.6,.96),(.96,.67),(1,.3),(.68,0)]:
            vs.append((x,y*w,bottom+(h-bottom)*t))
        if i:
            for j in range(9):
                a=(i-1)*9+j;b=(i-1)*9+(j+1)%9
                fs.append((a,a+9,b+9,b))
    fs.extend([tuple(range(9)),tuple(range(len(vs)-1,len(vs)-10,-1))])
    shape(name,vs,fs,m,.009)

def cockpit():
    hull('nose',[(-.022,.437,.03,.878),(.474,.411,.016,.703),(.862,.313,0,.483),(1.211,.149,.005,.203)],cream)
    hull('burnt tip',[(.903,.315,.01,.471),(1.217,.17,0,.209),(1.32,.069,0,.084)],blue)
    hull('rescue stripe',[(.717,.365,.006,.581),(.82,.344,.007,.529)],scarlet)
    hull('cockpit well',[(-.025,.396,.426,1.158),(.336,.367,.413,1.079),(.724,.253,.402,.596)],ink)
    def frame(x,w,b,h):
        return [(x,w*f,b+(h-b)*u) for f,u in [(-1,0),(-.67,.794),(-.45,1),(.45,1),(.67,.794),(1,0)]]
    hoops=[frame(*v) for v in [(-.026,.393,.727,1.255),(.336,.356,.54,1.16),(.695,.245,.435,.702),(.752,.218,.417,.582)]]
    for j,row in enumerate(hoops):
        for i in range(5):
            if j<3:rod('bent frame',row[i],row[i+1],.025,trim if j==0 else blue)
            if not j:continue
            prev=hoops[j-1]
            if i==4 and j==1:
                # Broken side glass and exposed seat.
                a,b,c=map(Vector,[prev[4],prev[5],row[4]])
                shape('shard',[a,b,b.lerp(c,.33),a.lerp(c,.45)],[(0,1,2,3)],glass)
            else:
                shape('canopy',[prev[i],prev[i+1],row[i+1],row[i]],[(0,1,2,3)],glass if i!=3 else sky)
            if i in (1,4):rod('spine',row[i],prev[i],.016,iron)
    rod('sill',hoops[0][-1],hoops[2][-1],.033,cream)
    cable([(.272,.384,.898),(.39,.443,.631),(.527,.45,.219),(.773,.35,.106)],grease,.013)
    cable([(.476,-.078,.994),(.511,-.044,.951),(.509,.009,.959),(.584,.035,.866)],glint,.008)
    for i in range(4):
        x=.113+.084*i
        beam('vent',(x,.419,.23),(x+.077,.411,.439),.045,.028,stain)
    for x,y,z in [(.661,.356,.274),(.46,.396,.22),(.606,.38,.36),(.389,.42,.48)]:
        shape('scar',[(x,y,z),(x+.026,y,z+.008),(x-.03,y,z-.096)],[(0,1,2)],oxide)
    drift(1.106,.116,.504,.225,.138,-.439,47)
    for i in range(3):
        x=.995+i*.068
        rod('scrape',(x,.259-.039*i,.232-.032*i),(x+.071,.16-.03*i,.296-.053*i),.009,trim,6)

def engine():
    # Exposed turbine and torn cowling. The engine has sagged out of its bay.
    axis=Vector((.944,.344,-.103)).normalized()
    base=Vector((-.144,.508,.412))
    up=Vector((0,0,1));side=up.cross(axis).normalized();up=axis.cross(side)
    def at(d,r=0,t=0):return base+d*axis+r*(math.sin(t)*side+math.cos(t)*up)
    rod('burnt casing',at(-.723),at(-.021),.348,iron,20)
    for d,w,r,m in [(-.602,.075,.377,oxide),(-.435,.042,.365,trim),(-.329,.223,.361,weathered),(-.153,.08,.373,scarlet),(-.059,.101,.389,cream),(.006,.028,.352,iron),(.027,.023,.304,grease)]:
        rod('annulus',at(d-w/2),at(d+w/2),r,m,24)
    for j in range(10):
        t=j*math.tau/10
        shape('blade',[at(.053,.069,t),at(.057,.27,t-.49),at(.059,.263,t-.13),at(.058,.083,t+.16)],[(0,1,2,3)],edge if j!=3 else oxide)
        if 2<=j<=5:rod('vane',at(-.486,.354,t),at(-.234,.354,t),.013,trim)
    rod('hub',at(.041),at(.109),.105,iron)
    rod('pin',at(.097),at(.134),.046,trim,8)

def aft():
    hull('keel',[(-1.08,.219,.05,.591),(-.729,.344,.01,.764),(.014,.429,.01,.891)],stain)
    hull('scorched cowl',[(-.529,.342,.241,.821),(-.274,.401,.182,.928),(.017,.448,.14,1.185)],cream)
    hull('cabin frame',[(-.089,.444,.068,1.137),(.003,.456,.032,1.23)],scarlet)
    for i in range(4):
        x=-.987+.136*i
        rod('exposed ribs',(x,-.21,.413),(x,-.212,.755+(x+1)*.22),.035,trim)
        rod('exposed ribs',(x,-.21,.755+(x+1)*.22),(x,.22,.717+(x+1)*.22),.039,iron)
    for i in range(2):
        rod('fuel duct',(-1.18,-.194+.12*i,.627),(-.406,-.17+.12*i,.803),.042,oxide if i else deck)
    # Crooked vertical stabilizer. Paint splits at the missing trailing corner.
    def fin(poly,m,offset=0):
        vs=[(x,.105-(z-.7)*.414+offset+d,z) for d in (-.035,.035) for x,z in poly]
        n=len(poly)
        shape('fin',vs,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m,.008)
    fin([(-.486,.65),(-.937,1.375),(-1.236,1.375),(-1.137,1.18),(-1.18,1.089),(-1.028,1.097),(-1.114,.934),(-1.02,.681)],cream)
    fin([(-.87,1.224),(-.948,1.356),(-1.208,1.356),(-1.15,1.224)],scarlet,.009)
    fin([(-.709,.803),(-.768,.911),(-.984,.911),(-.934,.803)],blue,.01)
    engine()
    cable([(-.591,.699,.439),(-.782,.734,.219),(-1.182,.653,.08),(-1.236,.397,.045)],ink,.023)

def debris():
    # A detached, crushed wing and a short spill of pieces are ground paint.
    # Keep these out of the obstacle sprites so mechs can stand over them.
    def sheet(coords,z,m):
        vs=[(x,y,z+.015*(x+.6)) for x,y in coords]
        shape('skin',vs,[tuple(range(len(vs)))],m)
    sheet([(.242,.5),(.002,1.25),(-.677,2.169),(-1.193,2.151),(-1.124,1.913),(-1.06,1.944),
           (-.946,1.44),(-.575,.755),(-.521,1.024),(-.293,.707),(-.319,1.041)],.019,iron)
    sheet([(.184,.564),(-.079,1.197),(-.707,2.111),(-.985,2.104),(-.773,1.501),(-.621,1.346),
           (-.548,1.356),(-.428,1.041),(-.336,1.133),(-.184,.953),(-.182,1.116)],.043,cream)
    sheet([(-.418,1.676),(-.529,1.859),(-.924,1.905),(-.851,1.684)],.063,scarlet)
    sheet([(-.712,2.105),(-1.155,2.111),(-1.074,1.985),(-.64,1.993)],.066,weathered)
    for j in range(4):
        x=-.501+.104*j
        rod('bent spar',(x,.662,.052),(x-.116,1.138,.082),.021,oxide if j%2 else trim)
    rod('flap',(-.931,1.469,.036),(-1.093,1.888,.059),.038,weathered)
    cable([(.272,.36,.02),(.161,.924,.021),(.172,1.28,.033),(-.11,1.398,.012)],ink,.016)
    drift(-.799,1.451,.435,.182,.109,-.792,31)
    drift(-.019,1.236,.363,.143,.123,-.311,34)
    rng=random.Random(239)
    for x,y,l in [(-1.72,.294,.202),(-1.682,.694,.12),(-1.369,.832,.2),(-1.329,1.481,.161),
                  (-1.794,1.417,.096),(-.073,1.833,.072),(.336,.857,.149),(.746,.749,.088),(1.151,.449,.101)]:
        box('fragment',(x,y,.034),(l,l*rng.uniform(.36,.8),rng.uniform(.034,.073)),rng.choice([oxide,iron,trim,blue]),.005).rotation_euler.z=rng.uniform(-1.1,1.1)
        for i in range(3):
            t=rng.uniform(.023,.074)
            box('splinter',(x+rng.uniform(-.158,.162),y+rng.uniform(-.199,.193),.024),(t,t*.77,.03),iron,.005).rotation_euler.z=rng.random()*4

if __name__=='__main__':
    for i,create,cx in [(11,aft,-.5),(12,cockpit,.5)]:
        clear();create()
        for o in list(bpy.data.objects):
            if o not in keep:o.location.x-=cx
        render('scrap-'+str(i),108,98,70)
    clear();debris();render('impact',258,158,64)
