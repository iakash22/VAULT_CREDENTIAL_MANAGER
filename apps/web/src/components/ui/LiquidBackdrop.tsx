import { useEffect, useRef } from "react";
import type { LiquidColors } from "../../theme/themes";

const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/** Domain-warped flow, folded into thin bright ridges so it reads as liquid catching light. */
const FRAGMENT = `
precision mediump float;
uniform vec2 size;
uniform float t;
uniform float strength;
uniform vec3 body1;
uniform vec3 shade;
uniform vec3 glow;
uniform float light;
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  vec2 p=(uv-.5)*vec2(size.x/size.y,1.)*2.1;
  for(float i=1.;i<5.;i++){
    p.x+=.62/i*sin(i*1.55*p.y+t*.9+i*1.3);
    p.y+=.52/i*cos(i*1.35*p.x+t*.7);
  }
  float body=.5+.5*sin(p.x*1.25+p.y*.9);
  float ridge=pow(1.-abs(sin(p.x*1.1-p.y*.8)),7.);
  vec3 dark=vec3(.035,.043,.047);
  dark+=body1*pow(body,2.6)*.62;
  dark+=shade*pow(1.-body,5.)*.34;
  dark+=mix(glow,mix(body1,vec3(1.),.8),smoothstep(-.6,.9,p.y))*ridge*.34;
  dark*=mix(.5,1.,strength);
  // On light, colour is stained into the base instead of added to it.
  vec3 base=vec3(.913,.933,.925);
  vec3 day=mix(base,body1,pow(body,2.2)*.62);
  day=mix(day,shade,pow(1.-body,4.)*.46);
  day=mix(day,mix(glow,vec3(1.),.45),ridge*.7);
  day=mix(base,day,mix(.6,1.,strength));
  gl_FragColor=vec4(mix(dark,day,light),1.);
}`;

interface LiquidBackdropProps {
  /** Full colour and constant flow on the sign-in screen; dimmer inside the vault. */
  vivid: boolean;
  colors: LiquidColors;
  /** Inside the vault the liquid only flows for a moment when this changes. */
  pulse: string;
}

export function LiquidBackdrop({ vivid, pulse, colors }: LiquidBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vividRef = useRef(vivid);
  const wakeRef = useRef<() => void>(() => undefined);
  const colorsRef = useRef(colors);
  vividRef.current = vivid;
  colorsRef.current = colors;

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    const program = gl?.createProgram();
    if (!canvas || !gl || !program) {
      return undefined;
    }
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (shader) {
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
    };
    compile(gl.VERTEX_SHADER, VERTEX);
    compile(gl.FRAGMENT_SHADER, FRAGMENT);
    gl.bindAttribLocation(program, 0, "p");
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const size = gl.getUniformLocation(program, "size");
    const time = gl.getUniformLocation(program, "t");
    const strength = gl.getUniformLocation(program, "strength");

    const tints = (["body1", "shade", "glow"] as const).map((name) => gl.getUniformLocation(program, name));
    const light = gl.getUniformLocation(program, "light");

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let clock = 11;
    let energy = 1;
    let glow = vividRef.current ? 1 : 0;

    const draw = (now: number) => {
      frame = 0;
      // 30fps is enough for a slow flow and halves the blur work above it.
      if (now - last < 32) {
        frame = requestAnimationFrame(draw);
        return;
      }
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = vividRef.current ? 1 : 0;
      energy = vividRef.current ? 1 : energy * 0.955;
      glow = still.matches ? target : glow + (target - glow) * 0.07;
      clock += still.matches ? 0 : delta * (vividRef.current ? 0.16 : 0.75 * energy);
      gl.uniform2f(size, canvas.width, canvas.height);
      gl.uniform1f(time, clock);
      gl.uniform1f(strength, glow);
      const { main, shade, glow: ridge, light: isLight } = colorsRef.current;
      [main, shade, ridge].forEach((color, index) => gl.uniform3f(tints[index] ?? null, color[0] / 255, color[1] / 255, color[2] / 255));
      gl.uniform1f(light, isLight ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const moving = energy > 0.02 || Math.abs(target - glow) > 0.01;
      if (!still.matches && !document.hidden && moving) {
        frame = requestAnimationFrame(draw);
      }
    };
    const wake = () => {
      energy = 1;
      if (!frame) {
        last = performance.now() - 33;
        frame = requestAnimationFrame(draw);
      }
    };
    const resize = () => {
      canvas.width = Math.ceil(window.innerWidth / 2.5);
      canvas.height = Math.ceil(window.innerHeight / 2.5);
      gl.viewport(0, 0, canvas.width, canvas.height);
      wake();
    };
    wakeRef.current = wake;
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);

  useEffect(() => {
    wakeRef.current();
  }, [vivid, pulse, colors]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 h-full w-full bg-[radial-gradient(60%_60%_at_15%_20%,rgb(var(--accent-glow)/0.3),transparent),radial-gradient(50%_50%_at_90%_90%,rgb(var(--iri-3)/0.2),transparent)]"
    />
  );
}
