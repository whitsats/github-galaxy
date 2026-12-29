import * as T from 'three'

// The cap and down share one program and one draw call on the torso. Work in
// joint space so the nap stays attached when the bird turns or waves.
export function birdFabric() {
  const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, envMapIntensity: 0.24 })
  fabric.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vFiber;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFiber=position;')
    shader.fragmentShader =
      `
      varying vec3 vFiber;
      float yarnHash(vec2 p) {
        vec3 h=fract(p.xyx*vec3(.1031,.1019,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float yarn(vec2 p) {
        vec2 i=floor(p),a=fract(p);
        a=a*a*(3.-2.*a);
        return mix(
          mix(yarnHash(i),yarnHash(i+vec2(1.,0.)),a.x),
          mix(yarnHash(i+vec2(0.,1.)),yarnHash(i+vec2(1.)),a.x),a.y
        )-.5;
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 p=vFiber;
      float crown = step(1.405,p.y);
      // Both projections are continuous around the shoulders and brim.
      vec2 along=vec2(p.x-.27*p.z+.17*p.x*p.y,p.y+.24*p.z);
      vec2 across=vec2(p.z+.39*p.x,p.y-.13*p.x);
      float width=max(length(dFdx(p)),length(dFdy(p)));
      float detail=1.-smoothstep(.003,.016,width);
      float nap=yarn(along*vec2(53.,20.))+.68*yarn(across*vec2(49.,19.));
      float fleck=yarn(along*vec2(151.,61.))+.6*yarn(across*vec2(121.,63.));
      float twill=sin(515.*(along.x+along.y))*sin(449.*(along.x-along.y));
      float variation=(.059+.07*detail)*nap+(.24*fleck+.16*crown*twill)*detail;
      // A soft highlight roll-off leaves the cream bib and golden cheeks
      // distinct under the bright light used for the surrounding planets.
      vec3 c=outgoingLight;
      c=min(c,vec3(.68))+.36*(1.-exp(-max(c-.68,vec3(0.))/.36));
      float edge=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),2.6);
      vec3 fuzz=mix(vec3(.46,.32,.17),vec3(.105,.135,.21),crown);
      outgoingLight=(c+edge*fuzz)*(1.+variation);
      #include <opaque_fragment>
    `,
      )
  }
  return fabric
}
