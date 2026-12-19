/**
 * The hero's band as a material: a ribbon of soft light where things usually are, with Kanchi's
 * line passing through it. Raw WebGL2, one full-screen triangle, one draw call per frame.
 *
 * It is a layer over the static SVG (src/components/Ribbon.astro), drawn from the same waves at
 * the same moment, and it fades in over it. It does not start with reduced motion or without
 * WebGL2, and it stops drawing while the hero is off-screen or the tab is hidden.
 */
import {
  BAND,
  FIELD,
  GLINT_POWER,
  LIGHT,
  threadWaves,
  type Wave,
} from "../lib/band";

/** At most this many device pixels per CSS pixel: the ribbon is soft, it needs no more. */
const MAX_DPR = 1.5;
/** The waves are slow; 30 frames a second is smooth for them and half the work. */
const FRAME_MS = 1000 / 30;
/** After it appears, the ribbon takes this long to reach its (slow) speed. */
const WAKE_S = 4;

const glslFloat = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const glslWaves = (waves: readonly Wave[]) =>
  waves.map((w) => `wave(vec4(${w.map(glslFloat).join(",")}),u,t)`).join("+");

const VERTEX = `#version 300 es
in vec2 p;
void main(){gl_Position=vec4(p,0.0,1.0);}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform vec2 uOffset;
uniform float uTime;
uniform float uDpr;
uniform vec3 uInk;
uniform vec3 uLine;
uniform vec3 uGlint;
uniform vec3 uAlpha;
out vec4 o;
const float TAU=6.2831853;
const vec3 L=vec3(${LIGHT.map(glslFloat).join(",")});
float wave(vec4 w,float u,float t){return w.x*sin(TAU*(w.y*u+t/w.w)+w.z);}
float centreAt(float u,float t){return (${glslFloat(BAND.centre)}+${glslWaves(BAND.centreWaves)})*${glslFloat(FIELD.height)};}
float halfAt(float u,float t){return (${glslFloat(BAND.half)}+${glslWaves(BAND.halfWaves)})*${glslFloat(FIELD.height)};}
float lineAt(float u,float t){return centreAt(u,t)+halfAt(u,t)*(${glslWaves(BAND.lineWaves)});}
${BAND.threads.map((_, k) => `float thread${k}(float u,float t){return ${glslWaves(threadWaves(k))};}`).join("\n")}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec4 over(vec4 top,vec4 under){return top+under*(1.0-top.a);}
void main(){
  vec2 frag=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y);
  vec2 f=(frag-uOffset)/uScale;
  float u=f.x/${glslFloat(FIELD.width)};
  float t=uTime;
  float px=1.0/uScale;
  float c=centreAt(u,t);
  float h=halfAt(u,t);
  float v=(f.y-c)/h;
  float twist=${glslWaves(BAND.twistWaves)};
  // The band: covered inside, a soft edge of two field units.
  float outside=(abs(v)-1.0)*h;
  float cover=1.0-smoothstep(-2.0,px,outside);
  // Its surface: turned along its length, bent a little across it.
  vec3 n=normalize(vec3(0.0,sin(twist)+v*0.35,cos(twist)));
  float diffuse=max(0.0,dot(n,L));
  float glint=pow(max(0.0,dot(n,normalize(L+vec3(0.0,0.0,1.0)))),${glslFloat(GLINT_POWER)});
  vec4 col=vec4(0.0);
  // A shadow under it, seen only on a light page.
  float below=f.y-(c+h);
  col=over(vec4(vec3(0.0),1.0)*uAlpha.z*smoothstep(0.0,3.0,below)*exp(-below/16.0),col);
  float a=uAlpha.x*(0.55+0.6*diffuse)*cover;
  col=over(vec4(uInk*a,a),col);
  float g=uAlpha.y*glint*cover;
  col=over(vec4(uGlint*g,g),col);
  // Light along the top edge.
  float top=abs(f.y-(c-h))*uScale;
  float rim=uAlpha.y*0.5*diffuse*exp(-top*top/(uDpr*uDpr));
  col=over(vec4(uGlint*rim,rim),col);
  // Nothing below is ever outside the band: skip the work there.
  if(abs(v)>1.1){o=col;return;}
  // The seven earlier days, as faint threads: what the band is made of.
  float threads=0.0;
${BAND.threads.map((_, k) => `  {float d=abs(f.y-(c+h*thread${k}(u,t)))*uScale;threads+=clamp(0.5*uDpr+0.5-d,0.0,1.0);}`).join("\n")}
  float ta=uAlpha.x*1.1*min(threads,2.0)*cover;
  col=over(vec4(uInk*ta,ta),col);
  // The line: constant width in CSS pixels, measured across its slope.
  float lu=lineAt(u,t);
  float slope=(lineAt(u+px/${glslFloat(FIELD.width)},t)-lu)/px;
  float d=abs(f.y-lu)*uScale/sqrt(1.0+slope*slope);
  float halo=0.07*exp(-(d*d)/(36.0*uDpr*uDpr));
  col=over(vec4(uLine*halo,halo),col);
  float stroke=clamp(0.75*uDpr+0.5-d,0.0,1.0);
  col=over(vec4(uLine*stroke,stroke),col);
  // A little static grain, so the soft gradients do not band.
  col.rgb+=(hash(gl_FragCoord.xy)-0.5)/255.0*col.a;
  o=col;
}`;

