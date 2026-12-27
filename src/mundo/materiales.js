// Materiales del mundo. Todo parte de MeshLambertMaterial con trozos propios de GLSL,
// así comparten luz, sombra, cielo y neblina.
import * as T from 'three';
import { PALETA } from './paleta.js';

/** Lo que se mueve se dibuja después de calles (1) y veredas (2): si no, las veredas ocultas bajo un cruce se pintan sobre pies y ruedas. */
export const ORDEN_MOVIL = 2.5;
export const U = {
  uT: { value: 0 }, uNoche: { value: 0 }, uMojado: { value: 0 }, uSolDir: { value: new T.Vector3(.4, .8, .3) }, uSolCol: { value: new T.Color(1, 1, 1) },
  uCenit: { value: new T.Color(.16, .34, .72) }, uHoriz: { value: new T.Color(.72, .8, .88) }, uNieb: { value: new T.Vector4(1.05e-4, 1 / 850, 0, 1) }, uArrebol: { value: 0 },
  uRuido: { value: null }, uLetras: { value: null }, uHojas: { value: null }, uMural: { value: null }, uPal: { value: PALETA.map((c) => { const k = new T.Color(c); return new T.Vector3(k.r, k.g, k.b); }) },
  uFoco: { value: new T.Vector3() }, uJug: { value: new T.Vector3(0, -1e4, 0) }, uFaros: { value: null }, uCerca: { value: 150 }, uAncho: { value: .001 },
};

export const COMUN = /* glsl */`
uniform float uT, uNoche, uMojado, uArrebol; uniform vec3 uSolDir, uSolCol, uCenit, uHoriz; uniform vec4 uNieb; uniform sampler2D uRuido;
float h1(float p){ return fract(sin(p*127.1)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 colorCielo(vec3 d){
  float y=max(d.y,0.); vec3 c=mix(uHoriz,uCenit,1.-pow(1.-min(y*1.02,1.),2.6));
  float s=max(dot(d,uSolDir),0.); c+=uSolCol*(.16*pow(s,6.)*(1.-y*.6)+.5*pow(s,90.))*(1.-uNoche*.96);
  return c;
}
uniform sampler2D uFaros; uniform vec3 uFoco;
// Luz de los faroles (textura de 512 m centrada en el jugador: R fuerza, G altura del suelo)
float farol(vec3 p, vec3 n){ vec2 q=(p.xz-uFoco.xz)/512.+.5; if(uNoche<.01||q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 0.; vec2 t=texture2D(uFaros,q).rg; float h=p.y-(uFoco.y+t.g*127.5-63.75); return t.r*t.r*smoothstep(9.5,1.,h)*(.4+.6*clamp(n.y*.6+.5,0.,1.))*uNoche*smoothstep(.5,.42,max(abs(q.x-.5),abs(q.y-.5))); }
vec3 niebla(vec3 col, vec3 p){
  vec3 r=p-cameraPosition; float d=length(r); vec3 n=r/max(d,.001); float ky=uNieb.y*r.y; float m=abs(ky)<.0005?1.:(1.-exp(-ky))/ky;
  float a=1.-exp(-uNieb.x*d*exp(-uNieb.y*max(cameraPosition.y,-40.))*m);
  vec3 c=colorCielo(normalize(vec3(n.x,max(n.y,.015)*.5+.012,n.z))); return mix(col,c,clamp(a,0.,1.)*uNieb.w);
}`;
const V_COMUN = /* glsl */`varying vec3 vMundo;`;

