// 另外八扇窗。屋子、远景、花枝是渲好的图（天光、日光、灯光分开存，在这里混）；天空、云、雪、雨、星星、水和光是实时算的。
// 用法：const n = Nine(g, 'moon'); await n.load(); n.draw(秒, 隔了几秒, 小 Claude, 几成)
const Nine = (() => {
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
const vec2 SZ=vec2(800.,960.);const float F=1374.,YH=455.;
uniform vec2 canvas;uniform vec3 view;uniform float T,on,amp,prog,wind,EV,footK,dusk;
uniform vec3 tW,tF,tK,fS,fK,foot,rm,fill;uniform vec2 bo;uniform vec4 mugA,mugB;
uniform sampler2D room,far,near,clouds,petal,ex1,ex2;uniform vec4 rF,rN,pt[10],pl[10];
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 dec(vec3 c){return pow(c,vec3(2.2))*2.;}
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.5;}return s;}
vec2 at(vec2 px){return vec2(px.x-400.,YH-px.y)/F;}
vec4 pick(sampler2D t,vec4 r,vec2 px,float lod,vec3 w,vec3 k){vec2 q=(px-r.xy)/r.zw;if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.)return vec4(0.);
 vec2 e=vec2(exp2(lod)*.6)/r.zw;q=clamp(q,e,1.-e);q.x/=3.;return vec4(dec(textureLod(t,q,lod).rgb)*w+dec(textureLod(t,q+vec2(1./3.,0.),lod).rgb)*k,textureLod(t,q+vec2(2./3.,0.),lod).r);}
vec2 sway(vec2 px,vec2 an,float L){float d=clamp(distance(px,an)/L,0.,1.25),w=d*d*(.45+wind);return vec2(sin(T*.83)*1.6+sin(T*1.37+1.)*.9,sin(T*.71+2.)*1.7+sin(T*1.21)*.8)*w+vec2(sin(T*2.1+px.x*.031+px.y*.017),sin(T*2.6+px.y*.027))*.45*d*(.4+wind);}
// 远景：越远越融进天边的颜色。hz 天边的颜色，hm 融多少，kw 天光、kk 窗灯各乘多少
vec3 distant(vec3 c,vec2 px,float lod,vec3 hz,float hm,float kw,float kk){vec2 q=(px-rF.xy)/rF.zw;if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.)return c;vec2 e=vec2(exp2(lod)*.6)/rF.zw;q=clamp(q,e,1.-e);q.x/=3.;
 vec2 am=textureLod(far,q+vec2(2./3.,0.),lod).rg;float m=am.y*hm;return c*(1.-am.x)+dec(textureLod(far,q,lod).rgb)*kw*(1.-m)+hz*m*am.x+dec(textureLod(far,q+vec2(1./3.,0.),lod).rgb)*2.*kk*vec3(1.22,.80,.46)*(1.-.7*m);}
// 天：和第一扇窗一样的算法，颜色换成这扇窗的
vec3 heaven(vec2 q,vec3 a,vec3 b,vec3 c0,vec3 d,vec3 lo,vec3 hi,vec3 amb,float k,float move,float gx,vec3 gc){float u=q.x,e=max(q.y,0.);vec3 c=mix(a,b,smoothstep(0.,.07,e));c=mix(c,c0,smoothstep(.04,.18,e));c=mix(c,d,smoothstep(.15,.34,e));
 c=mix(c,gc,.62*exp(-pow((u-gx)/.21,2.))*exp(-e/.045));
 vec4 t=textureLod(clouds,vec2(u/.72+.5+move+T*.00010,1.-e/.42),0.);float al=t.r*smoothstep(0.,.012,e)*(1.-smoothstep(.36,.42,e));vec3 lit=mix(hi,lo,exp(-e/.034));return mix(c,(lit*t.g*t.g*.95+amb*(.35+.95*t.b*t.b))/max(t.r,.25)*t.r,al*k);}
vec4 petals(vec2 px,float side){vec4 r=vec4(0.);for(int i=0;i<10;i++){if(abs(pl[i].z-side)>.5||pl[i].w<=0.)continue;vec2 q=(px-pt[i].xy)/pt[i].z+.5;if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.)continue;
  float f=pt[i].w,k=floor(f);vec4 t=vec4(0.);for(int j=0;j<2;j++){float n=mod(k+float(j),64.);vec2 b=(vec2(mod(n,16.),floor(n/16.))+clamp(q,.03,.97))/vec2(16.,8.);float lo=clamp(log2(64./pt[i].z),0.,2.);t+=vec4(dec(textureLod(petal,b,lo).rgb),textureLod(petal,b+vec2(0.,.5),lo).r)*(j==0?1.-(f-k):f-k);}
  t.rgb*=(pl[i].x*PSKY+pl[i].y*vec3(1.6,1.02,.60))*TINT;t*=pl[i].w;r=t+r*(1.-t.a);}return r;}
vec3 faint(vec3 k){float l=dot(k,vec3(.2126,.7152,.0722));return mix(k,vec3(l),smoothstep(.25,.9,l))/(1.+2.2*l);}                     // 熄灯后的灯罩：不发光，只是一件白东西
float puff(vec2 p){float i=floor(p.y),f=fract(p.y);return mix(n1(p.x+i*17.3),n1(p.x+(i+1.)*17.3),f*f*(3.-2.*f));}
float steamAt(vec2 px,vec4 m){vec2 q=(px-m.xy)/m.z;if(m.w<=0.||q.y>.1||q.y<-3.4||abs(q.x)>1.6)return 0.;float h=-q.y,bend=(puff(vec2(q.x*.3+3.,h*.9-T*.42))-.5)*1.3*h*.55+.10*h*h,w=.30+.26*h,x=(q.x-bend)/w;
 float n=puff(vec2(q.x*2.3+9.,h*2.1-T*.75))*.6+puff(vec2(q.x*4.7,h*4.3-T*1.2))*.4;return m.w*exp(-x*x*1.6)*smoothstep(0.,.35,h)*exp(-h*.85)*smoothstep(.30,.80,n);}
`;
// 水面的亮纹：几层弯来弯去的波叠在一起，取最细的那条线
const CAUST = `
float web(vec2 p,float t){float s=0.;mat2 m=mat2(.80,.60,-.60,.80);for(int i=0;i<3;i++){float f=float(i);vec2 q=p+vec2(sin(p.y*1.7+t*.9+f*2.),cos(p.x*1.5-t*.8+f*1.3))*.55;q+=vec2(sin(q.y*2.9-t*1.1+f),cos(q.x*2.6+t*.7+f*3.))*.28;
  float v=abs(sin(q.x*1.35+f*1.7)+sin(q.y*1.55-f*.9)+sin((q.x+q.y)*.9+t*.35));s+=pow(clamp(1.-v*1.15,0.,1.),2.6);p=m*p*1.27+4.1;}return s*.62;}
`;
const PLAIN = 'vec3 sunPat(vec2 px){return vec3(1.);}\nvec3 lampPat(vec2 px){return vec3(1.);}\nvec3 front(vec3 c,vec2 px){return c;}\n', TWK = (a, b) => `(1.-${a}+${a}*sin(T*.7+floor(px.x/${b}.)*2.3))`;
const SCENE = {
// ---------------- 雪夜 ----------------
snow: PLAIN + `
float flakes(vec2 px){float s=0.;for(int i=0;i<6;i++){float f=float(i),g=22.+f*f*5.+f*10.,v=14.+f*13.;vec2 p=px+vec2(sin(T*(.31+.06*f)+f*2.+px.y*.006)*(5.+f*4.)-T*(.25+wind)*(6.+f*7.),-T*v);vec2 id=floor(p/g),o=fract(p/g)-.5;float r=h2(id+f*17.3);
  if(r<.42)continue;vec2 c=(vec2(h1(r*91.7),h1(r*57.1))-.5)*.60;c.x+=.10*sin(T*(.8+r)+r*40.);float R=(.8+.9*h1(r*13.))*(1.+f*.62),d=length(o-c)*g;s+=smoothstep(R,R*mix(.35,.05,f/5.),d)*(.80-.11*f);}return min(s,1.);}      // 近的大而虚，远的小而清楚
