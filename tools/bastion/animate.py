"""Distance-driven two-link IK. Run by bastion.py in the build scene."""
base = {n:objs[n].location.copy() for n in names}
cycle_tiles = 1.33
travel = cycle_tiles*32*sqrt(2)/(12.5*1.18)
support = .60
def cl(t):
    return min(1,max(0,t))
def ease(t):
    t = cl(t)
    return t**3*(10+t*(-15+6*t))

# The fore/aft distances are signed. The ankle tracks the ground at full
# speed through stance, then gains exactly one stride before touchdown.
def step(t,direction,hurt):
    u = cl((t-support)/(1-support))
    lift = sin(pi*u)**2
    y = (support/2-t+ease(u))*travel*direction
    dz = (.247 if hurt else .535)*lift
    pitch = (.285*ease((u-.21)/.56)-.17)*lift*direction
    return y,dz,pitch*(.57 if hurt else 1)

def rz(a):
    return M.Rotation(a,3,'Z')

# Both parts of the telescoping actuator rotate on fixed clevis pins.
# Turn the sleeve and rod toward one another in their own parent frames.
def solve(p,ankle_pos,shoe,loc,rot,collapsing):
    thigh,shin,foot = [p+n for n in ('Hip','Knee','Ankle')]
    sleeve,rod = p+'Sleeve',p+'Rod'
    # Solve in the outward-facing knee plane. Only the flexion and
    # lateral compensation change during a step, never the track width.
    cant = bend_frames[p]
    inv = cant.transposed()
    d = inv@(ankle_pos-loc[pel]-base[thigh])
    reach = d.length
    assert abs(length1-length2)<reach<length1+length2, reach
    plane = cant@M.Rotation(-atan2(d.x,-d.z),3,'Y')
    fwd = atan2(d.y,math.hypot(d.x,d.z))
    a = fwd+acos((reach**2+length1**2-length2**2)/(2*reach*length1))
    b = fwd-acos((reach**2+length2**2-length1**2)/(2*reach*length2))
    upper = plane@rx(a-a0)@inv
    lower = plane@rx(b-b0)@inv
    rot[thigh] = upper
    rot[shin] = upper.transposed()@lower
    rot[foot] = lower.transposed()@shoe
    rest_axis = inv@(rest[rod]-rest[sleeve])
    span = upper@(base[shin]-base[sleeve])+lower@base[rod]
    local = plane.transposed()@span
    angle = atan2(local.y,-local.z)
    retracted = rod_length+.11
    if span.length < retracted:
        assert collapsing, (p,span.length)
        # The lower clevis shears in the wreck. The rod stays inside the
        # cylinder, swinging back on the upper pin as the chassis falls.
        angle += (-1.48-angle)*ease((retracted-span.length)/.56)
        loose = plane@rx(angle)@V((0,0,-retracted))
        loc[rod] += lower.transposed()@(loose-span)
    r = plane@rx(angle-atan2(rest_axis.y,-rest_axis.z))@inv
    rot[sleeve] = upper.transposed()@r
    rot[rod] = lower.transposed()@r

# Support envelope of the detached cheek, cradle and barrel in shoulder space.
arm_points = {}
for p in ['L_','R_']:
    arm_points[p] = np.array([tuple(v.co+rest[n]-rest[p+'Shoulder'])
       for ob,n,_ in pieces if n in (p+'Shoulder',p+'Weapon_Hardpoint',p+'Cannon')
       for v in ob.data.vertices])

def release(p,s,q,loc,rot):
    sh = p+'Shoulder'
    hit = cl(q/.64)
    rebound = cl((q-.64)/.255)
    skid = cl((q-.895)/.105)
    f = hit*.8+rebound*.17+skid*.03
    r = rz(-s*.19*f)@rx(-.205*sin(pi*hit))@M.Rotation(-s*pi*.5*f,3,'Y')
    pos = rest[sh]+V((s*1.42*f,-1.08*f,0))
    ground = .015-float((arm_points[p]@np.array(r[2])).min())
    pos.z = max(ground,pos.z*(1-hit*hit)+1.29*hit*(1-hit))+1.34*rebound*(1-rebound)+.16*skid*(1-skid)
    inv = rot[body].transposed()
    loc[sh] = inv@(pos-loc[pel]-loc[body])
    rot[sh] = inv@r

