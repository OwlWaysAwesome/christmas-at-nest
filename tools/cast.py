"""Assemble the standard glTF exports in a self-contained Blender character library."""
import bpy
from pathlib import Path
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
root=Path(__file__).resolve().parent.parent
scene=bpy.context.scene
scene.render.fps=30
scene.frame_start=1
scene.frame_end=120
scene.world=bpy.data.worlds.new("Winter studio")
scene.world.color=(.09,.135,.18)
scene.render.resolution_x=1800
scene.render.resolution_y=720
scene.render.resolution_percentage=100
all_tracks=0
models=[
 ("girl_pigtails",-1.05,0,1.64,"Wave"),
 ("boy_striped",1.03,0,1.56,"Walk"),
 ("grandpa",0,.11,1.98,"Idle"),
 ("kitten",-.26,-.88,1.15,"Walk"),
 ("fairy_spring",-2.23,.1,1.23,"Hover"),
 ("fairy_autumn",2.22,.1,1.23,"Hover"),
 ("phoenix_chick",1.72,-.76,1.08,"Fly")]
for name,x,y,scale,active in models:
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(root/'.world-check/rig-source'/f'{name}.glb'))
    rig=next(o for o in set(bpy.data.objects)-before if o.type=='ARMATURE')
    mesh=next(o for o in rig.children if o.type=='MESH')
    mesh.name=name+' skin'
    rig.name=name
    rig.scale=(scale,)*3
    rig.location=(x,y,scale*(.344 if name=='kitten' else .41 if name=='phoenix_chick' else .5)+(.51 if name.startswith('fairy') else 0))
    rig.data.display_type='STICK'
    rig.show_in_front=False
    rig.data.name=name+' bones'
    anim=rig.animation_data
    anim.action=None
    for track in anim.nla_tracks:
        strip=track.strips[0]
        strip.action.name=name+' | '+track.name
        strip.action.use_fake_user=True
        track.mute=track.name!=active
        strip.repeat=max(1,120/strip.action.frame_range.y)
        all_tracks+=1
    assert len(rig.data.bones)>=9
    assert len(mesh.vertex_groups)>=9
    assert len([t for t in anim.nla_tracks if not t.mute])==1
    print(name,len(rig.data.bones),'joints',len(anim.nla_tracks),'clips')
assert all_tracks==24
def aim(o,point):
    o.rotation_euler=(Vector(point)-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(0,-11,3.2))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=6.05
aim(scene.camera,(0,0,1))
for loc,power,color in [((-3,-5,5),500,(1,.78,.61)),((4,-2,4),310,(.7,.83,1)),((0,2,5),520,(1,.81,.59))]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    lamp=bpy.context.object
    lamp.data.energy=power
    lamp.data.size=4
    lamp.data.color=color
    aim(lamp,(0,0,.95))
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=10
        space.overlay.show_overlays=False
        space.shading.type='SOLID'
        space.shading.color_type='TEXTURE'
        space.shading.light='STUDIO'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=bpy.data.objects['girl_pigtails']
scene.frame_set(11)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Christmas Cast.blend'),compress=True)