vec3 outside(vec2 px){vec2 q=at(px);vec3 c=heaven(q,lin(vec3(.60,.66,.86)),lin(vec3(.47,.57,.83)),lin(vec3(.27,.43,.73)),lin(vec3(.13,.26,.53)),lin(vec3(.80,.62,.70))*1.1,lin(vec3(.46,.56,.80))*.7,lin(vec3(.18,.29,.54)),.80,.10,-.05,lin(vec3(.88,.68,.72)));
 c=distant(c,px,.3,lin(vec3(.50,.58,.82)),.72,1.22,.34*${TWK('.07', 23)});return mix(c,lin(vec3(.80,.87,1.)),flakes(px)*.62);}
`,
// ---------------- 玫瑰黄昏 ----------------
rose: PLAIN + `
vec3 outside(vec2 px){vec2 q=at(px);vec3 c=heaven(q,lin(vec3(1.,.70,.56)),lin(vec3(.88,.60,.64)),lin(vec3(.60,.48,.72)),lin(vec3(.30,.34,.62)),lin(vec3(1.,.62,.50))*1.35,lin(vec3(.74,.50,.66))*.9,lin(vec3(.34,.30,.52)),.85,.33,.10,lin(vec3(1.,.74,.50)));
 c=distant(c,px,.3,lin(vec3(.94,.62,.56)),.66,1.35,.30*${TWK('.07', 19)});vec4 b=pick(near,rN,px+sway(px,vec2(830.,-10.),430.),.3,lin(vec3(.80,.70,.86))*1.05,vec3(.34,.24,.17));return c*(1.-b.a)+b.rgb;}
`,
// ---------------- 雨夜 ----------------
rain: PLAIN + `
uniform vec4 rnA[12],rnB[12],rnC[40];                                                 // 大水珠：x0 y 半径 相位 | 拉长 痕迹从哪开始 痕迹淡了多少 左右晃；小水珠：x y 半径 压扁
float pathX(float x0,float ph,float y){return x0+5.5*sin(y*.021+ph)+2.4*sin(y*.053+ph*2.3);}
// 玻璃上的水：xy 朝外的方向，z 离边多深（0 在边上，1 在正中），w 水珠多大。靠近的水珠会先伸手，再粘成一颗
struct Wet{vec2 n;float in_,R,wipe,out_;};
void melt(inout float d,inout vec2 n,inout float R,vec2 v,float r,float k){float l=length(v),e=l-r;if(e>d+k||e>30.)return;vec2 m=v/max(l,.01);float h=clamp(.5+.5*(d-e)/k,0.,1.);d=mix(d,e,h)-k*h*(1.-h);n=mix(n,m,h);R=mix(R,r,h);}
Wet wet(vec2 px){float d=40.,R=1.,wipe=0.;vec2 n=vec2(0.);
 for(int i=0;i<2;i++){float g=i==0?13.:23.;vec2 q=px/g+float(i)*7.3,id=floor(q);float r=h2(id+float(i)*3.1);if(r<(i==0?.66:.60))continue;float life=fract(T*(.010+.016*r)+r*7.),z=g*(.06+.17*h1(r*13.)*h1(r*13.))*smoothstep(0.,.12,life)*(1.-smoothstep(.86,1.,life));vec2 c=(vec2(h1(r*31.),h1(r*77.))-.5)*.52;if(z>.25)melt(d,n,R,(fract(q)-.5-c)*g*vec2(1.,.90),z,1.2);}      // 一层细细的水汽珠
 for(int i=0;i<40;i++){if(rnC[i].z<.2)continue;vec2 v=px-rnC[i].xy;if(dot(v,v)>400.)continue;melt(d,n,R,v*vec2(1.,rnC[i].w),rnC[i].z,3.);}
 for(int i=0;i<12;i++){vec4 a=rnA[i],b=rnB[i];if(a.z<.2)continue;vec2 v=px-vec2(pathX(a.x,a.w,a.y)+b.w,a.y);float up=max(-v.y,0.);
  if(abs(v.x)<64.&&v.y<60.&&v.y>-130.){float s=b.x;vec2 u=vec2(v.x*(1.+.20*s+.55*s*smoothstep(0.,a.z*2.2,up)),v.y<0.?v.y/(1.+1.5*s):v.y*(1.-.06*s));melt(d,n,R,u*(1.+.045*u.x*u.y/(dot(u,u)+1.)*sin(a.w*3.+b.x*2.)),a.z,8.);}      // 滑得快，身子拉长、尾巴收细
  if(px.y<a.y&&px.y>b.y&&b.z>.01){float w=a.z*.80,x=abs(px.x-pathX(a.x,a.w,px.y));wipe=max(wipe,smoothstep(w*1.25,w*.55,x)*b.z*smoothstep(b.y,b.y+40.,px.y));}}
 return Wet(n/max(length(n),.001),clamp(-d/max(R,.6),0.,1.),R,wipe,max(d,0.));}
vec3 street(vec2 px,float lod){vec2 q=at(px);vec3 c=heaven(q,lin(vec3(.36,.44,.62)),lin(vec3(.27,.38,.58)),lin(vec3(.18,.30,.51)),lin(vec3(.10,.19,.38)),lin(vec3(.44,.50,.66)),lin(vec3(.30,.40,.58))*.8,lin(vec3(.12,.20,.36)),.9,.55,.05,lin(vec3(.60,.46,.48)));
 return distant(c,px,lod,vec3(0.),0.,1.35,1.12);}
// 一颗水珠：像一块厚厚的液态玻璃。中间清楚、微微放大，边上把整条街倒着弯进来，红蓝略微分开，边缘有一圈亮光
vec3 glass(vec2 px,Wet w,out float al){float big=smoothstep(3.5,11.,w.R),t=w.in_,e=1.-t,m=mix(pow(e,1.15),.86*pow(e,2.4)+.14*e,big);al=smoothstep(0.,1.4/max(w.R,1.),t);
 vec2 k=w.n*(m*vec2(150.,205.)+e*w.R*.34),lo=vec2(78.,66.),hi=vec2(722.,690.);float lod=mix(2.7,.2+2.6*m,big);vec3 c;if(big>.05)c=vec3(street(clamp(px-k*.94,lo,hi),lod).r,street(clamp(px-k,lo,hi),lod).g,street(clamp(px-k*1.06,lo,hi),lod).b);else c=street(clamp(px-k,lo,hi),lod);
 float up=max(dot(w.n,normalize(vec2(-.52,-.85))),0.),dn=max(dot(w.n,normalize(vec2(.40,.92))),0.),line=exp(-pow((t-.075)/mix(.16,.055,big),2.));vec3 W=lin(vec3(.88,.94,1.));
 c=c*mix(1.02,1.14,big)*(1.-.40*m*up)+lin(vec3(.60,.72,.96))*(.030+.05*big);                 // 厚玻璃本身有一点点亮
 c+=W*line*(mix(.30,1.55,big)*pow(up,3.2)+mix(.22,.80,big)*pow(dn,3.6));                      // 左上、右下两道亮边
 c+=(W*.30+vec3(.20,.11,.05))*pow(dn,1.4)*smoothstep(.02,.22,t)*smoothstep(.80,.25,t);        // 光从下面兜上来
 vec2 h=w.n*e-vec2(-.36,-.50);h=vec2(h.x*.86-h.y*.5,h.x*.5+h.y*.86);c+=vec3(1.,1.02,1.06)*mix(.35,1.25,big)*exp(-dot(h*vec2(.62,1.5),h*vec2(.62,1.5))/.011);return c;}
