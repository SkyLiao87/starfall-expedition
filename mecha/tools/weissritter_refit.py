"""Build the White Knight's replacement armor on the campaign's mechanical rig.

blender -b -t 6 --python mecha/tools/weissritter_refit.py -- OLD_GAME_GLB OUTPUT
Both exported rigs use the same rigid plates. The hangar copy has an assembly clip.
"""
import bpy
import bmesh
import hashlib
import json
import math
import random
import sys
from collections import defaultdict
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from pathlib import Path

SOURCE, OUT = map(Path, sys.argv[sys.argv.index('--') + 1:])
OUT.mkdir(parents=True, exist_ok=True)
REVISION = 'weissritter-forged-9'
STUDIO_YAW = -20

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SOURCE))
scene = bpy.context.scene
rig = next(o for o in scene.objects if o.type == 'ARMATURE')
tracks = rig.animation_data.nla_tracks
game_clips = {t.name: t.strips[0].action for t in tracks}
rig.animation_data.action = None
for track in tracks:
    track.mute = True
for bone in rig.pose.bones:
    bone.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
anchors = {o.name: o.matrix_world.translation.copy() for o in scene.objects if o.type == 'EMPTY'}
# A rigid carrier keeps the weapon on the same hand in combat and lets it leave the grip on the bench.
rig_space = rig.matrix_world.inverted()
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
carrier = rig.data.edit_bones.new('rifle.R')
carrier.head = rig_space @ anchors['Rifle_breech']
carrier.tail = rig_space @ anchors['Rifle_muzzle']
carrier.parent = rig.data.edit_bones['hand.R']
bpy.ops.object.mode_set(mode='OBJECT')
for name in ('Rifle_breech','Rifle_muzzle'):
    anchor = bpy.data.objects[name]
    rest = anchor.matrix_world.copy()
    anchor.parent = rig
    anchor.parent_type = 'BONE'
    anchor.parent_bone = 'rifle.R'
    anchor.matrix_parent_inverse = Matrix.Identity(4)
    bpy.context.view_layer.update()
    anchor.matrix_world = rest
bpy.context.view_layer.update()
joints = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
for obj in tuple(scene.objects):
    if obj.type == 'MESH':
        bpy.data.objects.remove(obj, do_unlink=True)
for material in tuple(bpy.data.materials):
    if not material.users:
        bpy.data.materials.remove(material)

def V(x, y, z):
    return Vector((x, y, z))

def lin(s):
    c = int(s, 16) / 255
    return c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4

def coat(name, color, metal, rough, lacquer=0, emission=0):
    rgb = tuple(lin(color[i:i+2]) for i in (0, 2, 4))
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key, value in {'Base Color':(*rgb,1),'Metallic':metal,'Roughness':rough,
                       'Coat Weight':lacquer,'Coat Roughness':.25,
                       'Emission Color':(*rgb,1),'Emission Strength':emission}.items():
        shader.inputs[key].default_value = value
    return material

white = coat('01_Pearl_ceramic','DDD8CF',.045,.65,.025)
return_white = coat('01_Ceramic_shaded_return','AEB2AF',.04,.68)
prime = coat('01_Warm_exposed_primer','877768',.28,.61)
blue = coat('02_Cobalt_enamel','1D439D',.24,.48,.16)
blue_dark = coat('02_Deep_blue_flank','132B62',.17,.46,.17)
dark = coat('04_Articulated_graphite','242830',.43,.57)
steel = coat('05_Brushed_titanium','8F9CAA',.86,.29)
black = coat('11_Recess','0A0F18',.11,.64)
rubber = coat('15_Joint_bellows','171A20',0,.79)
gold = coat('06_Warm_gold','C78F36',.73,.36)
brass = coat('06_Tube_alloy','B79258',.81,.33)
ruby = coat('07_Ruby_reactors','9E091F',.22,.18,.58,.18)
green = coat('08_Emerald_optics','28D965',.08,.27,.21,.82)
gun = coat('09_Rifle_steel','424653',.58,.42)
feed = coat('13_Green_conduit','5A8762',.41,.43)
cy = coat('14_Cyan_optics','71E5FF',.1,.27,.21,1.03)
fabric = coat('10_Tensioned_ivory_membrane','C9C3B4',.035,.58)
fabric_dark = coat('10_Folded_membrane','ACAB9F',.04,.62)
steel_wear = coat('05_Edge_steel','A5A9A9',.87,.42)

finish_strength={white:.20,return_white:.15,blue:.15,blue_dark:.12,fabric:.12,fabric_dark:.09}
for finish in finish_strength:
    tree=finish.node_tree
    shader=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    color=tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name='Patina'
    color.location=(-250,180)
    tree.links.new(color.outputs['Color'],shader.inputs['Base Color'])

parts = []
stamped_axes = {}
section = 'chest'

