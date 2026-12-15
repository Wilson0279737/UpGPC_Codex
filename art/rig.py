"""Upgrade showroom hardware study. Run with Blender 4.3 in background.
RIG_MODE=proof (default), beauty, or layers. RIG_OUT defaults to /tmp/rig.
Geometry units represent decimeters. The brand render is illustrative.
"""
import bpy as b
from mathutils import Vector, Matrix
from math import sin, cos, pi, radians, tau
import os, random

b.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(710)
scene = b.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.sample_clamp_indirect = 2
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = b.data.worlds.new('Room')
scene.world.color = (.13,.14,.21)
mode = os.getenv('RIG_MODE','proof')
out = os.getenv('RIG_OUT','/tmp/rig')
os.makedirs(out,exist_ok=True)
group = 'frame'
objects = {}

def material(name, color, metal=.45, rough=.31, emission=0, alpha=1):
    m=b.data.materials.new(name)
    m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF').inputs
    n['Base Color'].default_value=(*color,1)
    n['Metallic'].default_value=metal
    n['Roughness'].default_value=rough
    n['Alpha'].default_value=alpha
    if emission:
        n['Emission Color'].default_value=(*color,1)
        n['Emission Strength'].default_value=emission
    return m

ink=material('Anodized',(.018,.022,.033),.7,.28)
black=material('ABS',(.007,.009,.014),.18,.35)
al=material('Aluminum',(.12,.136,.17),.85,.24)
fanmat=material('Smoked polycarbonate',(.095,.10,.135),.47,.3)
steel=material('Bead blasted',(.36,.39,.44),.83,.29)
titanium=material('Titanium',(.075,.084,.108),.85,.23)
pcb=material('Graphite PCB',(.019,.023,.034),.12,.52)
gold=material('Gold',(.75,.31,.04),.75,.25)
glass=material('Tint',(.16,.22,.38),.55,.12,0,.039)
rim=material('Glass edge',(.22,.26,.43),.62,.13,0,.64)
highlight=material('Glancing light',(.6,.68,1),.2,.22,.45,.033)
ice=material('Ice',(.54,.76,1),.22,.28,3)
violet=material('Iris',(.27,.018,1),.16,.22,3.2)
pink=material('Orchid',(.78,.13,1),.16,.22,3.5)
blue=material('Azure',(.044,.35,1),.08,.22,4)
mint=material('Glacier',(.055,.95,1),.08,.22,3.2)
soft=material('Edge',(.28,.1,.85),.2,.24,1.2)

def mesh(verts,faces,mat,bevel=0):
    data=b.data.meshes.new(group)
    data.from_pydata(verts,[],faces)
    data.materials.append(mat)
    ob=b.data.objects.new(group,data)
    scene.collection.objects.link(ob)
    objects.setdefault(group,[]).append(ob)
    if bevel:
        mod=ob.modifiers.new('Round','BEVEL')
        mod.width=bevel
        mod.segments=3
        mod.harden_normals=True
        ob.modifiers.new('Weighted highlights','WEIGHTED_NORMAL')
    return ob

def box(pos,dims,m=ink,r=.012,tilt=0):
    a,d,h=[x*.5 for x in dims]
    verts=[(x,y,z) for z in [-h,h] for x,y in [(-a,-d),(a,-d),(a,d),(-a,d)]]
    ob=mesh(verts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,r)
    ob.location=pos
    ob.rotation_euler.y=tilt
    return ob

def tube(pos,radius,depth,m,axis='y',inner=0,bevel=.003,n=64):
    verts=[]; faces=[]
    for z,rad in [(-depth/2,radius),(depth/2,radius),(depth/2,inner),(-depth/2,inner)]:
        verts.extend((rad*cos(i*tau/n),rad*sin(i*tau/n),z) for i in range(n))
    for k in range(4 if inner else 1):
        for i in range(n):
            j=(i+1)%n
            a=k*n; d=(k+1)%4*n
            faces.append((a+i,a+j,d+j,d+i))
    if not inner: faces.extend([tuple(range(n-1,-1,-1)),tuple(range(n,n*2))])
    ob=mesh(verts,faces,m,bevel)
    for i,p in enumerate(ob.data.polygons):
        p.use_smooth=i<n or (2*n<=i<3*n)
    ob.location=pos
    if axis=='y':ob.rotation_euler.x=pi/2
    if axis=='x':ob.rotation_euler.y=pi/2
    return ob