vec3 outside(vec2 px){Wet w=wet(px);
 vec3 c=street(px,mix(1.6,.1,w.wipe));c=mix(c,lin(vec3(.46,.52,.70)),.085*(1.-w.wipe));                                            // 玻璃上有一层薄雾，被水珠划过的地方清楚
 for(int i=0;i<3;i++){float z=1.+float(i)*.8;vec2 u=vec2((px.x+px.y*.06)/(7.*z),px.y/(150.*z)-T*(3.4-.5*float(i)));u.y+=h1(floor(u.x)+float(i)*31.)*17.;vec2 id=floor(u),o=fract(u);float r=h2(id+float(i)*9.);if(r>.70)c+=lin(vec3(.60,.70,.88))*.12/z*smoothstep(.5,.12,abs(o.x-.5)*z*1.6)*smoothstep(0.,.25,o.y)*smoothstep(.65,.35,o.y)*(r-.55);}
 float al=0.,sh=smoothstep(2.,8.,w.R);vec3 g=vec3(0.);if(w.in_>0.)g=glass(px,w,al);
 vec4 b=pick(near,rN,px+sway(px,vec2(830.,-10.),430.)-w.n*pow(1.-w.in_,1.4)*step(.001,w.in_)*26.,.5,lin(vec3(.62,.72,.92))*.92,vec3(.32,.22,.13));
 c=c*(1.-b.a)+b.rgb;c*=1.-.42*sh*exp(-w.out_/mix(2.,6.,smoothstep(8.,18.,w.R)))*step(w.in_,0.)*(.42+.58*dot(w.n,vec2(.40,.92)));if(al>0.){g=mix(g,g*.35+b.rgb*1.05,b.a*.75);c=mix(c,g,al);}return c;}
`,
// ---------------- 月夜 ----------------
moon: PLAIN + `
vec3 outside(vec2 px){vec2 q=at(px);float e=max(q.y,0.);vec3 c=heaven(q,lin(vec3(.76,.56,.70)),lin(vec3(.50,.44,.70)),lin(vec3(.24,.30,.62)),lin(vec3(.09,.15,.38)),lin(vec3(.86,.54,.62)),lin(vec3(.36,.38,.62))*.75,lin(vec3(.12,.16,.36)),.72,.62,.08,lin(vec3(.92,.62,.62)));float veil=textureLod(clouds,vec2(q.x/.72+1.12+T*.0001,1.-e/.42),1.).r*.8;
 {vec2 g=q*F/6.5,id=floor(g);float r=h2(id+3.);if(r>.955){vec2 o=fract(g)-.5-(vec2(h1(r*91.),h1(r*37.))-.5)*.6;float b=pow(h1(r*7.),3.);c+=mix(vec3(.75,.85,1.),vec3(1.,.90,.76),h1(r*3.))*exp(-dot(o,o)*mix(80.,34.,b))*(.09+1.1*b)*(.74+.26*sin(T*(.6+r)+r*99.))*smoothstep(.05,.16,e)*(1.-veil);}}
 {float t=mod(T,47.);vec2 a=vec2(250.,96.)+vec2(300.,92.)*(t-3.)*1.15;if(t>3.&&t<3.9){vec2 d=normalize(vec2(300.,92.)),p=px-a;float s=dot(p,d),w=abs(dot(p,vec2(-d.y,d.x)));c+=vec3(1.,.97,.9)*smoothstep(-110.,0.,s)*smoothstep(3.,0.,s)*smoothstep(1.7,.2,w)*sin((t-3.)/.9*3.1416)*.9;}}
 {vec2 m=(px-vec2(494.,154.))/24.;float d=length(m);if(d<1.08){vec3 n=vec3(m,sqrt(max(0.,1.-d*d)));float l=max(0.,dot(n,normalize(vec3(.86,.44,-.26)))),t=.80+.34*fbm(m*2.6+4.)-.22*smoothstep(.45,.75,fbm(m*1.5+9.));c=mix(c,c*.72+vec3(1.,.95,.84)*(2.3*pow(l,.55)*t+.012*t),smoothstep(1.03,.97,d));}c+=vec3(.86,.90,1.)*(.10*exp(-max(d-1.,0.)*1.0)+.028*exp(-d*.20))*(1.-.6*veil);}
 c=distant(c,px,.2,lin(vec3(.50,.46,.70)),.80,1.35,.46*${TWK('.10', 21)});
 vec4 b=pick(near,rN,px+sway(px,vec2(-30.,-10.),430.),.2,lin(vec3(.66,.70,.96))*.86,vec3(.40,.27,.17));return c*(1.-b.a)+b.rgb;}
vec3 frontMoon(vec3 c,vec2 px){return c+steamAt(px,vec4(690.,650.,25.,.75))*(on*vec3(.62,.44,.28)*.8+vec3(.10,.14,.24));}
`,
// ---------------- 丁香 ----------------
lilac: PLAIN + `
vec2 hang(vec2 px){float y=max(px.y-46.,0.),d=min(y/250.,1.25),u=px.x*.0105+px.y*.0016,gust=.66+.34*sin(T*.23+1.3)*sin(T*.37),A=pow(d,1.45)*gust;
 return vec2((sin(T*.95-u)*10.5+sin(T*1.63-u*2.3+1.7)*4.2)*A+(sin(T*2.6+px.y*.040+px.x*.026)*1.1+sin(T*3.7-px.y*.071+px.x*.055)*.5)*d,(cos(T*.95-u)*2.2+sin(T*1.31+u*3.)*1.5)*A+sin(T*2.2+px.x*.045+px.y*.02)*.7*d);}
vec3 outside(vec2 px){vec2 q=at(px);vec3 c=heaven(q,lin(vec3(.98,.68,.68)),lin(vec3(.78,.57,.70)),lin(vec3(.52,.47,.74)),lin(vec3(.24,.27,.56)),lin(vec3(1.,.64,.62))*1.2,lin(vec3(.66,.50,.70))*.85,lin(vec3(.30,.28,.52)),.85,.90,-.08,lin(vec3(1.,.72,.60)));
 c=distant(c,px,.2,lin(vec3(.80,.58,.68)),.60,1.35,.34*${TWK('.07', 29)});
 {float d=distance(px,vec2(604.,262.)),k=smoothstep(-.2,.9,sin(T*1.9));c+=vec3(1.,.16,.12)*(.2+.9*k)*(1.2*exp(-d*d/6.)+.12*exp(-d/8.));}
 vec4 b=pick(near,rN,px+hang(px),.3,lin(vec3(.80,.72,.94))*.96,vec3(.36,.24,.17));return c*(1.-b.a)+b.rgb;}
`,
// ---------------- 夏天 ----------------
summer: `
vec3 outside(vec2 px){vec2 q=at(px);float e=max(q.y,0.);vec3 c=mix(lin(vec3(.82,.91,.95)),lin(vec3(.52,.75,.95)),smoothstep(0.,.11,e));c=mix(c,lin(vec3(.19,.46,.83)),smoothstep(.06,.31,e));
 {vec4 t=textureLod(clouds,vec2(q.x/.72+.53+T*.00010,1.-e/.42),0.);c=c*(1.-t.r)+vec3(1.12,1.07,1.)*t.g*1.10+lin(vec3(.66,.76,.90))*t.b*.70;}      // 晴天的积云，一朵一朵
 c=distant(c,px,.0,lin(vec3(.74,.85,.93)),.80,1.0,.6);
 vec4 b=pick(near,rN,px+sway(px,vec2(400.,-60.),460.)*1.25,.2,lin(vec3(.78,.88,.84))*.62,vec3(.80,.74,.50));c=c*(1.-b.a)+b.rgb;return c*mix(vec3(1.),vec3(.16,.20,.36),dusk);}