def solid(name, vertices, faces, material, owner, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(material)
    group = obj.vertex_groups.new(name=owner)
    group.add(list(range(len(vertices))), 1, 'REPLACE')
    if smooth:
        for polygon in mesh.polygons:
            polygon.use_smooth = True
    obj['station'] = section
    parts.append(obj)
    return obj

def ring_stack(name, rings, material, owner, smooth=True):
    count = len(rings[0])
    verts = [p for ring in rings for p in ring]
    faces = [tuple(reversed(range(count)))]
    for row in range(len(rings) - 1):
        off = row * count
        for i in range(count):
            a, b = off + i, off + (i + 1) % count
            faces.append((a,b,b+count,a+count))
    faces.append(tuple(range(len(verts)-count,len(verts))))
    obj = solid(name, verts, faces, material, owner, smooth)
    obj.data.polygons[0].use_smooth = obj.data.polygons[-1].use_smooth = False
    return obj

def casting(name, rings, material, owner, exponent=.77):
    profile = []
    for x,y,z,rx,ry in rings:
        coords = []
        for i in range(24):
            a = 2*math.pi*i/24
            ux, uy = math.cos(a), math.sin(a)
            coords.append(V(x+math.copysign(abs(ux)**exponent,ux)*rx,
                            y+math.copysign(abs(uy)**exponent,uy)*ry,z))
        profile.append(coords)
    return ring_stack(name, profile, material, owner)

def stamped(name, outline, material, owner, rise=0, depth=.072, normal=(0,-1,0), *, folded=False):
    """Closed formed panel. The perimeter can step back around a bearing."""
    rim = [Vector(p) for p in outline]
    centre = sum(rim,V(0,0,0)) / len(rim)
    normal = Vector(normal)
    rounded = abs(rise) >= .042
    profile = [(.91,-depth),(1,-depth*.74),(1,-depth*.29),(.96,0)]
    if rounded:
        profile.extend((r,rise*(1-r*r)) for r in (.76,.49,.22))
    layers = [[centre+(p-centre)*size + normal*offset for p in rim] for size,offset in profile]
    count = len(rim)
    verts = [p for layer in layers for p in layer]
    faces = [tuple(reversed(range(count)))]
    for row in range(len(layers)-1):
        for i in range(count):
            a, b = row*count+i, row*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    start = count*(len(layers)-1)
    if rise:
        verts.append(centre + normal*rise)
        faces.extend((start+i,start+(i+1)%count,len(verts)-1) for i in range(count))
    else:
        faces.append(tuple(range(start,start+count)))
    obj=solid(name, verts, faces, material, owner)
    stamped_axes[obj]=normal
    if rounded and not folded:
        for face in tuple(obj.data.polygons)[1+2*count:]:
            face.use_smooth=True
    return obj

def panel(name, mirror, points, material, owner, rise=.026, depth=.080, *, folded=False):
    normal=(0,1 if rise<0 else -1,0)
    return stamped(name, [V(mirror*x,y,z) for x,y,z in points], material, owner, abs(rise), depth, normal,folded=folded)

def side_plate(name, sign, outline, material, owner, rise=.048, depth=.078):
    return stamped(name,[V(sign*x,y,z) for x,y,z in outline],material,owner,rise,depth,(sign,0,0))

def shaft(name, route, radius, material, owner, sides=16):
    route = [Vector(p) for p in route]
    radii = [radius]*len(route) if isinstance(radius,(float,int)) else radius
    rings = []
    for i,p in enumerate(route):
        d = (route[min(i+1,len(route)-1)]-route[max(i-1,0)]).normalized()
        v = d.cross(V(0,1,0))
        if v.length < .05:
            v = d.cross(V(1,0,0))
        u = v.normalized()
        v = d.cross(u).normalized()
        rings.append([p+radii[i]*(u*math.cos(k*2*math.pi/sides)+v*math.sin(k*2*math.pi/sides))
                      for k in range(sides)])
    return ring_stack(name,rings,material,owner)

def socket(name, start, end, outer, inner, material, owner, flare=1, *, sides=32):
    a,b = Vector(start),Vector(end)
    direction = (b-a).normalized()
    u = direction.cross(V(0,0,1))
    u = (u if u.length>.1 else direction.cross(V(1,0,0))).normalized()
    v = direction.cross(u)
    span = b-a
    verts, faces = [], []
    n = sides
    for p,r in ((a,outer*.88),(a+span*.19,outer),(b-span*.13,outer*flare),(b,outer*flare*.955),
                (b,inner),(a,inner)):
        verts.extend(p+r*(u*math.cos(i*2*math.pi/n)+v*math.sin(i*2*math.pi/n)) for i in range(n))
    for row in range(6):
        next_row = (row+1)%6
        for i in range(n):
            j = (i+1)%n
            faces.append((row*n+i,row*n+j,next_row*n+j,next_row*n+i))
    return solid(name,verts,faces,material,owner,True)

def fastener(name, point, axis, material, owner, r=.028):
    p,d = Vector(point),Vector(axis).normalized()
    shaft(name,[p-d*.012,p,p+d*.011],[r*.99,r,r*.80],material,owner,6)

def row_fasten(prefix, points, owner, r=.023):
    for i,p in enumerate(points):
        fastener(prefix+' '+str(i+1),p,(0,-1,0),steel_wear,owner,r)

def optics(name, point, axis, diameter, owner, tone=ruby):
    p,d = Vector(point),Vector(axis).normalized()
    r=diameter/2
    socket(name+' machined outer flange',p-d*.055,p+d*.059,r*1.19,r*.88,steel,owner)
    socket(name+' isolation seat',p+d*.004,p+d*.067,r*.98,r*.78,black,owner)
    shaft(name+' domed optical cup',[p+d*.014,p+d*.061,p+d*.097,p+d*.126],
          [r*.70,r*.828,r*.58,r*.065],tone,owner,28)

def flank_fasteners(name, pos, r, sign, owner):
    x,y,z=pos
    for i in range(6):
        angle=(i+.5)*math.pi/3
        fastener(name+' '+str(i+1),(x,y+r*math.cos(angle),z+r*math.sin(angle)),(sign,0,0),steel,owner,.018)

def cubic(a,b,c,d, t):
    r=1-t
    return a*r**3 + 3*b*r*r*t + 3*c*r*t*t + d*t**3

def curved_route(a,b,c,d, steps=12):
    a,b,c,d=map(Vector,(a,b,c,d))
    return [cubic(a,b,c,d,i/steps) for i in range(steps+1)]

def aperture_shell(name, outer, opening, normal, material, owner, thickness=.054, lip=.030):
    n=Vector(normal).normalized()
    rims=([p-n*thickness for p in outer],outer,opening,[p-n*lip for p in opening])
    count=len(outer)
    wall=[]
    for r in range(4):
        a,b=r*count,((r+1)%4)*count
        wall.extend((a+j,a+(j+1)%count,b+(j+1)%count,b+j) for j in range(count))
    shell=solid(name,[p for rim in rims for p in rim],wall,material,owner)
    stamped_axes[shell]=n

def vent_frame(name, corners, normal, material, owner, fin=gun, rows=4):
    """The angled lip and louvers sit over a genuine opening in the mounting plate."""
    outer=[Vector(p) for p in corners]
    n=Vector(normal).normalized()
    centre=sum(outer,V(0,0,0))*.25
    opening=[centre.lerp(p,.72) for p in outer]
    aperture_shell(name+' · beveled aperture',outer,opening,n,material,owner)
    stamped(name+' · recessed pocket',[p-n*.041 for p in opening],black,owner,0,.018,n)
    for j in range(rows):
        t=(j+1)/(rows+1)
        left=opening[0].lerp(opening[3],t)-n*.022
        right=opening[1].lerp(opening[2],t)-n*.013
        shaft(name+' · nested vane',[left,right],.010,fin,owner,8)

def clipped_line(name, route, radius, material, owner, clip_index):
    shaft(name,route,radius,material,owner,10)
    for i,outer,length,finish in ((0,radius*1.88,.034,steel),
                                   (clip_index,radius*1.67,.024,gun),
                                   (len(route)-1,radius*1.88,.032,brass)):
        direction=(route[min(len(route)-1,i+1)]-route[max(0,i-1)]).normalized()
        point=route[i]
        socket(name+' · sleeve',point-direction*length,point+direction*length,outer,radius*.94,finish,owner,sides=12)

def wire_bundle(name, path, spread, owner, face):
    main=curved_route(*path,steps=11)
    spread=Vector(spread)
    for i,material in enumerate((gun,brass,rubber)):
        offset=(i-1)*spread
        route=[p+offset*(.55+.45*math.sin(math.pi*j/11)) for j,p in enumerate(main)]
        radius=(.0095,.008,.0105)[i]
        shaft(name+' · individual line',route,radius,material,owner,8)
        for end,neighbour in ((0,1),(-1,-2)):
            d=(route[end]-route[neighbour]).normalized()
            p=route[end]
            socket(name+' · connector',p-d*.017,p+d*.017,.019,radius*.90,steel,owner,sides=8)
    point=main[6]
    tangent=(main[7]-main[5]).normalized()*.023
    outward=spread.cross(tangent).normalized()
    if outward.dot(Vector(face))<0:
        outward.negate()
    width=spread*1.42
    center=point+outward*.013
    stamped(name+' · three-slot saddle',[center-width-tangent,center+width-tangent,
             center+width+tangent,center-width+tangent],gun,owner,.006,.014,outward)
    for p in (center-width*.85,center+width*.85):
        fastener(name+' · saddle locking screw',p+outward*.005,outward,steel,owner,.008)

def paint_patina(mesh, material):
    strength=finish_strength[material]
    coords=[v.co for v in mesh.vertices]
    left=min(v.x for v in coords); span=max(.03,max(v.x for v in coords)-left)
    base=min(v.z for v in coords); height=max(.03,max(v.z for v in coords)-base)
    data=mesh.color_attributes.new(name='Patina',type='BYTE_COLOR',domain='POINT').data
    red,green,blue,_=material.diffuse_color
    for v in mesh.vertices:
        x,y,z=v.co
        edge=abs(2*(x-left)/span-1)
        low=1-(z-base)/height
        grain=.5+.5*math.sin(abs(x)*32+y*21+z*13)
        tone=1-strength*(.17+.39*low+.34*edge**2+.10*grain)
        warmth=strength*(.014+.088*low)
        data[v.index].color=(red*tone,green*tone*(1-warmth*.46),blue*tone*(1-warmth),1)

section='head'
casting('Helmet · narrow faceted skull',[(0,.049,5.755,.119,.137),(0,.059,5.834,.173,.218),
        (0,.065,5.976,.246,.265),(0,.061,6.124,.291,.293),(0,.048,6.270,.255,.270),
        (0,.064,6.387,.144,.198),(0,.092,6.415,.072,.122)],dark,'head',.68)
panel('Helmet · tapered graphite chin',1,[(-.150,-.375,6.062),(0,-.423,6.110),(.150,-.375,6.062),
       (.115,-.408,5.915),(0,-.463,5.783),(-.115,-.408,5.915)],dark,'head',.064,.102,folded=True)
panel('Helmet · black chin keel',1,[(-.056,-.453,6.003),(0,-.489,6.032),(.056,-.453,6.003),
       (.037,-.487,5.892),(0,-.469,5.815),(-.037,-.487,5.892)],dark,'head',.018,.054)
panel('Helmet · porcelain centre crest',1,[(-.117,-.258,6.306),(-.081,-.285,6.452),
       (-.029,-.213,6.514),(0,-.151,6.643),(.029,-.213,6.514),(.081,-.285,6.452),
       (.117,-.258,6.306),(0,-.370,6.189)],white,'head',.058,.133,folded=True)
panel('Helmet · diamond sensor mount',1,[(0,-.354,6.411),(.092,-.347,6.350),(.129,-.374,6.249),
       (.080,-.422,6.153),(0,-.447,6.104),(-.080,-.422,6.153),(-.129,-.374,6.249),
       (-.092,-.347,6.350)],gun,'head',.051,.083,folded=True)
panel('Helmet · inset sensor gasket',1,[(0,-.409,6.366),(.066,-.420,6.316),(.091,-.449,6.256),
       (.058,-.463,6.190),(0,-.470,6.161),(-.058,-.463,6.190),(-.091,-.449,6.256),
       (-.066,-.420,6.316)],black,'head',.014,.032)
panel('Helmet · tapered ruby brow lens',1,[(0,-.434,6.337),(.044,-.453,6.304),(.067,-.466,6.247),
       (.040,-.478,6.199),(0,-.484,6.176),(-.040,-.478,6.199),(-.067,-.466,6.247),
       (-.044,-.453,6.304)],ruby,'head',.049,.031)

def crown_vanes(mirror, tag):
    """The four overlapping vanes follow the swept spine, with their outer ends staggered."""
    a,b,c,d=(V(mirror*x,y,z) for x,y,z in ((.172,-.252,6.235),(.243,-.195,6.585),
             (.452,.247,6.962),(.653,.565,7.339)))
    path=[cubic(a,b,c,d,i/14) for i in range(15)]
    shaft('Helmet · crown spine'+tag,path,[.057*(1-i/15)+.005 for i in range(15)],steel,'head',10)
    # Each leaf ends beyond the spine in side profile. The overlaps leave a step between tips.
    leaves=((0,.368,.104,.157,.071,.022),(.266,.641,.092,.123,.054,.018),
            (.531,.851,.071,.092,.040,.012),(.751,1,.051,0,0,0))
    for i,(start,end,width,aft,drop,flare) in enumerate(leaves):
        base=cubic(a,b,c,d,start)
        crest=cubic(a,b,c,d,end)
        span=crest-base
        tip=crest+V(mirror*flare,aft,-drop)
        has_step=i<len(leaves)-1
        edge=span.cross(V(0,-1,0)).normalized()*mirror
        shoulder=cubic(a,b,c,d,start+(end-start)*.42)
        ledge=cubic(a,b,c,d,start+(end-start)*.71)
        skin=V(0,-.042+i*.008,.003)
        contour=[base-edge*width*.60,base+edge*width*.45,shoulder+edge*width*.94,
                 ledge+edge*width*.52,tip,ledge-edge*width*.50,
                 shoulder-edge*width*.70]
        stamped('Helmet · crown lamella '+str(i+1)+tag,[p+skin for p in contour],
                white,'head',.022,.036,(mirror*.15,-1,.048),folded=True)
        side_edge=V(0,span.z,-span.y).normalized()
        seam=V(mirror*(.037-i*.005),.003+i*.003,0)
        return_face=[base-side_edge*width*.59,base+side_edge*width*.46,
                     shoulder+side_edge*width*.90,ledge+side_edge*width*.62,
                     tip,crest.lerp(ledge,.56)-side_edge*width*.43,
                     shoulder-side_edge*width*.79]
        stamped('Helmet · crown lamella side return '+str(i+1)+tag,[p+seam for p in return_face],
                return_white if i%2==0 else white,'head',.018,.034,(mirror,0,.04),folded=True)
        if has_step:
            rim=[ledge+side_edge*width*.62,tip,tip.lerp(crest,.32),
                 ledge+side_edge*width*.33]
            inset=seam-V(mirror*.013,0,0)
            stamped('Helmet · crown shadow lip '+str(i+1)+tag,[p+inset for p in rim],
                    return_white,'head',.007,.026,(mirror,0,.04))
    bolt=path[1]+V(0,-.061,0)
    fastener('Helmet · crown root pin'+tag,bolt,(0,-1,.08),steel,'head',.021)

for mirrored in (-1,1):
    tag=' port' if mirrored < 0 else ' starboard'
    x=lambda v: mirrored*v
    panel('Helmet · inset black eye pocket'+tag,mirrored,[(.045,-.413,6.140),(.155,-.387,6.227),
          (.248,-.299,6.237),(.275,-.296,6.139),(.215,-.354,6.064),(.095,-.434,6.027)],
          black,'head',.025,.062)
    panel('Helmet · narrow emerald optic'+tag,mirrored,[(.060,-.456,6.104),(.136,-.435,6.154),
          (.221,-.350,6.184),(.200,-.377,6.139),(.101,-.453,6.081)],
          green,'head',.004,.027)
    panel('Helmet · stepped porcelain brow'+tag,mirrored,[(.096,-.445,6.163),(.168,-.421,6.219),
          (.226,-.339,6.306),(.302,-.287,6.283),(.285,-.310,6.226),(.212,-.369,6.188),
          (.143,-.438,6.145)],white,'head',.033,.059,folded=True)
    panel('Helmet · pale cheek return'+tag,mirrored,[(.116,-.405,6.012),(.200,-.403,6.083),
          (.285,-.213,6.187),(.344,-.088,6.143),(.323,.096,6.065),(.252,.075,5.930),
          (.179,-.186,5.855),(.162,-.308,5.906)],white,'head',.052,.083,folded=True)
    panel('Helmet · inset cheek heel'+tag,mirrored,[(.144,-.415,5.992),(.231,-.384,6.048),
          (.248,-.283,6.019),(.214,-.291,5.930),(.169,-.367,5.887)],return_white,'head',.017,.057)
    side_plate('Helmet · dark jaw return'+tag,mirrored,[(.149,-.321,6.016),(.269,-.106,6.090),
          (.264,.149,5.984),(.188,.171,5.840),(.095,-.074,5.799),(.119,-.266,5.833)],
          gun,'head',.038,.073)
    panel('Helmet · cobalt temple swept shell'+tag,mirrored,[(.221,-.232,6.234),(.300,-.177,6.378),
          (.362,.065,6.424),(.365,.287,6.426),(.326,.247,6.218),(.347,.137,6.101),
          (.300,-.107,6.073),(.241,-.199,6.146)],blue,'head',.045,.090,folded=True)
    side_plate('Helmet · rear ear porcelain fairing'+tag,mirrored,[(.313,.002,6.246),(.336,.175,6.296),
          (.321,.277,6.195),(.299,.229,6.053),(.309,.101,5.998),(.350,-.042,6.095)],
          return_white,'head',.028,.063)
    socket('Helmet · recessed temple bushing'+tag,V(x(.286),.104,6.120),V(x(.351),.104,6.120),
           .083,.059,gun,'head',sides=16)
    socket('Helmet · internal bronze bearing'+tag,V(x(.326),.104,6.120),V(x(.354),.104,6.120),
           .050,.034,brass,'head',sides=16)
    fastener('Helmet · temple collar screw'+tag,V(x(.359),.104,6.120),(mirrored,0,0),steel,'head',.029)
    panel('Helmet · gold jaw stay'+tag,mirrored,[(.123,-.408,5.959),(.168,-.356,6.052),(.192,-.289,6.097),
          (.178,-.295,5.976),(.132,-.383,5.861),(.116,-.385,5.912)],brass,'head',.023,.040)
    panel('Helmet · porcelain occipital lap'+tag,mirrored,[(.041,.272,6.267),(.127,.275,6.363),
          (.234,.207,6.282),(.275,.245,6.169),(.229,.279,6.041),(.073,.341,6.031)],
          white,'head',-.034,.075,folded=True)
    side_plate('Helmet · blue rear corner'+tag,mirrored,[(.204,.170,6.149),(.274,.277,6.202),
          (.231,.321,6.063),(.190,.305,5.980),(.181,.213,6.052)],
          blue_dark,'head',.038,.059)
    for i in range(3):
        z=5.910+i*.036
        shaft('Helmet · occipital vent vane'+tag,[V(x(.054),.307,z),V(x(.174),.312,z+.022)],.010,gun,'head',8)
    crown_vanes(mirrored,tag)

section='neck'
shaft('Neck · bearing stack',[(0,0,5.495),(0,0,5.774)],[.191,.161],dark,'neck',28)
for i in range(5):
    shaft('Neck · sprung dust ring',[(0,0,5.512+i*.047),(0,0,5.536+i*.047)],[.168,.176],steel if i in (0,4) else rubber,'neck',24)
for mirrored in (-1,1):
    x=lambda v: mirrored*v
    root,tip=V(x(.208),.172,5.500),V(x(.220),.103,5.765)
    socket('Neck · damped lower sleeve',root,root.lerp(tip,.63),.068,.041,gun,'neck')
    shaft('Neck · exposed side stem',[root.lerp(tip,.51),tip],.037,steel,'neck',16)
    socket('Neck · upper fork gland',root.lerp(tip,.84),tip,.054,.040,steel,'neck')
    shaft('Neck · guarded oil return',curved_route(V(x(.255),.11,5.53),V(x(.316),.13,5.63),V(x(.261),.169,5.745),V(x(.185),.189,5.796),8),.023,brass,'neck',10)
    wire_bundle('Neck · rear flex loom',[(x(.094),.245,5.536),(x(.154),.385,5.610),
          (x(.303),.297,5.656),(x(.217),.213,5.744)],(mirrored*.023,.009,0),'neck',(0,1,.08))
    panel('Neck · pitched collar cheek',mirrored,[(.095,-.151,5.580),(.236,-.163,5.724),(.299,-.061,5.677),
          (.275,-.057,5.496),(.136,-.186,5.484)],return_white,'neck',.023,.065)
    fastener('Neck · side journal',V(x(.279),.106,5.697),(mirrored,0,0),brass,'neck',.037)

section='chest'
casting('Thorax · recessed load frame',[(0,.073,4.43,.312,.371),(0,.109,4.56,.425,.404),(0,.108,4.94,.583,.482),
    (0,.092,5.23,.636,.494),(0,.108,5.408,.587,.415),(0,.079,5.517,.359,.337)],dark,'spine',.65)
optics('Thorax pressure reactor', (0,-.730,4.818),(0,-.986,-.16),.352,'spine')
panel('Medial camera socket',1,[(-.294,-.588,4.95),(0,-.624,5.185),(.292,-.588,4.95),(.246,-.628,4.597),
      (0,-.643,4.48),(-.246,-.628,4.597)],blue_dark,'spine',.102,.145)
for s,side in [(-1,'R'),(1,'L')]:
    x=lambda v:s*v
    shoulder='shoulder.'+side
    upper='upperarm.'+side
    panel('Thorax · lap seam under cuirass '+side,s,[(.03,-.565,5.171),(.48,-.534,5.53),(.79,-.404,5.36),
          (.69,-.521,5.12),(.32,-.693,4.86),(.16,-.70,4.86)],gun,'spine',.075,.141)
    panel('Thorax · main cambered porcelain '+side,s,[(.066,-.622,5.22),(.218,-.536,5.433),(.479,-.432,5.516),
          (.588,-.423,5.495),(.724,-.461,5.353),(.641,-.620,5.147),(.346,-.716,5.026),(.235,-.748,4.974),
          (.158,-.730,5.043)],white,'spine',.072,.144,folded=True)
    panel('Thorax · lower ivory overlap '+side,s,[(.257,-.658,4.957),(.548,-.543,5.026),(.614,-.495,4.892),
          (.544,-.503,4.711),(.392,-.627,4.667),(.294,-.661,4.619),(.226,-.657,4.713)],
          return_white,'spine',.044,.098,folded=True)
    panel('Thorax · independent ceramic rib '+side,s,[(.223,-.746,5.045),(.401,-.708,5.101),
          (.535,-.656,5.16),(.556,-.624,5.102),(.438,-.682,5.023),(.269,-.749,4.970)],
          white,'spine',.021,.038)
    panel('Thorax · collar flange '+side,s,[(.075,-.237,5.535),(.226,-.440,5.483),(.367,-.492,5.390),
          (.479,-.425,5.481),(.416,-.306,5.578),(.250,-.171,5.621)],return_white,'spine',.039,.087)
    panel('Thorax · undercut outer lap '+side,s,[(.521,-.574,5.256),(.696,-.533,5.296),(.764,-.456,5.171),
          (.695,-.510,5.008),(.555,-.574,4.908),(.471,-.606,4.936),(.586,-.608,5.084)],
          blue_dark,'spine',.035,.103)
    panel('Thorax · rising outer ceramic leaf '+side,s,[(.588,-.567,5.231),(.700,-.550,5.22),(.739,-.484,5.153),
          (.684,-.511,5.030),(.589,-.557,4.980),(.567,-.575,5.005),(.627,-.580,5.104)],
          return_white,'spine',.024,.064)
    vent_frame('Thorax · recessed radiator '+side,[V(x(.497),-.628,5.021),V(x(.706),-.506,5.089),
          V(x(.681),-.480,4.801),V(x(.483),-.574,4.733)],(s*.22,-1,0),gun,'spine',brass,rows=5)
    panel('Thorax · central throat cradle '+side,s,[(.205,-.680,4.846),(.338,-.610,4.695),(.204,-.666,4.483),
          (.078,-.657,4.541),(.124,-.705,4.694)],gun,'spine',.039,.084)
    panel('Thorax · recessed olive inlay '+side,s,[(.162,-.715,4.718),(.248,-.672,4.641),(.177,-.691,4.549),
          (.123,-.711,4.633)],feed,'spine',.014,.034)
    shaft('Thorax · lower flange return pipe '+side,curved_route(V(x(.616),-.23,4.57),V(x(.754),-.326,4.67),
          V(x(.766),-.303,4.932),V(x(.654),-.297,5.076)),.033,brass,'spine',10)
    side_plate('Thorax · separated shoulder-side load rail '+side,s,[(.586,-.346,5.316),(.720,-.152,5.319),
          (.676,.238,5.207),(.607,.414,4.997),(.561,.379,4.727),(.521,.213,4.645),(.590,-.064,4.839)],
          gun,'spine',.053,.103)
    panel('Thorax · inclined side sensor bracket '+side,s,[(.583,-.381,5.286),(.723,-.369,5.332),
          (.802,-.351,5.242),(.791,-.403,5.016),(.636,-.448,4.902),(.611,-.43,5.096)],gun,'spine',.034,.076)
    optics('Thorax side pressure port '+side,(x(.719),-.435,5.127),(x(.25),-.972,0),.115,'spine')
    panel('Thorax · rear structural lap '+side,s,[(.077,.449,5.321),(.462,.452,5.391),(.652,.406,5.212),
          (.602,.515,4.921),(.367,.565,4.756),(.221,.524,4.696)],blue_dark,'spine',-.039,.102)
    row_fasten('Thorax blind fastener '+side,[(x(.331),-.694,5.277),(x(.519),-.551,5.404),(x(.617),-.574,5.143)],'spine',.022)
    casting('Shoulder · independent curved bracket '+side,[(x(1.122),.08,5.141,.252,.291),
          (x(1.167),.012,5.275,.42,.458),(x(1.159),.012,5.55,.43,.419),
          (x(1.118),.023,5.785,.34,.35),(x(1.026),.056,5.978,.15,.209)],blue_dark,shoulder)
    socket('Shoulder · hub collar '+side,V(x(.979),.014,5.401),V(x(1.284),.015,5.401),.263,.17,gun,shoulder)
    panel('Shoulder · cobalt tall cast '+side,s,[(.837,-.321,5.492),(.828,-.169,5.949),
          (.936,-.101,6.074),(1.097,-.206,5.934),(1.334,-.254,6.035),(1.460,-.263,5.872),
          (1.548,-.356,5.566),(1.360,-.485,5.398),(1.051,-.473,5.379)],blue,shoulder,.084,.181)
    panel('Shoulder · overlapping ceramic crown '+side,s,[(.863,-.453,5.542),(.882,-.421,5.765),
          (1.017,-.430,5.942),(1.101,-.483,5.841),(1.205,-.471,5.821),(1.331,-.438,5.915),
          (1.414,-.351,5.968),(1.394,-.383,5.729),(1.499,-.419,5.567),(1.334,-.524,5.468),(1.047,-.509,5.468)],
          white,shoulder,.057,.093,folded=True)
    panel('Shoulder · folded front lower apron '+side,s,[(1.121,-.545,5.599),(1.335,-.487,5.648),
          (1.507,-.423,5.602),(1.486,-.470,5.516),(1.282,-.539,5.473),(1.171,-.560,5.494)],
          return_white,shoulder,.024,.045)
    optics('Shoulder optical relay '+side, (x(1.133),-.510,5.731),(x(.22),-.94,.18),.245,shoulder)
    panel('Shoulder · lower blue guard '+side,s,[(1.054,-.452,5.42),(1.410,-.458,5.514),(1.690,-.307,5.442),
       (1.559,-.418,5.234),(1.250,-.471,5.207)],blue,shoulder,.046,.112)
    panel('Shoulder · titanium rim '+side,s,[(1.298,-.457,5.214),(1.605,-.381,5.255),(1.733,-.286,5.397),
       (1.557,-.401,5.239),(1.347,-.47,5.177)],steel,shoulder,.018,.045)
    panel('Shoulder · removable gold cam '+side,s,[(.957,-.475,5.502),(1.105,-.524,5.480),(1.171,-.517,5.320),
       (1.021,-.536,5.016),(.95,-.477,5.249)],gold,shoulder,.071,.080)
    panel('Shoulder · rear armour wrap '+side,s,[(.903,.306,5.889),(1.172,.361,5.888),(1.473,.364,5.665),
       (1.429,.413,5.305),(1.222,.468,5.331),(1.082,.449,5.544)],return_white,shoulder,-.047,.103)
    side_plate('Shoulder · ceramic lateral overhang '+side,s,[(1.476,-.25,5.796),(1.441,.011,5.952),
          (1.404,.335,5.775),(1.487,.356,5.472),(1.563,.104,5.321),(1.610,-.158,5.397)],
          white,shoulder,.071,.133)
    panel('Shoulder · tapered blade on wing side '+side,s,[(1.416,-.182,5.736),(1.485,-.095,5.958),
          (1.703,.055,6.192),(1.649,.075,5.966),(1.551,.035,5.777),(1.508,-.089,5.655)],
          white,shoulder,.033,.077)
    panel('Shoulder · cobalt rearward outer fin '+side,s,[(1.294,-.076,5.760),(1.437,-.029,6.069),
          (1.580,.116,6.278),(1.574,.164,6.058),(1.519,.120,5.813),(1.414,-.028,5.685)],
          blue,shoulder,.039,.093,folded=True)
    panel('Shoulder · rear two-stage heel cheek '+side,s,[(1.26,.402,5.52),(1.426,.413,5.584),(1.560,.352,5.489),
          (1.537,.409,5.369),(1.381,.465,5.269),(1.275,.456,5.294)],blue_dark,shoulder,-.040,.080)
    side_plate('Shoulder · blue wing-side lip '+side,s,[(1.581,-.191,5.473),(1.568,.067,5.53),
          (1.478,.347,5.644),(1.438,.374,5.514),(1.534,.218,5.358),(1.572,-.104,5.338)],
          blue,shoulder,.045,.088)
    side_plate('Shoulder · split lateral return '+side,s,[(1.573,-.164,5.404),(1.564,.069,5.429),(1.496,.333,5.52),
          (1.477,.362,5.392),(1.552,.262,5.251),(1.592,.038,5.214),(1.620,-.132,5.294)],
          return_white,shoulder,.041,.080)
    vent_frame('Shoulder · side latch cavity '+side,[V(x(1.569),-.120,5.688),V(x(1.529),.127,5.718),
          V(x(1.561),.160,5.537),V(x(1.627),-.095,5.517)],(s,0,.08),blue_dark,shoulder,steel,rows=3)
    pivot=V(x(1.49),.081,5.439)
    socket('Shoulder · recessed swing seat '+side,pivot,pivot+V(s*.121,0,0),.167,.110,black,shoulder)
    socket('Shoulder · visible collar lip '+side,pivot+V(s*.068,0,0),pivot+V(s*.141,0,0),.151,.119,steel,shoulder)
    fastener('Shoulder · inner catch '+side,pivot+V(s*.115,0,0),(s,0,0),brass,shoulder,.058)
    wire_bundle('Shoulder · harness beneath rear skirt '+side,[(x(1.379),.371,5.269),
          (x(1.548),.482,5.335),(x(1.553),.427,5.514),(x(1.425),.390,5.613)],
          (s*.025,.017,0),shoulder,(s,.5,0))
    panel('Shoulder · bolt flange at skirt '+side,s,[(1.087,-.507,5.469),(1.259,-.559,5.528),
          (1.356,-.516,5.474),(1.276,-.526,5.408),(1.127,-.502,5.402)],blue_dark,shoulder,.019,.052)
    for j in range(3):
        shaft('Shoulder · rear cooler vane '+side,[V(x(1.14+j*.080),.404-j*.018,5.405),V(x(1.153+j*.088),.396-j*.04,5.642)],.022,gun,shoulder,10)
    row_fasten('Shoulder skirt lock '+side,[(x(1.487),-.422,5.277),(x(1.277),-.475,5.323),(x(.929),-.472,5.609)],shoulder)

section='waist'
casting('Suspended waist column',[(0,.035,3.81,.284,.27),(0,.054,3.94,.363,.315),(0,.065,4.18,.34,.321),(0,.074,4.469,.41,.388)],dark,'waist')
for i,z in enumerate((3.974,4.098,4.224,4.346)):
    panel('Floating abdominal lame '+str(i+1),1,[(-.365,-.229,z+.041),(-.237,-.338,z+.064),(0,-.382,z+.042),
      (.237,-.338,z+.064),(.365,-.229,z+.041),(.304,-.262,z-.04),(0,-.414,z-.057),(-.304,-.262,z-.04)],
      [gun,dark,gun,return_white][i],'waist',.031,.056)
for s,side in [(-1,'R'),(1,'L')]:
    x=lambda v:s*v
    shaft('Waist · upper cylinder '+side,[V(x(.471),-.003,4.438),V(x(.371),-.012,4.071)],[.073,.067],gun,'waist')
    shaft('Waist · exposed chrome stem '+side,[V(x(.373),-.014,4.187),V(x(.36),-.066,3.946)],.031,steel,'waist')
    shaft('Waist · lower pivot bushing '+side,[V(x(.315),-.066,3.989),V(x(.424),-.066,3.989)],.059,brass,'waist',14)
    socket('Waist · piston stuffing box '+side,V(x(.384),-.014,4.139),V(x(.367),-.022,4.080),.076,.041,steel,'waist')
    shaft('Waist · guarded return line '+side,curved_route(V(x(.459),.115,4.380),V(x(.615),.032,4.210),V(x(.598),-.191,4.107),V(x(.512),-.316,3.965),10),.026,brass,'waist',10)
    panel('Waist · nested flank saddle '+side,s,[(.354,-.414,4.515),(.564,-.339,4.53),(.559,-.261,4.338),
          (.498,-.295,4.171),(.394,-.368,4.079),(.357,-.398,4.230)],gun,'waist',.074,.126)
    panel('Waist · blue end keeper '+side,s,[(.351,-.457,4.492),(.539,-.384,4.516),(.514,-.409,4.355),
          (.401,-.451,4.232),(.345,-.444,4.331)],blue_dark,'waist',.035,.078)
    clipped_line('Waist · twin valve feed '+side,curved_route(V(x(.51),-.183,4.413),V(x(.61),-.279,4.335),
          V(x(.575),-.351,4.175),V(x(.455),-.347,4.055),11),.018,brass,'waist',5)
    panel('Waist · rear overlapped flexure '+side,s,[(.095,.301,4.390),(.380,.293,4.436),(.407,.327,4.281),
          (.324,.361,4.089),(.104,.368,4.038),(.172,.351,4.218)],gun,'waist',-.032,.066)
    fastener('Waist · overlap key '+side,V(x(.364),.378,4.245),(0,1,0),steel,'waist',.027)

section='pelvis'
casting('Pelvis · enclosing cast cradle',[(0,.02,3.383,.36,.27),(0,.039,3.545,.526,.37),
    (0,.06,3.775,.661,.427),(0,.061,3.943,.556,.38)],dark,'pelvis')
panel('Pelvis · crest fairing',1,[(-.29,-.355,3.892),(0,-.403,3.963),(.29,-.355,3.892),(.215,-.448,3.525),
    (0,-.467,3.216),(-.215,-.448,3.525)],blue,'pelvis',.123,.133)
panel('Pelvis · central ivory blade',1,[(-.124,-.497,3.793),(0,-.549,3.874),(.124,-.497,3.793),
    (.103,-.542,3.60),(0,-.578,3.352),(-.103,-.542,3.60)],white,'pelvis',.044,.095)
for s,side in [(-1,'R'),(1,'L')]:
    x=lambda v:s*v
    skirt='skirt.'+side; flap='hip_side.'+side; rear='hip_rear.'+side
    panel('Skirt · supporting black overlap '+side,s,[(.235,-.436,3.819),(.570,-.422,3.910),(.803,-.318,3.708),
       (.619,-.471,3.187),(.424,-.492,3.166),(.292,-.467,3.388)],gun,skirt,.07,.137)
    panel('Skirt · upper porcelain panel '+side,s,[(.281,-.489,3.721),(.502,-.501,3.851),(.704,-.430,3.737),
       (.633,-.518,3.432),(.367,-.552,3.318),(.262,-.513,3.436)],white,skirt,.056,.109)
    panel('Skirt · lower porcelain plate '+side,s,[(.348,-.510,3.424),(.589,-.521,3.495),(.730,-.41,3.433),
       (.597,-.498,3.064),(.404,-.513,2.933),(.321,-.481,3.183)],white,skirt,.054,.099,folded=True)
    panel('Skirt · upper edge of the underside '+side,s,[(.393,-.576,3.558),(.541,-.578,3.621),
       (.673,-.480,3.552),(.610,-.524,3.472),(.458,-.580,3.449),(.391,-.586,3.482)],
       gun,skirt,.012,.054)
    panel('Skirt · folded inner blade '+side,s,[(.267,-.505,3.746),(.385,-.564,3.604),(.357,-.569,3.388),
       (.304,-.532,3.201),(.216,-.466,3.311),(.222,-.489,3.575)],return_white,skirt,.033,.056)
    panel('Skirt · lower lip coupling '+side,s,[(.474,-.560,3.319),(.635,-.514,3.360),(.590,-.526,3.157),
       (.465,-.536,3.061),(.502,-.569,3.165)],blue_dark,skirt,.016,.048)
    row_fasten('Skirt floating catch '+side,[(x(.341),-.556,3.703),(x(.566),-.559,3.655),(x(.547),-.56,3.255)],skirt,.017)
    for k in range(3):
        z=3.777-k*.186
        panel('Hip · articulated gold side scale '+side,s,[(.737,-.279+k*.027,z+.043),(.885,-.153,z+.073),(.995,-.036,z-.007),
             (.966,-.194,z-.152),(.851,-.327+k*.024,z-.155)],gold,flap,.054,.102)
        side_plate('Hip · side scale carrier '+side,s,[(.837,-.118,z+.072),(.941,.076,z+.040),(.938,.117,z-.091),
             (.874,-.033,z-.179),(.822,-.159,z-.150)],gun,flap,.027,.077)
        fastener('Hip · scale journal '+side,V(x(.958),.005,z-.029),(s,0,0),steel,flap,.024)
    panel('Hip · fairing over rear hinge '+side,s,[(.292,.349,3.892),(.632,.423,3.813),(.752,.338,3.659),
       (.714,.416,3.189),(.501,.517,3.148),(.324,.441,3.285)],blue_dark,rear,-.021,.144)
    panel('Hip · rear ceramic cover '+side,s,[(.393,.485,3.768),(.675,.446,3.696),(.692,.491,3.472),
       (.554,.552,3.217),(.407,.574,3.267)],white,rear,-.057,.10)
    socket('Hip · rotating clevis '+side,V(x(.491),.02,3.695),V(x(.803),.02,3.695),.243,.165,gun,'thigh.'+side)

section='forearm'
for s,side in [(-1,'R'),(1,'L')]:
    x=lambda v:s*v
    ua,fa,hand=(part+'.'+side for part in ('upperarm','forearm','hand'))
    casting('Upper arm · load sleeve '+side,[(x(1.349),.033,4.414,.122,.132),(x(1.292),.015,4.604,.174,.200),
         (x(1.225),.012,4.845,.208,.250),(x(1.135),.028,5.163,.21,.252),(x(1.103),.023,5.294,.186,.218)],dark,ua)
    panel('Upper arm · bent porcelain shroud '+side,s,[(1.037,-.290,5.128),(1.268,-.309,5.182),(1.450,-.232,5.061),
          (1.467,-.223,4.813),(1.355,-.313,4.602),(1.172,-.346,4.697),(1.040,-.308,4.920)],white,ua,.084,.125)
    panel('Upper arm · subordinate seam flange '+side,s,[(1.182,-.295,4.822),(1.423,-.29,4.852),(1.480,-.209,4.764),
          (1.469,-.239,4.594),(1.315,-.269,4.49),(1.210,-.275,4.621)],return_white,ua,.018,.097)
    side_plate('Upper arm · returned lateral porcelain '+side,s,[(1.336,-.161,5.132),(1.392,.143,5.188),
          (1.454,.235,4.997),(1.497,.239,4.761),(1.549,-.033,4.603),(1.482,-.193,4.690)],
          white,ua,.047,.095)
    j=joints[fa][0]
    for a in (-1,1):
        offset=V(a*.134,0,0)
        shaft('Elbow · fork rail '+side,[j+offset+V(-s*.073,.018,.302),j+offset+V(0,.044,.119),j+offset],
              [.065,.076,.084],gun,ua,10)
        fastener('Elbow · fork flange pin '+side,j+offset+V(a*.046,.032,.127),(a,0,0),brass,ua,.026)
    socket('Elbow · oil seal '+side,j-V(.10,0,0),j+V(.10,0,0),.196,.132,gun,ua)
    socket('Elbow · axle '+side,j+V(s*.122,0,0),j+V(s*.224,0,0),.169,.095,steel,fa)
    fastener('Elbow castellated nut '+side,j+V(s*.231,0,0),V(s,0,0),gold,fa,.08)
    casting('Forearm · compact actuator housing '+side,[(x(1.408),-.103,3.57,.148,.162),(x(1.421),-.046,3.69,.205,.208),
         (x(1.43),-.045,3.926,.258,.238),(x(1.418),-.029,4.167,.265,.249),(x(1.364),-.011,4.303,.18,.175)],dark,fa)
    casting('Forearm · split cobalt cuff '+side,[(x(1.426),-.07,3.911,.24,.238),(x(1.429),-.067,3.966,.314,.275),
         (x(1.419),-.026,4.160,.305,.282),(x(1.402),-.013,4.226,.247,.239)],blue,fa)
    panel('Forearm · tapered ivory vane '+side,s,[(1.196,-.342,3.965),(1.351,-.375,4.011),(1.485,-.355,3.982),
          (1.526,-.294,3.794),(1.478,-.292,3.631),(1.315,-.291,3.553),(1.249,-.323,3.689)],white,fa,.063,.10)
    panel('Forearm · outer gold release latch '+side,s,[(1.563,-.214,4.197),(1.759,-.139,4.072),
          (1.734,-.198,3.90),(1.617,-.290,3.811),(1.595,-.288,3.971)],gold,fa,.057,.093)
    panel('Forearm · inner index guard '+side,s,[(1.179,-.266,4.125),(1.307,-.348,4.141),(1.343,-.341,4.056),
          (1.232,-.321,3.96),(1.141,-.258,4.003)],blue_dark,fa,.039,.079)
    side_plate('Forearm · wrist-side ceramic wrap '+side,s,[(1.593,-.179,3.922),(1.642,.079,3.934),
          (1.578,.199,3.775),(1.530,.135,3.571),(1.563,-.135,3.602)],
          return_white,fa,.054,.10)
    panel('Forearm · cuff seam inset '+side,s,[(1.252,-.368,4.105),(1.557,-.319,4.163),(1.642,-.259,4.082),
          (1.499,-.346,4.061),(1.328,-.374,4.062)],blue_dark,fa,.019,.045)
    panel('Forearm · lower porcelain return '+side,s,[(1.340,-.343,3.770),(1.489,-.331,3.818),
          (1.530,-.272,3.706),(1.443,-.314,3.569),(1.338,-.325,3.585)],return_white,fa,.033,.070)
    side_plate('Forearm · secondary latch protected by shroud '+side,s,[(1.645,-.093,3.915),(1.655,.077,3.889),
          (1.589,.14,3.770),(1.577,.019,3.713),(1.606,-.097,3.783)],gold,fa,.026,.055)
    wire_bundle('Forearm · wrist return loom '+side,[(x(1.493),.142,3.973),(x(1.644),.245,3.862),
          (x(1.621),.251,3.742),(x(1.505),.180,3.608)],(s*.021,.013,0),fa,(s,1,0))
    row_fasten('Forearm service plug '+side,[(x(1.396),-.435,3.956),(x(1.333),-.365,3.722),(x(1.413),-.357,4.132)],fa)
    wrist=joints[hand][0]
    socket('Wrist · open cuff flange '+side,wrist+V(0,0,.149),wrist+V(0,0,.027),.188,.142,gun,fa)
    socket('Wrist · exposed rotation stop '+side,wrist+V(0,0,.020),wrist-V(0,0,.046),.149,.111,steel,hand)
    shaft('Wrist · fork spindle '+side,[wrist+V(0,0,.067),wrist-V(0,0,.090)],.128,steel,hand)
    casting('Hand · sculpted palm '+side,[(x(1.405),-.133,3.270,.111,.069),(x(1.405),-.127,3.301,.146,.102),
         (x(1.407),-.105,3.480,.159,.120),(x(1.41),-.098,3.547,.118,.105)],rubber,hand)
    panel('Hand · knuckle guard '+side,s,[(1.258,-.204,3.488),(1.424,-.238,3.536),(1.558,-.182,3.450),
         (1.545,-.214,3.337),(1.287,-.237,3.332)],white,hand,.039,.072)
    panel('Hand · lower dorsal insert '+side,s,[(1.293,-.238,3.408),(1.442,-.265,3.433),(1.502,-.225,3.369),
         (1.425,-.247,3.317),(1.315,-.251,3.330)],return_white,hand,.018,.048)
    for j in range(4):
        f=x(1.290+j*.071)
        z=3.318-abs(1.5-j)*.018
        route=[V(f,-.128,z+.031),V(f,-.151,z-.043),V(f,-.218,z-.107),V(f,-.256,z-.101)]
        shaft('Finger · inner flexure '+side+' '+str(j+1),route,[.027,.033,.026,.022],rubber,hand,10)
        for segment,(a,b) in enumerate(zip(route,route[1:])):
            shaft('Finger · separate phalanx '+side,[a.lerp(b,.12),a.lerp(b,.79)],.035-segment*.003,gun,hand,8)
            fastener('Finger · pivot '+side,b-V(0,.023,0),(0,-1,0),steel,hand,.016-segment*.002)
    shaft('Hand · opposed thumb '+side,[V(x(1.273),-.125,3.440),V(x(1.209),-.192,3.374),
          V(x(1.235),-.27,3.337),V(x(1.288),-.269,3.320)],[.051,.044,.037,.028],gun,hand,10)

section='knee'
for s,side in [(-1,'R'),(1,'L')]:
    x=lambda v:s*v
    thigh,shin,ankle,foot,toe=(p+'.'+side for p in ('thigh','shin','ankle','foot','toe'))
    casting('Thigh · load bearing tapered volume '+side,[(x(.660),-.093,2.245,.154,.17),(x(.642),-.06,2.38,.239,.264),
          (x(.627),-.025,2.72,.29,.303),(x(.595),.015,3.133,.294,.323),
          (x(.576),.025,3.482,.28,.297),(x(.553),.026,3.653,.184,.218)],dark,thigh)
    panel('Thigh · upper outer bevel '+side,s,[(.622,-.305,3.546),(.813,-.283,3.47),(.916,-.216,3.262),
       (.866,-.292,2.958),(.734,-.386,2.739),(.678,-.396,2.842)],return_white,thigh,.047,.102)
    panel('Thigh · pale medial plate '+side,s,[(.379,-.262,3.440),(.638,-.346,3.498),(.733,-.347,3.334),
       (.748,-.351,3.022),(.651,-.403,2.773),(.477,-.400,2.671),(.419,-.371,2.862),(.351,-.284,3.21)],white,thigh,.074,.135)
    panel('Thigh · blue recess surround '+side,s,[(.590,-.370,2.882),(.792,-.311,2.916),(.859,-.237,2.680),
       (.733,-.314,2.483),(.549,-.319,2.543)],blue,thigh,.028,.085)
    panel('Thigh · dipped lower porcelain lap '+side,s,[(.430,-.355,3.034),(.530,-.439,2.966),(.649,-.468,2.835),
       (.604,-.449,2.655),(.527,-.394,2.556),(.439,-.386,2.68),(.404,-.339,2.859)],return_white,thigh,.037,.071)
    side_plate('Thigh · rearward flared ceramic '+side,s,[(.839,-.178,3.452),(.887,.194,3.372),
       (.926,.247,3.105),(.914,.235,2.752),(.820,.098,2.494),(.861,-.104,2.649),(.908,-.178,3.044)],
       return_white,thigh,.056,.125)
    side_plate('Thigh · hinge cover on outer face '+side,s,[(.896,-.170,3.092),(.941,.123,3.025),
       (.917,.187,2.858),(.851,.147,2.619),(.832,-.047,2.55),(.879,-.169,2.743)],
       white,thigh,.056,.102)
    side_plate('Thigh · upper wrap attachment '+side,s,[(.898,-.135,3.401),(.931,.149,3.310),(.932,.185,3.173),
       (.898,.035,3.098),(.899,-.107,3.202)],blue_dark,thigh,.027,.069)
    panel('Thigh · overlapping rear ceramic shell '+side,s,[(.400,.287,3.273),(.614,.358,3.404),
       (.811,.284,3.229),(.824,.297,2.965),(.741,.317,2.744),(.550,.322,2.704),(.440,.281,2.899)],
       white,thigh,-.066,.126)
    panel('Thigh · lower back plate under the shell '+side,s,[(.447,.303,2.899),(.628,.361,2.876),
       (.765,.339,2.807),(.743,.290,2.658),(.591,.282,2.569),(.497,.298,2.680)],
       return_white,thigh,-.043,.089)
    fastener('Thigh · rear plate screw '+side,V(x(.632),.420,3.105),(0,1,0),steel,thigh,.021)
    row_fasten('Thigh access screws '+side,[(x(.681),-.415,3.091),(x(.565),-.444,2.858)],thigh)

    kc=joints[shin][0]+V(0,-.048,.016)
    shaft('Knee structural cross axle '+side,[kc-V(.26,0,0),kc+V(.26,0,0)],.177,gun,thigh,24)
    for local_s in (-1,1):
        d=V(local_s,0,0)
        socket('Knee · sealed race '+side,kc+d*.163,kc+d*.265,.207,.122,dark,shin)
        socket('Knee · visible retaining ring '+side,kc+d*.241,kc+d*.295,.169,.120,steel,shin)
        socket('Knee · bronze bush '+side,kc+d*.265,kc+d*.305,.104,.072,brass,shin)
        fastener('Knee · castellated keeper '+side,kc+d*.311,d,gun,shin,.075)
        ends=kc+d*.304
        flank_fasteners('Knee flange captive bolt '+side,ends,.145,local_s,shin)
        a=kc+d*.225+V(0,.159,.298)
        b=kc+d*.229+V(0,.045,.123)
        shaft('Knee · split clevis shoulder '+side,[a,b,kc+d*.229], [.078,.091,.098],gun,thigh,10)
        fastener('Knee · captive clevis lug '+side,b+d*.072,d,steel,thigh,.037)
    panel('Knee · folded blue outer bearing saddle '+side,s,[(.572,-.315,2.306),(.721,-.393,2.441),
          (.866,-.271,2.377),(.935,-.215,2.227),(.824,-.304,2.185),(.688,-.363,2.217)],
          blue,shin,.040,.095,folded=True)
    side_plate('Knee · exposed lower fork shoe '+side,s,[(.927,-.064,2.213),(.938,.127,2.173),
          (.926,.234,2.065),(.920,.175,1.961),(.862,.030,1.960),(.888,-.136,2.053)],
          gun,shin,.034,.077)
    fastener('Knee · lower fork retaining pin '+side,V(x(.955),.126,2.102),(s,0,0),brass,shin,.035)
    casting('Shin · inset calf spar '+side,[(x(.742),.082,.696,.151,.156),(x(.742),.092,.847,.209,.238),
         (x(.724),.134,1.08,.259,.320),(x(.701),.148,1.498,.270,.398),
         (x(.683),.073,1.834,.265,.356),(x(.672),-.026,2.071,.224,.267),(x(.66),-.07,2.254,.181,.203)],dark,shin,.82)
    panel('Shin · cobalt dorsal taper '+side,s,[(.473,-.332,2.183),(.538,-.393,2.444),(.698,-.475,2.497),
          (.847,-.397,2.367),(1.025,-.262,2.114),(.974,-.312,1.890),
          (.836,-.379,1.572),(.693,-.421,1.337),(.517,-.407,1.475),(.460,-.365,1.865)],blue,shin,.097,.164)
    panel('Shin · inset ivory descending guard '+side,s,[(.481,-.396,1.953),(.62,-.466,2.118),
         (.713,-.511,1.989),(.827,-.443,2.102),(.899,-.356,1.881),(.835,-.408,1.631),
         (.745,-.460,1.462),(.609,-.484,1.484),(.468,-.391,1.651)],white,shin,.060,.123,folded=True)
    panel('Shin · lower ceramic wedge '+side,s,[(.633,-.382,1.491),(.79,-.424,1.375),
         (.897,-.327,1.226),(.884,-.328,1.041),(.781,-.349,.847),(.560,-.342,.994),(.563,-.363,1.197)],white,shin,.056,.098)
    panel('Shin · outer cobalt edge '+side,s,[(.932,-.038,1.751),(1.072,.073,1.629),(1.024,.141,1.170),
         (.937,.052,.943),(.871,-.114,1.340)],blue_dark,shin,.036,.118)
    panel('Shin · gilt armour catch '+side,s,[(.655,-.492,1.600),(.789,-.471,1.617),(.846,-.402,1.445),
         (.719,-.465,1.323),(.632,-.508,1.465)],gold,shin,.039,.070)
    panel('Shin · rear vent spine '+side,s,[(.465,.441,1.323),(.638,.579,1.752),(.815,.478,1.802),
         (.919,.441,1.470),(.875,.438,1.041),(.590,.359,.878)],return_white,shin,-.041,.148)
    side_plate('Shin · independent lateral enamel shell '+side,s,[(.916,-.133,1.973),(1.019,.102,1.807),
          (1.041,.214,1.555),(1.047,.257,1.293),(1.007,.175,1.058),
          (.899,-.021,.857),(.950,-.173,1.105),(1.019,-.236,1.525)],
          blue_dark,shin,.047,.133)
    side_plate('Shin · white side deflector '+side,s,[(1.022,-.189,1.569),(1.051,-.012,1.661),
          (1.058,.142,1.552),(1.052,.189,1.328),(.961,.084,1.109),(.915,-.054,1.015),
          (.992,-.172,1.171)],return_white,shin,.066,.118)
    side_plate('Shin · rear overlap to heel '+side,s,[(.941,.246,1.338),(.920,.410,1.253),(.840,.393,.960),
          (.842,.219,.796),(.902,.135,.894),(.982,.189,1.215)],
          white,shin,.068,.111)
    side_plate('Shin · bevel breaking into ankle '+side,s,[(1.024,-.108,1.394),(1.042,.132,1.389),(1.002,.213,1.208),
          (.924,.115,.983),(.906,-.104,.869),(.970,-.165,1.096)],blue,shin,.038,.078)
    side_plate('Shin · split outer armour leaf '+side,s,[(.999,-.240,1.780),(1.040,-.015,1.683),(1.060,.130,1.595),
          (1.065,.077,1.462),(1.035,-.092,1.444),(1.020,-.194,1.529)],white,shin,.026,.060)
    panel('Shin · rear fork lower cap '+side,s,[(.601,.356,1.245),(.83,.390,1.264),(.904,.408,1.118),
          (.801,.394,.897),(.666,.378,.817),(.603,.356,.967)],blue_dark,shin,-.044,.095)
    panel('Shin · tapered rear porcelain spine '+side,s,[(.542,.412,1.838),(.681,.453,1.934),(.789,.407,1.829),
          (.843,.444,1.563),(.752,.503,1.371),(.726,.474,1.288),(.590,.453,1.35),(.529,.442,1.549)],
          white,shin,-.055,.111)
    panel('Shin · short floating rear porcelain lap '+side,s,[(.612,.424,1.370),(.780,.477,1.449),(.842,.421,1.356),
          (.838,.420,1.113),(.731,.418,.940),(.649,.439,1.013),(.597,.442,1.207)],
          white,shin,-.038,.079)
    panel('Shin · rear opening below the damper '+side,s,[(.653,.473,1.479),(.751,.496,1.511),(.776,.503,1.451),
          (.717,.493,1.414),(.658,.467,1.415)],gun,shin,-.010,.044)
    for i in range(5):
        shaft('Shin · dorsal radiator rib '+side,[V(x(.590),.587-i*.022,1.573-i*.072),
                     V(x(.820),.554-i*.019,1.600-i*.074)],.021,gun,shin,12)

    upper=curved_route(V(x(.806),-.121,2.103),V(x(1.231),.067,2.001),
         V(x(1.088),-.283,1.341),V(x(.791),-.424,1.398),13)
    lower=curved_route(V(x(.588),-.400,1.747),V(x(.270),-.268,1.486),
         V(x(.318),.075,1.205),V(x(.618),.216,1.001),14)
    for name,route in [('outer',upper),('inner',lower)]:
        shaft('Shin · '+name+' curved return line '+side,route,.029,brass,shin,12)
        for t in (0,-1):
            p=route[t]
            direction=(route[t]-route[1 if t==0 else -2]).normalized()
            shaft('Shin · flare union '+name+' '+side,[p-direction*.04,p+direction*.020],.054,gun,shin,12)
            shaft('Shin · bronze line crimp '+name+' '+side,[p-direction*.017,p+direction*.019],.053,gold,shin,12)
    wire_bundle('Shin · knee rear service loom '+side,[(x(.924),.145,2.105),(x(1.136),.387,2.073),
          (x(1.107),.501,1.649),(x(.851),.477,1.348)],(s*.027,.017,0),shin,(s,.65,0))
    row_fasten('Shin exposed lock '+side,[(x(.731),-.53,1.878),(x(.829),-.431,1.664),(x(.555),-.423,1.713)],shin,.021)
    panel('Shin · irregular wear at white armour edge '+side,s,[(.515,-.437,1.746),(.529,-.444,1.770),(.538,-.449,1.762),
          (.533,-.445,1.747),(.519,-.440,1.737)],prime,shin,.001,.009)
    panel('Shin · shorter nick by blue lap '+side,s,[(.842,-.440,1.551),(.863,-.425,1.572),
          (.860,-.429,1.546),(.853,-.432,1.544)],steel_wear,shin,.001,.006)

    section='foot'
    p=joints[ankle][0]
    shaft('Ankle · cross pin '+side,[p-V(.225,0,0),p+V(.225,0,0)],.129,steel,ankle,20)
    socket('Ankle · outer capture ring '+side,p+V(s*.168,0,0),p+V(s*.274,0,0),.173,.108,gun,ankle)
    fastener('Ankle · axle cap '+side,p+V(s*.278,0,0),V(s,0,0),gold,ankle,.085)
    casting('Foot · articulated heel cradle '+side,[(x(.746),-.032,.045,.231,.379),
          (x(.746),-.054,.115,.289,.452),(x(.746),-.084,.22,.286,.510),
          (x(.746),-.081,.389,.222,.343),(x(.754),.051,.494,.191,.239)],dark,foot)
    toe_profile=[(.469,-.713),(.479,-1.012),(.614,-1.214),(.871,-1.169),(1.031,-1.019),(1.053,-.716),(.949,-.626),(.599,-.643)]
    def sole(layer):
        return [[V(x(.75+(u-.75)*a),-.82+(y+.82)*a,level) for u,y in toe_profile]
                for level,a in layer]
    ring_stack('Toe · independent faceted forefoot sole '+side,sole([(.039,.91),(.062,1),(.130,1),(.167,.94)]),rubber,toe,False)
    ring_stack('Toe · interleaved toe plate bed '+side,sole([(.144,.98),(.183,.99),(.244,.81),(.301,.56)]),blue_dark,toe,False)
    for i,dx in enumerate((-.158,0,.152)):
        swept=(1-i)*.053
        stamped('Toe · separate tapered talon '+side,[V(x(.685+dx),-1.068-swept,.153),
               V(x(.735+dx),-1.169-swept,.158),V(x(.811+dx),-1.045-swept,.161),
               V(x(.828+dx*.81),-.784,.261),V(x(.749+dx*.86),-.679,.322),
               V(x(.694+dx*.86),-.756,.268)],blue if i!=2 else blue_dark,toe,.028,.059,(0,0,1),folded=True)
    panel('Foot · instep pearl cowling '+side,s,[(.500,-.570,.411),(.611,-.502,.637),(.778,-.378,.742),
         (.923,-.350,.600),(.900,-.564,.326),(.857,-.859,.229),(.568,-.775,.239)],white,foot,.060,.123,folded=True)
    foot_normal=V(s*.90,-.19,.13).normalized()
    window_rim=[V(x(a),b,c) for a,b,c in ((.960,-.879,.240),(1.028,-.478,.249),(1.008,-.374,.532),(.924,-.540,.569))]
    opening=[V(x(a),b,c) for a,b,c in ((.971,-.792,.306),(1.013,-.524,.303),(.994,-.457,.460),(.959,-.635,.408))]
    aperture_shell('Foot · porcelain side window frame '+side,window_rim,opening,foot_normal,white,foot,.084,.039)
    stamped('Foot · charcoal pocket behind instep '+side,[p-foot_normal*.048 for p in opening],
            black,foot,0,.041,foot_normal)
    centre=sum(opening,V(0,0,0))*.25
    stamped('Foot · triangular recessed gold heat vent '+side,
            [centre.lerp(p,.731)-foot_normal*.030 for p in opening],brass,foot,.008,.032,foot_normal,folded=True)
    for p in (window_rim[1].lerp(opening[1],.48),window_rim[2].lerp(opening[2],.42)):
        fastener('Foot · outer window captive screw '+side,p+foot_normal*.007,foot_normal,gun,foot,.013)
    side_plate('Foot · open ankle fork outside '+side,s,[(.937,-.314,.587),(.981,-.195,.731),(1.013,-.021,.832),
          (1.005,.163,.772),(1.033,.178,.515),(1.041,.005,.353),(1.015,-.128,.373)],blue,foot,.045,.118)
    panel('Foot · cobalt external heel cover '+side,s,[(.926,-.29,.579),(1.045,-.126,.394),(1.035,.055,.176),
         (.960,.232,.155),(.927,.234,.402)],blue,foot,.039,.107)
    panel('Foot · rear exposed heel split '+side,s,[(.532,.275,.362),(.716,.32,.391),(.921,.251,.372),
          (.953,.261,.164),(.820,.353,.134),(.563,.343,.159)],return_white,foot,-.039,.092)
    panel('Foot · blue rear fork collar '+side,s,[(.529,.315,.319),(.628,.361,.392),(.707,.361,.324),
          (.707,.395,.152),(.629,.402,.113),(.550,.361,.152)],blue,foot,-.026,.064)
    panel('Foot · stepped toe root porcelain lip '+side,s,[(.591,-.723,.305),(.687,-.733,.357),(.748,-.672,.374),
          (.739,-.818,.267),(.673,-.830,.215),(.586,-.802,.228)],return_white,foot,.022,.054)
    for i in range(3):
        shaft('Foot · outsole front tread '+side,[V(x(.562+i*.178),-.981,.083),V(x(.563+i*.177),-1.092,.086)],.015,dark,toe,10)
    section='knee'

for joint,size in [('knee',.091),('elbow',.064)]:
    section='knee' if joint=='knee' else 'forearm'
    for side in ('R','L'):
        a=anchors['Hydraulic_A_'+joint+'_'+side]
        b=anchors['Hydraulic_B_'+joint+'_'+side]
        u=(b-a).normalized(); span=(b-a).length*.67
        ram,rod=(joint+'_'+piece+'.'+side for piece in ('ram','rod'))
        socket(joint+' · thick hydraulic tube '+side,a,a+u*span,size,size*.57,gun,ram)
        socket(joint+' · machined retention shoulder '+side,a+u*span*.74,a+u*span*.98,size*1.17,size*.56,steel,ram)
        shaft(joint+' · telescoping inner piston '+side,[b,b-u*span],size*.43,steel,rod,20)
        for i in range(4):
            q=a+u*(.051+i*.026)
            socket(joint+' · heat relief ring '+side,q,q+u*.014,size*1.028,size*.90,dark,ram)

section='backpack'
casting('Pack · stepped central airframe',[(0,.810,4.192,.294,.239),(0,.881,4.450,.462,.315),
     (0,.921,4.823,.503,.339),(0,.919,5.199,.485,.343),(0,.893,5.489,.392,.304),
     (0,.876,5.565,.249,.260)],dark,'backpack',.59)
panel('Pack · middle ceramic spine',1,[(-.166,1.316,4.552),(0,1.361,4.443),(.166,1.316,4.552),(.209,1.348,5.142),
     (.105,1.314,5.338),(0,1.330,5.397),(-.105,1.314,5.338),(-.209,1.348,5.142)],white,'backpack',-.049,.115,folded=True)
panel('Pack · upper overlapping porcelain mount',1,[(-.183,1.274,5.280),(0,1.324,5.209),(.183,1.274,5.280),
     (.202,1.219,5.492),(0,1.237,5.570),(-.202,1.219,5.492)],return_white,'backpack',-.053,.089,folded=True)
panel('Pack · blue spine lower latch',1,[(-.190,1.241,4.467),(0,1.311,4.540),(.190,1.241,4.467),
     (.132,1.252,4.313),(0,1.274,4.194),(-.132,1.252,4.313)],blue,'backpack',-.041,.090,folded=True)
vent_frame('Pack · forward bulkhead service opening',[V(-.279,.569,5.272),V(.279,.569,5.272),
      V(.246,.544,4.577),V(-.246,.544,4.577)],(0,-1,0),gun,'backpack',steel,rows=6)
for i in range(4):
    outlet=anchors['Thruster_'+str(i)]
    x,y,z=outlet
    start=outlet-V(0,.43,0)
    seat=outlet-V(0,.089,0)
    socket('Pack · turbine thrust case '+str(i+1),start,seat,.245,.179,blue_dark,'backpack',1.14)
    socket('Pack · hot bell sleeve '+str(i+1),seat-V(0,.13,0),outlet-V(0,.025,0),.221,.157,steel,'backpack',1.135)
    socket('Pack · heat resistant throat '+str(i+1),seat-V(0,.063,0),outlet-V(0,.048,0),.170,.117,black,'backpack')
    socket('Pack · recessed oxide ring '+str(i+1),outlet-V(0,.081,0),outlet-V(0,.061,0),.16,.130,ruby,'backpack')
    optics('Pack · rear turbine emitter '+str(i+1),outlet-V(0,.135,0),(0,1,0),.185,'backpack')
    # Stamped armour breaks around the circular exhaust flange, away from the jet axis.
    for start_angle in (-.31,1.84,3.91):
        arc=[outlet+V(.254*math.cos(start_angle+j*.22),-.131,.254*math.sin(start_angle+j*.22)) for j in range(6)]
        shaft('Pack · segmented ceramic flange '+str(i+1),arc,[.022,.032,.037,.035,.030,.021],
              white,'backpack',8)
    s=-1 if x<0 else 1
    shaft('Pack · feed casing '+str(i+1),curved_route(V(x-s*.179,1.214,z+.089),V(x-s*.378,1.098,z+.135),
            V(x-s*.240,1.004,z-.277),V(x-s*.040,1.152,z-.251),10),.039,brass,'backpack',12)
    for a in (-.92,.24,1.37):
        fastener('Pack · bell captive screw '+str(i+1),outlet+V(.223*math.cos(a),-.044,.223*math.sin(a)),
                 (0,1,0),gun,'backpack',.020)
for s in (-1,1):
    panel('Pack · separate porcelain circuit lid',s,[(.232,1.274,5.479),(.389,1.227,5.566),(.561,1.282,5.456),
          (.613,1.283,5.259),(.506,1.297,5.304),(.333,1.328,5.378)],white,'backpack',-.052,.094,folded=True)
    panel('Pack · folded blue side rail',s,[(.478,1.210,5.500),(.578,1.226,5.605),(.676,1.207,5.441),
          (.653,1.216,5.037),(.555,1.198,4.916),(.602,1.178,5.272)],blue,'backpack',-.043,.081)
    wire_bundle('Pack · rear service harness',[(s*.285,1.175,5.365),(s*.451,1.283,5.197),
          (s*.463,1.390,4.660),(s*.278,1.282,4.388)],(s*.028,.012,0),'backpack',(0,1,0))
    vent_frame('Pack · lower lateral heat outlet',[V(s*.184,1.307,4.536),V(s*.368,1.256,4.558),
          V(s*.335,1.253,4.386),V(s*.170,1.286,4.352)],(s*.10,1,0),blue_dark,'backpack',steel,rows=3)

def wing_fabric(name, pin, scallop, material, owner, bend):
    """A curved membrane between a rib apex and a tensioned trailing edge."""
    radial=8
    span=len(scallop)
    sheet=[]
    for i in range(radial+1):
        t=i/radial
        for j,p in enumerate(scallop):
            base=pin.lerp(p,.021+.979*t)
            sag=math.sin(math.pi*t) * math.sin(math.pi*j/(span-1)) * bend
            sheet.append(base+V(0,sag,0))
    count=len(sheet)
    verts=[p-V(0,.016,0) for p in sheet]+[p+V(0,.016,0) for p in sheet]
    faces=[]
    for i in range(radial):
        for j in range(span-1):
            a=i*span+j
            faces.extend(((a,a+1,a+span+1,a+span),(a+count,a+span+count,a+span+1+count,a+1+count)))
    rim=list(range(span))+[i*span+span-1 for i in range(1,radial+1)]
    rim+=list(range(count-2,count-span-1,-1))+[i*span for i in range(radial-1,0,-1)]
    for a,b in zip(rim,rim[1:]+rim[:1]):
        faces.append((a,b,b+count,a+count))
    return solid(name,verts,faces,material,owner,True)

section='wings'
for s,side in [(-1,'R'),(1,'L')]:
    sf=lambda x,y,z:V(s*x,y,z)
    for tier in ('upper','lower'):
        owner='wing_'+tier+'.'+side
        root=joints[owner][0]
        top=tier=='upper'
        pin=sf(1.495,1.17,6.692) if top else sf(1.224,1.17,5.243)
        tip=sf(3.08,2.71,8.12) if top else sf(3.122,2.90,4.76)
        if top:
            mid=sf(2.080,2.13,6.702)
        else:
            tail=sf(2.197,2.45,3.72)
            tail_rib=curved_route(pin,pin.lerp(tail,.31)+V(0,.019,.026),
                    pin.lerp(tail,.73)+V(0,.018,-.017),tail,20)
            # Stop the fabric on the rib so the trailing end remains a narrow mechanical spur.
            mid=tail_rib[13]
        inner=sf(1.512,1.768,5.590) if top else sf(1.498,1.693,4.115)
        low=sf(.908,1.130,5.179) if top else sf(.895,1.176,4.31)
        edge_a=curved_route(tip, sf(2.46,2.57,7.703) if top else sf(2.862,2.684,4.691),
                            sf(1.928,2.238,6.936) if top else sf(2.278,2.225,4.557),mid,18)
        edge_b=curved_route(mid, sf(1.774,2.091,6.692) if top else sf(1.920,1.948,4.425),
                            sf(1.555,1.864,6.025) if top else sf(1.670,1.807,4.446),inner,15)
        edge_c=curved_route(inner, inner.lerp(low,.43)+V(0,.015,.15),inner.lerp(low,.67)+V(0,.02,.14),low,11)
        wing_fabric('Wing '+tier+' · outer ivory membrane '+side,pin,edge_a,fabric,owner,.111 if top else .070)
        wing_fabric('Wing '+tier+' · inner ivory membrane '+side,pin,edge_b,fabric,owner,.078)
        wing_fabric('Wing '+tier+' · folded root material '+side,pin,edge_c,fabric_dark,owner,.032)
        spar=curved_route(root,sf(.829,1.181,5.482 if top else 4.769),pin-V(s*.205,.058,.201 if top else .077),pin,10)
        shaft('Wing '+tier+' · articulated root spar '+side,spar,[.119-i*.003 for i in range(11)],blue_dark,owner,10)
        lead=curved_route(pin,pin.lerp(tip,.27)+V(s*.035,-.081,.105),pin.lerp(tip,.71)+V(0,-.065,.076),tip,16)
        leading_radii=[.096*(1-i/17)**.73+.008 for i in range(17)]
        if not top:
            leading_radii[-2:]=(.014,.004)
        shaft('Wing '+tier+' · tapered cobalt leading spar '+side,lead,leading_radii,blue,owner,12)
        for j,end in enumerate((mid,inner,low)):
            if not top and j==0:
                radii=[.048*(1-i/20)**.84+.003 for i in range(21)]
                # Pitch the exposed end around the membrane junction, as a single narrow fitting.
                lowered=Matrix.Rotation(math.radians(-19),3,'X')
                pitched_rib=tail_rib[:13]+[mid+lowered@(p-mid) for p in tail_rib[13:]]
                shaft('Wing lower · narrow trailing spar '+side,pitched_rib,radii,blue,owner,10)
                stem=tail_rib[12]
                shoulder=tail_rib[16]
                axis=(tail-stem).normalized()
                edge=V(0,-axis.z,axis.y).normalized()
                contour=[stem-edge*.026,stem+edge*.026,shoulder+edge*.031,tail,shoulder-edge*.024]
                stamped('Wing lower · tapered tail spur '+side,[mid+lowered@(p-mid) for p in contour],
                        blue_dark,owner,.013,.024,lowered@V(s,-.12,.02),folded=True)
                continue
            route=curved_route(pin,pin.lerp(end,.30)-V(0,.034,0),pin.lerp(end,.68)-V(0,.013,-.07),end,11)
            rib_radii=[.050*(1-i/12)+.010 for i in range(12)]
            shaft('Wing '+tier+' · dividing aerofoil rib '+side+' '+str(j+1),route,
                  rib_radii,blue if j<2 else blue_dark,owner,10)
        shaft('Wing '+tier+' · folded membrane hem '+side,edge_a+edge_b[1:]+edge_c[1:],.012,fabric_dark,owner,8)
        socket('Wing '+tier+' · pack attachment flange '+side,root-V(0,.168,0),root+V(0,.067,0),.186,.116,gun,owner)
        socket('Wing '+tier+' · guarded main pivot '+side,root+V(0,.038,0),root+V(0,.168,0),.149,.11,steel,owner)
        socket('Wing '+tier+' · gold cam collar '+side,pin-V(0,.144,0),pin-V(0,.065,0),.133,.079,gold,owner)
        socket('Wing '+tier+' · split blind hub cap '+side,pin+V(0,.071,0),pin+V(0,.148,0),.112,.079,steel,owner)
        fastener('Wing '+tier+' · lock journal '+side,pin-V(0,.151,0),(0,-1,0),gun,owner,.076)
        hinge=pin.lerp(root,.56)
        shaft('Wing '+tier+' · piston cylinder '+side,[root+V(0,.152,-.132),hinge+V(0,.117,-.15)],.058,gun,owner)
        shaft('Wing '+tier+' · slotted chrome rod '+side,[hinge+V(0,.117,-.15),pin+V(0,.105,-.17)],.028,steel,owner)
        flex=curved_route(root+V(0,.103,-.098),root+V(s*.163,.253,.142),
            hinge+V(s*.075,.124,-.013),pin+V(0,.105,-.083),9)
        clipped_line('Wing '+tier+' · hinge return line '+side,flex,.018,brass,owner,5)
        # The forged cuff overlaps the first segment of the spar, then tapers away from the membrane.
        collar=pin.lerp(root,.25)
        tangent=(pin-collar).normalized()
        normal=tangent.cross(V(0,-1,0))
        lip=pin+V(0,-.078,0)
        stamped('Wing '+tier+' · lapped axle saddle '+side,[collar+normal*.075-V(0,.10,0),
                lip+normal*.147-tangent*.085,lip+normal*.105+tangent*.20,lip-normal*.020+tangent*.19,
                lip-normal*.146+tangent*.12,lip-normal*.131-tangent*.051,collar-normal*.041-V(0,.102,0)],
           blue,owner,.035,.069)
        socket('Wing '+tier+' · radial hinge plug '+side,hinge-V(0,.115,0),hinge-V(0,.085,0),.071,.038,brass,owner)
        fastener('Wing '+tier+' · face plate screw '+side,lip+normal*.098+tangent*.088,(0,-1,0),steel,owner,.016)
        for p in lead[2:10:3]:
            fastener('Wing '+tier+' · spar rivet '+side,p-V(0,.080,0),(0,-1,0),steel,owner,.015)

section='launcher'
owner='rifle.R'
muzzle=anchors['Rifle_muzzle']
breech=anchors['Rifle_breech']
axis=(muzzle-breech).normalized()
length=(muzzle-breech).length
side_axis=V(1,0,0)
top_axis=axis.cross(side_axis).normalized()
def rifle(t, x=0, e=0):
    return breech+axis*t+side_axis*x+top_axis*e

shaft('Rifle · receiver and structural core',[rifle(-.89),rifle(-.52),rifle(.075),rifle(.28)],
      [.103,.223,.207,.149],gun,owner,12)
for s in (-1,1):
    rim=[rifle(t,s*x,h) for t,x,h in [(-.82,.08,.06),(-.63,.21,.145),(.13,.218,.124),(.363,.162,.065),
         (.27,.143,-.116),(-.572,.197,-.135),(-.78,.11,-.064)]]
    stamped('Rifle · fitted receiver casing '+str(s),rim,gun,owner,.029,.086,(s,0,0))
    rail=[rifle(t,s*x,h) for t,x,h in [(-.77,.113,.088),(-.57,.211,.162),(-.10,.225,.150),(.165,.213,.12),
          (.162,.231,.065),(-.034,.247,.081),(-.554,.235,.095),(-.70,.166,.048)]]
    stamped('Rifle · separate enameled upper receiver cover '+str(s),rail,blue_dark,owner,.025,.056,(s,0,0))
    for k in range(5):
        offset=-.53+k*.133
        shaft('Rifle · angled receiver vent '+str(s),[rifle(offset,s*.212,.13),rifle(offset+.058,s*.222,-.058)],.023,black,owner,10)
    for t in (-.645,.03,.213):
        fastener('Rifle · receiver hex pin '+str(s),rifle(t,s*.231,.065),(s,0,0),steel,owner,.027)
    shaft('Rifle · heat exchange channel '+str(s),[rifle(.19,s*.099,.081),rifle(.79,s*.096,.082),rifle(1.11,s*.091,.055)],
        [.059,.061,.045],feed,owner,18)
    for t in (.46,.55,.75,.85):
        socket('Rifle · finned heat exchanger block',rifle(t,s*.112,.091),rifle(t+.027,s*.112,.091),.075,.053,feed,owner)
    socket('Rifle · forward conduit collet '+str(s),rifle(.92,s*.098,.056),rifle(1.039,s*.098,.056),.079,.062,steel,owner)
shaft('Rifle · exposed breech chamber',[rifle(.226),rifle(.91),rifle(1.118)],[.157,.169,.143],feed,owner,24)
for start,end,outer,inner,mat,label in [
    (.14,.30,.201,.112,steel,'breech coupler'),(.34,.412,.188,.171,gun,'seal band'),
    (.61,.695,.191,.175,gun,'chamber strap'),(.947,1.067,.207,.142,steel,'shroud lock'),
    (1.053,1.565,.242,.173,gun,'tapered ceramic-lined shroud'),
    (1.535,1.621,.245,.169,steel,'forward retaining band'),
    (1.63,length-.224,.127,.078,black,'clear exposed inner barrel'),
    (length-.355,length-.086,.212,.149,gun,'muzzle brake housing'),
    (length-.095,length-.006,.176,.082,steel,'stepped muzzle throat')]:
    socket('Rifle · '+label,rifle(start),rifle(end),outer,inner,mat,owner,1.04 if end>length-.102 else 1)
for s in (-1,1):
    for i,t in enumerate((1.195,1.365,1.518,2.09)):
        if t>length-.275:
            continue
        fastener('Rifle · heatsink wall latch '+str(i),rifle(t,s*.236,.021),(s,0,0),steel,owner,.030)
    shaft('Rifle · long forward guide '+str(s),[rifle(1.49,s*.112,-.083),rifle(length-.254,s*.109,-.068)],.029,steel,owner,12)
    tapped=[rifle(t,s*x,h) for t,x,h in [(1.072,.189,.117),(1.255,.227,.108),(1.472,.230,.050),
            (1.506,.226,-.057),(1.406,.234,-.096),(1.151,.216,-.075),(1.077,.191,-.024)]]
    stamped('Rifle · maintenance side cover '+str(s),tapped,blue_dark,owner,.019,.051,(s,0,0))
    for t in (1.136,1.458):
        fastener('Rifle · maintenance cover captive screw',rifle(t,s*.243,.028),(s,0,0),brass,owner,.021)
shaft('Rifle · insulated finger grip',[rifle(-.695,0,-.01),rifle(-.61,0,-.144),rifle(-.442,0,-.18)],.077,rubber,owner,16)
shaft('Rifle · trigger guard',[rifle(-.595,0,-.013),rifle(-.553,0,-.211),rifle(-.332,0,-.253),rifle(-.224,0,-.10)],
      .024,gun,owner,12)
shaft('Rifle · barrel axis sight',[rifle(-.485,0,.204),rifle(-.097,0,.215),rifle(.07,0,.192)],.055,gun,owner,20)
socket('Rifle · inset sight lens rim',rifle(.03,0,.192),rifle(.102,0,.191),.063,.042,steel,owner)
shaft('Rifle · cyan glass fibre',[rifle(.067,0,.192),rifle(.086,0,.192)],.037,cy,owner,14)

def shell_slice(mesh, cuts):
    bm=bmesh.new()
    bm.from_mesh(mesh)
    for point,axis,keep_positive in cuts:
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts,*bm.edges,*bm.faces],
            plane_co=point,plane_no=axis,dist=.00008,
            clear_inner=keep_positive,clear_outer=not keep_positive)
        rim=[edge for edge in bm.edges if edge.is_boundary]
        if rim:
            bmesh.ops.holes_fill(bm,edges=rim)
    bm.verts.index_update()
    verts=[vert.co.copy() for vert in bm.verts]
    faces=[tuple(vert.index for vert in face.verts) for face in bm.faces]
    smoothed=[face.smooth for face in bm.faces]
    bm.free()
    return verts,faces,smoothed

