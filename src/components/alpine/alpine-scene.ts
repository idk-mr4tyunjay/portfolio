import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clamp01, descentState, easeRange } from "@/lib/alpine-motion";

export interface AlpineFrame {
  progress: number; y: number; width: number; height: number; calm: boolean;
  pointer: { x: number; y: number }; contact: number; contactOffset: number; contactHeight: number; journey: number; total: number;
}

function seededRandom(seed: number) {
  return () => { seed = Math.imul(1664525, seed) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
}

/** A single lightweight meadow: shared geometries, instanced stems, leaves and petals. */
function makeMeadow() {
  const group = new THREE.Group();
  const random = seededRandom(9263);
  const groundHeight = (x: number, z: number) => Math.sin(x * .3) * .15 + Math.cos(z * .35) * .18 - z * .028;
  const ground = new THREE.PlaneGeometry(34, 18, 80, 55);
  ground.rotateX(-Math.PI / 2);
  const positions = ground.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    positions.setY(i, groundHeight(x, z));
    c.setHex(0x344b29).lerp(new THREE.Color(0x64783e), random()*.6);
    c.toArray(colors, i * 3);
  }
  ground.setAttribute("color", new THREE.BufferAttribute(colors, 3)); ground.computeVertexNormals();
  group.add(new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
  const blade = new THREE.BufferGeometry();
  blade.setAttribute("position", new THREE.Float32BufferAttribute([-.018,0,0, .018,0,0, -.007,.2,.02, .012,.2,.02, 0,.42,.09], 3));
  blade.setIndex([0,1,2,1,3,2,2,3,4]); blade.computeVertexNormals();
  const blades = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color:0xffffff, roughness:.85, side:THREE.DoubleSide }), 28000);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < blades.count; i++) {
    const x = (random() - .5) * 33, z = (random() - .5) * 17;
    dummy.position.set(x, groundHeight(x,z), z); dummy.rotation.set(0, random() * Math.PI * 2, (random() - .5) * .35);
    const s = .45 + random() * .9; dummy.scale.set(s,s,s); dummy.updateMatrix(); blades.setMatrixAt(i, dummy.matrix);
    c.setHex(0x3b592e).lerp(new THREE.Color(0xa1ad59),random()); blades.setColorAt(i,c);
  }
  group.add(blades);
  const flowerCount = 640;
  const stemGeometry = new THREE.CylinderGeometry(.006, .01, 1, 5);
  stemGeometry.translate(0,.5,0);
  const stems = new THREE.InstancedMesh(stemGeometry, new THREE.MeshStandardMaterial({color:0x647b3d, roughness:.9}), flowerCount);
  const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,5), new THREE.MeshStandardMaterial({color:0xf8f6e3, roughness:.66, side:THREE.DoubleSide}), flowerCount * 7);
  const hearts = new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,5), new THREE.MeshStandardMaterial({color:0xe9b52e, roughness:.8}), flowerCount);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4), new THREE.MeshStandardMaterial({color:0x6d893c, roughness:.8}), flowerCount * 2);
  const bloom = { value:1 };
  petals.material.onBeforeCompile = shader => { shader.uniforms.uBloom=bloom; shader.vertexShader="uniform float uBloom;\n"+shader.vertexShader; shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","vec3 transformed = vec3(position * vec3(uBloom, 1., uBloom));"); };
  group.userData.bloom = bloom;
  const flowerHead = new THREE.Object3D(), flowerMatrix = new THREE.Matrix4();
  for (let i = 0; i < flowerCount; i++) {
    const x = (random() - .5) * 30, z = (random() - .5) * 16;
    const y = groundHeight(x,z), h = .3 + random() * .55, size = .065 + random() * .075 + Math.max(0,z)*.008;
    const yellow = random() > .72;
    dummy.position.set(x,y,z); dummy.rotation.set(0,0,0); dummy.scale.set(1,h,1); dummy.updateMatrix(); stems.setMatrixAt(i,dummy.matrix);
    flowerHead.position.set(x,y+h,z); flowerHead.rotation.set(.4+random()*.7,0,(random()-.5)*.7); flowerHead.updateMatrix();
    dummy.position.set(0,0,0); dummy.rotation.set(0,0,0); dummy.scale.set(size*.65,size*.25,size*.65); dummy.updateMatrix(); flowerMatrix.multiplyMatrices(flowerHead.matrix,dummy.matrix); hearts.setMatrixAt(i,flowerMatrix);
    for (let j = 0; j < 7; j++) {
      const angle = j / 7 * Math.PI * 2 + i;
      dummy.position.set(Math.cos(angle) * size*.85,.007,Math.sin(angle) * size*.85);
      dummy.rotation.set(0,-angle,-.12); dummy.scale.set(size,.018,size*.45); dummy.updateMatrix(); flowerMatrix.multiplyMatrices(flowerHead.matrix,dummy.matrix); petals.setMatrixAt(i*7+j,flowerMatrix);
      petals.setColorAt(i*7+j,c.set(yellow ? 0xf5cd4b : 0xfffcf0));
    }
    for (let j = 0; j < 2; j++) {
      dummy.position.set(x+(j===0?-.04:.04), y+h*(.3+j*.2), z); dummy.rotation.set(0,i,.6*(j===0?-1:1)); dummy.scale.set(.075,.011,.025); dummy.updateMatrix(); leaves.setMatrixAt(i*2+j,dummy.matrix);
    }
  }
  group.add(stems,petals,hearts,leaves);
  return group;
}

