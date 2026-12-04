"""Polish the approved studio and export its web asset, preserving camera and identity.
Run: blender --background --python this.py -- --source input.blend --output public/studio --editable /path/to/scene.blend
"""
import bpy, json, math, argparse, sys, bmesh, shutil
from pathlib import Path
from mathutils import Vector, Matrix
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--output',required=True);p.add_argument('--editable',required=True);p.add_argument('--review-output');p.add_argument('--skip-renders',action='store_true')
args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
review=Path(args.review_output) if args.review_output else Path(args.editable).parent/'review';review.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=args.source)
s=bpy.context.scene;s.frame_set(1)

def linear(h):
 rgb=[int(h[i:i+2],16)/255 for i in (0,2,4)]
 return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)
def recolor(name,light,shadow=None):
 m=bpy.data.materials[name];m.diffuse_color=(*linear(light),1)
 ramps=[n for n in m.node_tree.nodes if n.type=='VALTORGB']
 if ramps:
  ramps[0].color_ramp.elements[0].color=(*linear(shadow or light),1)
  ramps[0].color_ramp.elements[-1].color=(*linear(light),1)
 else:
  for n in m.node_tree.nodes:
   if n.type=='EMISSION':n.inputs['Color'].default_value=(*linear(light),1)
recolor('Studio anonymous porcelain','eee8dc','a2a0af')
recolor('Studio aubergine','5d5b70','30313e')
recolor('Studio porcelain cotton','f0eadd','858898')
recolor('Studio contour','30313e')
recolor('Studio fabric seam','747888')
recolor('Studio folded metal','757889','30313e')
recolor('Studio chartreuse paper','dfddc4','b2b39b')
recolor('Studio paper','f0eadd','30313e')
recolor('ENV warm ivory wall','eee6d6')
recolor('ENV dusk diagonal shadow','9397a8')
recolor('ENV shaded window reveal','7c8399')
recolor('ENV vermilion edge','b96151')
recolor('ENV warm sill','ddd1b9')
recolor('ENV architectural seam','c6bcaa')

# A broad studio opening with a slim frame. Keep the approved camera and all
# workstation geometry; change only the isolated architectural environment.
R=s.camera.matrix_world.to_quaternion()@Vector((1,0,0));R.z=0;R.normalize()
N=Vector((R.y,-R.x,0));Z=Vector((0,0,1));C=s.camera.location-N*8;C.z=0
def room_point(x,z,depth=0):return C+R*x+Z*z+N*depth
def resize_environment(name,x,z,w,h,d,depth=0):
 ob=s.objects['ENV '+name];ob.location=room_point(x,z,depth);ob.dimensions=(w,h,d)
left,right,bottom,top=-1.91,-.50,.22,2.85
resize_environment('wall right',(right+4)/2,2,4-right,4,.16)
resize_environment('wall left',(-4+left)/2,2,left+4,4,.16)
resize_environment('wall below window',(left+right)/2,bottom/2,right-left,bottom,.16)
resize_environment('wall above window',(left+right)/2,(top+4)/2,right-left,4-top,.16)
resize_environment('left window jamb',left+.009,(bottom+top)/2,.018,top-bottom,.14,.015)
resize_environment('right window jamb',right-.009,(bottom+top)/2,.018,top-bottom,.14,.015)
resize_environment('window head',(left+right)/2,top-.009,right-left,.018,.14,.015)
resize_environment('window sill',(left+right)/2,bottom-.009,right-left+.04,.022,.19,.015)
s.objects['ENV window sill'].modifiers['Small sill edge'].width=.003
for vertex,point in zip(s.objects['ENV diagonal shade'].data.vertices,[(right,bottom),(right,2.65),(2.02,bottom)]):vertex.co=room_point(*point,.083)
for vertex,point in zip(s.objects['ENV distant painted city'].data.vertices,[(left-.35,bottom-.25),(right+.35,bottom-.25),(right+.35,top+.55),(left-.35,top+.55)]):vertex.co=room_point(*point,-.45)
window_proportions={'openingWidth':right-left,'openingHeight':top-bottom,'jambWidth':.018,'revealDepth':.14,'sillDepth':.19,'sillThickness':.022}
bpy.context.view_layer.update()

# Remove detached flat fabric marks and the crossed, zero-thickness collar panels.
removed=['Studio folded collar left','Studio folded collar right','Studio collar stand','Studio shoulder fold','Studio back fold','Studio waist fold','Studio centre pleat','Studio back yoke','Studio swept hair']
for name in removed:
 ob=s.objects.get(name)
 if ob:ob.hide_render=True
 shadow=s.objects.get('Shadow '+name)
 if shadow:shadow.hide_render=True
cloth=bpy.data.materials['Studio porcelain cotton'];char=bpy.data.collections['Studio · maker'];desk=bpy.data.collections['Studio · workstation']
# One rounded open collar ring replaces the overlapping planar pieces.
verts=[];faces=[];N=64
for rx,ry,z in [(.091,.075,1.285),(.084,.071,1.311),(.068,.058,1.311),(.070,.060,1.286)]:
 for i in range(N):
  a=2*math.pi*i/N;verts.append((-.15+rx*math.cos(a),.823+ry*math.sin(a),z))