float shadeOf(vec2 px){vec2 p=px.y>640.?vec2(px.x*.86+(px.y-640.)*.55-20.,40.+(px.y-640.)*2.1):px*vec2(.9,.62)+vec2(60.,-20.);p+=sway(p,vec2(400.,-60.),300.)*2.2;return textureLod(near,vec2(clamp((p.x-rN.x)/rN.z,.01,.99)/3.+2./3.,clamp((p.y-rN.y)/rN.w,.01,.99)),3.2).r;}
vec3 sunPat(vec2 px){return vec3(1.18-.42*smoothstep(.12,.80,shadeOf(px)));}                                                                             // 叶影在桌上、墙上慢慢晃
vec3 lampPat(vec2 px){return vec3(1.);}
vec3 front(vec3 c,vec2 px){for(int i=0;i<12;i++){float f=float(i),r=h1(f*3.1),t=T*(.016+.014*r)+r*9.;vec2 p=vec2(120.+560.*fract(r*7.3+.06*sin(t*3.+f)),690.-560.*fract(t));float d=distance(px,p),k=.5+.5*sin(T*(.7+r)+f*2.);c+=vec3(1.,.90,.66)*(1.-dusk)*k*.16*exp(-d*d/(1.6+4.*r))*smoothstep(0.,.1,fract(t))*smoothstep(1.,.8,fract(t));}
 vec2 q=(px-sway(px,vec2(720.,980.),420.)*1.4-vec2(540.,500.))/vec2(260.,360.);if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){q=clamp(q,.004,.996);q.x/=3.;vec3 w=dec(texture(ex1,q).rgb)*lin(vec3(.86,.90,.94))*.92+dec(texture(ex1,q+vec2(1./3.,0.)).rgb)*vec3(.72,.62,.42)*(1.-dusk);w*=mix(1.,.42,dusk);c=c*(1.-texture(ex1,q+vec2(2./3.,0.)).r)+w;}return c;}