function disposeObject(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(material => materials.add(material));
  });
  materials.forEach(material => { Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); }); material.dispose(); });
  geometries.forEach(geometry => geometry.dispose()); textures.forEach(texture => { texture.dispose(); if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close(); });
}

export function mountAlpine(host: HTMLDivElement, ready: () => void, failed: () => void) {
  let disposed = false, lost = false, dirty = true, loaded = 0, width = 0, height = 0, lastRender = 0, lastY = -1;
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ alpha:true, antialias:devicePixelRatio < 2, powerPreference:"high-performance" }); }
  catch { failed(); return { update: () => {}, dispose: () => {} }; }
  renderer.setClearColor(0x000000,0); renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32,1,.1,100); camera.position.set(0,0,15);
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const environment = pmrem.fromScene(room,0,.1,100,{size:64}); scene.environment = environment.texture; scene.environmentIntensity = .38;
  room.dispose(); pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xe7f5ff,0x303d3c,1.3));
  const key = new THREE.DirectionalLight(0xf5f2e6,2.5); key.position.set(-4,7,6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xb9e0f5,2.2); rim.position.set(4,3,-3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xa9c7db,.6); fill.position.set(-4,1,-2); scene.add(fill);
  const mountain = new THREE.Group(), trekker = new THREE.Group(); scene.add(mountain,trekker);
  let meadow: THREE.Group | undefined;
  const mountainMaterials: THREE.MeshStandardMaterial[] = [];
  const terrainBase = {value:0}, terrainScale = {value:1};
  const limbs: Record<string, THREE.Object3D> = {};
  const ledge = new THREE.Vector3(-.95,1.15,1.35);
  const loader = new GLTFLoader();
  const load = (path: string, group: THREE.Group, terrain = false) => {
    loader.load(path, gltf => {
      if (disposed || lost) { disposeObject(gltf.scene); return; }
      if (terrain) { gltf.scene.updateMatrixWorld(true); const ray = new THREE.Raycaster(new THREE.Vector3(ledge.x,8,ledge.z),new THREE.Vector3(0,-1,0)); const hit = ray.intersectObject(gltf.scene,true)[0]; if (hit) ledge.y = hit.point.y; gltf.scene.traverse(child => {
        if (child instanceof THREE.Mesh) {
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of materials) {
            mat.transparent = true; mat.envMapIntensity = .45;
            mat.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
              shader.uniforms.uTerrainBase=terrainBase; shader.uniforms.uTerrainScale=terrainScale;
              shader.vertexShader="varying float vAlpineHeight;\n"+shader.vertexShader;
              shader.vertexShader=shader.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\nvAlpineHeight = (modelMatrix * vec4(transformed,1.)).y;");
              shader.fragmentShader="varying float vAlpineHeight;\nuniform float uTerrainBase;\nuniform float uTerrainScale;\n"+shader.fragmentShader;
              shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>","diffuseColor.a *= smoothstep(.015,.48,(vAlpineHeight-uTerrainBase)/uTerrainScale);\n#include <opaque_fragment>");
            };
            mountainMaterials.push(mat);
          }
        }
      }); }
      else for (const name of ["Arm_L","Arm_R","Leg_L","Leg_R"]) { const node=gltf.scene.getObjectByName(name); if (node) limbs[name]=node; }
      group.add(gltf.scene); loaded++; dirty=true;
      if (loaded === 2) ready();
    }, undefined, () => { if (!disposed) { lost=true; host.style.opacity="0"; failed(); } });
  };
  load("/alpine/mountain.glb",mountain,true); load("/alpine/trekker.glb",trekker);
  const random = seededRandom(44);
  const snowGeometry = new THREE.BufferGeometry();
  const snowPositions = new Float32Array(150 * 3);
  for (let i = 0; i < 150; i++) { snowPositions[i*3] = (random()-.5)*12; snowPositions[i*3+1] = (random()-.5)*7; snowPositions[i*3+2] = (random()-.5)*5; }
  snowGeometry.setAttribute("position",new THREE.BufferAttribute(snowPositions,3));
  const snowMaterial = new THREE.PointsMaterial({ color:0xc7e2ee, size:.012, transparent:true, opacity:.35, depthWrite:false });
  const snow = new THREE.Points(snowGeometry,snowMaterial); scene.add(snow);
  let pointerX = 0, pointerY = 0;
  const start = new THREE.Vector3(), end = new THREE.Vector3();
  const loss = (event: Event) => { event.preventDefault(); lost = true; host.style.opacity="0"; failed(); };
  renderer.domElement.addEventListener("webglcontextlost",loss);

  return {
    update(frame: AlpineFrame) {
      if (disposed || lost || document.hidden) return;
      if (!dirty && lastY === frame.y && width === frame.width && height === frame.height && (frame.calm || frame.progress >= 1)) return;
      const time = performance.now();
      if (time-lastRender < 30 && lastY === frame.y && width === frame.width && height === frame.height) return;
      lastRender=time; lastY=frame.y; dirty=false;
      if (width!==frame.width || height!==frame.height) { width=frame.width; height=frame.height; renderer.setSize(width,height,false); camera.aspect=width/height; camera.updateProjectionMatrix(); }
      const mobile = width < 600, state = descentState(frame.progress,frame.calm);
      const viewHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * 15, viewWidth = viewHeight * camera.aspect;
      pointerX += (frame.pointer.x - pointerX) * .06; pointerY += (frame.pointer.y - pointerY) * .06;
      const mountainScale = (mobile ? viewWidth / 7.9 : Math.min(viewWidth * .078,.98)) * (1 - state.pullback * .25);
      mountain.scale.setScalar(mountainScale);
      mountain.position.set(mobile ? viewWidth*.04 : viewWidth*.235, (mobile ? -viewHeight*.34 : -viewHeight*.19) + state.pullback*1.5, -.2);
      mountain.rotation.set(frame.calm ? 0 : pointerY*.015, frame.calm ? -.1 : -.1 + state.pullback*.2 + pointerX*.035,0);
      mountain.visible = frame.calm ? frame.y < height : state.mountain > .005;
      mountainMaterials.forEach(material => { material.opacity = frame.calm ? clamp01(1-frame.y/height) : state.mountain; });
      if (frame.calm) mountain.position.y -= frame.y / height * viewHeight;
      terrainBase.value=mountain.position.y; terrainScale.value=mountainScale;
      snow.visible = mountain.visible && !frame.calm; snowMaterial.opacity = state.mountain*.25;
      snow.position.y = -frame.progress*.4 + (frame.calm ? 0 : Math.sin(time*.00008)*.07);
      mountain.updateMatrixWorld();
      start.copy(ledge).applyMatrix4(mountain.matrixWorld);
      end.set(viewWidth*.405,viewHeight*((mobile ? -.36 : -.16) + .035*Math.sin(frame.journey*Math.PI*3)),1.1);
      trekker.position.lerpVectors(start,end,state.fall);
      let trekkerScale = THREE.MathUtils.lerp(mountainScale*.055,viewHeight*.036,state.fall);
      trekker.rotation.set(-state.fall*.3, .35 + state.fall*1.7 + frame.journey*3.2, state.fall*(.55+Math.sin(frame.journey*7)*.16));
      trekker.visible = !frame.calm && (!mobile || frame.progress < .98 || frame.contact > .2);
      let landed = 0;
      if (frame.contact > 0) {
        if (!meadow) { meadow=makeMeadow(); scene.add(meadow); }
        meadow.visible = true;
        meadow.userData.bloom.value = frame.calm ? 1 : .22 + .78*easeRange(frame.contact,.35,.95);
        const fieldScreenY = frame.contactOffset + frame.contactHeight * .82;
        const fieldY = (.5 - fieldScreenY / height) * viewHeight;
        const fieldScale = Math.max(viewWidth / 24,.5);
        meadow.position.set(0,fieldY,-.8); meadow.scale.setScalar(fieldScale); meadow.rotation.z = -.035;
        const land = frame.calm ? 1 : easeRange(frame.contact,.4,.95);
        landed=land;
        const landingX = viewWidth*(mobile ? .17 : .23);
        trekker.position.x = THREE.MathUtils.lerp(trekker.position.x,landingX,land);
        trekker.position.y = THREE.MathUtils.lerp(trekker.position.y,fieldY+fieldScale*.19,land);
        trekker.position.z = THREE.MathUtils.lerp(1.1,1.8,land);
        trekker.rotation.x *= 1-land; trekker.rotation.z *= 1-land; trekker.rotation.y = THREE.MathUtils.lerp(trekker.rotation.y,2.85,land);
        trekkerScale = THREE.MathUtils.lerp(trekkerScale,viewHeight*.057,land);
        trekker.visible = true;
      } else if (meadow) meadow.visible = false;
      const floating = state.fall*(1-landed);
      if (limbs.Arm_L) limbs.Arm_L.rotation.z = floating*.75;
      if (limbs.Arm_R) limbs.Arm_R.rotation.z = -floating*.9;
      if (limbs.Leg_L) limbs.Leg_L.rotation.x = floating*.38;
      if (limbs.Leg_R) limbs.Leg_R.rotation.x = -floating*.23;
      trekker.scale.setScalar(trekkerScale);
      host.style.visibility = mountain.visible || trekker.visible || meadow?.visible ? "visible" : "hidden";
      if (host.style.visibility === "hidden") return;
      renderer.render(scene,camera);
    },
    dispose() {
      disposed=true; renderer.domElement.removeEventListener("webglcontextlost",loss); disposeObject(scene); environment.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); host.style.opacity=""; host.style.visibility="";
    },
  };
}
