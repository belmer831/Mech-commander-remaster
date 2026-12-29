"""Fixed 07A equipment. Build in the same pre-lift coordinates as the shell."""
# All profiles are cut from faceted stock. Recess the working surfaces behind
# their rims and use a second bevel only on the largest load-bearing edges.
def plate(joint,name,x,y,z,w,h,d,cut,paint,lip=0):
    return shell(joint,name,x,[(y-d,z,w,h,cut),(y,z,w,h,cut)],paint,lip)

def rail(joint,name,points,r,paint):
    for a,b in zip(points,points[1:]):
        tube(joint,name,a,b,r,paint,7,0)

# Shoulder-mounted gun sockets. A fitted recoil slide covers the shutter.
# Neither the socket nor the feed lines ride forward with the removable gun.
for side,s in [('L',-1),('R',1)]:
    shoulder=side+'_Shoulder'
    x=s*1.325
    z=4.94
    shell(shoulder,'Socket saddle',x,[(.62,4.98,1.04,1.12,.17),
          (1.17,4.98,1.005,1.095,.152),(1.48,4.94,.904,.937,.15)],blk,.017)
    plate(shoulder,'Shadow pocket',x,1.494,z,.78,.789,.055,.15,dark)
    # Two keyed shutter leaves meet at the middle. Deep guide
    # channels and a single ochre latch distinguish an empty slot from a bore.
    plate(shoulder,'Shutter slide',x,1.535,z,.599,.666,.06,.091,gun)
    for e in [-1,1]:
        u=x+e*.172
        shell(shoulder,'Dust shutter',u,[(1.505,z,.319,.641,.061),
              (1.586,z,.307,.614,.057),(1.633,z,.245,.528,.051)],steel,.008)
        box(shoulder,'Sleeve groove',(u,1.648,z+.046),(.123,.032,.274),blk,.006)
        box(shoulder,'Sleeve stop',(u,1.668,z+.131),(.087,.023,.061),gun,0)
    plate(shoulder,'Latch recess',x,1.658,z-.163,.409,.167,.052,.043,dark)
    plate(shoulder,'Locking bar',x,1.703,z-.152,.276,.087,.061,.017,gold,.007)
    for e in [-1,1]:
        x0=x+e*.384
        # Stand-off lands beside the socket, with a slight return below it.
        profile(shoulder,'Fork cheek',x0,.10,[(1.344,5.261),(1.53,5.238),
            (1.618,5.105),(1.641,4.738),(1.575,4.639),(1.32,4.591)],gun,.009)
        tube(shoulder,'Lock lug',(x0,1.59,4.789),(x0,1.669,4.789),.047,blk,6,0)
    box(shoulder,'Top keeper',(x,1.49,5.331),(.52,.208,.099),steel,.016)
    box(shoulder,'Latch tongue',(x,1.606,5.33),(.245,.048,.075),blk,.008)
    # Palm below the detachable slide, and the return plate under the cheeks.
    shell(shoulder,'Carriage shoe',x,[(.10,4.431,.84,.20,.064),(1.215,4.416,.916,.216,.059),
        (1.607,4.472,.811,.20,.056),(1.787,4.551,.623,.103,.033)],steel,.012)
    profile(shoulder,'Chafe strip',x,.406,[(.222,4.356),(1.24,4.288),(1.62,4.354),
            (1.741,4.458),(1.57,4.44),(.22,4.441)],blk,.009)
    for e in [-1,1]:
        tube(shoulder,'Skid rib',(x+.125*e,.471,4.334),(x+.125*e,1.445,4.304),.032,oxide,6,0)
    box(shoulder,'Shoe edge',(x,1.786,4.562),(.403,.038,.058),sand,.006)

# A ventral radiator sits behind the leading edge of the chin. Its blades step
# down and back towards the rotating base. The runners protect it on landing.
shell(body,'Radiator throat',0,[(.59,4.449,1.71,.354,.107),(1.439,4.51,1.491,.449,.132),
                                 (2.028,4.708,1.168,.26,.081)],dark,.014)
