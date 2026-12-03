# Build public soldier.glb from the Mixamo "Basic Shooter Pack" (X Bot + rifle animations).
# Run:  blender -b -P scripts/build-soldier-glb.py -- <pack dir> <out.glb>
# Each animation FBX is imported, its action renamed to a short clip id and kept on the X Bot armature;
# then the X Bot mesh + skeleton + every clip export as one GLB (compress after with compress-models.ps1).
import bpy, sys, os

argv = sys.argv[sys.argv.index('--') + 1:]
pack, out = argv[0], argv[1]

CLIPS = {
    'rifle aiming idle': 'idle',
    'firing rifle': 'fire',
    'reloading': 'reload',
    'hit reaction': 'hit',
    'toss grenade': 'grenade',
    'walking': 'walk',
    'rifle run': 'run',
    'walking backwards': 'walkBack',
    'run backwards': 'runBack',
    'strafe left': 'strafeL',
    'strafe right': 'strafeR',
    'turn left': 'turnL',
    'turning right 45 degrees': 'turnR',
    'rifle jump': 'jump',
}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=os.path.join(pack, 'X Bot.fbx'), automatic_bone_orientation=False)
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
base_objs = set(bpy.context.scene.objects)
# the X Bot file carries a T-pose action: drop it
if arm.animation_data and arm.animation_data.action:
    bpy.data.actions.remove(arm.animation_data.action)
arm.animation_data_create()

kept = []
for fname, clip in CLIPS.items():
    path = os.path.join(pack, fname + '.fbx')
    if not os.path.exists(path):
        print('missing', path)
        continue
    before = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    new = [a for a in bpy.data.actions if a not in before]
    if not new:
        print('no action in', fname)
    else:
        act = new[0]
        act.name = clip
        act.use_fake_user = True
        kept.append(act)
        for extra in new[1:]:
            bpy.data.actions.remove(extra)
    # delete everything that came with the animation file
    for o in list(bpy.context.scene.objects):
        if o not in base_objs:
            bpy.data.objects.remove(o, do_unlink=True)

# one NLA track per clip so the exporter writes each as its own animation
for act in kept:
    tr = arm.animation_data.nla_tracks.new()
    tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act)
    tr.mute = True
arm.animation_data.action = None
for o in bpy.context.scene.objects:
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_animations=True,
    export_animation_mode='NLA_TRACKS',
    export_force_sampling=True,
    export_optimize_animation_size=True,
    export_def_bones=True,
    export_yup=True,
)
print('EXPORTED', out, [a.name for a in kept])