def split_armor(plate, point, axis, gap):
    """Separate the plates by a machined gap, with a recessed tongue behind it."""
    name=plate.name
    source=plate.data
    material=source.materials[0]
    owner=plate.vertex_groups[0].name
    outward=stamped_axes.pop(plate)
    axis=axis.normalized()
    joint=axis*(gap*.5)
    upper=shell_slice(source,[(point+joint,axis,True)])
    lower=shell_slice(source,[(point-joint,axis,False)])
    assert upper[1] and lower[1],name
    for ending,(verts,faces,smoothed) in (('upper shell',upper),('lower shell',lower)):
        half=solid(name+' · '+ending,verts,faces,material,owner)
        stamped_axes[half]=outward
        for face,smooth in zip(half.data.polygons,smoothed):
            face.use_smooth=smooth
    verts,faces,_=shell_slice(source,[(point-joint*1.55,axis,True),(point+joint*1.55,axis,False)])
    assert faces,name
    solid(name+' · recessed spline',[p-outward*.017 for p in verts],faces,gun,owner)
    parts.remove(plate)
    bpy.data.objects.remove(plate,do_unlink=True)
    bpy.data.meshes.remove(source)

seam_layouts=(
    ('Helmet · pale cheek return',(.227,-.211,5.995),(.32,0,.95),.010),
    ('Thorax · main cambered porcelain',(.405,-.59,5.263),(.31,0,.95),.019),
    ('Shoulder · overlapping ceramic crown',(1.218,-.455,5.619),(-.25,0,.97),.014),
    ('Shoulder · ceramic lateral overhang',(1.515,.092,5.698),(0,.61,.79),.014),
    ('Upper arm · bent porcelain shroud',(1.229,-.28,4.890),(.27,0,.96),.013),
    ('Forearm · tapered ivory vane',(1.36,-.32,3.800),(-.38,0,.92),.015),
    ('Forearm · wrist-side ceramic wrap',(1.589,.02,3.766),(0,-.32,.95),.013),
    ('Skirt · upper porcelain panel',(.591,-.488,3.623),(.71,0,.71),.012),
    ('Thigh · pale medial plate',(.597,-.35,3.172),(-.49,0,.87),.014),
    ('Thigh · hinge cover on outer face',(.90,.03,2.893),(0,-.51,.87),.013),
    ('Shin · inset ivory descending guard',(.694,-.44,1.783),(.55,0,.83),.017),
    ('Shin · white side deflector',(1.047,.025,1.337),(0,-.55,.83),.013),
    ('Foot · instep pearl cowling',(.757,-.563,.400),(0,.80,.60),.015),
    ('Pack · middle ceramic spine',(0,1.32,4.93),(.12,0,.99),.012),
)
for plate in tuple(stamped_axes):
    for label,position,normal,gap in seam_layouts:
        if plate.name.startswith(label):
            side=1 if sum(v.co.x for v in plate.data.vertices)>=0 else -1
            section=plate['station']
            split_armor(plate,V(side*position[0],*position[1:]),V(side*normal[0],*normal[1:]),gap)
            break

