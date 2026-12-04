"use client";

import { useEffect, useRef } from "react";
import {
  BackSide,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  PerspectiveCamera,
  Quaternion,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createWindowViewMaterial } from "./window-view";

export type ScreenCorners = [number, number][];

type StudioSceneProps = {
  progress: number;
  /** Visible crop before the parent scales the full-stage canvas into it. */
  visibleFrame?: { width: number; height: number };
  /** Stage orientation, independent of any taller overscan canvas. */
  portraitFraming?: boolean;
  onReady?: () => void;
  onScreenChange?: (corners: ScreenCorners) => void;
  onError?: () => void;
  className?: string;
};

type CameraSample = {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  horizontalFov: number;
};

type Palette = {
  light: [number, number, number];
  shadow: [number, number, number];
  threshold: number;
  toon: boolean;
  texture?: string;
  unlit?: boolean;
};

type SceneData = {
  referenceAspect: number;
  background?: string;
  camera: CameraSample[];
  lightDirection: [number, number, number];
  screenCorners: [number, number, number][];
  materials: Record<string, Palette>;
};

const vertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  void main() {
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 lightColor;
  uniform vec3 shadowColor;
  uniform vec3 lightDirection;
  uniform float threshold;
  varying vec3 vWorldNormal;
  void main() {
    float light = dot(normalize(vWorldNormal), lightDirection);
    float edge = max(fwidth(light), 0.002);
    float band = smoothstep(threshold - edge, threshold + edge, light);
    gl_FragColor = vec4(mix(shadowColor, lightColor, band), 1.0);
    #include <colorspace_fragment>
  }
`;

function createOutline(viewport: Vector2) {
  return new ShaderMaterial({
    uniforms: {
      viewport: { value: viewport },
      ink: { value: new Color("#30313e") },
    },
    side: BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform vec2 viewport;
      void main() {
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec3 viewNormal = normalize(normalMatrix * normal);
        vec2 direction = (projectionMatrix * vec4(viewNormal, 0.0)).xy;
        float lengthSquared = dot(direction, direction);
        if (lengthSquared > 0.00001) {
          clip.xy += normalize(direction) * 1.2 / viewport * clip.w;
        }
        clip.z += 0.00003 * clip.w;
        gl_Position = clip;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

function disposeModel(model: Group) {
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    const list = Array.isArray(object.material) ? object.material : [object.material];
    list.forEach((material) => materials.add(material));
  });
  materials.forEach((material) => {
    Object.values(material).forEach((value) => { if (value instanceof Texture) textures.add(value); });
    material.dispose();
  });
  textures.forEach((texture) => texture.dispose());
}

/** Ambient sky motion runs only while the window is in view; the camera settles. */
export default function StudioScene({
  progress,
  visibleFrame,
  portraitFraming,
  onReady,
  onScreenChange,
  onError,
  className,
}: StudioSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(progress);
  const visibleWidth = visibleFrame?.width;
  const visibleHeight = visibleFrame?.height;
  const visibleFrameRef = useRef({ width: visibleWidth, height: visibleHeight });
  const portraitFramingRef = useRef(portraitFraming);
  const callbacksRef = useRef({ onReady, onScreenChange, onError });
  const invalidateRef = useRef<(() => void) | null>(null);
  const lastCornersRef = useRef<ScreenCorners | null>(null);

  useEffect(() => {
    callbacksRef.current = { onReady, onScreenChange, onError };
    // onReady can cause the parent's screen element to mount after our draw.
    // Re-send cached geometry after that React commit without another GPU pass.
    if (lastCornersRef.current) onScreenChange?.(lastCornersRef.current);
  }, [onReady, onScreenChange, onError]);

  useEffect(() => {
    progressRef.current = progress;
    visibleFrameRef.current = { width: visibleWidth, height: visibleHeight };
    portraitFramingRef.current = portraitFraming;
    invalidateRef.current?.();
  }, [progress, visibleWidth, visibleHeight, portraitFraming]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ alpha: false, antialias: true, powerPreference: "low-power" });
    } catch {
      callbacksRef.current.onError?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NoToneMapping;
    renderer.setClearColor("#f6f3eb");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(40, 1, 0.01, 50);
    const bufferSize = new Vector2(1, 1);
    const outlineViewport = new Vector2(1, 1);
    const outlineMaterial = createOutline(outlineViewport);
    const nextPosition = new Vector3();
    const nextQuaternion = new Quaternion();
    const projected = new Vector3();
    const screenWorld: Vector3[] = [];
    const screenCenter = new Vector3();
    const replacementMaterials = new Map<string, Material>();
    const importedTextures = new Set<Texture>();
    const pointer = new Vector2();
    const pointerTarget = new Vector2();
    const pointerQuery = matchMedia("(hover: hover) and (pointer: fine)");
    const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
    const cameraRight = new Vector3();
    const cameraUp = new Vector3();
    let previousDraw = 0;
    const controller = new AbortController();
    let model: Group | undefined;
    let screenTexture: Texture | undefined;
    let data: SceneData | undefined;
    let frame = 0;
    let disposed = false;
    let contextLost = false;
    let sceneLoaded = false;
    let needsReady = true;
    let windowView: ShaderMaterial | undefined;
    let ambientTime = 0;
    let ambientTimer = 0;
    let inView = true;

    function draw(now = performance.now()) {
      frame = 0;
      clearTimeout(ambientTimer);
      if (disposed || contextLost || document.hidden || !sceneLoaded || !data || !model) return;
      const width = container!.clientWidth;
      const height = container!.clientHeight;
      const frameWidth = visibleFrameRef.current.width ?? width;
      const frameHeight = visibleFrameRef.current.height ?? height;
      if (width <= 0 || height <= 0 || frameWidth <= 0 || frameHeight <= 0) return;
      const resized = bufferSize.x !== width || bufferSize.y !== height;
      if (resized) {
        bufferSize.set(width, height);
        renderer.setSize(width, height, false);
      }
      const scale = frameWidth / width;
      outlineViewport.set(width * scale, height * scale);
      const progress = Math.max(0, Math.min(1, progressRef.current));
      const cursor = progress * (data.camera.length - 1);
      const index = Math.floor(cursor);
      const start = data.camera[index];
      const end = data.camera[Math.min(index + 1, data.camera.length - 1)];
      const blend = cursor - index;
      camera.position.fromArray(start.position).lerp(nextPosition.fromArray(end.position), blend);
      camera.quaternion.fromArray(start.quaternion).slerp(nextQuaternion.fromArray(end.quaternion), blend);
      // A small response makes the room feel spatial without putting the work
      // on a perpetual animation loop. It settles completely before the dive.
      const delta = Math.min(64, Math.max(0, now - previousDraw));
      previousDraw = now;
      const animateWindow = inView && progress < .32 && !motionQuery.matches;
      if (animateWindow && windowView) {
        ambientTime += delta / 1000;
        windowView.uniforms.time.value = ambientTime;
      }
      pointer.lerp(pointerTarget, 1 - Math.exp(-delta / 120));
      const pointerWeight = 1 - Math.min(1, progress / 0.25);
      cameraRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      cameraUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      camera.position.addScaledVector(cameraRight, pointer.x * 0.045 * pointerWeight);
      camera.position.addScaledVector(cameraUp, -pointer.y * 0.025 * pointerWeight);
      camera.aspect = width / height;
      const horizontalFov = start.horizontalFov + (end.horizontalFov - start.horizontalFov) * blend;
      // A portrait opening uses the same low camera with a closer, higher crop.
      // Ease back into the authored framing as the camera reaches the monitor.
      const portrait = portraitFramingRef.current ?? (height > width);
      const narrow = portrait ? Math.max(0, Math.min(1, (700 - frameWidth) / 280)) : 0;
      const settleProgress = Math.max(0, Math.min(1, (progress - 0.55) / 0.35));
      const settle = 1 - settleProgress * settleProgress * (3 - 2 * settleProgress);
      const framing = 1 - (1 - Math.min(1, frameWidth / frameHeight / 1.1)) * narrow * settle;
      camera.fov = (2 * Math.atan(Math.tan(horizontalFov / 2) * framing / camera.aspect) * 180) / Math.PI;
      if (narrow > 0 && settle > 0) {
        // The parent centers and scales this canvas inside the visible crop.
        // Undo that scale for the old crop-relative vertical camera offset.
        camera.setViewOffset(width, height, 0, (frameHeight / scale) * 0.18 * narrow * settle, width, height);
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (narrow > 0 && progress > 0.05) {
        // Keep the opening character composition, then bring the monitor into
        // the phone's field of view as the camera approaches the workstation.
        const focusProgress = Math.max(0, Math.min(1, (progress - 0.05) / 0.45));
        const focus = focusProgress * focusProgress * (3 - 2 * focusProgress) * narrow;
        projected.copy(screenCenter).project(camera);
        camera.setViewOffset(width, height, projected.x * width * 0.5 * focus, (frameHeight / scale) * 0.18 * narrow * settle, width, height);
        camera.updateProjectionMatrix();
      }
      // The opening is a centered crop of this stable drawing surface. Keep
      // the monitor's bezel clear of its upper edge on shorter desktops, then
      // release the correction as the crop expands into the authored camera.
      const cropTop = Math.max(0, (height - frameHeight / scale) / 2);
      const insetAmount = Math.max(0, Math.min(1, (width - frameWidth) / 24));
      if (cropTop > 0 && insetAmount > 0) {
        let monitorTop = Infinity;
        for (const point of screenWorld) {
          projected.copy(point).project(camera);
          monitorTop = Math.min(monitorTop, (1 - projected.y) * height / 2);
        }
        // Forty pixels to the screen glass leaves roughly 24–32 to the bezel.
        const clearance = 40 / scale;
        const release = insetAmount * insetAmount * (3 - 2 * insetAmount);
        const correction = Math.max(0, cropTop + clearance - monitorTop) * release;
        if (correction > 0) {
          const view = camera.view;
          const offsetX = view?.enabled ? view.offsetX : 0;
          const offsetY = view?.enabled ? view.offsetY : 0;
          camera.setViewOffset(width, height, offsetX, offsetY - correction, width, height);
          camera.updateProjectionMatrix();
        }
      }
      renderer.render(scene, camera);

      const corners: ScreenCorners = [];
      for (const point of screenWorld) {
        projected.copy(point).applyMatrix4(camera.matrixWorldInverse);
        if (projected.z >= -camera.near) {
          corners.length = 0;
          break;
        }
        projected.copy(point).project(camera);
        corners.push([(projected.x + 1) / 2, (1 - projected.y) / 2]);
      }
      const previousCorners = lastCornersRef.current;
      const cornersChanged = resized || !previousCorners || previousCorners.length !== corners.length || corners.some((point, i) =>
        Math.abs(point[0] - previousCorners[i][0]) > 0.0000001 || Math.abs(point[1] - previousCorners[i][1]) > 0.0000001,
      );
      lastCornersRef.current = corners;
      if (cornersChanged) callbacksRef.current.onScreenChange?.(corners);
      if (needsReady) {
        needsReady = false;
        callbacksRef.current.onReady?.();
      }
      if (pointerWeight > 0 && pointer.distanceToSquared(pointerTarget) > 0.00001) invalidate();
      else if (animateWindow) ambientTimer = window.setTimeout(invalidate, 32);
    }

    function invalidate() {
      if (!frame && !disposed && !contextLost && !document.hidden) frame = requestAnimationFrame(draw);
    }
    invalidateRef.current = invalidate;

    const onPointerMove = (event: PointerEvent) => {
      if (!pointerQuery.matches || progressRef.current > 0.25 || event.pointerType !== "mouse") return;
      const bounds = container.getBoundingClientRect();
      pointerTarget.set(
        Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2)),
        Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2)),
      );
      invalidate();
    };
    const releasePointer = () => { pointerTarget.set(0, 0); invalidate(); };
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", releasePointer);
    pointerQuery.addEventListener("change", releasePointer);
    const visibility = () => { clearTimeout(ambientTimer); cancelAnimationFrame(frame); frame=0; previousDraw=performance.now(); invalidate(); };
    document.addEventListener("visibilitychange", visibility);
    motionQuery.addEventListener("change", visibility);
    const intersection = new IntersectionObserver(entries => {
      inView = entries[0]?.isIntersecting ?? false;
      if (inView) { previousDraw=performance.now(); invalidate(); }
      else clearTimeout(ambientTimer);
    });
    intersection.observe(container);

    const resizeObserver = new ResizeObserver(invalidate);
    resizeObserver.observe(container);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      clearTimeout(ambientTimer);
      callbacksRef.current.onError?.();
    };
    const onContextRestored = () => {
      contextLost = false;
      needsReady = true;
      invalidate();
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    async function load() {
      try {
        const [metadataResponse, glbResponse] = await Promise.all([
          fetch("/studio/scene.json", { signal: controller.signal }),
          fetch("/studio/scene.glb", { signal: controller.signal }),
        ]);
        if (!metadataResponse.ok || !glbResponse.ok) throw new Error("Studio asset unavailable");
        const [metadata, buffer] = await Promise.all([
          metadataResponse.json() as Promise<SceneData>,
          glbResponse.arrayBuffer(),
        ]);
        if (disposed) return;
        const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "/studio/");
        if (disposed) {
          disposeModel(gltf.scene);
          return;
        }
        model = gltf.scene;
        data = metadata;
        if (metadata.background) renderer.setClearColor(metadata.background);
        screenWorld.push(...metadata.screenCorners.map((point) => new Vector3(...point)));
        screenWorld.forEach((point) => screenCenter.add(point));
        screenCenter.multiplyScalar(1 / screenWorld.length);
        screenTexture = await new TextureLoader().loadAsync("/studio/screen.png");
        if (disposed) {
          screenTexture.dispose();
          disposeModel(model);
          return;
        }
        screenTexture.colorSpace = SRGBColorSpace;
        screenTexture.flipY = false;
        screenTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        const outlines: Mesh[] = [];
        model.traverse((object) => {
          if (!(object instanceof Mesh)) return;
          const role = object.userData.studioRole as string;
          const materialName = object.userData.studioMaterial as string;
          const palette = metadata.materials[materialName];
          const original = Array.isArray(object.material) ? object.material : [object.material];
          original.forEach((material) => {
            Object.values(material).forEach((value) => { if (value instanceof Texture) importedTextures.add(value); });
          });
          const key = role + materialName;
          let material = replacementMaterials.get(key);
          if (!material) {
            if (role === "screen") {
              material = new MeshBasicMaterial({ map: screenTexture, side: DoubleSide });
            } else if (role === "environmentTexture" || palette?.texture) {
              // Keep the authored painting rather than replacing it with a
              // single toon color. GLTF's UV orientation is already correct.
              const imported = original[0] as Material & { map?: Texture; emissiveMap?: Texture };
              const map = imported.emissiveMap ?? imported.map;
              if (map) {
                map.colorSpace = SRGBColorSpace;
                map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
                windowView = createWindowViewMaterial(map);
                material = windowView;
              } else {
                throw new Error("Studio environment texture unavailable");
              }
            } else if (palette?.toon && role === "toon") {
              material = new ShaderMaterial({
                uniforms: {
                  lightColor: { value: new Color(...palette.light) },
                  shadowColor: { value: new Color(...palette.shadow) },
                  lightDirection: { value: new Vector3(...metadata.lightDirection).normalize() },
                  threshold: { value: palette.threshold },
                },
                vertexShader,
                fragmentShader,
                side: DoubleSide,
              });
            } else {
              material = new MeshBasicMaterial({
                color: palette ? new Color(...palette.light) : new Color("#35243B"),
                side: DoubleSide,
              });
            }
            replacementMaterials.set(key, material);
          }
          original.forEach((source) => source.dispose());
          object.material = material;
          if (role === "toon") {
            const outline = new Mesh(object.geometry, outlineMaterial);
            outline.position.copy(object.position);
            outline.quaternion.copy(object.quaternion);
            outline.scale.copy(object.scale);
            outline.renderOrder = -1;
            outlines.push(outline);
          }
        });
        model.add(...outlines);
        scene.add(model);
        sceneLoaded = true;
        draw();
      } catch (error) {
        if (!disposed && !(error instanceof DOMException && error.name === "AbortError")) {
          callbacksRef.current.onError?.();
        }
      }
    }
    void load();

    return () => {
      disposed = true;
      controller.abort();
      cancelAnimationFrame(frame);
      clearTimeout(ambientTimer);
      invalidateRef.current = null;
      lastCornersRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", releasePointer);
      pointerQuery.removeEventListener("change", releasePointer);
      document.removeEventListener("visibilitychange", visibility);
      motionQuery.removeEventListener("change", visibility);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      if (model) disposeModel(model);
      importedTextures.forEach((texture) => texture.dispose());
      screenTexture?.dispose();
      outlineMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className={className} style={{ width: "100%", height: "100%" }} aria-hidden="true" />;
}
