import type { Basis, View } from './math';
import { basisMatrix } from './math';

export interface GlobeSurface {
  draw(view: View, basis: Basis, time: number): void;
  kind: 'webgl' | '2d';
}

const VERT = 'attribute vec2 position; void main(){gl_Position=vec4(position,0.,1.);}';

function frag(derivatives: boolean): string {
  return [
    derivatives ? '#extension GL_OES_standard_derivatives : enable' : '',
    'precision highp float;',
    'uniform vec2 size,center;',
    'uniform float radius,dpr;',
    'uniform float time;',
    'uniform mat3 basis;',
    'uniform sampler2D coast;',
    'const float pi=3.14159265359;',
    'float orbitalRing(vec2 p,float angle,vec2 axes,float taper){',
    '  float c=cos(angle),s=sin(angle);',
    '  vec2 q=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);',
    '  float error=abs(length(q/axes)-1.);',
    '  float width=(1.05/radius)*mix(.55,1.7,taper);',
    '  return (1.-smoothstep(width*.18,width*2.2,error))*taper;',
    '}',
    // Layered wave field on the sphere; its gradient gives the water surface normal.
    'float waves(vec3 q,float t){',
    '  float w=0.;',
    '  w+=sin(dot(q,vec3( 17., 9., 13.))+t*0.90);',
    '  w+=0.70*sin(dot(q,vec3(-12.,21., 8.))-t*0.70+1.3);',
    '  w+=0.45*sin(dot(q,vec3(26.,-17.,22.))+t*1.30+2.1);',
    '  w+=0.28*sin(dot(q,vec3(-34.,27.,-20.))-t*1.70);',
    '  w+=0.18*sin(dot(q,vec3(45.,35., 40.))+t*2.20+0.7);',
    '  return w;',
    '}',
    // Expanding ripple rings radiating from a few slowly drifting centres.
    'float rippleRings(vec3 q,vec3 c,float t,float speed){',
    '  float d=acos(clamp(dot(q,normalize(c)),-1.,1.));',
    '  float phase=d*34.-t*speed;',
    '  float ring=pow(.5+.5*sin(phase),6.);',
    '  float fade=exp(-d*1.6)*smoothstep(0.,.25,d);',
    '  return ring*fade;',
    '}',
    'void main(){',
    '  vec2 p=(vec2(gl_FragCoord.x/dpr,size.y-gl_FragCoord.y/dpr)-center)/radius;',
    '  float distanceToCenter=length(p);',
    '  vec2 light=normalize(vec2(-.77,-.65));',
    '  float aspectLight=clamp(.5+.5*dot(p/max(.01,distanceToCenter),light),0.,1.);',
    '  if(distanceToCenter>1.){',
    '    float h=distanceToCenter-1.;',
    '    float aura=exp(-h*21.)*(1.-smoothstep(.025,.16,h));',
    '    float glass=(1.-smoothstep(.156,.166,h))*exp(-abs(h-.159)*24.);',
    '    float shell=exp(-abs(h-.161)*300.);',
    '    float alpha=aura*(.045+.31*pow(aspectLight,2.))+glass*(.055+.15*aspectLight)+shell*(.055+.09*aspectLight);',
    '    float orbit1=orbitalRing(p+vec2(.014,.027),.52,vec2(1.42,.50),.4+.6*aspectLight);',
    '    float orbit2=orbitalRing(p+vec2(.035,-.05),-.35,vec2(1.36,.57),.3+.7*(1.-aspectLight));',
    '    float orbitalAlpha=.36*orbit1+.31*orbit2;',
    '    if(alpha+orbitalAlpha<.001)discard;',
    // Violet atmosphere, lilac orbital rings.
    '    vec3 tint=mix(vec3(.14,.07,.30),vec3(.52,.38,.82),aspectLight);',
    '    vec3 halo=mix(tint,vec3(.34,.22,.62),orbitalAlpha/(alpha+orbitalAlpha));',
    '    float opacity=min(1.,alpha+orbitalAlpha);',
    '    gl_FragColor=vec4(halo,opacity);return;',
    '  }',
    '  float z=sqrt(max(0.,1.-dot(p,p)));',
    '  vec3 viewN=vec3(p.x,-p.y,z);',
    '  vec3 n=normalize(basis*viewN);',
    '  vec2 uv=vec2(atan(n.x,n.z)/(2.*pi)+.5,.5-asin(n.y)/pi);',
    '  float edge=1.-z;',
    '  float lighting=pow(aspectLight,2.0);',
    // Ocean: midnight indigo-violet in shadow, royal amethyst / plum toward the light.
    '  vec3 ocean=mix(vec3(.007,.003,.020),vec3(.020,.009,.052),.45+.29*n.y+.18*n.z);',
    '  ocean=mix(ocean,vec3(.048,.022,.112),lighting*.55);',
    '  ocean+=vec3(.030,.016,.070)*edge*lighting;',
    '  float field=sin(4.5*n.x+2.4*n.y+1.7*sin(4.1*n.z))+',
    '              .74*cos(6.8*n.y-2.9*n.z+1.3*sin(3.2*n.x))+',
    '              .24*sin(12.*n.z+4.5*n.y+1.8*cos(n.x*9.))+',
    '              .105*cos(21.*n.x+2.*sin(n.y*16.));',
    '  float spacing=field*2.15;',
    '  float contourWidth=' + (derivatives ? 'clamp(fwidth(spacing)*dpr*.65,.001,.20)' : '.016') + ';',
    '  float contour=1.-smoothstep(contourWidth*.15,contourWidth,abs(fract(spacing)-.5));',
    '  vec3 color=ocean+vec3(.050,.032,.105)*contour*(.60+.40*lighting)*smoothstep(.01,.19,z);',
    // Land coverage at this pixel (used to keep ripples off the continents).
    '  float landHere=texture2D(coast,uv).r;',
    '  float water=1.-smoothstep(.35,.65,landHere);',
    // Ripples: wave normal from finite differences of the wave field, in view space.
    '  vec3 q=n;',
    '  float e=0.012;',
    '  float w0=waves(q,time);',
    '  vec3 tx=normalize(cross(abs(q.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.),q));',
    '  vec3 ty=cross(q,tx);',
    '  float wx=waves(normalize(q+tx*e),time);',
    '  float wy=waves(normalize(q+ty*e),time);',
    '  vec3 worldGrad=(tx*(wx-w0)+ty*(wy-w0))/e;',
    // basis rows map world -> view (right, up, fwd).
    '  vec3 viewGrad=vec3(dot(basis[0],worldGrad),dot(basis[1],worldGrad),dot(basis[2],worldGrad));',
    '  viewGrad-=viewN*dot(viewGrad,viewN);',
    '  vec3 wn=normalize(viewN-viewGrad*0.012);',
    '  vec3 L=normalize(vec3(-.55,.60,.58));',
    '  vec3 Hv=normalize(L+vec3(0.,0.,1.));',
    '  float diff=clamp(dot(wn,L),0.,1.);',
    '  float spec=pow(clamp(dot(wn,Hv),0.,1.),90.);',
    '  float crest=smoothstep(.6,2.2,w0);',
    // Caustic-like interference shimmer.
    '  float caustic=pow(abs(sin(w0*1.7+time*.35)*cos(dot(q,vec3(17.,-13.,9.))-time*.8)),6.);',
    '  float rings=rippleRings(q,vec3(.35,.25,.90),time,1.6)',
    '             +rippleRings(q,vec3(-.80,-.30,.50),time,1.25)',
    '             +rippleRings(q,vec3(.55,-.65,-.45),time,1.9);',
    '  float rippleShade=(diff-.55)*.55+crest*.35;',
    '  vec3 waterAdd=vec3(.16,.09,.34)*rippleShade+vec3(.50,.36,.90)*rings*.26+vec3(.45,.32,.85)*caustic*.20;',
    '  color+=waterAdd*water*(.45+.40*lighting+.15)*smoothstep(.0,.12,z);',
    '  color+=vec3(.88,.82,1.)*spec*water*.30*(.35+.65*lighting);',
    // Dot-matrix land: muted lavender-slate to crisp lilac-white.
    '  float row=floor(uv.y*248.);',
    '  float count=max(4.,floor(496.*sin((row+.5)*pi/248.)+.5));',
    '  vec2 cell=vec2(uv.x*count+mod(row,2.)*.5,uv.y*248.);',
    '  vec2 offset=fract(cell)-.5;',
    '  vec2 sampleUV=uv-offset/vec2(count,248.);',
    '  float land=texture2D(coast,sampleUV).r;',
    '  float dots=(1.-smoothstep(.13,.255,length(offset)))*land;',
    '  float facingLight=dot(viewN,normalize(vec3(-.75,.54,.16)));',
    '  float sparkle=.5+.5*sin(dot(floor(cell),vec2(18.37,6.79)));',
    '  vec3 dotColor=mix(vec3(.42,.36,.56),vec3(.93,.89,1.),clamp(.30+.48*facingLight+.21*sparkle,0.,1.));',
    '  color=mix(color,dotColor,dots);',
    // Lilac rim glow and near-white glint.
    '  float rim=pow(edge,2.4)*(.14+1.25*lighting);',
    '  color=mix(color,vec3(.60,.46,.90),clamp(rim,0.,1.));',
    '  float glint=pow(edge,4.7)*(.10+1.7*pow(aspectLight,3.8));',
    '  color=mix(color,vec3(.97,.94,1.),clamp(glint,0.,1.));',
    '  gl_FragColor=vec4(color,1.);',
    '}',
  ].join('\n');
}