# Calibrate the front silhouette around the original hip, knee and shoe heights.
# Translate the real pivots along with their armor, keeping the authored rotation axes.
def leg_shift(z):
    if z>=3.67:
        return 0
    if z>=2.22:
        return (3.67-z)*.22/1.45
    return .22+min(1,(2.22-z)/1.49)*.225

leg_pivots={name:leg_shift(head.z)*(-1 if name.endswith('.R') else 1)
            for name,(head,_) in joints.items() if name.split('.')[0] in
            ('thigh','shin','ankle','foot','toe','knee_ram','knee_rod')}
leg_anchors={}
for name in anchors:
    anchor=bpy.data.objects[name]
    if anchor.parent_bone in leg_pivots:
        matrix=anchor.matrix_world.copy()
        matrix.translation.x+=leg_shift(matrix.translation.z)*(-1 if name.endswith('_R') else 1)
        leg_anchors[name]=matrix
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name,shift in leg_pivots.items():
    bone=rig.data.edit_bones[name]
    offset=rig_space.to_3x3() @ V(shift,0,0)
    bone.head+=offset
    bone.tail+=offset
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()
for name,matrix in leg_anchors.items():
    bpy.data.objects[name].matrix_world=matrix
for part in parts:
    bone=part.vertex_groups[0].name
    if bone not in leg_pivots:
        continue
    s=-1 if bone.endswith('.R') else 1
    foot=part['station']=='foot'
    centre=joints['foot'+bone[-2:]][0].x if foot else 0
    for vertex in part.data.vertices:
        p=vertex.co
        width_delta=(p.x-centre)*.34 if foot else 0
        p.x+=s*leg_shift(p.z)+width_delta
    part.data.update()