`,
// ---------------- 太空 ----------------
space: `
uniform vec4 pc;uniform vec3 e1,e2,en;uniform vec4 arc;uniform vec2 piv,tipT,tipS;uniform vec2 rio;
float h3d(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float n3d(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 k=vec2(0.,1.);return mix(mix(mix(h3d(i),h3d(i+k.yxx),f.x),mix(h3d(i+k.xyx),h3d(i+k.yyx),f.x),f.y),mix(mix(h3d(i+k.xxy),h3d(i+k.yxy),f.x),mix(h3d(i+k.xyy),h3d(i+k.yyy),f.x),f.y),f.z);}
vec3 orb(vec3 N){float a=T*.095;vec2 u=mat2(cos(a),-sin(a),sin(a),cos(a))*vec2(dot(N,e1),dot(N,e2));vec3 S=vec3(u,dot(N,en)),q=S*vec3(1.30,1.30,2.5)+4.,w=vec3(n3d(q*1.15+vec3(0.,0.,T*.015)),n3d(q*1.15+7.3),n3d(q*1.15+vec3(13.1,2.,-T*.012)))-.5;q+=w*vec3(1.7,1.7,1.2);
 float f=n3d(q)*.50+n3d(q*2.07+3.1)*.27+n3d(q*4.3+9.)*.15+n3d(q*9.1+1.)*.08,g=n3d(S*1.3+vec3(20.,3.,T*.01));vec3 s=mix(lin(vec3(.56,.49,.91)),lin(vec3(.80,.65,.98)),smoothstep(.30,.50,f));s=mix(s,lin(vec3(.98,.72,.90)),.9*smoothstep(.45,.63,f));s=mix(s,lin(vec3(1.,.93,.95)),smoothstep(.58,.78,f));
 return mix(s,lin(vec3(.60,.82,1.)),.60*smoothstep(.50,.78,g)*(1.-smoothstep(.55,.75,f)));}
const vec3 LS=normalize(vec3(-.74,-.36,.57));                                     // 太阳从左上方照过来
vec3 stars(vec2 q){vec3 c=vec3(0.);for(int i=0;i<3;i++){float z=i==0?5.:i==1?11.:31.;vec2 g=q*F/z,id=floor(g);float r=h2(id+float(i)*9.);if(r>(i==0?.86:i==1?.90:.90)){vec2 o=(fract(g)-.5-(vec2(h1(r*91.),h1(r*37.))-.5)*.6)*z;float b=pow(h1(r*7.),6.),d=dot(o,o),w=i==0?.55:i==1?.75:.95;vec3 k=mix(vec3(.72,.82,1.),vec3(1.,.84,.70),h1(r*3.));c+=k*exp(-d/(w*w))*(i==0?.10:i==1?.10+.8*b:.25+2.2*b)*(.82+.18*sin(T*(.5+r)+r*99.));if(i==2)c+=k*.05*b*exp(-sqrt(d)/2.6);}}return c;}
vec3 outside(vec2 px){vec2 q=at(px);float e=q.y;vec3 c=mix(lin(vec3(.150,.140,.270)),lin(vec3(.070,.072,.165)),smoothstep(-.02,.20,e));c=mix(c,lin(vec3(.040,.045,.110)),smoothstep(.16,.34,e));
 float band=exp(-pow((q.x*.62+e-.150)/.095,2.)),n=fbm(q*vec2(9.,14.)+vec2(T*.002,0.)),m=fbm(q*26.+7.),dust=smoothstep(.42,.70,fbm(q*vec2(13.,21.)+vec2(3.1,9.)));c+=band*(lin(vec3(.66,.52,.78))*pow(n,1.8)*.62+lin(vec3(.86,.60,.56))*.12*m)*(1.-.78*dust);vec3 st=stars(q)*(1.+1.6*band*(1.-.6*dust));
 // 星球：一团发着柔光的雾，粉、紫、浅蓝的云慢慢卷着走，一分多钟转一圈
 vec2 p=(px-pc.xy)/pc.z;float r=length(p);vec3 d=vec3(q.x,1.,q.y);float D=pc.w;vec3 C=vec3((pc.x-400.)/F*D,D,(YH-pc.y)/F*D);float t=dot(C,en)/dot(d,en);vec3 P=d*t-C;float R=length(P)/(pc.z/F*D);bool hid=r<1.&&t>D;
 c+=st*step(1.,r);if(r<1.03){vec3 N=vec3(p.x,-sqrt(max(0.,1.-r*r)),-p.y);float l=dot(N,LS),day=smoothstep(-.42,.88,l),fr=1.-sqrt(max(0.,1.-r*r));vec3 s=orb(N)*mix(lin(vec3(.54,.46,.84)),vec3(1.32,1.24,1.24),pow(day,1.15));
  {vec3 Q=N+LS*(-dot(N,en)/dot(LS,en));float rr=length(Q);if(dot(N,en)*dot(LS,en)<0.)s*=1.-.30*smoothstep(rio.y-.06,rio.y+.10,rr)*smoothstep(rio.x+.06,rio.x-.10,rr)*(.55+.45*n1(rr*30.));}      // 环落在星球上的影子，淡淡一道
  s+=lin(vec3(.92,.80,1.))*(pow(fr,2.2)*(.16+.95*day)+.05*day);c=mix(c,s,smoothstep(1.+1.2/pc.z,1.-1.2/pc.z,r));}
 {float h=max(r-1.,0.);c+=(lin(vec3(.80,.68,1.))*.44*exp(-h*10.)+lin(vec3(.96,.64,.86))*.105*exp(-h*2.6))*step(1.,r)*mix(.30,1.,smoothstep(1.2,-1.2,p.x+p.y));}
 // 星环是一张唱片：几十圈细细的光，半透明，带着光雾和碎冰一起转；放过的地方亮一点
 if(t>0.&&R>rio.y-.16&&R<rio.x+.20&&!hid){float a=atan(dot(P,e2),dot(P,e1)),g=R*pc.z,fw=max(fwidth(g),.001),k=(R-rio.y)/(rio.x-rio.y),sp=a-T*.115,near=smoothstep(3.4,1.1,fw);vec2 cs=vec2(cos(sp),sin(sp));
  float soft=smoothstep(-.10,.12,k)*smoothstep(1.12,.86,k),fog=n3d(vec3(cs*2.2,R*9.)),wisp=n3d(vec3(cs*4.6+9.,R*30.)),line=pow(n1(R*44.),2.4)*.85+(pow(n1(R*116.+5.),4.)*1.25+pow(.5+.5*sin(g*6.2832/4.4),8.)*.40)*near+.10*(1.-near);
  float al=soft*(.055+.17*n1(R*10.+4.)+.62*line)*(.38+1.15*fog*fog+.42*wisp);al*=1.-.80*smoothstep(.024,.004,abs(k-.66));
  vec3 s=mix(lin(vec3(1.,.66,.92)),lin(vec3(.82,.68,1.)),smoothstep(.02,.40,k));s=mix(s,lin(vec3(.62,.82,1.)),smoothstep(.48,1.,k));s=mix(s,vec3(1.,.96,.98),.45*min(line,1.))*(.62+.62*fog);
  float gl=pow(abs(cos(a-2.05+.05*sin(T*.3))),34.)+.7*pow(abs(cos(a-.62+.04*sin(T*.23))),24.);vec3 ir=.5+.5*cos(6.2832*(vec3(0.,.33,.67)+R*1.35+a*.6));s+=mix(vec3(1.,.93,.96),ir*1.3,.50)*gl*(.34+1.10*line)*(.85+.5*amp);al=min(1.,al+soft*gl*(.10+.34*line));      // 反光里带一点光盘的虹彩
  float played=smoothstep(arc.w-.004,arc.w+.004,R);s*=mix(.86,1.12,played);s+=lin(vec3(1.,.74,.56))*exp(-pow((R-arc.w)*pc.z/1.5,2.))*.55;al=max(al,.55*exp(-pow((R-arc.w)*pc.z/1.5,2.)));
  vec3 Q=P/(pc.z/F*D);float along=dot(Q,LS),of=length(Q-LS*along),sh=along<0.?1.-.72*smoothstep(1.10,.86,of):1.;c=c*(1.-al*.78)+s*al*1.12*sh;
  {float id=floor(R*21.),n=floor(id*2.6),u=fract(sp/6.2832+h1(id*7.7))*n,j=floor(u),z=h2(vec2(id,j));if(z>.52){float dr=(fract(R*21.)-.5-(h1(z*31.)-.5)*.5)/21.*pc.z/max(fw,1.),dt=(fract(u)-.5-(h1(z*77.)-.5)*.6)*6.2832*R/n*pc.z,big=h1(z*13.);c+=mix(lin(vec3(.80,.86,1.)),lin(vec3(1.,.88,.92)),h1(z*5.))*exp(-(dr*dr+dt*dt)/mix(.8,2.8,big*big))*soft*sh*(.35+2.1*big*big*big)*(.62+.38*sin(T*(1.2+2.6*z)+z*99.));}}}      // 一粒粒碎冰
 // 脚下是另一颗星球的边：薄薄一层大气，下面的云刚照到太阳
 {float yh=596.+(px.x-330.)*(px.x-330.)/5200.,v=yh-px.y;c+=(lin(vec3(.86,.70,.98))*.80*exp(-max(v,0.)/6.)+lin(vec3(.44,.46,.98))*.40*exp(-max(v,0.)/30.))*smoothstep(-1.5,1.,v);if(v<1.5){float z=1./(.11+max(-v,0.)*.0115);vec2 u=vec2((px.x-400.)*.0016*z+T*.0210,z*.42);float far=smoothstep(0.,60.,-v),a=textureLod(clouds,u*vec2(.55,.5),mix(3.,1.,far)).r,w=mix(.5,n2(u*vec2(9.,7.)+vec2(T*.03,0.))*.6+n2(u*vec2(21.,16.)-vec2(T*.02,T*.03))*.4,far),k=smoothstep(.22,.95,a*.75+w*.55);
   vec3 s=mix(lin(vec3(.15,.16,.38)),mix(lin(vec3(.98,.68,.64)),lin(vec3(.72,.62,.88)),smoothstep(0.,70.,-v)),k*mix(.55,1.,far));s*=.95-.35*smoothstep(0.,120.,-v);s+=lin(vec3(.80,.68,.96))*.75*exp(min(v,0.)/8.);c=mix(c,s,smoothstep(1.2,-1.2,v));}}
 {float d=distance(px,tipT);c+=lin(vec3(1.,.82,.60))*(1.1*exp(-d*d/16.)+.22*exp(-d/12.)+.05*exp(-d/44.))*(.8+.5*amp);}
 return c;}
vec3 sunPat(vec2 px){return vec3(1.);}
vec3 lampPat(vec2 px){return vec3(1.);}
vec2 cm(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
vec3 front(vec3 c,vec2 px){                                                       // 唱臂：在相邻两格之间顺着针尖微微转、微微伸
 vec2 v=px-piv,tt=tipT-piv,ts=tipS-piv,s=vec2(dot(ts,tt),ts.y*tt.x-ts.x*tt.y)/dot(tt,tt);float m=smoothstep(38.,95.,length(v))*step(0.,v.x);vec2 u=piv+mix(v,cm(v,s),m);vec2 q=(u-arc0().xy)/arc0().zw;
 if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){q=clamp(q,.003,.997);vec4 k=vec4(0.);for(int i=0;i<3;i++){vec3 s2=texture(ex1,vec2((float(i)+q.x)/3.,q.y)).rgb;if(i==0)k.rgb+=dec(s2)*lin(vec3(.78,.78,.90))*.86;else if(i==1)k.rgb+=dec(s2)*vec3(1.05,.70,.42);else k.a=s2.r;}c=c*(1.-k.a)+k.rgb;}
 float d=distance(px,tipT);c+=lin(vec3(1.,.80,.55))*(1.2*exp(-d*d/9.)+.24*exp(-d/8.)+.035*exp(-d/30.))*(.8+.5*amp);return c;}
`,
// ---------------- 水下 ----------------
pond: CAUST + `
vec3 deep(vec2 q){vec3 c=mix(lin(vec3(.06,.30,.36)),lin(vec3(.10,.45,.50)),smoothstep(-.17,.02,q.y));c=mix(c,lin(vec3(.22,.64,.66)),smoothstep(-.02,.14,q.y));return mix(c,lin(vec3(.62,.93,.88)),smoothstep(.10,.30,q.y));}
vec3 outside(vec2 px){vec2 q=at(px);vec3 c=deep(q);
 {vec2 u=(px-rF.xy)/rF.zw;if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){u=clamp(u,.002,.998);u.x/=3.;vec2 am=textureLod(far,u+vec2(2./3.,0.),.2).rg;float a=am.x*(1.-.95*pow(am.y,.75)),w=web(px*.011+vec2(px.y*.004,0.),T*.5);c=c*(1.-a)+dec(textureLod(far,u,.2).rgb)*(1.-.95*pow(am.y,.75))*lin(vec3(.80,.96,.94))*(.74+1.15*w*smoothstep(.10,-.08,q.y)+.25*w)*1.1;}}
 {vec2 s=q-vec2(.10,.62);float a=atan(s.x,-s.y),k=n1(a*21.+T*.08)*n1(a*47.-T*.06+9.);c+=lin(vec3(.80,1.,.86))*k*smoothstep(-.16,.28,q.y)*.42;}           // 从水面斜下来的光
 {float v=q.y-.150-.010*sin(q.x*17.+T*.5)-.006*sin(q.x*41.-T*.8);if(v>0.){vec2 P=vec2(q.x,1.)*(.62/(v+.055));float n=web(P*vec2(1.6,.75)+vec2(T*.05,0.),T*.7),k=smoothstep(0.,.045,v);vec3 s=mix(lin(vec3(.24,.66,.68)),lin(vec3(.74,.97,.90)),smoothstep(.0,.15,v))+lin(vec3(1.,1.,.90))*n*1.1;c=mix(c,s,k*.88);}c+=lin(vec3(.90,1.,.94))*.42*exp(-abs(v)/.0028)*smoothstep(-.4,.4,sin(q.x*23.+T*.6)+.5);}
 vec4 b=pick(near,rN,px+sway(px,vec2(400.,1100.),900.)*1.1,.2,lin(vec3(.70,.92,.88))*.80,vec3(.74,.72,.50)*(.50+1.2*web(px*.014,T*.7)));c=c*(1.-b.a)+b.rgb;return c;}