def pose(clip,q):
    phase = q*2*pi
    loc = {n:v.copy() for n,v in base.items()}
    rot = {n:M.Identity(3) for n in names}
    walk = clip in ('Patrol','Reverse','Limp_Left','Limp_Right','Start','Stop')
    pivot = clip.startswith('Pivot_')
    shift = bob = lean = roll = turn = 0
    if walk:
        stride = ease(q*2.3) if clip=='Start' else ease((1-q)*2.3) if clip=='Stop' else 1
        beat = phase-pi*support
        shift = .206*cos(beat-.042)*stride
        bob = (-.038+.109*cos(2*beat-.16))*stride
        if clip.startswith('Limp'):
            bob -= .143*max(0,cos(beat)*(1 if clip=='Limp_Right' else -1))**2
        loc[body].x -= shift*.53
    elif pivot:
        shift = -.12*sin(2*phase)
        bob = -.07*sin(2*phase)**2
    elif clip in ('Ready','Hangar'):
        bob = .032*sin(phase)
        lean = .008*sin(phase)
        if clip=='Hangar':
            turn = .229*sin(phase)
    elif clip in ('Shutdown','Restart','Power_Up'):
        k = ease(q) if clip=='Shutdown' else 1-ease(q*1.31)
        lean,bob = -.171*k,-.511*k
    elif clip.startswith('Hit_'):
        impulse = sin(phase*1.28)*math.exp(-q*4)*.155
        lean = impulse*{'Front':1,'Rear':-1}.get(clip[4:],0)
        roll = impulse*{'Left':1,'Right':-1}.get(clip[4:],0)
    elif clip=='Collapse':
        fold = ease((q-.18)/.53)
        settle = sin(pi*cl((q-.71)/.24))**2
        bob = -.46*ease(q/.29)-(1.96+rise)*fold+.17*settle
        lean = -.155*ease(q/.39)-.161*fold+.044*settle
        turn,roll = .39*fold,.213*fold
        shift = .25*fold
    elif clip=='SRM6':
        # Keep ports anchored to the tilted bay during the ripple. The game
        # advances individual cell caps on actual launch, including refits.
        rot[rack] = rx(.113*ease(q/.16)*(1-ease((q-.76)/.24)))
        for i in range(6):
            loc['Cell'+str(i)] -= axis*(.181*ease((q-.14-i*.105)/.043)*(1-ease((q-.83)/.17)))
    loc[pel] += V((shift,0,bob))
    rot[body] = rz(turn)@Euler((lean,roll,0)).to_matrix()
    for side,s in [('Left',-1),('Right',1)]:
        p = side[0]+'_'
        foot = rest[p+'Ankle'].copy()
        shoe = M.Identity(3)
        t = (q+(.5 if s<0 else 0))%1
        if walk:
            y,h,pitch = step(t,-1 if clip=='Reverse' else 1,clip=='Limp_'+side)
            foot += V((0,y,h))*stride
            shoe = rx(pitch*stride)
        elif pivot:
            # Two 45-degree shuffles per quarter turn. Counter-rotate
            # against game yaw so the support foot stays planted. A
            # full 90-degree step would sweep the toes into each other.
            u = (2*q)%1
            sweep = (1 if clip=='Pivot_Right' else -1)*pi/4
            lift = cl(2*u-(0 if s>0 else 1))
            shoe = rz(sweep*(u-ease(lift)))
            foot = shoe@foot
            foot.z += .24*sin(pi*lift)**2
        elif clip=='Collapse':
            foot.x += s*.612*fold
            foot.y -= (.148 if s>0 else .228)*fold
            shoe = rz(-s*.58*fold)
        solve(p,foot,shoe,loc,rot,clip=='Collapse')
        if clip=='Cannon_'+side:
            kick = ease(q/.106)*(1-ease((q-.128)/.82))
            loc[p+'Cannon'].y -= .373*kick
            loc[p+'Weapon_Hardpoint'].y -= .078*kick
        if clip=='Loss_'+side:
            release(p,s,q,loc,rot)
    return {n:M.Translation(loc[n])@rot[n].to_4x4() for n in names}

clips = dict(Ready=48, Start=60, Patrol=60, Stop=60, Reverse=60,
             Pivot_Left=48, Pivot_Right=48, Limp_Left=60, Limp_Right=60,
             Cannon_Left=14, Cannon_Right=14, SRM6=30,
             Hit_Front=19, Hit_Rear=19, Hit_Left=19, Hit_Right=19,
             Loss_Left=32, Loss_Right=32, Shutdown=24, Restart=27,
             Power_Up=34, Collapse=60, Hangar=120)
run(shared/'export.py')