bpy.context.view_layer.update()

# Wear follows the bevel and the cut edges, leaving the middle of the enamel comparatively clean.
def edge_abrasion(plate, outward, rng):
    mesh=plate.data
    adjacent=defaultdict(list)
    for face in mesh.polygons:
        for edge in face.edge_keys:
            adjacent[tuple(sorted(edge))].append(face)
    edges=[]
    for (i,j),pair in adjacent.items():
        if len(pair)!=2 or pair[0].normal.dot(pair[1].normal)>.93:
            continue
        face=max(pair,key=lambda f:f.normal.dot(outward))
        a,b=(mesh.vertices[k].co for k in (i,j))
        if face.normal.dot(outward)>.43 and (b-a).length>.049:
            edges.append((a,b,face))
    surface={prime:([],[]),steel_wear:([],[])}
    if not edges:
        return
    shell=BVHTree.FromPolygons([v.co for v in mesh.vertices],[tuple(f.vertices) for f in mesh.polygons])
    samples=rng.sample(edges,min(len(edges),rng.randint(6,11)))
    for a,b,face in samples:
        along=(b-a).normalized()
        inside=face.center-a.lerp(b,.5)
        inside-=inside.project(along)+inside.project(face.normal)
        if inside.length<.005:
            continue
        width=min(inside.length*.27,rng.uniform(.007,.024))
        across=inside.normalized()
        length=min((b-a).length*.31,rng.uniform(.024,.078))
        root=a.lerp(b,rng.choice((.23,.36,.66,.78)))
        shapes=[(prime,1,0,.0014)]
        if rng.random()<.58:
            shapes.extend(((steel_wear,.39,.070,.00245),(prime,.24,.91,.0014)))
        for material,scale,shift,offset in shapes:
            verts,faces=surface[material]
            shape=[(-.5,.12),(-.24,.054),(.061,.15),(.49,.31),(.22,1),(-.16,.66)]
            face_verts=[]
            for t,v in shape:
                p=root+along*(length*(t*scale+shift))+across*(width*(v*scale+.11))
                hit,normal,_,_=shell.ray_cast(p+face.normal*.014,-face.normal,.028)
                if hit is not None and normal.dot(face.normal)>.83:
                    face_verts.append(hit+face.normal*offset)
            if len(face_verts)!=len(shape):
                continue
            if along.cross(across).dot(face.normal)<0:
                face_verts.reverse()
            faces.append(tuple(range(len(verts),len(verts)+len(face_verts))))
            verts.extend(face_verts)
    for material,(verts,faces) in surface.items():
        if faces:
            solid(plate.name+' · '+('exposed primer' if material==prime else 'bare bevel flecks'),
                  verts,faces,material,plate.vertex_groups[0].name)