for j in range(4):
 for i in range(N):faces.append((j*N+i,j*N+(i+1)%N,((j+1)%4)*N+(i+1)%N,((j+1)%4)*N+i))
me=bpy.data.meshes.new('Clean woven collar');me.from_pydata(verts,[],faces);me.materials.append(cloth)
ob=bpy.data.objects.new('Studio clean collar band',me);char.objects.link(ob)
for face in me.polygons:face.use_smooth=True
# A shallow, curved plywood shell with explicit triangles avoids the original
# nonplanar subdivision caps, whose intersections created jagged top contours.
old=s.objects['Studio chair curved back'];old.hide_render=True
points=[]
for cx,cz,start in [(.236,.121,0),(-.236,.121,90),(-.236,-.121,180),(.236,-.121,270)]:
 for i in range(9):
  a=math.radians(start+i*90/8);points.append((cx+.024*math.cos(a),cz+.024*math.sin(a)))
verts=[];faces=[];L=len(points)
for side in [-1,1]:
 for x,z in points:verts.append((-.15+x,1.225-.24*x*x+side*.020,.925+z))
 verts.append((-.15,1.225+side*.020,.925))
for j in range(L):
 k=(j+1)%L;faces.append((j,k,L));faces.append((L+1+j,2*L+1,L+1+k));faces.append((j,L+1+j,L+1+k,k))
me=bpy.data.meshes.new('Clean bent plywood shell');me.from_pydata(verts,[],faces);me.materials.append(cloth)
ob=bpy.data.objects.new('Studio chair clean shell',me);desk.objects.link(ob)
for face in me.polygons:face.use_smooth=True
# Recalculate outward normals, including the shell and collar.
for ob in [s.objects['Studio clean collar band'],s.objects['Studio chair clean shell']]:
 bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
# Keep the chair supports entirely behind its shell, avoiding coplanar slivers.
for name in ['Studio continuous chair frame','Studio continuous chair frame.001']:
 s.objects[name].location.y += .023
# Fit the original styled crop to the anonymous head. The original source had
# a second cap underneath; their crossing surfaces caused the crown artifacts.
hair=s.objects['Studio sculpted crop'];hair.hide_render=False
center=Vector((-.15,.808,1.481));inverse=hair.matrix_world.inverted()
for v in hair.data.vertices:
 world=hair.matrix_world@v.co;delta=world-center
 v.co=inverse@(center+Vector((delta.x*1.065,delta.y*1.06,delta.z*1.09)))
bm=bmesh.new();bm.from_mesh(hair.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00005);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(hair.data);bm.free()
# Only intentional silhouettes are inked in the offline poster.
lines=s.view_layers[0].freestyle_settings.linesets[0]
lines.linestyle.color=linear('30313e');lines.linestyle.thickness=.7
outline=lines.collection
for name in ['Studio clean collar band','Studio chair clean shell']:
 if s.objects[name].name not in outline.objects:outline.objects.link(s.objects[name])

# The distant painted skyline remains a genuine UV mapped, unlit image surface.
sky_mat=bpy.data.materials['ENV painted dusk skyline'];sky_node=next(n for n in sky_mat.node_tree.nodes if n.type=='TEX_IMAGE');sky=sky_node.image
if sky.size[0]>768:sky.scale(768,round(sky.size[1]*768/sky.size[0]))
sky.filepath_raw=str(out/'dusk-skyline.jpg');sky.file_format='JPEG';sky.save();sky.pack()
# Source file is untouched; keep an editable polished .blend outside shipped assets.
s.render.resolution_x=1600;s.render.resolution_y=900;s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.render.film_transparent=False
bpy.ops.wm.save_as_mainfile(filepath=args.editable)
# Web fallback posters include the DOM sketch and are captured from the app.
# Keep offline renders in review output so re-exporting never replaces them.
for frame,name in ([] if args.skip_renders else [(1,'blender-poster.png'),(55,'approach-review.png')]):
 s.frame_set(frame);s.render.filepath=str(review/name);bpy.ops.render.render(write_still=True)
s.frame_set(1);bpy.context.view_layer.update()

# Batched glTF for the browser. World coordinates and existing camera samples are preserved.
dg=bpy.context.evaluated_depsgraph_get();axis=Matrix.Rotation(-math.pi/2,4,'X')
def xyz(v):return [round(x,7) for x in axis@v]
materials={}
for ob in s.objects:
 if ob.type not in {'MESH','CURVE'} or ob.hide_render:continue
 for m in ob.data.materials:
  if not m or m.name in materials:continue
  environment=m.name.startswith('ENV ')
  ramps=[n for n in m.node_tree.nodes if n.type=='VALTORGB'] if m.use_nodes else []
  colors=ramps[0].color_ramp.elements if ramps else None
  em=next((n for n in m.node_tree.nodes if n.type=='EMISSION'),None) if m.use_nodes else None
  fallback=list(em.inputs['Color'].default_value[:3]) if em else list(m.diffuse_color[:3])
  materials[m.name]={'light':list(colors[-1].color[:3]) if colors else fallback,'shadow':list(colors[0].color[:3]) if colors else fallback,'threshold':float(colors[-1].position) if colors else 0,'toon':bool(colors) and not environment}
  if environment:materials[m.name]['unlit']=True
  if m==sky_mat:materials[m.name].update(texture='dusk-skyline.jpg',light=[1,1,1],shadow=[1,1,1])