def path(pts,rad,mat,round=True):
    data=b.data.curves.new('Sleeve','CURVE')
    data.dimensions='3D';data.resolution_u=16;data.bevel_depth=rad;data.bevel_resolution=3
    line=data.splines.new('BEZIER' if round else 'POLY')
    if round:
        line.bezier_points.add(len(pts)-1)
        for p,xyz in zip(line.bezier_points,pts):
            p.co=xyz;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    else:
        line.points.add(len(pts)-1)
        for p,xyz in zip(line.points,pts):p.co=(*xyz,1)
    ob=b.data.objects.new(group,data)
    scene.collection.objects.link(ob)
    data.materials.append(mat); objects.setdefault(group,[]).append(ob)

def screw(x,y,z,r=.036):
    tube((x,y,z),r,.016,al,n=16)
    tube((x,y-.01,z),r*.53,.01,black,n=6,bevel=0)

def mark(x,y,z,s,m):
    for i in [-1,1]:
        path([(x+i*s*.76,y,z-.1*s),(x,y,z+.58*s)],s*.118,m,False)
        path([(x+i*s*.76,y,z-.72*s),(x,y,z-.04*s)],s*.118,m,False)

def fan(pos,r,axis,color,lit=True):
    # swept blades in a local plane with an outward normal
    def v(i,j,h):
        x,y,z=pos
        return (x+h,y+i,z+j) if axis=='x' else (x+i,y-h,z+j) if axis=='y' else (x+i,y+j,z+h)
    def ring(f,t,h,m,w=0):
        tube(v(0,0,h*r),f*r,t*r,m,axis,w*r,.003,96)
    ring(1.03,.24,-.107,black,.947)
    ring(.987,.065,.028,al,.966)
    ring(.945,.02,-.195,ink)
    if lit:
        ring(.974,.036,.045,color,.913)
        ring(.901,.024,.035,color,.889)
        ring(.93,.14,-.048,color,.91)
        ring(.78,.02,-.16,color,.71)
        ring(.86,.03,-.15,color,.82)
    else:
        ring(.957,.019,.045,titanium,.936)
    for k in range(9):
        verts=[];faces=[]
        for j in range(10):
            t=j/9; a=k*tau/9 + .62*t*t
            for l in range(5):
                u=l/4
                angle=a+(.85-.38*t)*u
                rad=r*(.19+t*(.72-.04*u))
                verts.append(v(rad*cos(angle),rad*sin(angle),r*(.02-.179*u+.048*sin(u*pi)-.03*t)))
        for j in range(9):
            for l in range(4):
                p=j*5+l
                faces.append((p,p+5,p+6,p+1))
        ob=mesh(verts,faces,fanmat)
        for p in ob.data.polygons:p.use_smooth=True
        ob.modifiers.new('Blade edge','SOLIDIFY').thickness=.006
    ring(.308,.24,-.055,ink)
    ring(.291,.02,.068,color if lit else steel,.277)
    ring(.258,.02,.073,titanium)
    ring(.232,.02,.084,black)
    if axis=='y':mark(*v(0,0,.115*r),r*.16,ice if lit else steel)
    else:ring(.102,.022,.098,color,.086)

# A dual-chamber enclosure, offset rear wall, machined lower rails, perforated grille.
box((0,1.11,2.38),(4.22,.16,4.34),ink,.05)
box((0,.851,2.35),(4,.48,4.02),black,.07)
box((-2.04,0,2.33),(.14,2.24,4.26),ink)
box((0,0,.26),(4.22,2.41,.18),ink,.045)
box((0,0,.48),(4.16,2.36,.33),titanium,.032)
box((0,-1.188,.48),(4.08,.035,.285),ink)
for i in range(82):
    box((-1.99+i*.042,-1.207,.49),(.022,.012,.188),black,.002,-.29)
mark(1.75,-1.23,.48,.12,ice)
for x in [-1.72,1.72]:
    for y in [-.88,.88]:
        box((x,y,.114),(.47,.47,.2),black,.035)
        box((x,y,.103),(.483,.483,.054),al)
for x in [-2.055,2.055]:
    for y in [-1.133,1.13]:
        box((x,y,2.48),(.102,.108,3.88),titanium,.019)
for i in range(45):
    box((1.26+i*.0145,.59,2.36),(.008,.014,3.08),al,0)
for x in [-1.3,0,1.3]:
    fan((x,-.22,.681),.58,'z',soft)
for x in [-1.94,1.97]:
    for z in [.77,4.16]:screw(x,-1.19,z)