rng=random.Random(86)
worn_panels=('upper shell','lower shell','crown lamella','porcelain','ceramic rib',
             'ivory overlap','side deflector','separate tapered talon','toe root porcelain lip')
for plate,outward in tuple(stamped_axes.items()):
    if plate.data.materials[0] in (white,return_white,blue) and any(key in plate.name for key in worn_panels):
        section=plate['station']
        edge_abrasion(plate,outward,rng)

# Put the actual rigid components in named collections in the editable source.
focus_parts = defaultdict(list)
collections = {}
part_codes = ['01-head','02-neck','03-chest','04-shoulder','05-upperarm','06-forearm',
              '07-hand','08-waist','09-pelvis','10-thigh','11-knee','12-shin','13-foot',
              '14-rig','15-pack','16-rifle']
def part_code(part):
    topic=part['station']
    owner=part.vertex_groups[0].name
    if topic=='chest':
        return '04-shoulder' if owner.startswith('shoulder.') else '03-chest'
    if topic=='forearm':
        if owner.startswith('hand.'):
            return '07-hand'
        return '05-upperarm' if owner.startswith('upperarm.') else '06-forearm'
    if topic=='knee':
        if part.name.startswith('Thigh'):
            return '10-thigh'
        return '12-shin' if part.name.startswith('Shin') else '11-knee'
    return {'head':'01-head','neck':'02-neck','waist':'08-waist','pelvis':'09-pelvis',
            'foot':'13-foot','backpack':'15-pack','launcher':'16-rifle','wings':'14-rig'}[topic]

