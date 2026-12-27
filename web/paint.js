// 两套画面共用的：小 Claude（自己一层，蹲下弹起时窗框不跟着动）、冒出来的爱心、调色、装图和编译。
const Paint = (() => {
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
// 一段动作是一张小图拼的大图：先是天光照着的每一格，再是灯照着的，再是透明度；影子另有一张：桌面映出来的颜色（天光、灯光），和桌面暗了几成
const FIG = `
uniform sampler2D cA,cB,dA,dB,fx;uniform vec4 crA,crB,drA,drB;uniform vec3 caA,caB,fkA,fkB,fig;uniform vec2 daA,daB;uniform float mixK,sq;uniform vec2 still;uniform vec4 ft[8];uniform vec2 fl[8];
vec3 unz(vec3 c){return pow(c,vec3(2.2))*2.;}
vec2 cell(float k,vec2 q,vec2 z,vec2 at){vec2 h=.5/z;return (vec2(mod(k,at.x),floor(k/at.x+.0001))+clamp(q,h,1.-h))/at;}
vec2 inner(float k,vec2 q,vec2 z,vec2 at){vec2 h=3.5/z;return (vec2(mod(k,at.x),floor(k/at.x+.0001))+clamp(q,h,1.-h))/at;}          // 倒影图一格挨着一格，离边远一点取，免得串到隔壁
vec2 self(vec2 p){p-=fig.xy;if(fig.z>.5)p.x=800.-p.x;return p;}                                      // 灯在右边的窗里，它左右翻过来
bool off(vec2 q){return q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.;}
void body(sampler2D t,vec4 r,vec3 at,vec3 k,vec2 p,out vec3 S,out vec3 L,out float a){S=vec3(0.);L=vec3(0.);a=0.;vec2 q=(p-r.xy)/r.zw;if(off(q))return;
 for(int j=0;j<2;j++){float w=j==0?1.-k.z:k.z,f=j==0?k.x:k.y;if(w<.002)continue;S+=w*unz(texture(t,cell(f,q,r.zw,at.xy)).rgb);L+=w*unz(texture(t,cell(f+at.z,q,r.zw,at.xy)).rgb);a+=w*texture(t,cell(f+2.*at.z,q,r.zw,at.xy)).r;}}
void claude(vec2 px,out vec3 S,out vec3 L,out float a){vec2 o=self(px),c=vec2(512.,704.),p=o;if(p.y<c.y&&abs(sq-1.)>.0005)p=c+(p-c)/vec2(1.+(1.-sq)*.5*smoothstep(0.,60.,c.y-p.y),sq);        // 脚不动，身子变矮变宽；旁边那盒纸巾（still 左边的）不跟着动
 body(cA,crA,caA,fkA,o.x<still.x?o:p,S,L,a);if(mixK>.001){vec3 s,l;float b;body(cB,crB,caB,fkB,o.x<still.y?o:p,s,l,b);S=mix(S,s,mixK);L=mix(L,l,mixK);a=mix(a,b,mixK);}}
struct Sh{vec2 k;vec3 s,l;};
Sh shade(sampler2D t,vec4 r,vec2 at,float n,vec3 k,vec2 p){Sh h=Sh(vec2(1.),vec3(0.),vec3(0.));vec2 q=(p-r.xy)/r.zw,z=r.zw*.5;if(off(q))return h;vec2 e2=min(q,1.-q)*z;float ed=smoothstep(0.,5.,min(e2.x,e2.y));h.k=vec2(0.);
 for(int j=0;j<2;j++){float w=j==0?1.-k.z:k.z,f=j==0?k.x:k.y;if(w<.002)continue;h.s+=w*pow(texture(t,inner(f,q,z,at)).rgb,vec3(2.2));h.l+=w*pow(texture(t,inner(f+n,q,z,at)).rgb,vec3(2.2));h.k+=w*texture(t,inner(f+2.*n,q,z,at)).rg;}h.k=mix(vec2(1.),h.k,ed);h.s*=ed;h.l*=ed;return h;}
Sh under(vec2 px){vec2 p=self(px);Sh h=shade(dA,drA,daA,caA.z,fkA,p);if(mixK>.001){Sh b=shade(dB,drB,daB,caB.z,fkB,p);h=Sh(mix(h.k,b.k,mixK),mix(h.s,b.s,mixK),mix(h.l,b.l,mixK));}return h;}
vec4 pops(vec2 px){vec4 r=vec4(0.);for(int i=0;i<8;i++){if(fl[i].y<=0.)continue;vec2 q=(px-ft[i].xy)/ft[i].z+.5;if(off(q))continue;float f=ft[i].w,k=floor(f);vec4 t=vec4(0.);
  for(int j=0;j<2;j++){float n=mod(k+float(j),64.),lo=clamp(log2(64./ft[i].z),0.,2.);vec2 b=(vec2(mod(n,16.),floor(n/16.))+clamp(q,.03,.97))/vec2(16.,8.);t+=vec4(unz(textureLod(fx,b,lo).rgb),textureLod(fx,b+vec2(0.,.5),lo).r)*(j==0?1.-(f-k):f-k);}
  t.rgb*=fl[i].x;t*=fl[i].y;r=t+r*(1.-t.a);}return r;}
vec3 agx(vec3 c){
 c=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*c;
 c=clamp((log2(max(c,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);vec3 x=c,x2=x*x,x4=x2*x2;
 c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 c=pow(max(c,0.),vec3(1.22));c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.24);
 c=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*c;return clamp(c,0.,1.);}
`;
const STEAM = { tired: [624, 660, 20, .55], down: [444, 682, 22, .7] };
const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, turn = () => new Promise(requestAnimationFrame);
const slot = () => ({ c: null, d: null, m: null, move: null, phase: 0, t: 0, fk: [0, 0, 0], wink: 0, blinkAt: 0 });
return { VS, FIG, slot,
  async picture(f) { const r = await fetch('img/' + f); if (!r.ok) throw Error(r.status + ' ' + f); return createImageBitmap(await r.blob(), RAW); },
  open(canvas) {                                                                  // 九扇窗共用一块画布，换窗时叠着化过去
    const g = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: !!canvas.keep, powerPreference: 'low-power' }); if (g) { g.getExtension('EXT_color_buffer_float'); g.getExtension('OES_texture_float_linear'); } return g;
  },
  async make(g, fs) {                                                              // 在后面慢慢编译，不卡住正在动的画面
    const par = g.getExtension('KHR_parallel_shader_compile'), p = g.createProgram(), x = [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, fs]].map(([t, s]) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); return x; }); g.linkProgram(p);
    while (par && !g.isContextLost() && !g.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 25));
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(x.map(x => g.getShaderInfoLog(x)).join('') + g.getProgramInfoLog(p)); const u = {}; return { p, u: k => u[k] ??= g.getUniformLocation(p, k) };
  },
  // 大图切成条，一格画面传一条，正在动的画面就不会顿
  async texture(g, f, mip, wrap) {
    const i = await this.picture(f), [w, h] = [i.width, i.height], t = this.upload(g, null, mip, wrap, [w, h]), H = Math.max(8, Math.ceil(5e5 / w));
    for (let y = 0; y < h; y += H) { const n = Math.min(H, h - y), p = await createImageBitmap(i, 0, y, w, n, RAW); await turn(); g.bindTexture(g.TEXTURE_2D, t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, w, n, g.RGBA, g.UNSIGNED_BYTE, p); p.close(); }
    i.close(); if (mip) { await turn(); g.bindTexture(g.TEXTURE_2D, t); g.generateMipmap(g.TEXTURE_2D); } if (g.isContextLost()) throw Error('画布刚刚被清空了'); return t;
  },
  upload(g, i, mip, wrap, size) {
    const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (size) g.texStorage2D(g.TEXTURE_2D, mip ? 1 + Math.floor(Math.log2(Math.max(...size))) : 1, g.RGBA8, ...size); else if (i) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, i); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); i?.close?.(); if (mip && i) g.generateMipmap(g.TEXTURE_2D);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, wrap || g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); return t;
  },
  // 一段动作的两张图装进一个空位
  async clip(g, name) { const m = NINE_META['c-' + name]; if (!m) throw Error('没有这段动作 ' + name); return Object.assign(slot(), { c: await this.texture(g, `c-${name}.webp`), d: await this.texture(g, `d-${name}.webp`), m, move: name }); },
  blend(g, k) { if (k < 1) { g.enable(g.BLEND); g.blendColor(0, 0, 0, k); g.blendFunc(g.CONSTANT_ALPHA, g.ONE_MINUS_CONSTANT_ALPHA); } else g.disable(g.BLEND); },
  free(g, S) { for (const k of ['c', 'd']) if (S?.[k]) g.deleteTexture(S[k]); if (S) S.c = S.d = null; },
  // 画之前把小 Claude 的东西交给显卡，从第几个贴图位开始用
  put(g, u, who, spot, at, blank) {
    const A = who.A, b = who.B?.c ? who.B : A; [['cA', A.c], ['cB', b.c], ['dA', A.d], ['dB', b.d], ['fx', who.fx || blank]].forEach(([k, t], i) => { g.activeTexture(g.TEXTURE0 + at + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(u(k), at + i); });
    for (const [S, n] of [[A, 'A'], [b, 'B']]) { const m = S.m; g.uniform4fv(u('cr' + n), m.rc); g.uniform4fv(u('dr' + n), m.sh); g.uniform3f(u('ca' + n), m.cols, m.rows, m.n); g.uniform2f(u('da' + n), m.sc, m.sr); g.uniform3fv(u('fk' + n), S.fk); }
    g.uniform3fv(u('fig'), spot); g.uniform1f(u('mixK'), who.B?.c ? who.mixK : 0); g.uniform1f(u('sq'), who.sq); g.uniform2f(u('still'), ...[A, b].map(S => /^sad$|-box$/.test(S.move) ? 418 : 0)); g.uniform4fv(u('ft[0]'), who.ft); g.uniform2fv(u('fl[0]'), who.fl);
    [who.A, who.B].forEach((S, i) => { const m = S?.c && STEAM[S.move.split('-')[0]]; g.uniform4f(u(i ? 'mugB' : 'mugA'), ...(m ? [spot[2] ? 800 - m[0] + spot[0] : m[0] + spot[0], m[1] + spot[1], m[2], m[3]] : [0, 0, 1, 0])); });         // 它捧着热茶时，热气从哪冒
  },
};
})();
