"""Blender 4.4 • original parked display props. Run in background with --factory-startup."""
import bpy
from math import sin, cos, tau
from mathutils import Vector
from pathlib import Path

out = Path(__file__).resolve().parents[1] / 'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

def finish(name, rgb, metal, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    m.diffuse_color = b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    return m

rubber = finish('Carbon rubber', (.013,.016,.021), .035,.77)
alloy = finish('Satin porcelain', (.55,.58,.60), .48,.32)
chrome = finish('Turned metal', (.54,.60,.64), .94,.17)
oxide = finish('Gunmetal grey', (.064,.082,.103), .65,.39)
orange = finish('Saffron paint', (.98,.237,.014), .22,.38)
parts = []

def add(name, points, faces, mat, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.materials.append(mat)
    for p in data.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    parts.append(obj)

def lathe(name, a, b, profile, mat, count=24):
    # Profile measured along the axis. Adjacent rings make small rounded edges.
    w = (Vector(b)-Vector(a)).normalized()
    u = w.orthogonal().normalized()
    v = w.cross(u)
    pts, faces = [], []
    for k,(d,r) in enumerate(profile):
        for i in range(count):
            angle = tau*i/count
            pts.append(Vector(a)+w*d+(u*cos(angle)+v*sin(angle))*r)
            if k:
                j = (k-1)*count+i
                n = (k-1)*count+(i+1)%count
                faces.append((j,n,n+count,j+count))
    add(name, pts, faces, mat)

def rod(a,b,r,mat=alloy,n=12):
    h = (Vector(a)-Vector(b)).length
    bevel = min(.12*r,h*.18)
    lathe('Bevel',a,b,[(0,.001),(0,.88*r),(bevel,r),(h-bevel,r),(h,.88*r),(h,.001)],mat,n)

def build(front):
    parts.clear()
    r = .355 if front else .459
    def hub(prof,mat):
        lathe('Wheel',(0,0,r),(1,0,r),[(d*r,t*r) for d,t in prof],mat,48)
    # Section of one sidewall, shoulder, and crown with two recessed grooves.
    half = [(-.235,.51),(-.268,.54),(-.298,.64),(-.299,.75),(-.263,.87),
            (-.213,.956),(-.177,.984),(-.151,.99),(-.141,.967),(-.126,.967),
            (-.114,.994),(-.056,1),(-.035,1),(-.028,.974),(-.01,.974)]
    hub(half+[(-x,y) for x,y in reversed(half)]+[half[0]],rubber)
    hub([(-.253,.001),(-.253,.43),(-.29,.466),(-.285,.55),(-.25,.573),
         (.25,.573),(.285,.55),(.29,.466),(.253,.43),(.253,.001)],alloy)
    hub([(-.34,.001),(-.34,.129),(-.31,.2),(-.27,.223),(.27,.223),(.31,.2),(.34,.129),(.34,.001)],chrome)
    for side in (-1,1):
        for i in range(10):
            a = tau*i/10
            y,z = .35*r*cos(a),r+.35*r*sin(a)
            rod((side*.247*r,y,z),(side*.266*r,y,z),.078*r,oxide,10)
        rod((side*.34*r,0,r),(side*.363*r,0,r),.1*r,oxide)
    # The visual mount leans inward. Mirror the main group for the left side.
    shift = 0 if front else -.36
    px,py = shift, .1 if front else -.15
    base = r+.394
    for s in (-1,1):
        rod((.31*r*s,0,r),(.35*r*s,0,r),.07)
        rod((.34*r*s,0,r),(.32*r*s,py,base+.03),.041)
        rod((.33*r*s,py,base),(.002,py,base),.055)
    def p(h):
        return (shift*(h-base)/(2.09-base),py,h)
    rod(p(base-.04),p(2.13),.066,chrome,24)
    rod(p(base+.24),p(2.1),.097,alloy,24)
    for z,length,radius,material in [(base,.11,.103,oxide),(base+.23,.044,.11,oxide),
            (base+.3,.042,.112,orange),(base+.55,.07,.12,alloy),(1.65,.034,.108,oxide),
            (1.86,.12,.137,chrome)]:
        rod(p(z),p(z+length),radius,material,20)
    for s in (-1,1):
        pivot = (s*.074+shift*.14,py+.307,base+.18)
        for h in (base+.07,base+.54):
            rod((p(h)[0]+s*.074,py+.048,h),pivot,.029)
        rod((pivot[0]-.044,*pivot[1:]),(pivot[0]+.044,*pivot[1:]),.052,oxide)
    rod(p(base+.498),(px,py-.73,2.062),.047,chrome)
    rod((px*.71,py-.411,1.687),(px,py-.73,2.062),.064)
    for i in range(14):
        def point(t):
            a = t/14
            return (shift*a-.115,py-.145*sin(a*3.65),base+.098+a)
        rod(point(i),point(i+1),.017,rubber,8)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = 'Nose' if front else 'Main'
    obj.data.name = obj.name + ' • parked'
    return obj

nose, main = build(True), build(False)
nose.location.y = 1.32
main.location.y = -1.32
bpy.ops.wm.save_as_mainfile(filepath=str(out/'dusk-gear.blend'),compress=True)
nose.location.y = main.location.y = 0
bpy.ops.export_scene.gltf(filepath=str(out/'dusk-gear.glb'),export_format='GLB',
    export_yup=True,export_texcoords=False,export_animations=False,export_cameras=False)