uniform vec4 fs[2],fm[2];uniform vec3 fa;
vec3 fishy(vec3 c,vec2 px){for(int i=0;i<2;i++){vec2 q=px-fs[i].xy;float s=sin(fm[i].x),k=cos(fm[i].x);q=vec2(q.x*k+q.y*s,q.y*k-q.x*s);q/=fs[i].z;q.x/=abs(fs[i].w)<.12?.12*sign(fs[i].w+.0001):fs[i].w;q=q/vec2(288.,200.)+.5;if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.)continue;q=clamp(q,.004,.996);
  float f=fm[i].y,k0=floor(f);vec4 t=vec4(0.);for(int j=0;j<2;j++){float n=mod(k0+float(j),fa.z),w=j==0?1.-(f-k0):f-k0;vec4 s2=vec4(0.);for(int g=0;g<3;g++){float m=float(g)*fa.z+n;vec3 v=textureLod(ex2,(vec2(mod(m,fa.x),floor(m/fa.x+.0001))+q)/fa.xy,.2).rgb;if(g==0)s2.rgb+=dec(v)*lin(vec3(.76,.94,.92))*.95;else if(g==1)s2.rgb+=dec(v)*vec3(.92,.86,.60)*(.55+.9*web(px*.016,T*.7));else s2.a=v.r;}t+=s2*w;}
  t.rgb=max(vec3(0.),mix(vec3(dot(t.rgb,vec3(.3,.6,.1))),t.rgb,1.35));t.rgb=mix(t.rgb,deep(at(px))*t.a,fm[i].w);c=c*(1.-t.a*fm[i].z)+t.rgb*fm[i].z;}return c;}
vec3 bubbles(vec3 c,vec2 px){for(int i=0;i<9;i++){float f=float(i),r=h1(f*3.7),t=fract(T*(.035+.03*r)+r*5.);float R=1.8+4.2*pow(h1(f*7.1),2.);vec2 p=vec2(170.+470.*fract(r*13.7)+9.*sin(T*(.9+r)+f*2.)+4.*sin(T*2.3+f),640.-430.*t);vec2 q=(px-p)/R;float d=length(q);if(d>1.25)continue;float k=smoothstep(0.,.08,t)*smoothstep(1.,.88,t);
  c+=k*(lin(vec3(.80,1.,.98))*(.05+.40*smoothstep(.62,.97,d))*smoothstep(1.06,.96,d)+vec3(.9)*exp(-dot(q-vec2(-.34,-.40),q-vec2(-.34,-.40))*22.));}return c;}
vec3 sunPat(vec2 px){return vec3(.50+1.5*web(px*.0145,T*.7));}                                                                                         // 水光在木框和纸船上晃
vec3 lampPat(vec2 px){return vec3(1.);}
vec4 boat(vec2 px,float row){vec2 q=(px-bo-vec2(100.,480.))/vec2(600.,310.);if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.)return vec4(0.);q=clamp(q,.002,.998);vec2 o=vec2(.25,0.);q=vec2(q.x*.25,(q.y+row)*.5);
 return vec4(dec(texture(ex1,q).rgb)*tW+dec(texture(ex1,q+o).rgb)*tF*sunPat(px)+dec(texture(ex1,q+2.*o).rgb)*tK*on,texture(ex1,q+3.*o).r);}