for part in parts:
    topic=part['station']
    key=part_code(part)
    material=part.data.materials[0]
    if material in finish_strength:
        paint_patina(part.data,material)
    if key not in collections:
        collection=bpy.data.collections.new(key)
        scene.collection.children.link(collection)
        collections[key]=collection
    collections[key].objects.link(part)
    scene.collection.objects.unlink(part)
    part.parent=rig
    binding=part.modifiers.new('Rigid mechanical binding','ARMATURE')
    binding.object=rig
    focus_parts[topic].extend(v.co.copy() for v in part.data.vertices)
    region=part.data.attributes.new('workshop_region','INT','FACE')
    region_id=part_codes.index(key)
    for entry in region.data:
        entry.value=region_id

armored_points=[v for group in focus_parts.values() for v in group]
def registration(points):
    xs, ys, zs=zip(*points)
    center=lambda vals: (min(vals)+max(vals))/2
    span=lambda vals: max(vals)-min(vals)
    return {'target':[round(k,3) for k in (center(xs),center(zs),-center(ys))],
            'size':[round(k,3) for k in (span(xs),span(zs),span(ys))]}

focus={topic:registration(focus_parts[topic]) for topic in ('chest','waist','forearm','knee','launcher','backpack','wings')}
focus['head']=registration(focus_parts['head']+focus_parts['neck'])
focus['waist']=registration(focus_parts['waist']+focus_parts['pelvis'])
focus['knee']=registration(focus_parts['knee']+focus_parts['foot'])
focus['full']=registration(armored_points)
rig['artRevision']=REVISION
rig['preferred_studio_yaw']=STUDIO_YAW
scene['project_design']='项目四视图及分件设定'
scene.render.fps=24
source_path=OUT/'纯白骑士.blend'
# Choose the authored Idle start for initial inspection in Blender.
rig.animation_data.action=game_clips['Idle']
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(source_path))
rig.animation_data.action=None
for bone in rig.pose.bones:
    bone.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()

