// 画面：窗外的天和海是实时算的，屋里是渲好的图（天光一份、灯光一份），按状态混在一起。
// 用法：const s = Scene(g); await s.load(); s.draw(秒, 小 Claude, 几成)
const Scene = (() => {
const W = 800, H = 960, F = 1374, YH = 455;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const vec2 SZ=vec2(${W}.,${H}.); const float F=${F}.,YH=${YH}.,EYE=9.;
uniform float T,night,rain,glow,moon,calm;
`;
const SKY = `
uniform sampler2D clouds;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
// 天色：e 是离海平线的高度（正切值）
vec3 dome(float u,float e){
 e=max(e,0.);
 vec3 hz=lin(vec3(.80,.53,.55)),lo=lin(vec3(.42,.46,.70)),mi=lin(vec3(.205,.345,.640)),up=lin(vec3(.070,.160,.400));
 vec3 nh=lin(vec3(.20,.27,.43)),nl=lin(vec3(.125,.20,.37)),nm=lin(vec3(.065,.125,.275)),nu=lin(vec3(.030,.066,.165));
 vec3 rh=lin(vec3(.40,.46,.54)),rl=lin(vec3(.31,.38,.47)),rm=lin(vec3(.215,.28,.375)),ru=lin(vec3(.135,.19,.275));
 hz=mix(mix(hz,nh,night),rh,rain);lo=mix(mix(lo,nl,night),rl,rain);mi=mix(mix(mi,nm,night),rm,rain);up=mix(mix(up,nu,night),ru,rain);
 float side=exp(-pow((u-.06)/.30,2.));                                  // 太阳落下去的那一头更暖
 vec3 c=mix(mix(lo,hz,.45+.55*side*glow),lo,smoothstep(.0,.040,e));c=mix(c,mi,smoothstep(.015,.110,e));return mix(c,up,smoothstep(.08,.42,e));}
vec4 cloud(float u,float e,float lod){vec2 p=vec2(u/.72+.5+T*.00010,1.-e/.42);return textureLod(clouds,vec2(p.x,p.y),lod);}
vec3 heaven(float u,float e,float lod){
 vec3 c=dome(u,e);if(e<.42){
  vec4 k=cloud(u,max(e,.001),lod);float a=k.r*smoothstep(.0,.012,e)*(1.-.75*rain)*(1.-smoothstep(.34,.42,e));
  float low=exp(-e/.034);
  vec3 lit=mix(mix(lin(vec3(.40,.48,.72))*.62,lin(vec3(.86,.52,.53))*1.25,low),lin(vec3(.34,.42,.60))*.62,night),amb=mix(lin(vec3(.120,.195,.405)),lin(vec3(.050,.092,.205)),night);
  c=mix(c,(lit*k.g*k.g*.95+amb*(.35+.95*k.b*k.b))/max(k.r,.25)*k.r,a*.86);
  // 雨天：一整片压低的云
  if(rain>.01){vec2 q=vec2(u,e);float n=cloud(u*.6+.03,min(.40,.07+e*.8),lod+1.5).r*.6+cloud(u*.5-.12,min(.40,.18+e*.5),lod+2.).b*.5;c*=1.+rain*(n-.42)*.62;}
 }
 return c;}
`;
const SEA = `
const int NW=64;uniform vec4 wk[NW];uniform float wa[NW];
uniform sampler2D skyT;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float ridge(float u){float x=(u+.300)/.215;if(x>1.)return -1.;x=max(x,0.);                          // 左边远处的海岬
 float b=.034*pow(1.-x,.75)*(1.+.30*sin(x*5.+1.))+.0014;return b+(n1(u*230.)-.5)*.0016+(n1(u*620.)-.5)*.0009;}
vec3 glowAt(vec2 p,vec2 c,vec3 col,float r){float d=length(p-c);return col*(exp(-d*d/(r*r))+.10/(1.+pow(d/(r*2.2),2.)));}
// 远处的灯：x 方位，y 高度，z 亮度
const int NL=8;const vec4 LT[NL]=vec4[NL](vec4(.0050,.0014,.85,0.),vec4(.0095,.0014,.42,1.),vec4(.1210,.0012,.48,2.),vec4(.1262,.0012,.24,3.),vec4(-.156,.0095,.34,4.),vec4(-.139,.0062,.26,5.),vec4(-.122,.0040,.20,6.),vec4(-.0560,.0010,.22,7.));
vec3 lampC(int i){return i==0?vec3(1.,.72,.40):i==3?vec3(1.,.55,.34):vec3(1.,.74,.46);}
float tw(int i){return .80+.20*sin(T*(.5+.13*float(i))+float(i)*2.4);}
float beacon(){float p=mod(T,9.)/9.;return pow(max(0.,cos((p-.5)*6.2832)),18.);}                 // 灯塔九秒亮一次
const vec2 LH=vec2(-.0905,.0165);
vec3 outside(vec2 px){
 vec2 q=vec2((px.x-SZ.x*.5)/F,(YH-px.y)/F);float u=q.x,v=q.y;vec3 c;float pxs=1./F;
 float up=lin(vec3(.5)).x;
 vec3 far=mix(mix(lin(vec3(.150,.215,.400)),lin(vec3(.045,.080,.165)),night),lin(vec3(.20,.265,.345)),rain);
 if(v>=0.){
  c=heaven(u,v,0.);
  // 月亮和星
  if(moon>.01){vec2 m=vec2(-.100,.232);float d=length(q-m);vec3 mc=vec3(.95,.97,1.);float veil=1.-.75*cloud(u,v,1.).r;
   c+=moon*mc*(.95*smoothstep(.0072,.0062,d)*(.86+.14*n1(dot(q,vec2(900.,500.))))+.10*exp(-d/.016)+.035*exp(-d/.07))*veil;}
  if(night>.01){vec2 g=q*F/7.;vec2 id=floor(g);float r=h1(id.x*1.7+id.y*57.3);if(r>.978){vec2 o=fract(g)-.5-vec2(h1(r*91.)-.5,h1(r*37.)-.5)*.6;float s=exp(-dot(o,o)*60.)*(.10+1.1*pow(h1(r*7.),3.))*(.75+.25*sin(T*(.6+r)+r*99.));c+=night*vec3(.75,.85,1.)*s*.55*smoothstep(.03,.14,v)*(1.-.95*cloud(u,v,0.).r)*(1.-rain);}}
  float r=ridge(u);float a=smoothstep(-pxs*.7,pxs*.7,r-v);c=mix(c,mix(far*.52,far*.80,smoothstep(.0,.012,.012-v)),a);
  // 灯塔：一小截白塔
  float tx=abs(u-LH.x),tz=v-.0050;float tower=smoothstep(pxs,-pxs*.2,tx-(.00135-.05*max(tz,0.)))*step(0.,tz)*step(tz,LH.y-.0050);c=mix(c,far*1.35,tower);
 }else{
  float t=EYE/max(-v,.0009);vec2 P=vec2(u*t,t);float fx=t/F,fy=t*t/(EYE*F);
  vec2 s=vec2(0.);float vx=0.,vy=0.;vec2 D=vec2(0.);
  for(int i=0;i<18;i++){vec2 k=wk[i].xy;float w=exp(-.5*(k.x*k.x*fx*fx+k.y*k.y*fy*fy)*.30);D-=normalize(k)*wa[i]/length(k)*w*sin(dot(k,P)+wk[i].w);}
  vec2 Q=P-D*1.05;
  float gust=.62+.76*n1(P.x*.012+P.y*.004+T*.02)*n1(P.y*.010-T*.013+4.);                          // 一阵一阵的风，水面有深有浅
  for(int i=0;i<NW;i++){vec2 k=wk[i].xy;float a=wa[i]*(i<14?1.:gust)*mix(1.,1.45,rain)*mix(1.,.72,calm);float w=exp(-.5*(k.x*k.x*fx*fx+k.y*k.y*fy*fy)*.30);
   vec2 g=normalize(k)*a;s+=g*w*cos(dot(k,Q)+wk[i].w);vec2 r=.5*g*g*(1.-w*w);vx+=r.x;vy+=r.y;}
  float sy=sqrt(vy),sx=sqrt(vx);vec3 d=normalize(vec3(u,1.,v));
  vec3 n=normalize(vec3(-s.x,-(s.y+.95*sy),1.));float cs=max(dot(-d,n),.015);vec3 R=d+2.*cs*n;R.z=abs(R.z)+.004;
  float ru=R.x/max(R.y,.2),re=R.z/max(R.y,.2);
  float lod=clamp(log2(1.+(sx+sy)*46.),0.,6.);
  vec3 sky=textureLod(skyT,vec2(clamp(ru/.72+.5,.01,.99),clamp(re/.84,.002,.998)),lod).rgb;
  float rr=ridge(u+(ru-u)*.4);if(rr>0.)sky=mix(sky,far*.55,smoothstep(rr*1.9+.012,rr*.5,re)*.85);
  float fr=.02+.98*pow(1.-cs,5.);fr=mix(fr,.55,.35*smoothstep(.02,.0,-v));
  vec3 body=mix(mix(lin(vec3(.055,.125,.235)),lin(vec3(.018,.045,.100)),night),lin(vec3(.13,.18,.225)),rain);
  c=mix(body,sky,fr);
  // 灯和月亮在水里拉出的光
  float bx=vx+.00030,by=vy+.00100;
  for(int i=0;i<=NL;i++){vec2 L=i<NL?LT[i].xy:LH;float pw=i<NL?LT[i].z*tw(i):beacon()*1.1;vec3 h=normalize(normalize(vec3(L.x,1.,L.y))-d);vec2 ns=vec2(-h.x/h.z,-h.y/h.z)-s;
   float pr=exp(-.5*(ns.x*ns.x/bx+ns.y*ns.y/by))/sqrt(bx*by);c+=(i<NL?lampC(i):vec3(1.,.82,.55))*pw*pr*fr*.00165*mix(1.,1.5,night);}
  {vec3 h=normalize(normalize(vec3(.030,1.,.115))-d);vec2 ns=vec2(-h.x/h.z,-h.y/h.z)-s;c+=lin(vec3(.66,.74,.96))*glow*(1.-night)*(1.-rain)*exp(-.5*(ns.x*ns.x/(bx*2.2+.0075)+ns.y*ns.y/(by*1.1)))/sqrt((bx+.0034)*by)*fr*.0060;}   // 云缝里漏下来的一片天光
  if(moon>.01){vec3 h=normalize(normalize(vec3(-.100,1.,.232))-d);vec2 ns=vec2(-h.x/h.z,-h.y/h.z)-s;float pr=exp(-.5*(ns.x*ns.x/(bx*.9)+ns.y*ns.y/by))/sqrt(bx*by);c+=moon*vec3(.80,.88,1.)*pr*fr*.0115;}
  c=mix(c,mix(dome(u,.004),far,.35)*.80,.42*exp(-(-v)/.0045));                                     // 海平线上一点水汽
 }
 for(int i=0;i<NL;i++)c+=glowAt(q,LT[i].xy,lampC(i)*LT[i].z*tw(i),.00115)*1.25;
 float b=beacon();c+=glowAt(q,LH,vec3(1.,.84,.58)*(.10+1.5*b),.00140);c+=vec3(1.,.82,.55)*b*.050*exp(-length((q-LH)*vec2(.55,1.6))/.016);
 if(rain>.01){                                                                                    // 雨丝和远处的雨幕
  c=mix(c,mix(dome(u,.03),vec3(dot(c,vec3(.33))),.3),rain*.20*exp(-abs(v)/.09));
  for(int k=0;k<3;k++){float z=1.+float(k)*.8;vec2 g=vec2((px.x+px.y*.075)/(7.5*z),px.y/(150.*z)+T*(3.3-.5*float(k)));g.y+=h1(floor(g.x)+float(k)*31.)*17.;vec2 id=floor(g),f=fract(g);float r=h1(id.x*3.1+id.y*71.7+float(k)*9.);
   if(r>.70)c+=rain*lin(vec3(.62,.70,.80))*.105/z*smoothstep(.5,.15,abs(f.x-.5)*z*1.6)*smoothstep(0.,.25,f.y)*smoothstep(.62,.35,f.y)*(r-.55);}
 }
 return c;}
`;
const OUT = `
uniform sampler2D branch,petal;uniform float useBranch,wind;uniform vec4 pt[10],pl[10];
vec3 dec(vec3 c){return pow(c,vec3(2.2))*2.;}
vec2 sway(vec2 px){vec2 r=px-vec2(820.,0.);float d=clamp(length(r)/400.,0.,1.25),k=.62+.75*wind,gust=.62+.38*sin(T*.21+.6)*sin(T*.33+2.),w=d*d*k*gust,u=px.x*.0085-px.y*.0060;
 float an=(sin(T*.88-u)*.0155+sin(T*1.47-u*2.1+1.)*.0068)*w;vec2 a=vec2(-r.y,r.x)*an+vec2(sin(T*.71+2.)*2.1,sin(T*1.13+u*2.)*2.4)*w;                    // 整枝绕着枝根慢慢摆，梢上摆得最开
 return a+vec2(sin(T*2.05+px.x*.036+px.y*.021)*1.15+sin(T*3.3+px.y*.058)*.45,sin(T*2.5+px.y*.034-px.x*.019)*1.05+sin(T*3.9+px.x*.061)*.40)*d*k;}                    // 一簇一簇轻轻颤
vec4 petals(vec2 px,float side){vec4 r=vec4(0.);for(int i=0;i<10;i++){if(abs(pl[i].z-side)>.5||pl[i].w<=0.)continue;vec2 q=(px-pt[i].xy)/pt[i].z+.5;if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.)continue;
  float f=pt[i].w,k=floor(f);vec4 t=vec4(0.);for(int j=0;j<2;j++){float n=mod(k+float(j),64.);vec2 b=(vec2(mod(n,16.),floor(n/16.))+clamp(q,.03,.97))/vec2(16.,8.);float lo=clamp(log2(64./pt[i].z),0.,2.);vec4 s=vec4(dec(textureLod(petal,b,lo).rgb),textureLod(petal,b+vec2(0.,.5),lo).r);t+=s*(j==0?1.-(f-k):f-k);}
  t.rgb*=pl[i].x*vec3(.92,.97,1.10)+pl[i].y*vec3(1.6,1.02,.60);t*=pl[i].w;r=t+r*(1.-t.a);}return r;}
uniform sampler2D plate;uniform float steam;uniform vec4 mugA,mugB;
uniform float useRoom,lamp,dayK,warm,EV,branchK;
vec3 faint(vec3 k){float l=dot(k,vec3(.2126,.7152,.0722));return mix(k,vec3(l),smoothstep(.25,.9,l))/(1.+2.2*l);}
float puff(vec2 p){float i=floor(p.y),f=fract(p.y);return mix(n1(p.x+i*17.3),n1(p.x+(i+1.)*17.3),f*f*(3.-2.*f));}
float steamAt(vec2 px,vec4 m){vec2 q=(px-m.xy)/m.z;if(m.w<=0.||q.y>.1||q.y<-3.4||abs(q.x)>1.6)return 0.;float h=-q.y;float bend=(puff(vec2(q.x*.3+3.,h*.9-T*.42))-.5)*1.3*h*.55+.10*h*h;float w=.30+.26*h;float x=(q.x-bend)/w;
 float n=puff(vec2(q.x*2.3+9.,h*2.1-T*.75))*.6+puff(vec2(q.x*4.7,h*4.3-T*1.2))*.4;return m.w*exp(-x*x*1.6)*smoothstep(0.,.35,h)*exp(-h*.85)*smoothstep(.30,.80,n);}uniform vec3 skyTint,view;uniform float footK;uniform vec2 canvas;out vec4 o;
void main(){vec2 px=view.xy+vec2(gl_FragCoord.x,canvas.y-gl_FragCoord.y)*view.z,uv=clamp(px/SZ,.0005,.9995);
 vec3 c=vec3(0.),S=vec3(0.),L=vec3(0.);float a=0.;
 if(useRoom>.5){S=dec(texture(plate,vec2(uv.x/3.,uv.y)).rgb);L=dec(texture(plate,vec2((uv.x+1.)/3.,uv.y)).rgb);a=texture(plate,vec2((uv.x+2.)/3.,uv.y)).r;
  Sh h=under(px);S=S*h.k.x+h.s;L=L*h.k.y+h.l;vec3 s,l;float k;claude(px,s,l,k);S=S*(1.-k)+s;L=L*(1.-k)+l;a+=(1.-a)*k;}
 if(a<.996){c=outside(px);if(useBranch>.5){vec2 b=(px+sway(px)-vec2(338.,4.))/vec2(440.,396.);if(b.x>.012&&b.y<.985&&b.x<.997&&b.y>.0){b.x/=3.;float ba=textureLod(branch,b+vec2(2./3.,0.),.3).r;vec3 bs=dec(textureLod(branch,b,.3).rgb)*skyTint*dayK*branchK+dec(textureLod(branch,b+vec2(1./3.,0.),.3).rgb)*lamp;c=c*(1.-ba)+bs;}
  vec4 q=petals(px,0.);c=c*(1.-q.a)+q.rgb;}c*=1.-a;}
 {vec2 d=(px-vec2(515.,640.))/vec2(128.,112.);float f=exp(-dot(d,d));S*=1.+1.25*f;L*=1.+.85*f;}                       // 小 Claude 身上多一团光，脸不发暗
 c+=S*skyTint*dayK+L*lamp*vec3(1.,mix(1.,.94,warm),mix(1.,.84,warm))+faint(L)*vec3(.105,.125,.195)*max(0.,1.-lamp*1.25);      // 最后一项：熄灯后剩的一点夜光
 if(useBranch>.5){vec4 q=petals(px,1.);c=c*(1.-q.a)+q.rgb;}
 {vec4 q=pops(px);c=c*(1.-q.a)+q.rgb;}
 {float d=distance(px,vec2(83.,512.));c+=lamp*vec3(1.,.60,.27)*(.110*exp(-d/46.)+.030*exp(-d/150.));}                 // 灯的光晕
 float st=steamAt(px,mugA)*(1.-mixK)+steamAt(px,mugB)*mixK;c+=st*(lamp*vec3(.62,.44,.28)+dayK*skyTint*vec3(.10,.14,.24));                // 杯子上的热气
 c*=exp2(EV);
 c=agx(c);
 c+=a*vec3(.120,.088,.092)*pow(vec3(1.)-min(c,1.),vec3(5.));                                                  // 木框最暗的地方留一点暖色，不要死黑
 vec2 g=px/SZ-.5;c*=1.-.10*dot(g,g)*2.;
 c=mix(c,mix(vec3(.345,.415,.600),vec3(.215,.310,.520),smoothstep(784.,960.,px.y)),smoothstep(750.,784.,px.y)*footK);            // 只留窗的时候，下面垫海的蓝
 float r=fract(sin(dot(gl_FragCoord.xy+mod(floor(T*12.),64.)*7.3,vec2(12.9898,78.233)))*43758.5453);c+=(r-.5)*.013;
 o=vec4(c,1.);}`;
const SKYPASS = `uniform vec2 R;out vec4 o;void main(){vec2 f=gl_FragCoord.xy/R;o=vec4(heaven((f.x-.5)*.72,f.y*.84,0.),1.);}`;

return function (g) {
  let progs = null, pSky, pMain, tPlate, tCloud, tBranch, tPetal, loading = null; const none = Paint.upload(g, null);
  const pt = new Float32Array(40), pl = new Float32Array(40);
  const SW = 512, SH = 256, tSky = g.createTexture(); g.bindTexture(g.TEXTURE_2D, tSky); g.texStorage2D(g.TEXTURE_2D, 8, g.RGBA16F, SW, SH);
  for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tSky, 0);
  // 海浪：六十四道波，长短、方向、快慢都按真实的水算
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, NW = 64, wk = new Float32Array(NW * 4), wa = new Float32Array(NW), pace = [];
  for (let i = 0; i < NW; i++) { const len = 46 * Math.pow(.42 / 46, (i + rnd() * .8) / NW), k = 2 * Math.PI / len, sp = (rnd() + rnd() + rnd() - 1.5) / 1.5, th = -Math.PI / 2 + .35 + sp * (i < 14 ? .75 : 1.5);
    wk.set([k * Math.cos(th), k * Math.sin(th), 0, 0], i * 4); pace.push([Math.sqrt(9.81 * k) * .9, rnd() * 6.2832]); wa[i] = Math.sqrt(2 * .0125 / NW) * (i < 8 ? .75 : 1); }
  const st = { footK: 0, view: [0, 0, 1], night: 0, rain: 0, glow: 1, moon: 0, calm: 0, lamp: 1, dayK: 1, warm: 0, EV: .55, branchK: 1.7, wind: .3, skyTint: [1, 1, 1] };
  const common = (P, t) => { g.useProgram(P.p); g.uniform1f(P.u('T'), t); for (const k of ['night', 'rain', 'glow', 'moon', 'calm']) g.uniform1f(P.u(k), st[k]); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tCloud); g.uniform1i(P.u('clouds'), 0); };
  let sky = '';
  const N = { stale() { sky = ''; }, st, pt, pl, name: 'sea', spot: [0, 0, 0],
    load: () => loading ??= (async () => {
      [pSky, pMain] = await (progs ??= Promise.all([Paint.make(g, HEAD + SKY + SKYPASS), Paint.make(g, HEAD + SKY + SEA + Paint.FIG + OUT)]));
      tPlate = await Paint.texture(g, 'sea.webp'); tCloud = await Paint.texture(g, 'clouds.webp', true, g.MIRRORED_REPEAT); tPetal = await Paint.texture(g, 'petals.png', true); tBranch = await Paint.texture(g, 'branch.png', true); sky = '';        // 云一直往一边飘，飘过头就镜像接上
    })().catch(e => { loading = null; throw e; }),
    free() { for (const t of [tPlate, tCloud, tBranch, tPetal]) g.deleteTexture(t); loading = null; },
    draw(t, dt, who, k = 1) {
    const key = [st.night, st.rain, st.glow].map(v => v.toFixed(3)).join() + (t / 4 | 0);
    if (key !== sky) { sky = key; g.disable(g.BLEND); common(pSky, t); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.viewport(0, 0, SW, SH); g.uniform2f(pSky.u('R'), SW, SH); g.drawArrays(g.TRIANGLES, 0, 3); g.bindTexture(g.TEXTURE_2D, tSky); g.generateMipmap(g.TEXTURE_2D); }
    const canvas = g.canvas; common(pMain, t); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, canvas.width, canvas.height); Paint.blend(g, k);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tSky); g.uniform1i(pMain.u('skyT'), 1);
    g.uniform1f(pMain.u('useRoom'), tPlate ? 1 : 0); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, tPlate || none); g.uniform1i(pMain.u('plate'), 2); Paint.put(g, pMain.u, who, N.spot, 5, none);
    pace.forEach(([w, p], i) => { wk[i * 4 + 3] = (p - w * t) % 6.283185307179586; });              // 浪走到哪了：在这里算，开一整天也不会抖
    g.uniform4fv(pMain.u('wk'), wk); g.uniform1fv(pMain.u('wa'), wa); g.uniform2f(pMain.u('canvas'), canvas.width, canvas.height); g.uniform3fv(pMain.u('view'), st.view); g.uniform1f(pMain.u('footK'), st.footK);
    if (tBranch) { g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, tBranch); g.uniform1i(pMain.u('branch'), 3); g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, tPetal); g.uniform1i(pMain.u('petal'), 4); }
    g.uniform1f(pMain.u('useBranch'), tBranch ? 1 : 0); g.uniform4fv(pMain.u('pt'), pt); g.uniform4fv(pMain.u('pl'), pl);
    for (const k of ['lamp', 'dayK', 'warm', 'EV', 'branchK', 'wind']) g.uniform1f(pMain.u(k), st[k]); g.uniform3fv(pMain.u('skyTint'), st.skyTint);
    g.drawArrays(g.TRIANGLES, 0, 3); } };
  return N;
};
})();
