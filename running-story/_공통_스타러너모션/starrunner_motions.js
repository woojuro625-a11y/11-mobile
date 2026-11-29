/* Star Runner motion library (SRM): natural, named motions for the Star Runner GLB rig, as states for StarRunner.create(...).draw(state, opts).
   A state is {clip?, t?, clip2?, t2?, mix?, weight?, joints:{'Shoulder.R':[x,y,z], ...}, bob, lean, yaw, roll, squash}   (degrees, world units for bob)
   Rig facts (verified): joints are extra local rotations on top of the rest pose / clip.
     +X of the model is the character's LEFT. Shoulder.L +Z raises the left arm sideways, Shoulder.R uses -Z. Shoulder X- = arm forward, X+ = arm back.
     Elbow X- = bend. Hip X- = thigh forward, X+ = thigh back. Knee X+ = shin back. Head X+ = nod down, Y = turn (+ = to his left), Z = tilt.
     yaw +80 = he faces screen RIGHT, -80 = screen LEFT, 0 = camera. lean + = pitch forward about the feet, in HIS frame (this lib's starrunner.js uses Euler order YXZ). bob = lift (world units, body is ~1.3 tall).
     The helmet is big: a hand raised above the shoulder line disappears behind it from the front; raise arms sideways or forward instead, or turn him (yaw).
     GLB clips: Run 0.8 s (2 steps, contralateral), Wave 1.6 s, Point 1.8 s, Cheer 1.2 s, Jump 1.2 s.
   Rules: locomotion is driven by DISTANCE (feet never slide): walk(dist), run(dist), crawl(dist); the caller moves the character by the same distance.
   Change motions with SRM.blend / SRM.seq (0.35~0.5 s cross-fades); never cut. Relaxed default: arms down at the sides. */