vec3 front(vec3 c,vec2 px){return c;}
` };
const MAIN = name => { const pond = name === 'pond'; return `
out vec4 o;
void main(){vec2 px=view.xy+vec2(gl_FragCoord.x,canvas.y-gl_FragCoord.y)*view.z,rp=px;
 ${pond ? `float wk=smoothstep(661.,676.,px.y);vec2 wp=vec2((px.x-400.)/(px.y-430.)*160.,4200./(px.y-430.));vec2 wn=vec2(sin(wp.x*.09+wp.y*.55+T*1.1)+.7*sin(wp.y*1.3-T*1.6+wp.x*.03)+.4*sin(wp.x*.21-wp.y*2.1+T*2.0),.6*sin(wp.x*.12-wp.y*.8+T*1.4)+.4*sin(wp.x*.05+wp.y*1.9-T*1.9));rp+=wk*(px.y-600.)*.016*wn;rp.y=max(rp.y,mix(rp.y,664.,wk));` : ''}
 vec2 uv=clamp(rp/SZ,.0008,.9992)*.5;vec3 A=lin(texture(room,uv).rgb)*rm.x,B=lin(texture(room,uv+vec2(.5,0.)).rgb)*rm.y,K=lin(texture(room,uv+vec2(0.,.5)).rgb)*rm.z;float a=texture(room,uv+.5).r;
 vec3 S,L,M=vec3(0.);${pond ? '' : 'Sh h=under(px);{float w=smoothstep(664.,675.,px.y);A*=mix(1.,h.k.x,w);B*=mix(1.,.5+.5*h.k.y,w);K*=mix(1.,h.k.y,w);M=(h.s*fS+h.l*fK)*w;}'}
 float bx=(fig.z>.5?285.:515.)+fig.x;vec2 bd=(px-vec2(bx,640.+fig.y))/vec2(128.,112.);float bf=exp(-dot(bd,bd));A*=1.+.80*bf;K*=1.+.55*bf;             // 它身边多一团光，和第一扇窗一样
 ${pond ? 'A*=mix(1.,mix(.40,.92,smoothstep(664.,790.,px.y))+.16*wn.x*smoothstep(664.,700.,px.y),wk);' : ''}
 vec3 c=A*tW+B*tF*sunPat(px)+K*tK*on*lampPat(px)+faint(K)*fill+M*(1.+.8*bf);
 if(a<.996){vec3 q=outside(px);${pond ? 'q=bubbles(fishy(q,px),px);' : ''}${LOOK[name].petal ? 'vec4 p=petals(px,0.);q=q*(1.-p.a)+p.rgb;' : ''}c+=q*(1.-a);}
 ${pond ? `{vec2 d=(px-vec2(400.+bo.x,712.+bo.y*.4))/vec2(1.,.27);float r=length(d);c+=wk*lin(vec3(.60,.92,.90))*.16*pow(.5+.5*sin(r*.125-T*1.25),7.)*exp(-max(r-100.,0.)/120.)*smoothstep(70.,130.,r);c+=wk*vec3(1.,.66,.34)*on*.16*pow(max(0.,.5+.5*wn.x),3.)*exp(-abs(px.x-612.-10.*wn.x)/26.)*smoothstep(670.,700.,px.y)*exp(-(px.y-700.)/70.);}vec4 b=boat(px,0.);c=c*(1.-b.a)+b.rgb;` : ''}
 {float k;claude(px,S,L,k);c=c*(1.-k)+S*fS*(1.+1.25*bf)+L*fK*(1.+.85*bf);}
 ${pond ? 'b=boat(px,1.);c=c*(1.-b.a)+b.rgb;' : ''}
 c=front(c,px);${name === 'moon' ? 'c=frontMoon(c,px);' : ''}
 {float st=steamAt(px,mugA)*(1.-mixK)+steamAt(px,mugB)*mixK;c+=st*(on*vec3(.62,.44,.28)+vec3(.10,.14,.24));}
 {float d=distance(px,LMP${pond ? '+bo' : ''});c+=on*vec3(1.,.60,.27)*HALO*(.110*exp(-d/46.)+.030*exp(-d/150.));}                          // 灯的光晕
 ${LOOK[name].petal ? '{vec4 p=petals(px,1.);c=c*(1.-p.a)+p.rgb;}' : ''}
 {vec4 p=pops(px);c=c*(1.-p.a)+p.rgb;}
 c=agx(c*exp2(EV));c+=a*vec3(.120,.088,.092)*LIFT*pow(vec3(1.)-min(c,1.),vec3(5.));vec2 g=px/SZ-.5;c*=1.-.10*dot(g,g)*2.;c=mix(c,foot,smoothstep(750.,784.,px.y)*footK);
 float r=fract(sin(dot(gl_FragCoord.xy+mod(floor(T*12.),64.)*7.3,vec2(12.9898,78.233)))*43758.5453);o=vec4(c+(r-.5)*.013,1.);}`; };

// 每扇窗：灯的位置、小 Claude 站哪（横移、竖移、要不要左右翻）和它吃的天光、灯光；W F K 天光日光灯光各乘多少；off 熄灯以后怎么变
const LOOK = {
  snow:   { lamp: [697, 469], fig: [0, 0, 1], S: '#dfe8ff', near: null, wind: .25 },
  rose:   { lamp: [696, 418], fig: [60, 0, 1], S: '#ffe0dc', near: 'rosevine', petal: [1.02, .62, .62], wind: .35 },
  rain:   { lamp: [631, 460], fig: [14, 0, 1], S: '#c8d8ff', near: 'magnolia', petal: [1, .95, .92], wind: .45 },
  moon:   { lamp: [697, 412], fig: [0, 0, 1], S: '#e4e4ff', near: 'blossom', petal: [1.02, .66, .76], wind: .25 },
  lilac:  { lamp: [684, 551], fig: [0, 0, 1], S: '#ece0ff', near: 'lilac', nearAt: [58, 62, 1.22], petal: [.74, .58, .98], wind: .3, k: { W: 1.36, K: 1.32, S: 1.2 } },
  summer: { lamp: [91, 480], fig: [-150, 0, 0], S: '#fff6e8', near: 'leaves', petal: [.62, .95, .35], wind: .55, k: { S: 1.25, L: 1.15, halo: .35, lift: .3 }, off: { W: .55, F: 0, S: .9, dusk: 1 } },
  space:  { lamp: [697, 519], fig: [0, 0, 1], S: '#e8e0f6', wind: 0, k: { W: 1.15, F: 1.1 } },
  pond:   { lamp: [614, 540], fig: [112, -26, 1], S: '#dcf4f0', near: 'lotus', wind: .3, k: { W: 1.1, F: 1.2, S: 1.35, halo: .7 } },
};
const L = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2), n3 = v => `vec3(${v.map(x => x.toFixed(4)).join()})`;

const DIM = [.090, .114, .185];                                                                     // 熄灯以后屋里还剩的一点点夜光：看得见木纹和它的脸，不是一片黑
const make = function (g, name) {
  const look = LOOK[name], meta = NINE_META, k = { W: 1.12, F: 1, K: 1.16, S: 1.12, L: 1.16, EV: .68, halo: 1, lift: 1, ...look.k }, sky = (c => c.map(v => v / (c[0] * .2126 + c[1] * .7152 + c[2] * .0722)))(L(look.S)), pt = new Float32Array(40), pl = new Float32Array(40);
  const want = { room: [`room-${name}.webp`], clouds: [name === 'summer' ? 'cumulus.webp' : 'clouds.webp', true, g.MIRRORED_REPEAT] };
  if (name !== 'space') want.far = [`far-${name}.webp`, true];
  if (look.near) want.near = [`near-${look.near}.webp`, true]; if (look.petal) want.petal = ['petals.png', true]; if (name === 'summer') want.ex1 = ['near-daisy.webp']; if (name === 'pond') { want.ex1 = ['boat.webp']; want.ex2 = ['fish.webp', true]; }
  const arm = meta.arm, head = HEAD.replace('vec4 petals(', `const vec3 TINT=${n3(look.petal || [1, 1, 1])},PSKY=${n3(sky.map(v => v * .75))};\nvec4 petals(`) + `const vec2 LMP=vec2(${look.lamp.map(v => v.toFixed(1))});const float HALO=${k.halo.toFixed(2)},LIFT=${k.lift.toFixed(2)};\n` + (name === 'space' ? `vec4 arc0(){return vec4(${arm.crop[0]}.,${arm.crop[1]}.,${arm.w}.,${arm.h}.);}\n` : '');
  let prog = null, p, u, loading = null; const tex = {}, none = Paint.upload(g, null);
  const st = { footK: 0, view: [0, 0, 1], on: 0, EV: k.EV, amp: 0, prog: 0, wind: look.wind, W: k.W, F: k.F, S: k.S, dusk: 0 };
  // 太空那扇的唱臂：一首歌里慢慢往里走，一共 29 个位置，只装眼下这一个
  let armAt = -1, armBusy = false;
  async function needle(i) {
    if (armBusy || armAt === i) return; armBusy = true;
    try { const t = await Paint.texture(g, `arm-${String(i).padStart(2, '0')}.webp`); if (!loading) return void g.deleteTexture(t); if (tex.ex1) g.deleteTexture(tex.ex1); tex.ex1 = t; armAt = i; } catch (e) { console.warn('唱臂没装上', e); } finally { armBusy = false; }
  }
  // 水下的两条鱼：慢慢绕圈，转身的时候身子收窄再打开
  const fish = [{ c: [300, 262], a: [118, 46], w: .115, p: 1.2, s: .86, f: 0, x: 1, haze: .10 }, { c: [528, 318], a: [96, 60], w: .093, p: 4.2, s: .66, f: 9, x: -1, haze: .26 }];
  function swim(dt, t) {
    const fs = [], fm = [];
    for (const q of fish) {
      const a = t * q.w * 6.2832 * .35 + q.p, x = q.c[0] + q.a[0] * Math.sin(a), y = q.c[1] + q.a[1] * Math.sin(a * 2 + .8) + 5 * Math.sin(t * .8 + q.p), vx = q.a[0] * Math.cos(a), vy = 2 * q.a[1] * Math.cos(a * 2 + .8), to = Math.max(-1, Math.min(1, vx / (q.a[0] * .28)));
      q.x += (to - q.x) * Math.min(1, dt * 1.6); q.f = (q.f + dt * (13 + 5 * Math.abs(vx) / q.a[0])) % meta.fish.n; fs.push(x, y, q.s, q.x); fm.push(Math.max(-.45, Math.min(.45, vy / (Math.abs(vx) + q.a[0] * .55) * .45)) * Math.sign(q.x || 1), q.f, .97, q.haze);
    }
    g.uniform4fv(u('fs[0]'), fs); g.uniform4fv(u('fm[0]'), fm); g.uniform3f(u('fa'), meta.fish.cols, meta.fish.rows, meta.fish.n);
  }
  // 雨夜玻璃上的水珠：挂着的慢慢长大，挂不住了往下滑，路上碰到谁就合成一颗，身后留下一串小的
  const rainy = name === 'rain' && (() => {
    const A = new Float32Array(48), B = new Float32Array(48), C = new Float32Array(160), R = Math.random, big = [], bit = Array.from({ length: 40 }, () => ({ r: 0 })), pathX = d => d.x + 5.5 * Math.sin(d.y * .021 + d.ph) + 2.4 * Math.sin(d.y * .053 + d.ph * 2.3); let nb = 0;
    const born = (d, first) => Object.assign(d, { x: 100 + 600 * R(), y: 70 + (first ? 520 : 330) * R() ** 1.2, ph: 6.28 * R(), r: first ? 4 + 13 * R() : 0, full: 13 + 9 * R(), v: 0, go: 0, want: 0, s: 0, sv: 0, w: 0, wv: 0, y0: 0, trail: 0, wait: R() * 3, gone: 0, next: 0 }), poke = (d, a) => { d.sv += a; d.wv += (R() - .5) * a * 16; };
    for (let i = 0; i < 12; i++) big.push(born({}, true));
    const leave = (x, y, r) => { const b = bit[nb++ % 40]; b.x = x; b.y = y; b.r = 0; b.to = r; b.q = .86 + .2 * R(); b.life = 9 + 14 * R(); };
    const near = (a, x, y) => Math.hypot(pathX(a) + a.w - x, a.y - y);
    return (dt, amp) => {
      const n = Math.max(1, Math.ceil(dt / .02)), h = dt / n;
      for (let q = 0; q < n; q++) {
        for (const d of big) {
          if (d.gone) { d.r *= Math.exp(-h * 16); d.trail *= Math.exp(-h * 1.1); if (d.r < .3 && d.trail < .03) born(d); continue; }
          if (!d.go) { d.r += h * (d.r < 8 ? 1.9 : .62) * (.4 + d.full / 22); d.trail *= Math.exp(-h * .22); if (d.r > d.full && (d.wait -= h) < 0) { d.go = 1; if (d.trail < .1) d.y0 = d.y; d.want = 40 + 60 * R(); d.next = d.y + 34; poke(d, 2.4); } }
          else {
            if (R() < h * .9) d.want = R() < .30 ? 4 : 50 + 180 * R() * (d.r / 17);                       // 走走停停：有时卡一下，再突然滑下去
            d.v += (d.want - d.v) * h * (d.want > d.v ? 3.2 : 6.5); d.y += d.v * h; d.trail = Math.min(1, d.trail + h * 2.4); d.r -= h * d.v * .0082;
            if (d.y > d.next) { const r = 1.6 + 4.4 * R() ** 1.8; if (d.r > 7) leave(pathX(d) + (R() - .5) * 3, d.y - d.r * (1.5 + d.s), Math.min(r, d.r * .42)); d.next = d.y + 16 + 36 * R(); }
            if (d.r < 7.5) { d.go = 0; d.v = 0; d.full = 13 + 9 * R(); d.wait = 1 + 4 * R(); poke(d, -1.6); }
            for (const b of bit) if (b.r > .5 && near(d, b.x, b.y) < d.r + b.r * .7 && b.y > d.y - d.r) { d.r = Math.cbrt(d.r ** 3 + b.r ** 3); b.life = 0; poke(d, .5); }
            for (const o of big) if (o !== d && !o.gone && o.r > .8 && near(d, pathX(o) + o.w, o.y) < (d.r + o.r) * .86 && (o.y > d.y || !o.go)) { d.r = Math.min(27, Math.cbrt(d.r ** 3 + o.r ** 3)); o.gone = 1; poke(d, 3.2); d.want = Math.max(d.want, 130); }
          }
          const to = Math.min(1.25, d.v / 150); d.sv += ((to - d.s) * 95 - d.sv * 8.5) * h; d.s += d.sv * h; d.wv += (-d.w * 120 - d.wv * 7) * h; d.w += d.wv * h; if (d.y > 700) d.gone = 1;
        }
        for (const b of bit) { if (!(b.to > 0)) continue; b.life -= h; b.r += ((b.life > 0 ? b.to : 0) - b.r) * h * (b.life > 0 ? 7 : 5); if (b.life < -1.5) b.to = b.r = 0; }
      }
      big.forEach((d, i) => { A.set([d.x, d.y, Math.max(0, d.r) * (1 + .02 * amp), d.ph], i * 4); B.set([Math.max(-.28, d.s), d.y0, d.trail, d.w], i * 4); }); bit.forEach((b, i) => C.set([b.x || 0, b.y || 0, b.r || 0, b.q || 1], i * 4));
      g.uniform4fv(u('rnA[0]'), A); g.uniform4fv(u('rnB[0]'), B); g.uniform4fv(u('rnC[0]'), C);
    };
  })();
  const N = { st, pt, pl, name, look, k, spot: look.fig,
    load: () => loading ??= (async () => {
      ({ p, u } = await (prog ??= Paint.make(g, head + Paint.FIG + SCENE[name] + MAIN(name)))); for (const q in want) tex[q] = await Paint.texture(g, ...want[q]); if (name === 'space') await needle(Math.round(st.prog * (arm.n - 1)));
    })().catch(e => { loading = null; throw e; }),
    free() { for (const q in tex) { g.deleteTexture(tex[q]); delete tex[q]; } loading = null; armAt = -1; },
    draw(t, dt, who, a = 1) {
      const canvas = g.canvas; g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, canvas.width, canvas.height); Paint.blend(g, a); g.useProgram(p); const f1 = (q, v) => g.uniform1f(u(q), v), f3 = (q, v) => g.uniform3fv(u(q), v), mul = (v, a) => v.map(x => x * a);
      [['room', tex.room], ['far', tex.far], ['near', tex.near], ['clouds', tex.clouds], ['petal', tex.petal], ['ex1', tex.ex1], ['ex2', tex.ex2]].forEach(([q, x], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x || none); g.uniform1i(u(q), i); });
      const pond = name === 'pond', bob = pond ? [1.6 * Math.sin(t * .62), 2.4 * Math.sin(t * 1.05) + 1.1 * Math.sin(t * 1.73 + 1)] : [0, 0]; Paint.put(g, u, who, [look.fig[0] + bob[0], look.fig[1] + bob[1], look.fig[2]], 7, none);
      g.uniform2f(u('canvas'), canvas.width, canvas.height); f3('view', st.view); g.uniform2fv(u('bo'), bob); f3('rm', meta['room-' + name].m); for (const q of ['on', 'amp', 'wind', 'EV', 'footK', 'prog', 'dusk']) f1(q, st[q]); f1('T', t);
      f3('tW', [st.W, st.W, st.W]); f3('tF', [st.F, st.F, st.F]); f3('tK', [k.K, k.K, k.K]); f3('fS', mul(sky, st.S)); const dim = mul(DIM, 1 - st.on); f3('fK', mul([1, .97, .93], k.L * (name === 'summer' ? Math.max(st.on * .3, 1 - st.dusk) : st.on)).map((v, i) => v + dim[i])); f3('foot', FOOT[name]); f3('fill', dim);
      const nr = look.near && meta['near-' + look.near], fr = meta['far-' + name]; if (fr) g.uniform4f(u('rF'), fr.x, fr.y, fr.w, fr.h); if (nr) { const [dx, dy, z] = look.nearAt || [0, 0, 1]; g.uniform4f(u('rN'), nr.x + dx, nr.y + dy, nr.w * z, nr.h * z); }
      if (look.petal) { g.uniform4fv(u('pt[0]'), pt); g.uniform4fv(u('pl[0]'), pl); }
      if (pond) swim(dt, t); if (rainy) rainy(dt, st.amp);
      if (name === 'space') { const P = meta.planet, z = Math.max(0, Math.min(1, st.prog)) * (arm.n - 1); needle(Math.round(z)); const i = armAt < 0 ? Math.round(z) : armAt, j = Math.max(0, Math.min(arm.n - 1, i + Math.sign(z - i))), w = Math.min(1, Math.abs(z - i)), tip = arm.tips[i].map((v, q) => v + (arm.tips[j][q] - v) * w);
        g.uniform4f(u('pc'), P.cx, P.cy, P.r, P.d); f3('e1', P.e1); f3('e2', P.e2); f3('en', P.n); g.uniform2f(u('rio'), P.out + .22, P.inn - .16); g.uniform4f(u('arc'), 0, 0, 0, P.out + (P.inn - P.out) * st.prog); g.uniform2fv(u('piv'), arm.pivot); g.uniform2fv(u('tipT'), tip); g.uniform2fv(u('tipS'), arm.tips[i]); }
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
  return N;
};
// 收起面板时，窗下面垫的颜色（和面板一样）
const raw = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), FOOT = Object.fromEntries(Object.entries({ snow: '#d5e1f7', rose: '#f0c4bf', rain: '#bcd2ea', moon: '#f3dccd', lilac: '#705d8e', summer: '#ece6cf', space: '#655294', pond: '#a9dfd6' }).map(([q, v]) => [q, raw(v)]));
return Object.assign(make, { LOOK });
})();