let nMat = 0;
/** Crea un material Lambert con trozos propios. p: {vp, v, fp, f, n, e, fin, defs, clave} */
export function parchar(m, p) {
  const clave = p.clave || 'm' + nMat++;
  m.fog = false; m.defines = { ...(m.defines || {}), ...(p.defs || {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms || {});
    const prof = !!m.isMeshDepthMaterial;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${V_COMUN}\n${p.vp || ''}`);
    const cuerpo = `vec3 miPos=vec3(position); vec3 miNor=vec3(0.,1.,0.);\n#ifdef HAS_NORMAL\nmiNor=normal;\n#endif\n${p.v || ''}`;
    if (prof) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '').replace('#include <begin_vertex>', `${cuerpo}\nvec3 transformed=miPos;`);
    else s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${cuerpo}\nvec3 objectNormal=miNor;`).replace('#include <begin_vertex>', 'vec3 transformed=miPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${p.v2 || ''}`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#ifdef USE_INSTANCING\nvMundo=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
    if (prof) { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${p.fpSombra || ''}`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${p.fSombra || ''}`); return; }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${V_COMUN}\n${COMUN}\n${p.fp || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat brillo=0.; float rugo=1.; vec3 nLocal=vec3(0.);\n${p.f || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.n || ''}`)
      .replace('#include <opaque_fragment>', `
        if(brillo>.001){ vec3 vv=normalize(cameraPosition-vMundo), nn=inverseTransformDirection(normal,viewMatrix), rr=reflect(-vv,nn); float fr=brillo+(1.-brillo)*pow(1.-max(dot(vv,nn),0.),5.)*min(1.,brillo*4.);
          float bl=floor(atan(rr.x,rr.z)*19.), hs=.012+.13*h1(bl)*h1(bl+5.)+.03*h1(floor(bl*.31)); vec3 q=mix(mix(uHoriz*(.3+.3*h1(bl+3.)),vec3(.15,.145,.14)*(1.-uNoche*.8),clamp((.02-rr.y)*3.,0.,1.)),colorCielo(rr),smoothstep(hs-.006,hs+.006,rr.y)); float sp=pow(max(dot(rr,uSolDir),0.),mix(600.,18.,rugo*rugo)); outgoingLight=mix(outgoingLight,q,fr*(1.-rugo*.7))+uSolCol*sp*fr*3.*(1.-uNoche)*(1.-rugo); }
        ${p.sinFaros ? '' : 'outgoingLight+=diffuseColor.rgb*vec3(1.,.68,.36)*farol(vMundo,inverseTransformDirection(normal,viewMatrix))*3.9;'}
        ${p.e || ''}
        #include <opaque_fragment>
        ${p.sinNiebla ? '' : 'gl_FragColor.rgb=niebla(gl_FragColor.rgb,vMundo);'}`);
  };
  m.customProgramCacheKey = () => clave + (m.isMeshDepthMaterial ? 'd' : '');
  return m;
}

// ---------------------------------------------------------------- Edificios
const ED_VARY = /* glsl */`varying vec4 vW; flat varying vec4 vTip; flat varying vec3 vCol; flat varying vec3 vTecho; varying float vParte; flat varying float vNiv;`;
const ED_V_INST = /* glsl */`
attribute vec3 aP; attribute vec4 iP, iD, iT, iC; uniform vec3 uPal[${PALETA.length}]; ${ED_VARY}`;
const ED_INST = /* glsl */`
{ float w=iD.x,d=iD.y,H=iP.w,tp=iT.x,est=floor(iT.z/16.),masc=iT.z-est*16.; float parte=aP.x, lado=aP.y;
  float sube=est<.5?0.:est<1.5?(tp>6.5&&tp<7.5?d*.13:min(2.9,d*.27)):est<2.5?min(3.2,d*.3):est<3.5?min(1.7,d*.16):d*.62; float al=est<.5||est>3.5?0.:(tp<2.5?.4:.22); float pend=sube/(d*.5);
  float x=position.x, z=position.z; vec2 q; float y; vec3 n=vec3(0.); vParte=parte>.5&&parte<1.5?1.:0.; vW=vec4(0.,0.,w,H);
  if(parte<.5){ q=vec2(x*w,z*d); y=position.y>.5?H:(tp>9.5&&tp<10.5?H-.45:-2.); n=lado<.5?vec3(0.,0.,1.):lado<1.5?vec3(1.,0.,0.):lado<2.5?vec3(0.,0.,-1.):vec3(-1.,0.,0.);
    vW.x=lado<.5?x*w+w*.5:lado<1.5?d*.5-z*d:lado<2.5?w*.5-x*w:z*d+d*.5; vW.y=y; if(lado>.5&&lado<1.5||lado>2.5) vW.z=d; vTip=vec4(tp,iT.y,mod(floor(masc/exp2(lado)),2.),iT.w);
    // La pared del lado alto en techos de un agua
    if(est>2.5&&est<3.5&&position.y>.5&&z>0.) { y=H+sube; vW.y=y; } }
  else if(parte<1.5){ float cumb=position.y; float zc=est>2.5&&est<3.5?d*.5+al:0.; float xh=est>1.5&&est<2.5?max(0.,w*.5-d*.46)*sign(x):x*(w+al*2.);
    q=cumb>.5?vec2(xh,zc):vec2(x*(w+al*2.),z*(d+al*2.)); float ps=est>2.5&&est<3.5?sube/d:pend; y=est>2.5&&est<3.5?(cumb>.5?H+sube+al*ps:(z<0.?H-al*ps:H+sube+al*ps)):(cumb>.5?H+sube:H-al*pend); y+=est<.5?0.:.05;
    n=est>2.5&&est<3.5?normalize(vec3(0.,1.,-ps)):normalize(vec3(0.,1.,sign(z)*pend)); vW=vec4(q.x,q.y,est,H); vTip=vec4(tp,iT.y,w,d); vTip.y=iT.w; }
  else { bool cad=est>1.5&&est<2.5; float s=sign(x); // extremos: hastial o faldón
    q=position.y>.5?vec2(cad?max(0.,w*.5-d*.46)*s:s*w*.5,est>2.5&&est<3.5?d*.5:0.):vec2(s*(w*.5+(cad?al:0.)),z*(d+(cad?al*2.:0.))); y=position.y>.5?H+sube:H-(cad?al*pend:0.); y+=cad?.05:0.; if(est<.5) y=H;
    n=cad?normalize(vec3(s,1.1/max(pend,.1)*.55,0.)):vec3(s,0.,0.); vParte=cad?1.:0.; vW=cad?vec4(q.y,q.x,est,H):vec4(s>0.?d*.5-q.y:q.y+d*.5,y,d,H); vTip=cad?vec4(tp,iT.w,w,d):vec4(tp,0.,0.,iT.w); if(est>2.5&&est<3.5&&position.y<.5&&z>0.&&!cad){} }
  vCol=uPal[int(iC.x+.5)]; vTecho=uPal[int(iC.y+.5)]; vNiv=iC.z;
  miPos=vec3(iP.x+q.x*iD.z-q.y*iD.w, iP.y+y, iP.z+q.x*iD.w+q.y*iD.z); miNor=vec3(n.x*iD.z-n.z*iD.w,n.y,n.x*iD.w+n.z*iD.z); }`;
const ED_V_POL = /* glsl */`attribute vec4 aW, aT, aC; uniform vec3 uPal[${PALETA.length}]; ${ED_VARY}`;
const ED_POL = /* glsl */`{ vW=aW; vParte=aT.z>100.?1.:0.; vTip=aT; if(vParte>.5){ vW.z=0.; vTip=vec4(aT.x,aT.w,60.,60.); } vCol=uPal[int(aC.x+.5)]; vTecho=uPal[int(aC.y+.5)]; vNiv=aC.z; if(aT.x>9.5&&aT.x<10.5&&vParte<.5&&aW.y<0.) miPos.y+=2.+aW.w-.45; }`;

const FACHADA = /* glsl */`
uniform sampler2D uLetras, uMural; ${ED_VARY}
float B(float x,float a,float b,float f){ return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x)); }
float R4(vec2 p,vec2 a,vec2 b,vec2 f){ return B(p.x,a.x,b.x,f.x)*B(p.y,a.y,b.y,f.y); }
void letrero(float fila,float s,vec2 uv,inout vec3 c,inout vec3 emi,float k){ float col=floor(s*7.999); vec2 q=vec2((col+clamp(uv.x,.01,.99))/8.,1.-(fila+1.-clamp(uv.y,.02,.98))/16.); vec4 t=textureLod(uLetras,q,0.); t=texture2D(uLetras,q); c=mix(c,t.rgb,k*t.a); emi+=t.rgb*t.a*k*uNoche*.55; }
void pared(inout vec3 c,inout vec3 emi,inout float bri,inout float rug,vec3 N){
  float u=vW.x,v=vW.y,L=vW.z,H=vW.w,s=vTip.w; int tp=int(vTip.x+.5),ti=int(vTip.y+.5); bool fr=vTip.z>.5; vec2 f=vec2(fwidth(u),fwidth(v))*.7+.0005; float px=max(f.x,f.y);
  vec3 V=normalize(cameraPosition-vMundo); vec3 tg=vec3(N.z,0.,-N.x); vec3 E=vec3(dot(V,tg),V.y,max(dot(V,N),.12)); vec2 par=E.xy/E.z;
  float n1=texture2D(uRuido,vec2(u,v)*.06+s*.013).r, n2=texture2D(uRuido,vec2(u*.9,v*.13)*.21+s*.07).a; vec3 base=c;
  c*=.9+.2*n1; float r1=h1(s*.31+.7),r2=h1(s*.77+2.1),r3=h1(s*1.31+5.);
  // chorreos y tierra al pie
  c*=1.-.22*smoothstep(.5,.85,n2)*(vNiv>1.5&&vNiv<2.5?.45:1.); c=mix(c,c*vec3(.62,.57,.5),smoothstep(.75,.0,v)*(.35+.4*n1));
  if(tp==13||tp==10){ c=mix(c,vec3(.62,.62,.6),.5); return; }
  if(v>H+.02){ if(tp<2&&vNiv<.5) c*=.93+.07*step(.12,fract(v*5.)); return; }
  float fh=2.55,mw=3.,ww=1.25,wh=1.15,al=.95,pr=.16; bool vidr=false;
  if(tp==2){ fh=2.55; mw=2.9; ww=1.35; wh=1.2; al=.9; } else if(tp==3){ fh=2.62; mw=6.2; } else if(tp==4){ fh=3.6; mw=1.5; vidr=true; } else if(tp==5){ fh=3.35; mw=2.7; ww=1.25; wh=1.9; al=.75; pr=.3; }
  else if(tp==6){ fh=3.3; mw=3.4; ww=2.; wh=1.4; al=1.; } else if(tp==7){ fh=max(H,3.); mw=6.; ww=3.4; wh=.9; al=H-1.7; pr=.08; } else if(tp==8){ fh=3.2; mw=3.2; ww=2.6; wh=1.5; al=1.; } else if(tp==9){ fh=max(H,4.); mw=4.2; ww=1.1; wh=H*.42; al=H*.3; pr=.4; } else if(tp==11){ fh=3.5; mw=3.2; ww=2.7; wh=1.5; al=1.; } else if(tp==12){ fh=4.6; mw=3.4; ww=1.4; wh=2.7; al=.9; pr=.4; }
  float np=max(1.,floor(H/fh+.4)); fh=H/np; float p=min(floor(max(v,0.)/fh),np-1.),y=v-p*fh; float nm=max(1.,floor(L/mw+.5)); mw=L/nm; float i=floor(u/mw),x=u-i*mw; float hv=h2(vec2(i+s*3.1,p+s*1.7)),hv2=h2(vec2(p*7.1+s,i*3.3)); if(p<.5&&v<0.) y=v;
  float lej=smoothstep(.12,.7,px); // de lejos las ventanas se funden en un tono medio
  float luzV=step(hv2,.42)*uNoche; vec3 calida=mix(vec3(1.,.72,.38),vec3(.85,.92,1.),step(.8,hv))*1.15;
  vec3 vid=mix(vec3(.05,.065,.075),vec3(.13,.14,.14),hv*.6);
  bool tienda=(ti>0||tp==6||(tp==5&&vNiv>2.5))&&p<.5&&fr&&tp!=7&&tp!=9&&tp!=12&&tp!=3&&tp!=2;
  if(tp==4){ // muro cortina
    float an=B(y,0.,.85,f.y); vec3 g=base*(.35+.25*h2(vec2(i,p)+s))*mix(1.,.75,an); float mon=1.-B(x,.05,mw-.05,f.x)*B(y,.06,fh-.02,f.y); c=mix(g,vec3(.38,.4,.42),mon*(1.-lej)*.9); bri=mix(.42,.1,mon*(1.-lej)); rug=.12; float lz=step(h2(vec2(p,floor(i/4.)+s)),.38)*uNoche; emi+=lz*(1.-an)*vec3(.95,.9,.75)*(.35+.4*hv)*(1.-mon);
    if(p<.5){ c=mix(c,vec3(.12,.13,.14),B(y,.1,fh-.6,f.y)*.6); emi+=uNoche*vec3(1.,.85,.6)*.35*B(y,.2,fh-.8,f.y); } return; }
  if(tp==3){ // torre de departamentos: terraza + ventana
    vec3 losa=mix(base,vec3(.86,.85,.82),.55); float bw=mw*.56,x0=.35; bool alt2=mod(i,2.)>.5; if(alt2) x=mw-x; float pz=1.35; vec2 pa=par; if(alt2) pa.x=-pa.x;
    if(p<.5&&fr){ c=mix(c,vec3(.2,.21,.22),B(y,.0,fh-.5,f.y)*.7); bri=.15; emi+=uNoche*vec3(1.,.82,.55)*.4; return; }
    float hueco=R4(vec2(x,y),vec2(x0,.18),vec2(x0+bw,fh-.12),f);
    vec2 q=vec2(x,y)-pa*pz; vec3 in3; float k; float din=1.;
    if(q.x>x0&&q.x<x0+bw&&q.y>.18&&q.y<fh-.12){ float pv=B(q.x,x0+.25,x0+bw-.25,.03)*B(q.y,.2,fh-.45,.03); vec3 cort=mix(vid*1.3,vec3(.62,.58,.5),step(.45,hv)*.7*step(fract(hv*7.)*bw+x0,q.x)); in3=mix(base*.8,cort,pv); emi+=hueco*pv*luzV*calida*.75*(1.-lej); }
    else { float t1=q.y<=.18?.62:q.y>=fh-.12?.5:.68; in3=base*t1; din=.9; }
    in3*=.72; float bar=B(y,.18,1.22,f.y)*B(x,x0,x0+bw,f.x); vec3 vb=r1<.5?mix(in3,vec3(.42,.5,.5),.42):mix(in3,vec3(.16),step(fract(x*9.),.2)*step(px,.03)+.2); if(r1>=.75) vb=losa*.95; in3=mix(in3,vb,bar); in3=mix(in3,vec3(.3),B(y,1.18,1.25,f.y)*step(px,.08));
    c=mix(c,in3,hueco); vec2 wa=vec2(x0+bw+.55,.85),wb=vec2(mw-.45,2.15); float w1=R4(vec2(x,y),wa,wb,f),w2=w1*R4(vec2(x,y)-pa*.14,wa,wb,f); c=mix(c,base*.62,w1); c=mix(c,mix(vid,vec3(.6,.57,.5),step(.6,hv2)*.6),w2); bri=w2*.24; rug=.1; emi+=w2*luzV*calida*.7;
    c=mix(c,losa,(1.-hueco)*B(y,-.01,.2,f.y)); float fra=step(.72,h1(i+s*2.7)); c=mix(c,vCol.brg*.8+.1,fra*(1.-hueco)*(1.-w1)*.5); float med=.42; c=mix(c,mix(base*.62,vid,.35),lej*.55); emi+=lej*luzV*calida*.25; return; }
  // Hastial ciego de los blocks: mural
  if(tp==2&&!fr&&L<15.&&r2<.45&&H>6.){ vec2 m=vec2(u/L,v/H); float q=floor(r3*3.999); vec3 mu=texture2D(uMural,vec2(mod(q,2.)+m.x,floor(q/2.)+m.y)*.5).rgb; c=mix(c,mu*(.85+.25*n1),.92*B(m.x,.03,.97,.01)*B(m.y,.05,.97,.01)); return; }
  if(tp==7){ float on=sin(u*28.)*.5+.5; c*=mix(.86+.2*on,.96,smoothstep(.02,.1,px)); c=mix(c,vec3(.42,.25,.14),smoothstep(.62,.9,n2)*.35*step(r1,.6)); if(fr){ float a=min(L*.35,5.),pu=R4(vec2(abs(u-L*(.3+.4*r2)),v),vec2(-1.,-1.),vec2(a*.5,min(H*.7,4.6)),f); c=mix(c,base.bgr*.55*(.82+.25*step(.25,fract(v*2.2))),pu); } float hv3=R4(vec2(x,v),vec2(1.2,al),vec2(mw-1.2,al+wh),f); c=mix(c,vec3(.5,.55,.56),hv3*step(4.5,H)*.8); return; }
  if(tienda){ // local comercial: cortina metálica o vitrina, y letrero
    float a=clamp(floor(L/5.+.5),1.,99.),tw=L/a,j=floor(u/tw),tx=u-j*tw,hs=h2(vec2(j,s)),ho=h2(vec2(j+9.,s*2.)); float hm=min(2.75,fh-.5); int cod=ti; if(cod==0||j>.5) cod=1+int(floor(h2(vec2(j*3.,s+4.))*14.99)); if(tp<2&&j>.5) cod=0;
    bool ab=ho>.38; vec2 o0=vec2(.3,-.1),o1=vec2(tw-.3,hm); if(tp<2){ o0.x=tw*.5-1.3; o1.x=tw*.5+1.3; } if(cod>0){ float op=R4(vec2(tx,v),o0,o1,f); vec2 q=vec2(tx,v)-par*1.6; vec3 in4;
      if(ab){ float den=step(o0.x,q.x)*step(q.x,o1.x)*step(q.y,hm)*step(0.,q.y); vec2 gp=vec2(q.x*3.2+h1(floor(q.y*2.1))*3.,q.y*2.1); vec2 gi=floor(gp),gf=fract(gp); float hp=h2(gi+floor(s*3.)); vec3 prod=mix(vec3(.62,.3,.16),mix(vec3(.75,.62,.3),mix(vec3(.2,.36,.42),vec3(.6,.6,.55),step(.75,hp)),step(.5,hp)),step(.25,hp))*(.5+.6*h2(gi+3.)); float caja2=step(.08,gf.x)*step(gf.x,.9)*step(.14,gf.y)*step(gf.y,.3+.6*h2(gi+9.))*step(q.y,1.95); float pxs=smoothstep(.02,.08,max(px,max(fwidth(gp.x)/3.2,fwidth(gp.y)/2.1))); vec3 fon=vec3(.27,.22,.16)*(1.-.35*smoothstep(1.2,2.6,q.y)); vec3 est2=mix(fon*.8,vec3(.42,.34,.25),step(gf.y,.12)*step(q.y,1.95)); in4=mix(vec3(.2,.19,.17),mix(mix(est2,prod*.62,caja2),fon*1.15,pxs),den)*(q.y<0.?.8:1.); emi+=op*den*(.05+uNoche*.75)*mix(vec3(1.,.86,.6),vec3(.85,.95,1.),step(.6,hs))*(.3+.9*in4); bri=op*.07; rug=.1; }
      else { in4=mix(vec3(.5,.52,.53),base,.25)*(.8+.25*step(.5,fract(v*7.)))*mix(1.,.9,lej); float gt=texture2D(uRuido,vec2(tx,v)*.35+s).g; vec2 lu=vec2((tx-o0.x)/(o1.x-o0.x),(v-.5)/1.5); if(hs<.7&&lu.y>0.&&lu.y<1.) letrero(15.,h1(j+s),lu,in4,emi,.85*(1.-uNoche*.6)); }
      c=mix(c,in4,op); float y0=hm+.12,y1=min(fh-.02,hm+.95); if(tp<2){ y0=hm+.05; y1=hm+.75; o0.x=max(.1,tw*.5-2.); o1.x=min(tw-.1,tw*.5+2.);} float lt=R4(vec2(tx,v),vec2(o0.x,y0),vec2(o1.x,y1),f); if(lt>.01) letrero(float(cod),hs,vec2((tx-o0.x)/(o1.x-o0.x),(v-y0)/(y1-y0)),c,emi,lt);
      c=mix(c,vCol.gbr*.6,B(v,hm-.02,hm+.1,f.y)*step(hs,.5)); if(v<fh) { c*=.8+.2*smoothstep(0.,1.2,v); return; } } }
  // Puerta de calle
  float dp=0.; if(p<.5&&fr&&tp<3){ float j=floor(nm*.5); if(tp==2) j=floor(i/3.)*3.+1.; if(i==j&&(tp<2||mod(i,3.)==1.)){ vec2 q=vec2(x-mw*.5,v); dp=R4(q,vec2(-.48,-.2),vec2(.48,2.08),f); vec3 dc=r2<.3?vec3(.32,.19,.11):r2<.55?vec3(.55,.56,.55):r2<.8?vCol.brg*.7:vec3(.16,.2,.24); dc*=.85+.2*step(.08,abs(fract(q.y*1.9)-.5)); c=mix(c,vec3(.75),R4(q,vec2(-.56,-.2),vec2(.56,2.16),f)*.5); c=mix(c,dc,dp); if(tp<2&&r3<.4){ float rj=step(fract(q.x*8.),.16)*step(px,.03); c=mix(c,vec3(.08),dp*rj); } } }
  if(dp<.5){
    bool hay=tp<2?(fr?hv<.95:hv<.32&&!(p<.5&&vNiv<.5)):tp==2?(fr||mod(p,1.)<1.)&&(fr||hv<.0||L>15.):tp==9?true:hv<.95; if(p<.5&&tp==2&&fr&&mod(i,3.)==1.) hay=false; if(tp==9&&fr&&L<16.) hay=false;
    if(tp<2&&fr){ ww=mw>3.4?1.7:1.2; } if(L<2.) hay=false; float cx=mw*.5; if(tp==2&&!vidr&&mod(i,3.)==2.){ ww=.7; wh=.6; al=1.5; }
    if(hay){ ww=min(ww,mw-.5); wh=min(wh,fh-al-.2); vec2 a=vec2(cx-ww*.5,al),b=vec2(cx+ww*.5,al+wh); float w1=R4(vec2(x,y),a,b,f); if(tp==9||tp==12&&p>.5){ vec2 q=vec2(x-cx,y-(b.y-ww*.5)); if(q.y>0.) w1*=smoothstep(ww*.5+f.x,ww*.5-f.x,length(q)); }
      vec2 q2=vec2(x,y)-par*pr; float w2=w1*R4(q2,a,b,vec2(.004)+f*.5); vec3 cort=hv2<.5?mix(vec3(.78,.75,.68),vec3(.55,.3,.25),step(.8,fract(hv2*13.)))*.55:vid; vec3 g=mix(vid,cort,step(.35,abs(q2.x-cx)/ww*2.*step(hv2,.5)+step(hv2,.2))); float mar=1.-R4(q2,a+.05,b-.05,f); mar=max(mar,B(q2.x,cx-.025,cx+.025,f.x)); vec3 mc=r1<.55?vec3(.82):r1<.8?vec3(.12):vec3(.33,.2,.12);
      c=mix(c,base*.55,w1); c=mix(c,mix(g,mc,mar*(1.-lej)),w2*(1.-lej*.35)); bri=w2*(1.-mar)*.2; rug=.1; emi+=w2*(1.-mar*.7)*luzV*calida*.8;
      if(tp==5||tp==12){ float mo=R4(vec2(x,y),a-vec2(.16,.1),b+vec2(.16,.22),f)-w1; c=mix(c,base*1.18+.03,max(mo,0.)*.8*(1.-lej)); }
      else c=mix(c,base*1.1+.05,R4(vec2(x,y),vec2(a.x-.1,al-.09),vec2(b.x+.1,al),f)*(1.-lej));
      if(tp<3&&p<.5&&vNiv<2.&&r3<.75){ float bb=max(step(abs(fract(x*7.)-.5),.09),step(abs(fract(y*2.6)-.5),.03)); c=mix(c,mix(vec3(.1),vec3(.85),step(.5,r2)),w1*bb*(1.-smoothstep(.012,.03,px))); }
      if(tp==5&&hv2>.86&&p>.5){ float ac=R4(vec2(x,y),vec2(a.x,al-.62),vec2(a.x+.8,al-.05),f); c=mix(c,vec3(.72)*(.8+.2*step(.3,fract(y*14.))),ac); } } }
  if(tp==1&&vNiv<1.5&&r3<.55&&p>.5){ float tb=step(.1,fract(v*4.5)); c*=mix(.86+.14*tb,.98,smoothstep(.02,.09,px)); c=mix(c,vec3(.55,.4,.26)*(.8+.3*n1),.38*step(r1,.6)*(1.-bri*3.)); }
  if(tp==0&&vNiv<1.5&&r3>.72||tp==1&&r3>.72){ vec2 l=vec2(u*2.9+.5*mod(floor(v*9.),2.),v*9.); float j=max(step(fract(l.x),.05),step(fract(l.y),.12)); vec3 lad=mix(vec3(.55,.27,.17),vec3(.62,.36,.24),h2(floor(l))); if(bri<.01&&dp<.5) c=mix(c,mix(lad,vec3(.6,.55,.5),j*(1.-smoothstep(.01,.04,px))),.75*step(y,al+wh+.4)*(1.-lej*.3)); }
  if(tp==2){ float fj=B(y,-.02,.14,f.y); c=mix(c,vCol.gbr*.85+.08,fj*(1.-lej*.6)); if(mod(i,3.)==1.&&fr) c=mix(c,c*.78+vCol.brg*.15,.7*(1.-bri*4.)); }
  if(tp==5||tp==12){ float co=B(v,H-.55,H,f.y)+.6*B(y,-.02,.22,f.y)*step(.5,p)*step(mod(p,3.),.5); c=mix(c,base*1.12+.04,co*.8); c*=1.-.35*B(v,H-.72,H-.55,f.y); }
  if(p<.5&&!fr&&tp!=9&&vNiv<3.5&&hv<(vNiv<.5?.34:.2)&&v>.3&&v<1.9&&bri<.01){ vec2 lu=vec2(x/mw,(v-.3)/1.6); letrero(15.,hv2,lu,c,emi,.8*(1.-uNoche)); }
  c*=.76+.24*smoothstep(-.2,1.3,v); c*=1.-.28*smoothstep(H-.6,H,v)*step(float(tp),1.5);
}
void techo(inout vec3 c,inout float bri,inout float rug){
  vec2 p=vW.xy; float est=vW.z,s=vTip.y; int tp=int(vTip.x+.5); float n1=texture2D(uRuido,p*.045+s*.03).r,n2=texture2D(uRuido,p*.17+s*.1).g; float px=max(length(dFdx(vMundo)),length(dFdy(vMundo))); c=vTecho;
  float lej=smoothstep(.04,.2,px);
  if(est<.5){ c*=.82+.3*n1; c=mix(c,c*.6,smoothstep(.55,.8,n2)*.4); vec2 b=vTip.zw*.5-abs(p); if(vTip.z<59.) c=mix(c,vec3(.72,.7,.66),smoothstep(.35,.25,min(b.x,b.y))); vec2 g=floor(p/7.); vec2 q=p-(g+.5)*7.; if(tp>1&&h2(g+s)<.3&&max(abs(q.x)*.8,abs(q.y))<.75) c=vec3(.7)*(.75+.25*step(.3,fract(q.x*5.))); }
  else { bool teja=c.r>c.b*1.75; float y=abs(p.y); if(teja){ float t=fract(y*3.2),w=abs(fract(p.x*4.)-.5)*2.; c*=mix((.72+.35*t)*(.8+.28*w),.94,lej)*(.8+.4*h2(floor(vec2(p.x*4.,y*3.2)))*(1.-lej)+.2*lej); }
    else { float on=sin(p.x*(tp==7?21.:32.))*.5+.5; c*=mix(.8+.28*on,.95,lej); c=mix(c,vec3(.36,.2,.12),smoothstep(.56,.86,n1*.7+n2*.45)*(vNiv<.5?.75:.3)); float h=step(.985,fract(y*.55)); c*=1.-h*.3*(1.-lej); bri=.05; rug=.65; } c*=.82+.3*n1; }
}`;
const ED_F = /* glsl */`{ vec3 emi=vec3(0.); vec3 Nw=inverseTransformDirection(normalize(vNormal),viewMatrix); if(dot(Nw,cameraPosition-vMundo)<0.) Nw=-Nw; vec3 c=vCol; if(vParte>.5) techo(c,brillo,rugo); else pared(c,emi,brillo,rugo,Nw); diffuseColor.rgb=c; float cf=smoothstep(7.,0.,vW.y)*uNoche*(vParte<.5&&vTip.z>.5?1.:.25); totalEmissiveRadiance+=emi+c*vec3(1.,.66,.34)*cf*.07; }`;

export function materialEdificios(inst, mascara) {
  const p = { clave: inst ? (mascara ? 'edl' : 'edi') : 'edp', vp: (inst ? ED_V_INST : ED_V_POL) + (mascara ? 'uniform sampler2D uMasc;' : ''), v: (inst ? ED_INST : ED_POL) + (mascara ? 'if(texture2D(uMasc,vec2((iP.x+18432.)/36864.,(iP.z+15360.)/46080.)).r>.5) miPos=vec3(0.,-9999.,0.);' : ''), fp: FACHADA, f: ED_F, uniforms: mascara ? { uMasc: { value: mascara } } : {} };
  const m = parchar(new T.MeshLambertMaterial({ side: inst ? T.DoubleSide : T.FrontSide }), p);
  m.sombra = parchar(new T.MeshDepthMaterial({ side: T.DoubleSide }), { ...p, clave: p.clave });
  return m;
}

/** Caja unitaria con techo configurable (ver ED_INST). */
export function geometriaEdificio() {
  const P = [], A = [], N = [], I = [], v = (x, y, z, a, b) => { P.push(x, y, z); A.push(a, b, 0); N.push(0, 1, 0); return P.length / 3 - 1; }, q = (a, b, c, d) => I.push(a, b, c, a, c, d);
  const lados = [[[-.5, .5], [.5, .5]], [[.5, .5], [.5, -.5]], [[.5, -.5], [-.5, -.5]], [[-.5, -.5], [-.5, .5]]];
  lados.forEach(([a, b], l) => q(v(a[0], 0, a[1], 0, l), v(b[0], 0, b[1], 0, l), v(b[0], 1, b[1], 0, l), v(a[0], 1, a[1], 0, l)));
  q(v(-.5, 0, .5, 1, 0), v(.5, 0, .5, 1, 0), v(.5, 1, .5, 1, 0), v(-.5, 1, .5, 1, 0)); q(v(.5, 0, -.5, 1, 1), v(-.5, 0, -.5, 1, 1), v(-.5, 1, -.5, 1, 1), v(.5, 1, -.5, 1, 1));
  I.push(v(.5, 0, .5, 2, 0), v(.5, 0, -.5, 2, 0), v(.5, 1, 0, 2, 0)); I.push(v(-.5, 0, -.5, 2, 1), v(-.5, 0, .5, 2, 1), v(-.5, 1, 0, 2, 1));
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aP', new T.Float32BufferAttribute(A, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}

// ---------------------------------------------------------------- Suelo
/** Suelo de una celda: satélite + usos pintados + grano fino. `map` es la textura pintada. */
export function materialSuelo(tex, sat, cerca) {
  return parchar(new T.MeshLambertMaterial(), {
    clave: 'suelo' + cerca, uniforms: { uSat: sat, uTex: { value: tex } }, vp: 'varying vec2 vLoc;', v: 'vLoc=position.xz/512.;',
    fp: /* glsl */`uniform sampler2D uSat,uTex; varying vec2 vLoc;`,
    f: /* glsl */`{ vec2 w=vMundo.xz; vec3 s=texture2D(uSat,vec2((w.x+18432.)/36864.,1.-(w.y+15360.)/46080.)).rgb; vec4 t=texture2D(uTex,vLoc); vec3 pint=pow(t.rgb/max(t.a,.004),vec3(2.2));
      if(t.a>.6&&pint.r-pint.g>.5&&pint.b-pint.g>.5) discard;
      float d=distance(cameraPosition,vMundo),ce=1.-smoothstep(25.,140.,d),cc=1.-smoothstep(5.,34.,d); vec4 n=texture2D(uRuido,w*.09),n3=texture2D(uRuido,w*.011),n4=texture2D(uRuido,w*.61),n5=texture2D(uRuido,mat2(.8,.6,-.6,.8)*w*2.3);
      float v=clamp((s.g-max(s.r,s.b)*.96)*9.,0.,1.); vec3 tie=mix(vec3(.25,.2,.145),vec3(.33,.3,.265),smoothstep(.4,.62,n3.a*.7+n.r*.3)); s=min(s,vec3(.34,.32,.29)); vec3 b=mix(s*.9,mix(tie,s*.8,.4),${cerca ? '.75' : '.3'}); b=mix(b,vec3(.12,.15,.055),max(v*.6,smoothstep(.56,.74,n3.g*.4+n.r*.6)*.55));
      vec3 c=mix(b,pint*.86,t.a*${cerca ? '1.' : '.82'}); bool agua=t.a>.6&&pint.b>.55&&pint.r<.25&&pint.g<.3; float pas=smoothstep(.015,.08,c.g-max(c.r,c.b)*.98);
      c*=.76+.48*n3.r; c*=1.+(n.g-.5)*.4*ce; c*=1.+(n4.g-.5)*(.5+.5*pas)*ce; c*=1.+(n5.g-.5)*(.75+.7*pas)*cc; c=mix(c,c*vec3(1.22,1.04,.62),pas*smoothstep(.42,.72,n3.a)*.65); c=mix(c,vec3(.24,.19,.125)*(.7+.6*n4.g),pas*smoothstep(.6,.76,n.r*.6+n3.g*.5)*.5);
      if(agua){ c=vec3(.05,.1,.09)*(.8+.4*n3.r); brillo=.3; rugo=.05+.1*n.g; } diffuseColor.rgb=c; float gris=t.a*smoothstep(.05,.02,abs(pint.r-pint.b))*step(pint.r,.42)*step(.08,pint.r); totalEmissiveRadiance+=vec3(1.,.62,.28)*gris*uNoche*(.12+.75*smoothstep(.5,.72,texture2D(uRuido,w*.031).g))*smoothstep(170.,330.,d); }`,
  });
}
/** Terreno lejano: imagen satelital, con hueco donde ya hay celdas cargadas. */
export function materialLejos(sat, mascara) {
  return parchar(new T.MeshLambertMaterial(), { clave: 'lejos', uniforms: { uSat: sat, uMasc: { value: mascara } }, fp: 'uniform sampler2D uSat,uMasc;',
    f: /* glsl */`{ vec2 q=vec2((vMundo.x+18432.)/36864.,(vMundo.z+15360.)/46080.); if(texture2D(uMasc,q).r>.5) discard; vec3 sc=texture2D(uSat,vec2(q.x,1.-q.y)).rgb; diffuseColor.rgb=sc*(.8+.4*texture2D(uRuido,vMundo.xz*.004).r); float urb=smoothstep(.05,-.01,sc.g-max(sc.r,sc.b))*smoothstep(.09,.2,sc.r)*step(vMundo.y,420.); vec2 gl=vMundo.xz/38.; vec2 fl=fract(gl)-.5; float pu=step(.45,h2(floor(gl)))*smoothstep(.3,.0,length(fl)); totalEmissiveRadiance+=vec3(1.,.63,.3)*urb*uNoche*(pu*.9*h2(floor(gl)+7.)+.05); }` });
}
/** Cordillera real: relieve de 300 m con nieve de la imagen satelital y arrebol al atardecer. */
export function materialCordillera(img) {
  return parchar(new T.MeshLambertMaterial(), { clave: 'cord', uniforms: { uImg: img }, fp: 'uniform sampler2D uImg;',
    f: /* glsl */`{ if(vMundo.x>-18000.&&vMundo.x<18000.&&vMundo.z>-14900.&&vMundo.z<30300.) discard; vec2 q=vec2((vMundo.x+66000.)/150000.,1.-(vMundo.z+72000.)/144000.); vec3 c=texture2D(uImg,q).rgb; float n=texture2D(uRuido,vMundo.xz*.0011).r,n2=texture2D(uRuido,vMundo.xz*.0067).a; float nie=smoothstep(.55,.8,min(c.r,min(c.g,c.b))); c*=.72+.35*n+.25*n2; c=mix(c,vec3(.92,.94,.98)*(.85+.2*n2),nie); diffuseColor.rgb=c; }`,
    e: 'outgoingLight+=diffuseColor.rgb*vec3(1.,.36,.3)*uArrebol*max(0.,dot(inverseTransformDirection(normal,viewMatrix),vec3(-.93,.36,0.)))*smoothstep(300.,2600.,vMundo.y);' });
}

// ---------------------------------------------------------------- Calles
const VIA_F = /* glsl */`
varying vec4 vA; flat varying vec4 vC;
float raya(float x,float c,float a,float f){ return smoothstep(a+f,max(a-f,0.),abs(x-c))*min(1.,a/max(f,a*.5)*1.4); }
void calle(inout vec3 c,inout float bri,inout float rug){
  float u=vA.x,v=vA.y,hw=vA.z,L=vA.w; int cl=int(vC.x+.5),fl=int(vC.y+.5); float nc=vC.z,hs=vC.w; vec2 w=vMundo.xz; float d=distance(cameraPosition,vMundo),ce=1.-smoothstep(18.,90.,d);
  vec4 a=texture2D(uRuido,w*.021),b=texture2D(uRuido,w*.13),e=texture2D(uRuido,w*.9); if(cl==20){ cl=fl; nc=0.; fl=0; }
  bool horm=cl>=5&&cl<=6&&hs<175.;
  if(cl==8){ vec2 q=w*2.; float j=max(step(fract(q.x),.06),step(fract(q.y+.5*mod(floor(q.x),2.)),.06)); c=mix(vec3(.47,.42,.37),vec3(.55,.5,.44),h2(floor(q)))*(.85+.3*a.r); c=mix(c,c*.72,j*ce); return; }
  if(cl==13){ c=mix(vec3(.3,.27,.24),vec3(.42,.38,.33),e.g); float x=abs(abs(v)-.84); float r=smoothstep(.06,.03,x); float du=step(fract(u*1.6),.36)*step(abs(v),1.3); c=mix(c,vec3(.24,.2,.17),du*ce); c=mix(c,vec3(.45,.4,.37),r); bri=r*.3; rug=.3; return; }
  if(cl==21){ c=vec3(.2); float f=fwidth(v); float z=smoothstep(.26+f,.26-f,abs(fract(v/1.05+.25)-.5)); if(z*(.6+.6*b.r)<.45) discard; c=vec3(.78,.77,.73)*(.8+.3*a.r); return; }
  if(horm){ c=vec3(.33,.315,.285)*(.74+.48*a.r); float ju=min(abs(fract(u/3.8)-.5)*-2.+1.,1.)*1.9; float jt=min(ju,min(abs(v),9.)); float g=1.-smoothstep(.015,.05,jt); float loz=h2(vec2(floor(u/3.8),step(0.,v)+hs)); c*=.86+.24*loz; c=mix(c,vec3(.16,.15,.13),g*ce*.8); }
  else { float osc=cl<=2?.125:.15; c=vec3(osc,osc*.99,osc*.98)*(.72+.6*a.r); }
  float ag=fwidth(b.b)*1.2+.006,gr=1.-smoothstep(0.,ag+.01,abs(b.b-.5)); c=mix(c,c*.55,gr*ce*ce*(cl>=5?.55:.3)*smoothstep(.52,.66,a.a)*min(1.,.02/ag)); // grietas
  vec2 pg=floor(vec2(u/5.,v/1.7)); if(cl>=3&&h2(pg+hs)<.09){ vec2 q=fract(vec2(u/5.,v/1.7)); c=mix(c,vec3(.13),.75*step(.15,q.x)*step(q.x,.8)*step(.12,q.y)*step(q.y,.86)); }
  if(nc>.5&&cl<5){ float lw=2.*hw/nc,x=mod(v+hw,lw)/lw; c*=1.-.13*exp(-pow((x-.5)*5.,2.)); }
  vec4 e2=texture2D(uRuido,w*3.7); c*=1.+(e.g-.5)*.42*ce; c*=1.+(e2.g-.5)*.6*(1.-smoothstep(4.,26.,d)); c*=.8+.2*smoothstep(0.,.8,hw-abs(v)); // borde sucio
  if(nc<.5) return;
  // Demarcación
  float f=fwidth(v)*.8+.002,fu=fwidth(u); bool una=mod(vC.y,2.)>.5; float r0=hw>5.5?11.:7.5,ci=mod(floor(vC.y/8.),2.),cf=mod(floor(vC.y/16.),2.),si=mod(floor(vC.y/32.),2.),sf=mod(floor(vC.y/64.),2.);
  float zona=(ci>.5?smoothstep(r0-.1,r0+.1,u):1.)*(cf>.5?smoothstep(r0-.1,r0+.1,L-u):1.),m=0.; float seg=smoothstep(.62+fu*.2,.58-fu*.2,abs(fract(u/7.)-.5)*2.); seg=mix(seg,.6,smoothstep(1.5,5.,fu));
  if(cl<=4||(cl==5&&hw>3.4&&hs>90.)){ float lw=2.*hw/nc;
    if(cl<=1){ m=max(raya(abs(v),hw-.35,.075,f),0.); }
    for(float k=1.;k<nc&&k<8.;k++){ float x=-hw+k*lw; bool eje=!una&&abs(x)<lw*.4; if(!eje) m=max(m,raya(v,x,.065,f)*seg); }
    if(!una){ if(nc>=4.) m=max(m,max(raya(v,.14,.06,f),raya(v,-.14,.06,f))); else m=max(m,raya(v,0.,.065,f)*(cl<=3?1.:seg)); }
    m*=zona;
    if(sf>.5){ float q=L-u,sd=una?1.:step(0.,v); m=max(m,B2(q,r0-.1,r0+.35)*sd); m=max(m,B2(q,r0-3.6,r0-.9)*step(.5,fract(v*.95+.25))); } if(si>.5){ float q=u,sd=una?0.:step(v,0.); m=max(m,B2(q,r0-.1,r0+.35)*sd); m=max(m,B2(q,r0-3.6,r0-.9)*step(.5,fract(v*.95+.25))); } }
  if(L<r0*2.2) m*=.0; m*=.55+.6*b.r; m*=smoothstep(.95,.6,e.b*.5+a.g*.6); c=mix(c,vec3(.77,.76,.72),clamp(m,0.,1.)*.88);
}`.replace('void calle', 'float B2(float x,float a,float b){ float f=fwidth(x)+.001; return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x)); }\nvoid calle');
export function materialCalle() {
  const m = parchar(new T.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 }), {
    clave: 'calle', vp: 'attribute vec4 aW,aT; varying vec4 vA; flat varying vec4 vC;', v: 'vA=aW; vC=aT;', fp: VIA_F,
    f: '{ vec3 c; calle(c,brillo,rugo); if(uMojado>.01){ float ch=smoothstep(.5,.62,texture2D(uRuido,vMundo.xz*.033).r*.7+texture2D(uRuido,vMundo.xz*.21).a*.3); c*=1.-.45*uMojado; brillo=max(brillo,uMojado*mix(.06,.3,ch)); rugo=mix(.45,.04,ch); } diffuseColor.rgb=c; }' });
  m.stencilWrite = true; m.stencilRef = 1; m.stencilZPass = T.ReplaceStencilOp; return m;
}
export function materialVereda() {
  const m = parchar(new T.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: T.DoubleSide }), {
    clave: 'vereda', vp: 'attribute vec4 aW,aT; varying vec4 vA; varying vec4 vC;',
    v: 'vA=aW; vC=aT; { float d=distance(cameraPosition,(modelMatrix*vec4(position,1.)).xyz); miPos.y+=aW.z*(1.-smoothstep(70.,170.,d)); miNor=vec3(0.,1.,0.); }',
    fp: 'varying vec4 vA; varying vec4 vC;',
    f: /* glsl */`{ float u=vA.x,q=vA.y,L=vA.w; int cl=int(vC.x+.5); float nv=vC.y; vec2 w=vMundo.xz; float d=distance(cameraPosition,vMundo),ce=1.-smoothstep(20.,80.,d); vec4 a=texture2D(uRuido,w*.03),b=texture2D(uRuido,w*.4); vec3 c;
      if(nv>2.5&&nv<3.5){ vec2 k=w*2.5; float j=max(step(fract(k.x),.07),step(fract(k.y),.07)); c=mix(vec3(.31,.27,.245),vec3(.36,.295,.26),step(.5,h2(floor(k*.25)))); c*=.86+.28*h2(floor(k)); c=mix(c,c*.7,j*ce); }
      else { float j=max(step(fract(u*.8),.03),step(fract(q*.8),.03)); c=vec3(.345,.33,.305)*(.84+.28*h2(floor(vec2(u,q)*.8))); c=mix(c,c*.66,j*ce); if(cl>=4&&cl<=5&&q>.2&&q<1.05){ float v=smoothstep(.35,.62,a.r*.7+b.g*.3); c=mix(vec3(.27,.205,.135),vec3(.13,.165,.06),v)*(.6+.8*b.g); } }
      c*=.7+.55*a.r; c*=1.+(b.g-.5)*.4*ce; c*=1.+(texture2D(uRuido,w*2.9).g-.5)*.5*(1.-smoothstep(4.,24.,d)); if(q<.2){ c=vec3(.44,.43,.4)*(.76+.4*a.r); if((u<9.||L-u<9.)&&vC.w>110.&&cl<=5) c=mix(c,vec3(.8,.6,.08),.75*step(.3,b.r+.15)); if(vA.z<.1) c*=.72; }
      c*=1.-.35*uMojado; diffuseColor.rgb=c; }` });
  m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = T.NotEqualStencilFunc; return m;
}

// ---------------------------------------------------------------- Estructuras, cercos y cables
export function materialEstructura() {
  const p = { clave: 'estr', vp: 'attribute vec4 aC; varying vec4 vK;', v: 'vK=aC;', fp: 'varying vec4 vK; uniform sampler2D uLetras;',
    f: /* glsl */`{ vec3 c=pow(vK.rgb,vec3(2.2)); vec3 N=inverseTransformDirection(normalize(vNormal),viewMatrix); vec2 w=abs(N.y)>.6?vMundo.xz:vec2(abs(N.x)>abs(N.z)?vMundo.z:vMundo.x,vMundo.y); float a=texture2D(uRuido,w*.05).r,b=texture2D(uRuido,vec2(w.x*.4,w.y*.05)).a,e=texture2D(uRuido,w*.6).g; float d=distance(cameraPosition,vMundo),ce=1.-smoothstep(20.,90.,d);
      if(vK.a>.4&&vK.a<.6){ vec2 o=vMundo.xz*.06; float r=texture2D(uRuido,o+vec2(uT*.05,uT*.02)).r,r2=texture2D(uRuido,o*2.7+vec2(uT*.11,-uT*.03)).a; c=mix(vec3(.2,.145,.09),vec3(.33,.26,.18),smoothstep(.35,.75,r*.6+r2*.45)); brillo=.09; rugo=.25; }
      else if(vK.a>.9){ vec2 k=vec2(w.x*.9+.5*mod(floor(w.y*1.6),2.),w.y*1.6); vec2 f=fract(k); float j=max(step(f.x,.07),step(f.y,.09)); c*=(.7+.5*h2(floor(k)))*(.8+.35*a); c=mix(c,c*.5,j*ce); }
      else { c*=.78+.4*a; c*=1.-.3*smoothstep(.5,.85,b); c*=1.+(e-.5)*.25*ce; if(abs(N.y)<.3) c=mix(c,c*.8,step(fract(w.x/3.),.012)*ce); }
      diffuseColor.rgb=c; }` };
  const m = parchar(new T.MeshLambertMaterial({ side: T.DoubleSide }), p); return m;
}
export function materialCerco(msaa) {
  return parchar(new T.MeshLambertMaterial({ side: T.DoubleSide, alphaToCoverage: msaa }), { clave: 'cerco' + msaa, defs: msaa ? { A2C: 1 } : {}, vp: 'attribute vec4 aW,aT; varying vec4 vA; flat varying vec4 vC;', v: 'vA=aW; vC=aT;', fp: 'varying vec4 vA; flat varying vec4 vC; uniform sampler2D uLetras;',
    f: /* glsl */`{ float u=vA.x,v=vA.y,L=vA.z,h=vA.w; int e=int(vC.x+.5); float r=vC.y/255.,r2=h1(vC.y+.3),fu=fwidth(u),fv=fwidth(v),al=1.; float a=texture2D(uRuido,vec2(u,v)*.11+r).r,b=texture2D(uRuido,vec2(u,v)*.5).g; vec3 c;
      vec3 pin=r<.3?vec3(.06):r<.5?vec3(.7,.7,.66):r<.62?vec3(.08,.2,.14):r<.74?vec3(.1,.18,.3):r<.88?vec3(.25,.12,.07):vec3(.42,.07,.06);
      if(e<=1){ float x0=L*(.25+.4*r2),pt=step(x0,u)*step(u,x0+1.); float z=e==1?.62:.0; if(v<z&&pt<.5){ c=(r2<.5?vec3(.5,.25,.16):vec3(.6,.56,.5))*(.75+.45*a); }
        else { float p=.125,x=abs(fract(u/p)-.5)*p; float ba=smoothstep(.011+fu,.011-fu,.0625-x)*min(1.,.02/max(fu,.004)); float ho=max(smoothstep(.02+fv,.02-fv,abs(v-h+.13)),smoothstep(.02+fv,.02-fv,abs(v-z-.12))); float po=smoothstep(.04+fu,.04-fu,min(abs(u-x0),min(abs(u-x0-1.),min(u,L-u)))); al=max(max(ba,ho),po); al=mix(al,.3,smoothstep(.03,.12,fu)); if(v>h-.02&&ba<.5) al=0.; c=pin*(.8+.4*a); if(r2>.72&&v<h-.1){ al=1.; c=pin*(.75+.3*step(.2,fract(u*4.))); } } }
      else if(e==2){ float j=max(step(fract(v/.5),.035),step(abs(u-floor(u/2.+.5)*2.),.07)); c=vec3(.5,.48,.45)*(.7+.5*a); c=mix(c,c*.72,j); if(r<.35) c=mix(c,vec3(.62,.55,.42),.6); if(r2<.4&&v>.25&&v<1.75&&vC.z>.5){ vec2 q=vec2(fract(u/4.),(v-.25)/1.5); vec4 t=texture2D(uLetras,vec2((floor(r2*19.9)+clamp(q.x,.01,.99))/8.,1.-(16.-clamp(q.y,.03,.97))/16.)); if(L>4.) c=mix(c,t.rgb,t.a*.8); } }
      else if(e==3){ float t=fract(u*7.); c=vec3(.36,.25,.16)*(.6+.5*h1(floor(u*7.)))*(.7+.5*a); if(t<.07) al=.0; }
      else if(e==4){ float n=texture2D(uRuido,vec2(u,v)*.9).g*.6+b*.5; c=mix(vec3(.06,.11,.03),vec3(.2,.3,.09),n)*(.7+.5*a); if(v>h-.22&&n<.5+.8*(v-h+.22)) al=0.; }
      else { c=mix(vec3(.52,.53,.53),vec3(.38,.2,.11),smoothstep(.42,.7,a))*(.72+.35*(sin(u*46.)*.5+.5)); }
      c*=.7+.3*smoothstep(0.,.9,v);
      #ifdef A2C
      if(al<.04) discard; diffuseColor.a=al;
      #else
      if(al<fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*.9+.05) discard;
      #endif
      diffuseColor.rgb=c; }` });
}
export function materialCables() {
  return parchar(new T.MeshLambertMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }), { clave: 'cable', vp: 'attribute vec4 aW; varying float vAl; uniform float uAncho;',
    v: '{ vec3 wp=(modelMatrix*vec4(position,1.)).xyz; vec3 vd=cameraPosition-wp; float d=length(vd); vec3 s=normalize(cross(vec3(aW.x,0.,aW.y),vd/d)); float an=max(.013,d*uAncho*.55); vAl=min(1.,.013/an)*(1.-smoothstep(90.,220.,d)); miPos+=s*an*aW.z; }', fp: 'varying float vAl;', f: 'diffuseColor=vec4(.02,.02,.022,min(1.,vAl*1.5));' });
}

// ---------------------------------------------------------------- Árboles
// Por especie: radio, semialto, altura del centro (relativos al alto) y color
const ESP = [[.42, .36, .62, '#5b6b34'], [.38, .33, .64, '#4d6231'], [.42, .34, .64, '#4c2a30'], [.2, .14, .9, '#56683a'], [.26, .15, .88, '#4c603a'], [.24, .46, .53, '#33462f'], [.27, .42, .57, '#384c31'], [.46, .3, .67, '#7a72a4'], [.46, .37, .58, '#6b7744'], [.62, .5, .48, '#525e34'], [.52, .3, .62, '#6a6b3f'], [.17, .45, .54, '#50663a']];
const ESPG = `const vec4 ESP[12]=vec4[12](${ESP.map((e) => { const c = new T.Color(e[3]); return `vec4(${e[0].toFixed(3)},${e[1].toFixed(3)},${e[2].toFixed(3)},0.)`; }).join(',')}); const vec3 ESC[12]=vec3[12](${ESP.map((e) => { const c = new T.Color(e[3]); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }).join(',')});`;

/** Árboles lejanos: cada copa es un cuadrado que mira a la cámara y se ilumina como esfera. */
export function materialArbolLejos() {
  return parchar(new T.MeshLambertMaterial({ side: T.DoubleSide }), { clave: 'arbl', vp: `attribute vec4 iA; attribute vec4 iB; varying vec2 vQ; flat varying vec4 vE; varying vec3 vDer,vArr,vFre; uniform vec3 uFoco; uniform float uCerca; ${ESPG}`,
    v: /* glsl */`{ int e=int(iB.x+.5); vec4 k=ESP[e]; float H=iA.w; vec3 b=(modelMatrix*vec4(iA.xyz,1.)).xyz; vec3 c=b+vec3(0.,H*k.z,0.); vec3 vd=normalize(cameraPosition-c); vec3 de=normalize(vec3(vd.z,0.,-vd.x)+1e-5); vec3 ar=cross(vd,de); float ay=mix(k.y,k.x,abs(vd.y)); vec2 r=vec2(k.x,ay)*H*(.92+.16*iB.y/255.);
      bool tr=position.z>.5; vec3 p; if(tr){ p=b+de*position.x*H*.03+vec3(0.,(position.y*.5+.5)*H*k.z,0.); } else p=c+de*position.x*r.x*1.12+ar*position.y*r.y*1.12; vQ=position.xy*1.12; vE=vec4(iB.x,iB.y,tr?1.:0.,H); vDer=de; vArr=ar; vFre=vd;
      if(distance(b.xz,uFoco.xz)<uCerca) p=vec3(0.,-9999.,0.); miPos=p-(modelMatrix*vec4(0.,0.,0.,1.)).xyz; miNor=vd; }`,
    fp: `varying vec2 vQ; flat varying vec4 vE; varying vec3 vDer,vArr,vFre; ${ESPG}`,
    f: /* glsl */`{ int e=int(vE.x+.5); float s=vE.y*.37; if(vE.z>.5){ diffuseColor.rgb=vec3(.2,.16,.12); nLocal=vFre; } else { vec2 q=vQ; float a=atan(q.y,q.x),r=length(q); vec4 n=texture2D(uRuido,q*.33+s*.13),n2=texture2D(uRuido,q*.95+s*.31); float bor=.86+.32*(n.r-.5)+.5*(n2.g-.5);
        if(e==3||e==4){ float k=abs(fract(a*2.1+s)-.5)*2.; bor=.35+.62*k; if(q.y<-.2) bor*=.9; } else if(e==5||e==6){ q.x*=1./max(.12,.62-q.y*.6); r=length(q); bor*=1.02; }
        if(r>bor) discard; if(e==10&&n2.r>.62) discard; float z=sqrt(max(0.,1.-min(r*r,1.))); vec3 nn=normalize(vDer*(vQ.x+(n2.r-.5)*.9)+vArr*(vQ.y+(n2.a-.5)*.9)+vFre*(z+.15)); nLocal=nn; vec3 c=ESC[e]*(.72+.55*h1(s)); c*=.5+.95*n2.g*(.6+.4*n.r); c*=.62+.45*smoothstep(-1.,.7,vQ.y); if(e==7&&n2.a<.42) c=vec3(.13,.2,.07); diffuseColor.rgb=c; } }`,
    n: 'normal=normalize((viewMatrix*vec4(nLocal,0.)).xyz);' });
}
export function geometriaArbolLejos() {
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(24).fill(.57), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); return g;
}

/** Árboles cercanos: tronco, ramas y ramilletes de hojas recortadas. */
export function geometriaArbol(cartas) {
  const P = [], N = [], K = [], I = []; const oro = 2.39996;
  for (let i = 0; i < cartas; i++) { const y = 1 - (2 * (i + .5)) / cartas, r = Math.sqrt(1 - y * y), a = i * oro, d = [Math.cos(a) * r, y, Math.sin(a) * r], o = P.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, z, i); N.push(...d); K.push(0, i / cartas); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const tubo = (b0, b1, r0, r1, m) => { const o = P.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= m; i++) { const a = (i / m) * 6.28319, b = j ? b1 : b0, r = j ? r1 : r0; P.push(b[0] + Math.cos(a) * r, b[1], b[2] + Math.sin(a) * r); N.push(Math.cos(a), .1, Math.sin(a)); K.push(1, 0); } for (let i = 0; i < m; i++) I.push(o + i, o + m + 1 + i, o + i + 1, o + i + 1, o + m + 1 + i, o + m + 2 + i); };
  tubo([0, -.03, 0], [0, .62, 0], 1, .6, 7); for (let i = 0; i < 4; i++) { const a = i * 1.7 + .4; tubo([0, .55, 0], [Math.cos(a) * 9, 1.05 + .12 * (i % 2), Math.sin(a) * 9], .5, .18, 4); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(K, 2)); g.setIndex(I); return g;
}
const ARB_V = /* glsl */`attribute vec4 iA,iB; attribute vec2 aK; varying vec2 vQ; flat varying vec4 vE; varying float vSom; uniform float uT; ${ESPG}`;
const ARB = /* glsl */`{ int e=int(iB.x+.5); vec4 k=ESP[e]; float H=iA.w,rt=iB.y/255.; bool palma=e==3||e==4; float grosor=palma?(e==4?.045:.017):e==9?.0:.016+.012*rt; vE=vec4(iB.x,iB.y,aK.x,H);
  if(aK.x>.5){ vec3 p=position; float y=p.y*k.z; miPos=iA.xyz+vec3(p.x*grosor*H,y*H*(palma?1.6:1.),p.z*grosor*H); if(palma&&length(p.xz)>1.5) miPos=iA.xyz; miNor=normal; vQ=vec2(atan(normal.z,normal.x),p.y); vSom=.8; }
  else { vec3 d=normal; float a=rt*6.283; d.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*d.xz; float i=aK.y; vec3 rad=vec3(k.x,k.y,k.x)*H; float ry=d.y; if(e==5||e==6) rad.xz*=mix(1.25,.12,ry*.5+.5); float pr=.62+.38*fract(i*37.7+rt*5.); vec3 c=vec3(0.,k.z*H,0.)+d*rad*pr*.86; float tam=min(k.x,k.y*1.2)*H*TAMC; vec3 vz=normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])+d*.45+vec3(sin(i*91.),cos(i*57.)*.5,sin(i*33.))*.28); vec3 x0=normalize(cross(vec3(.02,1.,.03),vz)+1e-5),y0=cross(vz,x0); float gi=i*41.+rt*9.; vec3 x=x0*cos(gi)+y0*sin(gi),y=y0*cos(gi)-x0*sin(gi),z=vz;
    if(palma){ float f=fract(i*23.7+rt),an=i*151.; float in2=.15+1.1*f; vec3 di=vec3(cos(an),0.,sin(an)); float t=position.y*.5+.5; c=vec3(0.,(k.z+.02)*H,0.)+di*t*H*(e==4?.27:.2)*(1.-.25*f)+vec3(0.,(sin(t*2.2)*.09-.17*t*t*in2)*H,0.); x=vec3(-di.z,0.,di.x); y=vec3(0.); tam=H*(e==4?.05:.034); z=vec3(0.,1.,0.); d=normalize(di*.5+vec3(0.,1.,0.)); }
    float vi=sin(uT*1.3+iA.x*.7+i*40.)*.018*H*.3; miPos=iA.xyz+c+(x*position.x+y*position.y)*tam+vec3(vi,vi*.3,vi*.6)*(.4+max(d.y,0.)); miNor=normalize(d+vec3(0.,.35,0.)); vQ=position.xy*.5+.5; vSom=(.42+.58*pr)*(.68+.32*smoothstep(-1.,.6,d.y)); } }`;
const HOJA = /* glsl */`float hoja(vec2 q,vec4 E){ int e=int(E.x+.5); float f=(e==3||e==4)?3.:(e==5||e==6)?2.:(e==8||e==10||e==11||e==7)?1.:0.; return texture2D(uHojas,(vec2(mod(f,2.),floor(f/2.))+clamp(q,.01,.99))*.5).a; }`;
export function materialArbol(msaa, tam = '.56') {
  const m = parchar(new T.MeshLambertMaterial({ side: T.DoubleSide, alphaToCoverage: msaa }), { clave: 'arb' + msaa, defs: { TAMC: tam }, vp: ARB_V, v: ARB, fp: `uniform sampler2D uHojas; uniform vec3 uJug; varying vec2 vQ; flat varying vec4 vE; varying float vSom; ${ESPG} ${HOJA}`,
    f: /* glsl */`{ int e=int(vE.x+.5); if(vE.z>.5){ float n=texture2D(uRuido,vec2(vQ.x*.3,vQ.y*1.9)).g; vec3 c=e==0?mix(vec3(.42,.4,.3),vec3(.25,.22,.16),step(.5,n)):vec3(.2,.155,.11); diffuseColor.rgb=c*(.6+.7*n); } else { int f; { vec3 q=uJug-cameraPosition, r=vMundo-cameraPosition; float L=max(length(q),.1); q/=L; float t=dot(r,q), d=length(r-q*t), w=t>-1.&&t<L+.4?smoothstep(2.3,1.1,d):0.; w=smoothstep(.2,.7,max(w,smoothstep(3.4,1.6,length(r)))); if(w>.02&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<w*1.02) discard; } float a=hoja(vQ,vE); float s=h1(vE.y*.37); ${msaa ? 'a=clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.); if(a<.05) discard; diffuseColor.a=a;' : 'if(a<.42) discard;'} vec3 t=texture2D(uHojas,(vec2(0.)+vQ)*.5).rgb; float lu=texture2D(uRuido,vQ*.7+s).g; vec3 c=ESC[e]*(.8+.4*s)*(.55+.8*t.r)*(.8+.4*lu); if(e==7&&lu<.42) c=vec3(.13,.2,.06); diffuseColor.rgb=c*vSom*1.12; } }`,
    n: 'normal=normalize(vNormal);', e: 'if(vE.z<.5){ float tr=pow(max(dot(normalize(vMundo-cameraPosition),uSolDir),0.),3.); outgoingLight+=diffuseColor.rgb*uSolCol*tr*.5*(1.-uNoche); }' });
  m.sombra = parchar(new T.MeshDepthMaterial({ side: T.DoubleSide }), { clave: 'arbs', defs: { TAMC: tam }, vp: ARB_V.replace('uniform float uT;', 'uniform float uT;'), v: ARB, fpSombra: `uniform sampler2D uHojas; varying vec2 vQ; flat varying vec4 vE; ${HOJA}`, fSombra: 'if(vE.z<.5&&hoja(vQ,vE)<.42) discard;' });
  return m;
}

// ---------------------------------------------------------------- Objetos con color por vértice (autos, mobiliario, hitos)
// alfa del color: 0 mate, .25 vidrio, .5 metal/pintura, .75 luz de noche, 1 luz siempre
export function materialPiezas(o = {}) {
  const p = { clave: 'pieza' + (o.clave || ''), vp: `attribute vec4 aC; varying vec4 vK; ${o.vp || ''}`, v: `vK=aC; ${o.v || ''}`, fp: `varying vec4 vK; ${o.fp || ''}`,
    f: /* glsl */`{ vec3 c=pow(vK.rgb,vec3(2.2)); float k=vK.a; ${o.f || ''} float a=texture2D(uRuido,vMundo.xy*.11+vMundo.z*.07).r; if(k<.12) c*=.86+.28*a; else if(k<.37){ brillo=.3; rugo=.05; } else if(k<.62){ brillo=.12; rugo=.18; } else if(k<.87) totalEmissiveRadiance+=c*uNoche*2.2; else totalEmissiveRadiance+=c*1.6; diffuseColor.rgb=c; }`, e: o.e };
  const m = parchar(new T.MeshLambertMaterial({ side: o.lado ?? T.FrontSide }), p); if (o.v) m.sombra = parchar(new T.MeshDepthMaterial(), { clave: p.clave, vp: p.vp, v: p.v }); return m;
}