box((0,-1.198,.32),(4.08,.014,.017),violet)
box((2.075,0,.32),(.015,2.36,.017),blue)
box((0,0,4.405),(4.23,2.39,.143),titanium,.034)
box((0,-1.18,4.424),(4.14,.036,.051),black)
box((2.069,0,2.535),(.09,2.29,3.55),black)
for z in [1.24,2.48,3.72]:
    box((2.126,0,z),(.02,1.45,1.18),titanium)
for y in [-.91,.94]:
    for i in range(7):
        box((2.127,y+i*.022-.077,2.46),(.015,.009,3.65),al,0)
# Lift-off top cooler
group='roof'
box((0,0,4.54),(4.18,2.37,.11),ink,.024)
box((-.12,-.08,4.594),(3.72,1.74,.02),black)
for i in range(88):box((-1.948+i*.042,-.08,4.613),(.013,1.704,.014),titanium,.003)
for i in range(4):box((1.895,-.78+i*.225,4.597),(.082,.161,.025),black)
tube((1.898,.69,4.605),.096,.018,ice,'z',.083)
tube((1.898,.69,4.612),.076,.02,titanium,'z')
box((-.03,-.281,4.263),(3.84,1.26,.18),black,.041)
for i in range(3):
    x=-1.31+i*1.28
    box((x,-.281,4.07),(1.239,1.239,.2),ink,.045)
    box((x,-.902,4.07),(1.136,.016,.044),[pink,violet,blue][i])
    for j in range(26):box((x-.51+j*.04,-.91,4.229),(.017,.02,.093),titanium,0)
# Motherboard, RAM slots, NVMe armor, VRM heatsinks, traces and headers
group='board'
box((-.46,.558,2.37),(2.93,.09,3.05),pcb)
for i in range(68):
    x=rng.uniform(-1.83,.902);z=rng.uniform(.97,3.77)
    box((x,.497,z),(.014,.014,rng.uniform(.08,.36)),rng.choice([titanium,al,ink]),0)
    box((x,.46,z),(.059,.037,.067),black,.005)
    box((x,.435,z),(.033,.009,.041),steel,0)
for z in [1.12,1.5,2.05]:
    box((-.606,.406,z),(2.377,.191,.22),titanium)
    for i in range(5):box((-.606,.303,z-.072+i*.035),(2.283,.02,.01),black,0)
for x in [-1.795,.876]:
    for z in [.952,2.228,3.786]:screw(x,.42,z,.048)
box((-1.56,.319,3.053),(.52,.365,1.488),al,.048)
for i in range(11):
    box((-1.776+i*.041,.123,3.091),(.018,.034,1.323),ink,.004)
for i in range(4):
    box((-1.592,.092,3.233-i*.112),(.358,.03,.045),violet,.004,-.464)
for i in range(27):
    box((-1.241+i*.052,.352,3.683),(.032,.301,.244),titanium,.003)
for i in range(12):tube((-1.171+i*.107,.395,3.47),.048,.161,al)
for i in range(4):
    box((.192+i*.153,.42,2.937),(.111,.21,1.443),black)
    box((.192+i*.153,.303,2.937),(.021,.021,1.342),gold)
for i in range(13):
    path([(.98,.407,2.467+i*.034),(1.166,-.171,2.47+i*.034),(1.365,-.14,2.54+i*.034),(1.51,.55,2.58+i*.034)],.019,fanmat)
box((-.557,.409,2.966),(.942,.18,.937),steel)
box((-.557,.282,2.966),(.611,.096,.618),titanium)
group='cooler'
tube((-.55,.036,2.974),.444,.42,ink)
for r,h,m in [(.447,-.18,titanium),(.41,-.2,pink),(.37,-.215,black),(.314,-.23,violet),(.298,-.24,titanium),(.259,-.25,black)]:tube((-.55,h,2.974),r,.03,m)
mark(-.55,-.299,2.974,.18,ice)
for i in range(2):
    path([(-.53+i*.184,.04,2.725),(-.162+i*.12,-.436,2.494),(.764+i*.15,-.612,2.637),(1.27+i*.154,-.529,3.445),(1.291+i*.225,-.41,4.038)],.069,fanmat)
    tube((1.291+i*.225,-.41,3.929),.104,.185,al,'z')
for k in range(2):
    group='ram'+str(k)
    x=.331+k*.309
    box((x,.18,2.936),(.119,.365,1.386),titanium)
    box((x,-.02,2.936),(.097,.055,1.364),[violet,blue][k],.022)
    for i in range(3):box((x,-.053,2.493+i*.058),(.11,.022,.028),ink,.005)