function hex(value: string, fallback: [number, number, number]) {
  const m = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return fallback;
  const h =
    m[1].length === 3
      ? m[1]
          .split("")
          .map((c) => c + c)
          .join("")
      : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function start(host: HTMLElement) {
  const canvas = host.querySelector("canvas");
  if (!canvas) return;
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return;

  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  // One triangle that covers the canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const U = {
    size: uniform("uSize"),
    scale: uniform("uScale"),
    offset: uniform("uOffset"),
    time: uniform("uTime"),
    dpr: uniform("uDpr"),
    ink: uniform("uInk"),
    line: uniform("uLine"),
    glint: uniform("uGlint"),
    alpha: uniform("uAlpha"),
  };

  const light = matchMedia("(prefers-color-scheme: light)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  // The colours are the page's tokens, read again when the system theme changes.
  const colours = () => {
    const style = getComputedStyle(host);
    gl.uniform3fv(
      U.ink,
      hex(style.getPropertyValue("--fg-default"), [0.93, 0.93, 0.94]),
    );
    gl.uniform3fv(
      U.line,
      hex(style.getPropertyValue("--fg-muted"), [0.64, 0.64, 0.67]),
    );
    gl.uniform3fv(U.glint, [1, 1, 1]);
    // Band (the token's 8%), glint, shadow.
    gl.uniform3fv(U.alpha, light.matches ? [0.07, 0.6, 0.05] : [0.08, 0.07, 0]);
  };

  let dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, MAX_DPR);
    const { width, height } = host.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    // Cover the box with the field, centred: the same as the SVG's "xMidYMid slice".
    const scale = Math.max(width / FIELD.width, height / FIELD.height);
    gl.uniform2f(U.size, canvas.width, canvas.height);
    gl.uniform1f(U.scale, scale * dpr);
    gl.uniform2f(
      U.offset,
      ((width - FIELD.width * scale) / 2) * dpr,
      ((height - FIELD.height * scale) / 2) * dpr,
    );
    gl.uniform1f(U.dpr, dpr);
    draw();
  };

  // Time runs only while the ribbon is drawn, so it resumes where it stopped.
  let time: number = BAND.start;
  let awake = 0;
  let last = 0;
  let frame = 0;
  let visible = false;
  let shown = false;

  const draw = () => {
    gl.uniform1f(U.time, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!shown) {
      shown = true;
      host.dataset.live = "";
    }
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME_MS) return;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    awake = Math.min(1, awake + dt / WAKE_S);
    // Ease in: the motion wakes up instead of starting at full speed.
    time += dt * awake * awake * (3 - 2 * awake);
    draw();
  };

  const run = () => {
    const should = visible && !document.hidden && !still.matches;
    if (should && !frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    } else if (!should && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  colours();
  resize();
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  }).observe(host);
  document.addEventListener("visibilitychange", run);
  light.addEventListener("change", () => {
    colours();
    draw();
  });
  still.addEventListener("change", () => {
    if (still.matches) delete host.dataset.live;
    run();
  });
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    frame = 0;
    delete host.dataset.live;
  });
}

const host = document.querySelector<HTMLElement>("[data-ribbon]");
if (host && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  start(host);
}
