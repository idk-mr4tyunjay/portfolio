import { Color, DoubleSide, ShaderMaterial, type Texture } from "three";

/** Move only the painted sky; buildings and architecture keep their exact UVs. */
export function createWindowViewMaterial(map: Texture) {
  return new ShaderMaterial({
    uniforms: {
      map: { value: map },
      time: { value: 0 },
      birdColor: { value: new Color("#61677d") },
    },
    side: DoubleSide,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float time;
      uniform vec3 birdColor;
      varying vec2 vUv;

      float segment(vec2 p, vec2 a, vec2 b) {
        vec2 ab = b-a;
        return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
      }
      float bird(vec2 uv, vec2 center, float phase, float size) {
        vec2 p=(uv-center)/size;
        float tip = -.0035 - .004*sin(time*3.1 + phase);
        float d=min(segment(p,vec2(-.014,tip),vec2(0.,.002)),segment(p,vec2(0.,.002),vec2(.014,tip)));
        float aa=max(fwidth(d),.0002);
        return 1.-smoothstep(.00055,.00055+aa,d);
      }
      void main() {
        // The exported glTF UV has v=0 at the top. The city begins below .62.
        float sky=1.-smoothstep(.54,.61,vUv.y);
        vec2 uv=vUv;
        uv.x=clamp(uv.x+sin(time*.07)*.035*sky,0.,1.);
        uv.y=max(0.,uv.y-.065*sky);
        vec4 painted=texture2D(map,uv);
        // One distant loose flock crosses, followed by a quiet gap. A cyclic
        // path resets outside the painted plane, hidden by the physical wall.
        float passage=fract(time/42.+.40)*1.8-.4;
        float altitude=.56+sin(time*.13)*.006;
        float flock=bird(vUv,vec2(passage,altitude),0.,.85);
        flock=max(flock,bird(vUv,vec2(passage-.052,altitude+.018),1.7,.68));
        flock=max(flock,bird(vUv,vec2(passage-.091,altitude+.010),3.2,.54));
        painted.rgb=mix(painted.rgb,birdColor,flock*.72);
        gl_FragColor=painted;
        #include <colorspace_fragment>
      }
    `,
  });
}