plate(body,'Intake shadow',0,2.264,4.958,.945,.162,.026,.038,dark)
for i in [-1,1]:
    box(body,'Sensor brow',(i*.265,2.276,4.981),(.275,.021,.04),gun,0)
    box(body,'Brow catch',(i*.418,2.292,4.964),(.04,.023,.062),sand,0)
for i in range(3):
    y=1.986-i*.24
    z=4.574-i*.119
    w=.897+i*.055
    box(body,'Heat vane',(0,y,z),(w,.101,.127),gun,.01,(.28,0,0))
    box(body,'Vane lip',(0,y+.034,z-.052),(w,.079,.048),steel,.006,(.28,0,0))
box(body,'Vane brace',(0,1.781,4.459),(.059,.689,.079),blk,.008,(.457,0,0))
for s in [-1,1]:
    # Stepped diagonal runs under the hull. Leave a channel for the oil line.
    def skid_section(y,x,z,w,h):
        return [(s*(x+a),y,z+b) for a,b in [(-w*.5,h*.5),(w*.5,h*.5),
            (w*.5,-h*.13),(w*.24,-h*.5),(-w*.4,-h*.5),(-w*.5,-h*.28)]]
    loft(body,'Ventral rail',[skid_section(*q) for q in [
        (.44,.81,4.343,.265,.228),(1.07,.712,4.322,.273,.255),
        (1.746,.626,4.527,.239,.284),(2.044,.539,4.729,.187,.164)]],steel,.012)
    tube(body,'Wear edge',(s*.71,1.065,4.194),(s*.613,1.75,4.386),.029,sand,6,0)
    rail(body,'Manifold',[(s*1.451,.282,4.403),(s*1.312,.581,4.254),
          (s*1.001,1.132,4.219),(s*.919,1.469,4.331),(s*.944,1.535,4.516)],.069,blk)
    tube(body,'Line ferrule',(s*1.056,1.023,4.225),(s*.997,1.134,4.219),.083,oxide,8,0)
    tube(body,'Line ferrule',(s*.927,1.44,4.32),(s*.923,1.509,4.42),.081,gold,8,0)

# Leave a shadow gap between the lower hull and the pelvic gearbox. The
# annular lands are fixed to the axle, so they stay centred during traverse.
for z,r,h,m in [(4.108,1.013,.172,dark),(4.188,1.027,.042,steel),(4.036,1.015,.05,gun)]:
    tube(pel,'Slew bearing',(0,0,z-h*.5),(0,0,z+h*.5),r,m,20,0)
for s in [-1,1]:
    tube(pel,'Axle journal',(s*.599,0,3.784),(s*.91,0,3.784),.406,blk,12,0)
    tube(pel,'Journal band',(s*.703,0,3.784),(s*.783,0,3.784),.42,oxide,12,0)
    rail(pel,'Hip coupling',[(s*.985,.304,3.966),(s*.887,.536,3.802),
             (s*.714,.684,3.717),(s*.39,.61,3.687)],.074,dark)
    tube(pel,'Linkage',(s*.944,.454,3.89),(s*.574,.667,3.636),.056,rod,8,0)
    tube(pel,'Ram',(s*.79,.547,3.78),(s*.531,.701,3.609),.092,gun,8,0)
    tube(pel,'Stop',(s*.82,.526,3.798),(s*.753,.567,3.753),.103,gold,8,0)
    for z in [3.785,3.924]:
        tube(pel,'Keel bolt',(s*.424,.822,z),(s*.424,.923,z),.042,blk,6,0)
plate(pel,'Lower access',0,.876,3.707,.868,.203,.306,.066,blk,.011)
box(pel,'Access sill',(0,.877,3.66),(.584,.078,.058),steel,.005)
plate(pel,'Tow socket',0,.959,3.827,.37,.179,.084,.038,gun,.014)
box(pel,'Tow slot',(0,.962,3.826),(.244,.044,.078),dark,0)