# One skinned-mesh scene node with separate material ranges per finish.
bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.object.join()
body=bpy.context.view_layer.objects.active
body.name='White_Knight_reassembled_armor'
for name in anchors:
    bpy.data.objects[name].select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active=rig

def export(path):
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,
       export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,
       export_def_bones=True,export_cameras=False,export_lights=False,export_extras=True)

game=OUT/'weissritter.glb'
export(game)

# The hangar's isolate control selects material ranges with a part prefix.
# Split by regions only in the hangar, where there is one model on screen.
studio_finishes={}
regions=body.data.attributes['workshop_region']
for face,region in zip(body.data.polygons,regions.data):
    key=(face.material_index,region.value)
    if key not in studio_finishes:
        finish=body.data.materials[key[0]].copy()
        finish.name='Fitting '+part_codes[key[1]]+' '+finish.name
        studio_finishes[key]=len(body.data.materials)
        body.data.materials.append(finish)
    face.material_index=studio_finishes[key]

# Prepare exhibition aliases and a service spread in the same bone coordinates.
# Move structural groups out along their real attachment axes.
for motion,clip in [('Standby','Idle'),('Flight','Dash'),('Action','Attack'),('Service','Guard')]:
    game_clips[clip].name=motion
for retired in ('Run','Brake','Ultimate'):
    bpy.data.actions.remove(game_clips[retired],do_unlink=True)
assembly=bpy.data.actions.new('Assembly')
rig.animation_data.action=assembly
offsets={'pelvis':V(0,0,.96),'head':V(0,0,1.20),'neck':V(0,.07,.60),'backpack':V(0,1.25,.16),
         'spine':V(0,0,.66),'waist':V(0,0,.25),'rifle.R':V(-.59,-.87,.13)}
for s,side in [(-1,'R'),(1,'L')]:
    for group,offset in {'upperarm':V(s*.83,0,-.05),'shoulder':V(s*.63,.20,.39),
         'forearm':V(s*.29,-.25,-.18),'hand':V(s*.17,-.19,-.13),
         'thigh':V(s*.69,0,-.30),'shin':V(0,-.29,-.30),'foot':V(0,-.32,-.16),
         'wing_lower':V(s*.41,.42,-.26),'wing_upper':V(s*.43,.33,.54),
         'skirt':V(s*.36,-.37,0),'hip_side':V(s*.43,.03,0),'hip_rear':V(s*.22,.41,0)}.items():
        offsets[group+'.'+side]=offset
for frame,fraction in ((1,0),(8,0),(47,1),(78,1)):
    for pose in rig.pose.bones:
        world_component=offsets.get(pose.name,V(0,0,0))*fraction
        pose.location=pose.bone.matrix_local.to_3x3().inverted()@world_component
        pose.rotation_mode='QUATERNION'
        pose.rotation_quaternion=(1,0,0,0)
        pose.keyframe_insert('location',frame=frame,group=pose.name)
        pose.keyframe_insert('rotation_quaternion',frame=frame,group=pose.name)
rig.animation_data.action=None
for pose in rig.pose.bones:
    pose.matrix_basis=Matrix.Identity(4)
bpy.context.view_layer.update()
showroom=OUT/'showroom.glb'
export(showroom)
rev=hashlib.sha256(showroom.read_bytes()).hexdigest()[:12]
rifle_axes=[[round(p.x,7),round(p.z,7),round(-p.y,7)] for p in (axis,top_axis,axis.cross(top_axis))]
registration_data={'revision':rev,'yaw':STUDIO_YAW,'focus':focus,'rifleAxes':rifle_axes}
(OUT/'registration.json').write_text(json.dumps(registration_data,ensure_ascii=False,indent=2)+'\n')
print('REFIT',json.dumps({'parts':len(parts),'bounds':focus['full'],'bones':len(rig.data.bones),'sizes':[game.stat().st_size,showroom.stat().st_size],
     'triangles':sum(len(p.vertices)-2 for p in body.data.polygons),'showroom':rev}),flush=True)