(function(root){
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,P=(t,a,b)=>clamp((t-a)/(b-a));
const eio=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,eo=t=>1-Math.pow(1-t,3),TAU=Math.PI*2;
const S=(o)=>({bob:0,lean:0,yaw:0,roll:0,squash:1,...o,joints:{...(o.joints||{})}});
const REST={'Shoulder.R':[0,0,28],'Shoulder.L':[0,0,-28],'Elbow.R':[-14,0,0],'Elbow.L':[-14,0,0]};   // relaxed arms
const breath=t=>Math.sin(TAU*t/3.2);
const M={
  // ---------- standing
  idle(t,{yaw=0,look=1}={}){const b=breath(t),w=Math.sin(TAU*t/6);return S({yaw:yaw+5*w,bob:.006*b,roll:2*w,joints:{...REST,'Shoulder.R':[2*b,0,28],'Shoulder.L':[-2*b,0,-28],
    'Head':[2+2*b,14*look*Math.sin(TAU*t/7.5),2*w],'Hip.R':[0,0,0],'Knee.R':[5*Math.max(0,w),0,0],'Knee.L':[5*Math.max(0,-w),0,0]}})},
  look(t,{yaw=-14,side=-1}={}){return S({yaw,roll:-2,joints:{...REST,'Shoulder.R':[-128,0,-18],'Elbow.R':[-62,0,0],'Head':[-4,side*(26-12*Math.sin(t*.9)),0]}})},   // shading his eyes, scanning
  wave(t,{yaw=6}={}){return S({clip:'Wave',t:t%1.6,yaw})},
  waveSmall(t,{yaw=6}={}){return S({yaw,joints:{...REST,'Shoulder.R':[-15,0,-100],'Elbow.R':[-40+30*Math.sin(t*9),0,0],'Head':[0,0,8]}})},
  point(t,{yaw=0}={}){return S({clip:'Point',t:Math.min(t,1.79),yaw})},
  cheer(t,{yaw=0}={}){return S({clip:'Cheer',t:t%1.2,yaw})},
  bow(u,{yaw=0}={}){const k=Math.sin(Math.PI*clamp(u));return S({yaw,lean:28*k,joints:{...REST,'Hip.R':[26*k,0,0],'Hip.L':[26*k,0,0],'Head':[12*k,0,0],'Shoulder.R':[-12*k,0,20],'Shoulder.L':[-12*k,0,-20]}})},   // a Korean bow (인사): bend at the hips, legs stay straight
  nod(t,{yaw=0}={}){const n=Math.max(0,Math.sin(TAU*t*1.5));return S({yaw,joints:{...REST,'Head':[14*n,0,0]}})},
  handshake(t,{yaw=40}={}){const p=Math.sin(TAU*t*2.6);return S({yaw,lean:6,joints:{...REST,'Shoulder.R':[-62+7*p,0,-6],'Elbow.R':[-28,0,0],'Head':[6+4*p,0,0]}})},   // hand out, pumping
  clap(t,{yaw=0}={}){const c=Math.pow(Math.max(0,Math.cos(TAU*t*1.4)),6),o=1-c;return S({yaw,joints:{'Shoulder.R':[-55,0,lerp(26,-16,o)],'Shoulder.L':[-55,0,lerp(-26,16,o)],'Elbow.R':[lerp(-70,-45,o),0,0],'Elbow.L':[lerp(-70,-45,o),0,0],'Head':[4*c,0,0]}})},
  stretch(u,{yaw=0}={}){const q=Math.sin(Math.PI*clamp(u));return S({yaw,lean:-6*q,joints:{'Shoulder.R':[-10,0,lerp(28,-78,q)],'Shoulder.L':[-10,0,lerp(-28,78,q)],'Elbow.R':[-10,0,0],'Elbow.L':[-10,0,0],'Head':[-10*q,0,0]}})},
  think(t,{yaw=0}={}){return S({yaw,roll:3,joints:{...REST,'Shoulder.R':[-95,0,-4],'Elbow.R':[-118,0,0],'Head':[6,0,-6+3*Math.sin(t*1.3)]}})},   // hand to the visor's chin
  shrug(u,{yaw=0}={}){const q=Math.sin(Math.PI*clamp(u));return S({yaw,bob:.02*q,joints:{'Shoulder.R':[-25,0,lerp(28,-30,q)],'Shoulder.L':[-25,0,lerp(-28,30,q)],'Elbow.R':[-70*q,0,0],'Elbow.L':[-70*q,0,0],'Head':[0,0,10*q]}})},
  sway(t,{yaw=0,bpm=85}={}){const bt=t*bpm/60,sw=Math.sin(Math.PI*bt),dip=.5+.5*Math.cos(TAU*bt);return S({yaw:yaw+8*sw,bob:-.022*dip,roll:2.5*sw,joints:{...REST,'Shoulder.R':[-12*sw,0,26],'Shoulder.L':[12*sw,0,-26],
    'Knee.R':[8*Math.max(0,sw),0,0],'Knee.L':[8*Math.max(0,-sw),0,0],'Head':[3+5*dip,0,3*sw]}})},
  snap(t,{yaw=0,bpm=85}={}){const bt=t*bpm/60,c=Math.pow(Math.max(0,Math.cos(Math.PI*(bt-1))),10);return S({yaw,joints:{...REST,'Shoulder.R':[-50,0,-6],'Elbow.R':[-95-12*c,0,0],'Head':[3+5*c,8,0]}})},
  // ---------- locomotion (distance driven: the caller moves him by the same dist)
  walk(dist,{stride=.42,yaw=80,t=0}={}){const ph=dist/stride*Math.PI,s=Math.sin(ph),c=Math.cos(ph);                       // stride = one step, world units (~0.42)
    return S({yaw,bob:-.022*Math.abs(c)+.01,roll:-1.5*s,joints:{'Hip.R':[-26*s,0,0],'Hip.L':[26*s,0,0],'Knee.R':[6+32*Math.max(0,-c*Math.sign(s)||0)*0+6+28*Math.max(0,s),0,0],'Knee.L':[12+28*Math.max(0,-s),0,0],
      'Shoulder.R':[24*s,0,24],'Shoulder.L':[-24*s,0,-24],'Elbow.R':[-24-8*Math.max(0,-s),0,0],'Elbow.L':[-24-8*Math.max(0,s),0,0],'Head':[3+3*Math.abs(c),0,0]}})},
  run(dist,{stride=.75,yaw=80}={}){const steps=dist/stride;return S({clip:'Run',t:((steps/2)%1)*.8,yaw})},                  // the authored run clip, one step per stride
  crawl(dist,{stride=.3,yaw=80}={}){const ph=dist/stride*Math.PI,s=Math.sin(ph),c=Math.cos(ph);                            // on hands and knees (needs the YXZ lean of this lib's starrunner.js and a wider frameW ~3.4)
    return S({yaw,lean:62,bob:.2+.012*Math.abs(c),joints:{'Hip.R':[-60-16*s,0,0],'Hip.L':[-60+16*s,0,0],'Knee.R':[95,0,0],'Knee.L':[95,0,0],
      'Shoulder.R':[-62+18*s,0,10],'Shoulder.L':[-62-18*s,0,-10],'Elbow.R':[-8-10*Math.max(0,-s),0,0],'Elbow.L':[-8-10*Math.max(0,s),0,0],'Head':[-40,8*s,0]}})},
  jump(u,{yaw=0,h=.45}={}){const air=Math.sin(Math.PI*P(u,.32,.78));return S({clip:'Jump',t:clamp(u)*1.19,yaw,bob:h*air})},  // u 0..1: crouch, take off, air, land
  hop(u,{yaw=0,h=.25}={}){const crouch=Math.sin(Math.PI*P(u,0,.3))+Math.sin(Math.PI*P(u,.75,1)),air=Math.sin(Math.PI*P(u,.25,.8));
    return S({yaw,bob:h*air-.06*crouch,squash:1-.06*crouch,joints:{...REST,'Knee.R':[30*crouch,0,0],'Knee.L':[30*crouch,0,0],'Hip.R':[-22*crouch-10*air,0,0],'Hip.L':[-22*crouch-10*air,0,0],
      'Shoulder.R':[lerp(20,-40,air),0,lerp(28,-30,air)],'Shoulder.L':[lerp(20,-40,air),0,lerp(-28,30,air)]}})},
  // ---------- low
  crouch(u,{yaw=0,reach=1}={}){const k=Math.sin(Math.PI*clamp(u*1.15));return S({yaw,lean:22*k,bob:-.12*k,joints:{...REST,'Hip.R':[-30*k,0,0],'Hip.L':[-30*k,0,0],'Knee.R':[50*k,0,0],'Knee.L':[50*k,0,0],
    'Shoulder.R':[lerp(0,-72*reach,k),0,lerp(28,-6,k)],'Elbow.R':[lerp(-14,-12,k),0,0],'Head':[18*k,0,0]}})},                      // squat down and reach for the ground (pick something up)
  sit(t,{yaw=0}={}){const b=breath(t);return S({yaw,bob:-.29,lean:-4,joints:{'Hip.R':[-86,0,-6],'Hip.L':[-86,0,6],'Knee.R':[18,0,0],'Knee.L':[30,0,0],
    'Shoulder.R':[28,0,14],'Shoulder.L':[28,0,-14],'Elbow.R':[-8,0,0],'Elbow.L':[-8,0,0],'Head':[2+2*b,10*Math.sin(t*.4),0]}})},      // sitting on the ground, leaning back on his hands
  // ---------- castaway (props are held in the right hand: see the template's rig)
  cast(u,{yaw=50}={}){const back=Math.sin(Math.PI*P(u,0,.45)),fwd=eo(P(u,.4,.7));const sh=lerp(lerp(-40,-150,back),-55,fwd);   // fishing: swing the rod back, then forward
    return S({yaw,lean:-6*back+6*fwd,joints:{...REST,'Shoulder.R':[sh,0,-10],'Elbow.R':[-60+30*fwd,0,0],'Shoulder.L':[-40,0,-14],'Elbow.L':[-70,0,0],'Head':[-6*back,0,0]}})},
  fish(t,{yaw=50,bite=0}={}){const tw=Math.sin(TAU*t*.6);return S({yaw,joints:{...REST,'Shoulder.R':[-48-4*tw-22*bite,0,-10],'Elbow.R':[-50,0,0],'Shoulder.L':[-40,0,-14],'Elbow.L':[-70,0,0],'Head':[2,0,3*tw]}})},
  reel(u,{yaw=50}={}){const up=eo(clamp(u)),wr=Math.sin(TAU*u*4);return S({yaw,lean:-8*up,joints:{...REST,'Shoulder.R':[lerp(-60,-140,up),0,-10],'Elbow.R':[-50,0,0],'Shoulder.L':[-45+6*wr,0,-12],'Elbow.L':[-80+8*wr,0,0],'Head':[-8*up,0,0]}})},
  spear(u,{yaw=60}={}){const raise=Math.sin(Math.PI*P(u,0,.45))*1,thrust=Math.sin(Math.PI*P(u,.4,.8));                       // spear fishing: lift, then stab down into the water
    return S({yaw,lean:7*thrust,bob:-.03*thrust,joints:{...REST,'Shoulder.R':[lerp(-40,-110,raise)+70*thrust,0,-10],'Elbow.R':[-70+50*thrust,0,0],'Shoulder.L':[-30,0,-20],'Elbow.L':[-40,0,0],'Head':[10+14*thrust,0,0],
      'Knee.R':[18*thrust,0,0],'Knee.L':[18*thrust,0,0]}})},
  holdUp(t,{yaw=10}={}){const b=Math.sin(TAU*t*1.2);return S({yaw,joints:{...REST,'Shoulder.R':[-80,0,-34],'Elbow.R':[-30+4*b,0,0],'Head':[-4,-12,6]}})},   // shows off what is in his hand
  eat(t,{yaw=35}={}){const bite=Math.pow(Math.max(0,Math.sin(TAU*t*.9)),3);return S({yaw,joints:{...REST,'Shoulder.R':[lerp(-80,-104,bite),0,-6],'Elbow.R':[lerp(-80,-118,bite),0,0],'Head':[6+8*bite,0,0]}})},   // brings food to the visor, munching
  roast(t,{yaw=75}={}){const turn=Math.sin(TAU*t*.5);return S({yaw,joints:{...REST,'Shoulder.R':[-62,0,-14],'Elbow.R':[-30,0,0],'Shoulder.L':[-30,0,-20],'Elbow.L':[-60,0,0],'Head':[14,0,4*turn]}})},   // holding a stick over the fire
};
// mirror a state left <-> right (swap .R/.L joints, negate Y/Z rotations, yaw and roll). Clip states are mirrored by joints only (the clip itself is not mirrored).
function mirror(st){const o={...st,yaw:-(st.yaw||0),roll:-(st.roll||0),joints:{}};const J=st.joints||{};
  for(const k in J){const m=k.endsWith('.R')?k.slice(0,-2)+'.L':k.endsWith('.L')?k.slice(0,-2)+'.R':k;const [x,y,z]=J[k];o.joints[m]=[x,-(y||0),-(z||0)]}
  if(st.props)o.props={...st.props,hand:(st.props.hand||'R')==='R'?'L':'R'};return o}
// cross-fade two states (clips blend too)
function blend(a,b,k){k=clamp(k);const L=(x,y)=>(x??0)+((y??0)-(x??0))*k;const o={yaw:L(a.yaw,b.yaw),bob:L(a.bob,b.bob),lean:L(a.lean,b.lean),roll:L(a.roll,b.roll),squash:(a.squash??1)+((b.squash??1)-(a.squash??1))*k,joints:{}};
  if(a.clip&&b.clip)Object.assign(o,{clip:a.clip,t:a.t,clip2:b.clip,t2:b.t,mix:k});else if(a.clip)Object.assign(o,{clip:a.clip,t:a.t,weight:1-k});else if(b.clip)Object.assign(o,{clip:b.clip,t:b.t,weight:k});
  for(const key of new Set([...Object.keys(a.joints||{}),...Object.keys(b.joints||{})])){const x=(a.joints||{})[key]||[0,0,0],y=(b.joints||{})[key]||[0,0,0];o.joints[key]=x.map((v,i)=>v+((y[i]??0)-v)*k)}
  const pr=k<.5?a.props:b.props;if(pr)o.props=pr;                                                       // props follow the pose that dominates
  return o}
// a timeline: [[startTime, fn(localTime, t)], ...] sorted; fades between neighbours over `fade` seconds
function seq(t,list,fade=.45){let i=0;list.forEach(([s],k)=>{if(t>=s)i=k});const [s0,f0]=list[i];let o=f0(t-s0,t);if(i>0){const w=eio(P(t,s0,s0+fade));if(w<1){const [s1,f1]=list[i-1];o=blend(f1(t-s1,t),o,w)}}return o}
root.SRM={...M,blend,seq,mirror,REST,names:Object.keys(M)};
})(typeof window!=='undefined'?window:globalThis);