export function createWebGLSurface(canvas: HTMLCanvasElement, land: HTMLImageElement): GlobeSurface | null {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const deriv = !!gl.getExtension('OES_standard_derivatives');

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader error');
    return sh;
  };
  let program: WebGLProgram;
  try {
    program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, frag(deriv)));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link failed');
  } catch {
    return null;
  }
  gl.useProgram(program);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const upload = () => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, land);
  };
  if (land.complete && land.naturalWidth) upload();
  else land.addEventListener('load', upload, { once: true });

  const u = Object.fromEntries(
    ['size', 'center', 'radius', 'dpr', 'basis', 'time'].map((n) => [n, gl.getUniformLocation(program, n)]),
  );

  return {
    kind: 'webgl',
    draw(view, basis, time) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.size, view.width, view.height);
      gl.uniform2f(u.center, view.x, view.y);
      gl.uniform1f(u.radius, view.radius);
      gl.uniform1f(u.dpr, view.scale);
      gl.uniformMatrix3fv(u.basis, false, basisMatrix(basis));
      gl.uniform1f(u.time, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

/** 2D fallback: orbital rings, atmosphere, shaded sphere and sampled land dots. */
export function create2DSurface(canvas: HTMLCanvasElement, land: HTMLImageElement): GlobeSurface {
  const ctx = canvas.getContext('2d')!;
  let dots: [number, number, number][] = [];
  const build = () => {
    const off = document.createElement('canvas');
    off.width = land.width;
    off.height = land.height;
    const octx = off.getContext('2d')!;
    octx.drawImage(land, 0, 0);
    const px = octx.getImageData(0, 0, off.width, off.height).data;
    dots = [];
    for (let lat = -84; lat < 85; lat += 1.35) {
      const a = (lat * Math.PI) / 180;
      const c = Math.cos(a);
      for (let lon = -180; lon < 180; lon += 1.35 / c) {
        const x = Math.floor(((lon + 180) / 360) * off.width);
        const y = Math.floor(((90 - lat) / 180) * off.height);
        if (px[(y * off.width + x) * 4] < 128) continue;
        const b = (lon * Math.PI) / 180;
        dots.push([c * Math.sin(b), Math.sin(a), c * Math.cos(b)]);
      }
    }
  };
  if (land.complete && land.naturalWidth) build();
  else land.addEventListener('load', build, { once: true });

  const d = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  return {
    kind: '2d',
    draw(view, basis, time) {
      void time;
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      ctx.save();
      ctx.translate(view.x, view.y);
      for (const [rot, ax, ay] of [
        [0.52, 1.42, 0.5],
        [-0.35, 1.36, 0.57],
      ]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, view.radius * ax, view.radius * ay, rot, 0, 2 * Math.PI);
        ctx.lineWidth = 1.15;
        ctx.strokeStyle = 'rgba(168,132,230,.28)';
        ctx.stroke();
      }
      const halo = ctx.createRadialGradient(0, 0, view.radius, 0, 0, view.radius * 1.17);
      halo.addColorStop(0, 'rgba(120,85,200,.15)');
      halo.addColorStop(0.53, 'rgba(100,70,170,.03)');
      halo.addColorStop(0.96, 'rgba(130,95,200,.15)');
      halo.addColorStop(1, 'rgba(150,120,220,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, view.radius * 1.17, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();

      const body = ctx.createRadialGradient(
        view.x + view.radius * 0.1,
        view.y + view.radius * 0.06,
        view.radius * 0.06,
        view.x,
        view.y,
        view.radius,
      );
      body.addColorStop(0, '#05030c');
      body.addColorStop(0.87, '#0a0616');
      body.addColorStop(0.963, '#241548');
      body.addColorStop(1, '#9d84dc');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(view.x, view.y, view.radius, 0, 2 * Math.PI);
      ctx.fill();

      ctx.fillStyle = '#b3a6d6';
      ctx.beginPath();
      const r = Math.max(0.55, view.radius * 0.002);
      for (const p of dots) {
        if (d(p, basis.fwd) <= 0) continue;
        const x = view.x + view.radius * d(p, basis.right);
        const y = view.y - view.radius * d(p, basis.up);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    },
  };
}