# Triple-fan vertical graphics card
group='gpu'
box((-.167,-.567,1.586),(3.466,.497,1.216),ink,.058)
for i in range(106):
    box((-1.845+i*.032,-.56,2.18),(.015,.417,.082),al,.002)
box((-.167,-.551,2.224),(3.453,.496,.039),black)
box((-.167,-.82,1.586),(3.469,.121,1.217),al,.057)
box((-.167,-.897,1.586),(3.391,.076,1.12),ink,.049)
for i,x in enumerate([-1.258,-.167,.924]):
    fan((x,-.963,1.576),.508,'y',violet,False)
    for j in [-1,1]:
        screw(x+j*.45,-.962,2.027,.02)
        screw(x+j*.45,-.962,1.113,.02)
    if i<2:
        for z in [1.15,2.001]:box((x+.547,-.963,z),(.07,.033,.207),steel,.007,-.52)
box((-.891,-.915,2.145),(1.953,.038,.023),violet)
box((1.513,-.554,1.553),(.097,.694,1.16),titanium,.038)
for i in range(12):box((1.567,-.547,1.169+i*.066),(.013,.514,.028),black)
for i in range(8):path([(.573+i*.042,-.47,2.23),(.578+i*.042,-.378,2.294),(.61+i*.042,.024,2.29),(.695+i*.042,.236,1.925)],.021,black)
for k in range(6):
    box((.88+k*.056,-.932,2.136),(.027,.02,.064),ice,.003,-.33)
group='intake'
for z,color in [(1.267,mint),(2.46,blue),(3.653,violet)]:
    box((2.145,0,z),(.166,1.206,1.199),ink,.05)
    fan((2.256,0,z),.572,'x',color)
    for y in [-.53,.53]:
        for dz in [-.517,.517]:tube((2.243,y,z+dz),.03,.029,al,'x',.014)
for y in [-.75,.75]:
    box((2.246,y,2.462),(.036,.039,3.628),titanium)
    box((2.266,y,2.462),(.014,.018,3.586),soft)
group='glass'
box((0,-1.22,2.499),(4.121,.03,3.719),glass,.008)
for x in [-2.052,2.052]:
    box((x,-1.237,2.5),(.026,.019,3.757),rim,.004)
    for z in [.731,4.257]:screw(x*.964,-1.254,z,.047)
for z in [.634,4.37]:box((0,-1.237,z),(4.119,.019,.019),rim)
for x,w in [(-1.21,.61),(-.798,.079)]:
    mesh([(x-.8,-1.244,.69),(x-.8+w,-1.244,.69),(x+.6+w,-1.244,4.34),(x+.6,-1.244,4.34)],[(0,1,2,3)],highlight)
# Film lights
def aim(ob,target):ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
def light(pos,color,power,size,target=(0,0,2.35),shape='DISK'):
    data=b.data.lights.new('Softbox','AREA')
    data.shape=shape;data.size=size;data.energy=power;data.color=color
    ob=b.data.objects.new('Light',data);scene.collection.objects.link(ob)
    ob.location=pos;aim(ob,target)
light((-4,-5,8),(.8,.84,1),465,4)
light((4,3,7),(.31,.48,1),1040,3)
light((-4,2,5),(.52,.12,1),675,3)
light((6,-4,2.2),(.84,.9,1),180,3)
light((-2,-3,1.3),(.62,.70,1),51,3.6)
light((1,-3,2.0),(.4,.6,1),23,1.9)
light((.5,-2,3.8),(.4,.16,1),37,1.5)
light((-1.78,-.73,2.6),(.42,.045,1),18,1,(-.55,0,2.5))
light((1.79,-.53,1.11),(.03,.34,1),21,1,(0,0,1.95))
cam=b.data.cameras.new('85 mm')
cam.lens=84
scene.camera=b.data.objects.new('Camera',cam)
scene.collection.objects.link(scene.camera)
scene.camera.location=(8.76,-12.1,6.49)
aim(scene.camera,(.069,0,2.29))
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=720 if mode=='proof' else 1232
scene.cycles.samples=12 if mode=='proof' else (72 if mode=='beauty' else 36)
scene.render.use_persistent_data=True
def render(name):
    scene.render.filepath=os.path.join(out,name+'.png')
    b.ops.render.render(write_still=True)
if mode=='layers':
    for label in objects:
        for name,items in objects.items():
            for ob in items:
                ob.visible_camera = label==name
                ob.visible_shadow = label==name or name=='frame'
        render(label)
else:render(mode)