screen=s.objects['Studio portfolio screen'];corners=[xyz(screen.matrix_world@screen.data.vertices[i].co) for i in [2,3,0,1]]
light=next(ob for ob in s.objects if ob.type=='LIGHT');light_direction=xyz(light.rotation_euler.to_matrix()@Vector((0,0,1)))
samples=[]
for frame in range(1,122):
 s.frame_set(frame);bpy.context.view_layer.update();cam=s.camera;q=(axis@cam.matrix_world).to_quaternion()
 samples.append({'position':xyz(cam.matrix_world.translation),'quaternion':[round(q.x,8),round(q.y,8),round(q.z,8),round(q.w,8)],'horizontalFov':2*math.atan(cam.data.sensor_width/(2*cam.data.lens))})
s.frame_set(1);bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
export_scene=bpy.data.scenes.new('Studio web export temporary');bpy.context.window.scene=export_scene
groups={};counts={'sourceTriangles':0,'exportTriangles':0}
for src in s.objects:
 if src.type not in {'MESH','CURVE'} or src.hide_render or src.name=='Studio seamless paper':continue
 me=bpy.data.meshes.new_from_object(src.evaluated_get(dg),depsgraph=dg);me.transform(src.matrix_world)
 ob=bpy.data.objects.new('Web '+src.name,me);export_scene.collection.objects.link(ob);me.calc_loop_triangles();counts['sourceTriangles']+=len(me.loop_triangles)
 is_shadow=src.name.startswith('Shadow ');environment=src.name.startswith('ENV ')
 ratio=.13 if src.name=='Studio continuous work shirt' else .20 if is_shadow else .50 if len(me.polygons)>3000 else .75 if len(me.polygons)>1000 else 1
 if ratio<1:
  bpy.context.view_layer.objects.active=ob;ob.select_set(True);mod=ob.modifiers.new('Web simplification','DECIMATE');mod.ratio=ratio;bpy.ops.object.modifier_apply(modifier=mod.name);ob.select_set(False)
 mat_name=src.data.materials[0].name
 role='screen' if src==screen else 'environmentTexture' if mat_name==sky_mat.name else 'environment' if environment else 'shadow' if is_shadow else 'toon' if materials[mat_name]['toon'] else 'detail'
 groups.setdefault((role,mat_name),[]).append(ob)
for (role,mat_name),objects in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for ob in objects:ob.select_set(True)
 bpy.context.view_layer.objects.active=objects[0]
 if len(objects)>1:bpy.ops.object.join()
 ob=objects[0];ob.name=role+' — '+mat_name;ob['studioRole']=role;ob['studioMaterial']=mat_name
 ma=bpy.data.materials.new('Web '+mat_name);ma.use_nodes=True;nodes=ma.node_tree.nodes;nodes.clear();links=ma.node_tree.links
 em=nodes.new('ShaderNodeEmission');em.inputs['Color'].default_value=(*materials[mat_name]['light'],1);end=nodes.new('ShaderNodeOutputMaterial');links.new(em.outputs[0],end.inputs['Surface'])
 if role=='environmentTexture':
  tex=nodes.new('ShaderNodeTexImage');tex.image=sky;links.new(tex.outputs['Color'],em.inputs['Color'])
 ma.diffuse_color=(*materials[mat_name]['light'],1);ob.data.materials.clear();ob.data.materials.append(ma)
 for face in ob.data.polygons:face.material_index=0
 ob.data.calc_loop_triangles();counts['exportTriangles']+=len(ob.data.loop_triangles)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(out/'scene.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_yup=True,export_apply=False,export_animations=False,export_cameras=False,export_extras=True,export_materials='EXPORT',export_image_format='JPEG',export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
metadata={'version':3,'referenceAspect':16/9,'materials':materials,'lightDirection':light_direction,'screenCorners':corners,'camera':samples,'counts':counts,'background':'#f0eadd','window':window_proportions}
(out/'scene.json').write_text(json.dumps(metadata,separators=(',',':')))
report={'source':'approved studio environment','editableMaster':'polished-studio.blend','bytes':(out/'scene.glb').stat().st_size,'drawGroups':len(groups),**counts,'removedFabricArtifacts':removed,'cameraSamples':len(samples),'environmentRoles':['environment','environmentTexture']}
(review/'export-check.json').write_text(json.dumps(report,indent=2));print('EXPORT:'+json.dumps(report))
