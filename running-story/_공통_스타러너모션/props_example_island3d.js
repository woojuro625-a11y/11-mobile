/* Star Runner as a castaway, rendered live from the 3D model (three.js + the Star Runner GLB rig): a woven straw sun hat with a faded red band,
   worn a little back on the head (the star antenna pokes out through the crown). Island3D.init(canvas,{px}) -> {draw(o), size, feet}
   o = {bob, squash, lean, yaw, roll, head, headTurn, headTilt, shR:[x,y,z], elR, shL:[x,y,z], elL, hipR, kneeR, hipL, kneeL, azim}   (degrees)
   Joint signs: Shoulder.L +Z raises the left arm sideways, Shoulder.R uses -Z; Shoulder X- = arm forward; Elbow X- = bend forward;
   Hip X- = thigh forward; Knee X+ = shin back; Head X+ = nod down, Y = turn. Arms resting: shR [0,0,28], shL [0,0,-28]. */
(function(root){
function strawTex(){const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');g.fillStyle='#D9B56E';g.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=16)for(let x=0;x<512;x+=16){const o=((x+y)/16)%2;g.fillStyle=o?'rgba(120,84,30,.28)':'rgba(255,240,190,.28)';g.fillRect(x+1,y+1,14,14);
    g.strokeStyle='rgba(110,75,25,.35)';g.lineWidth=1;g.beginPath();g.moveTo(x,y+(o?4:12));g.lineTo(x+16,y+(o?12:4));g.stroke()}
  for(let i=0;i<3000;i++){g.fillStyle=Math.random()>.5?'rgba(255,245,210,.15)':'rgba(90,60,20,.12)';g.fillRect(Math.random()*512,Math.random()*512,2,1)}
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,1);return t}
async function init(canvas,{px=300}={}){
  const sr=await StarRunner.create(canvas,{style:'toon',outline:0.016,antialias:true,pixelRatio:1,frameW:3.4,frameH:3.4,feet:.86});
  const INK=new THREE.MeshBasicMaterial({color:0x1F2A44,side:THREE.BackSide});const ink=(m,s=1.03)=>{const h=new THREE.Mesh(m.geometry,INK);h.scale.setScalar(s);h.renderOrder=-1;m.add(h);return m};
  const straw=new THREE.MeshToonMaterial({map:strawTex(),color:0xffffff,side:THREE.DoubleSide});const band=new THREE.MeshToonMaterial({color:0xB8432F});
  const hat=new THREE.Group();
  // brim: a wide wavy disc, slightly floppy (dips at the front and back)
  const bg=new THREE.RingGeometry(.5,1.05,72,3);const p=bg.attributes.position,v=new THREE.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const r=Math.hypot(v.x,v.y),a=Math.atan2(v.y,v.x);const u=(r-.5)/.55;const z=-(.05*u*u)-.04*u*Math.cos(2*a)+.012*Math.sin(a*9)*u;p.setXYZ(i,v.x,v.y,z)}
  bg.computeVertexNormals();const brim=ink(new THREE.Mesh(bg,straw),1.02);brim.rotation.x=-Math.PI/2;hat.add(brim);
  // crown: a rounded cylinder with a soft dent on top
  const pts=[];for(let i=0;i<=12;i++){const u=i/12;pts.push(new THREE.Vector2(.5-.06*u-.12*Math.pow(u,6),.4*u))}pts.push(new THREE.Vector2(0,.43));
  const crown=ink(new THREE.Mesh(new THREE.LatheGeometry(pts,48),straw),1.03);hat.add(crown);
  const rib=new THREE.Mesh(new THREE.CylinderGeometry(.506,.51,.09,48,1,true),band);rib.position.y=.07;hat.add(rib);
  hat.scale.set(.86,.86,.86);hat.position.set(0,.98,-.06);hat.rotation.set(-.16,0,.06);sr.nodes.Head.add(hat);
  const T=c=>new THREE.MeshToonMaterial({color:c});
  // shell necklace: a cord around the neck ring with small shells and beads (body space: neck ring y .76~.85)
  {const pts=[];for(let i=0;i<=48;i++){const a=i/48*Math.PI*2;const fr=Math.max(0,Math.cos(a));pts.push(new THREE.Vector3(Math.sin(a)*(.44-.1*fr*fr),.8-.2*Math.pow(fr,2.4),Math.cos(a)*.38+.03*fr))}
   const curve=new THREE.CatmullRomCurve3(pts,true);sr.nodes.Body.add(new THREE.Mesh(new THREE.TubeGeometry(curve,96,.012,6,true),T(0x7A5836)));
   const cols=[0xF3E1C8,0xE9806C,0xF3E1C8,0x2E9C98,0xF6E7D5,0xE9806C,0xF3E1C8];
   for(let k=0;k<7;k++){const u=.5+(k-3)*.045;const p0=curve.getPointAt((u+1)%1);const sh=new THREE.Mesh(new THREE.ConeGeometry(.034,.07,10),T(cols[k]));sh.position.copy(p0);sh.position.z+=.01;sh.rotation.x=Math.PI;sh.scale.set(1,1,.6);
     const ink=new THREE.Mesh(sh.geometry,INK);ink.scale.setScalar(1.18);ink.renderOrder=-1;sh.add(ink);sr.nodes.Body.add(sh)}}
  // props live in the character's own frame (the group that yaws/leans) and follow the right forearm each frame
  let yawG=sr.nodes.Runner;while(yawG.parent&&yawG.parent.type!=='Scene')yawG=yawG.parent;
  const props=new THREE.Group();yawG.add(props);const WOOD=T(0x8A6440),STEEL=T(0xC9CED6);
  const stick=(len,r,mat)=>{const g=new THREE.Group();const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r*1.2,len,8),mat);m.position.y=len/2;g.add(m);const k=new THREE.Mesh(m.geometry,INK);k.scale.set(1.4,1.01,1.4);k.position.y=len/2;k.renderOrder=-1;g.add(k);return g};
  function fishMesh(sc=1){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.SphereGeometry(.09,16,10),T(0x5B9DB8));body.scale.set(1.9,1,.7);g.add(body);
    const belly=new THREE.Mesh(new THREE.SphereGeometry(.088,16,10,0,Math.PI*2,Math.PI*.5,Math.PI*.5),T(0xEDE3CF));belly.scale.set(1.85,.95,.66);g.add(belly);
    const tail=new THREE.Mesh(new THREE.ConeGeometry(.07,.12,3),T(0x3F7E99));tail.rotation.z=Math.PI/2;tail.position.x=-.21;tail.scale.set(1,1,.35);g.add(tail);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.015,8,6),T(0x15202A));eye.position.set(.11,.03,.055);g.add(eye);
    [body,tail].forEach(m=>{const k=new THREE.Mesh(m.geometry,INK);k.scale.setScalar(1.08);k.renderOrder=-1;m.add(k)});g.scale.setScalar(sc);return g}
  const rod=stick(1.15,.022,WOOD);props.add(rod);const reelM=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.03,12),STEEL);reelM.rotation.z=Math.PI/2;reelM.position.y=.18;rod.add(reelM);
  const spear=stick(1.25,.028,WOOD);const head=new THREE.Mesh(new THREE.ConeGeometry(.05,.18,6),STEEL);head.position.y=1.3;spear.add(head);props.add(spear);
  const spearFish=fishMesh(1.1);spearFish.position.y=1.1;spearFish.rotation.z=Math.PI/2;spear.add(spearFish);
  const skewer=stick(1.0,.02,WOOD);const skFish=fishMesh(1.15);skFish.position.y=.86;skFish.rotation.z=Math.PI/2;skewer.add(skFish);props.add(skewer);
  const held=fishMesh(1.3);props.add(held);
  const wpos=new THREE.Vector3(),epos=new THREE.Vector3(),tipW=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  const aim=(obj,dir)=>{obj.quaternion.setFromUnitVectors(up,dir.clone().normalize())};
  function placeProps(o){const pr=o.props||{};[rod,spear,skewer,held].forEach(m=>m.visible=false);
    yawG.updateMatrixWorld(true);const hd=(pr.hand||'R');sr.nodes['Wrist'+hd].getWorldPosition(wpos);sr.nodes['Elbow'+hd].getWorldPosition(epos);yawG.worldToLocal(wpos);yawG.worldToLocal(epos);
    const f=wpos.clone().sub(epos).normalize();const hand=wpos.clone().add(f.clone().multiplyScalar(.07));
    if(pr.rod){rod.visible=true;rod.position.copy(hand).add(f.clone().multiplyScalar(-.18));aim(rod,f.clone().multiplyScalar(.6).add(new THREE.Vector3(0,.55,pr.rodFwd??1)))}
    if(pr.spear){spear.visible=true;const d=pr.spearDown?f.clone().add(new THREE.Vector3(0,-.25,.25)):new THREE.Vector3(0,.75,.75);aim(spear,d);spear.position.copy(hand).sub(d.clone().normalize().multiplyScalar(pr.spearDown?.3:.55));spearFish.visible=!!pr.spearFish}
    if(pr.skewer){skewer.visible=true;const d=pr.skUp?new THREE.Vector3(1,.12,.55):f.clone().multiplyScalar(.5).add(new THREE.Vector3(0,.25,.9));aim(skewer,d);skewer.position.copy(hand).sub(d.clone().normalize().multiplyScalar(.05));skFish.rotation.y=pr.turn||0;skFish.scale.setScalar(1.15*(pr.bitten?1-.25*pr.bitten:1))}
    if(pr.hold){held.visible=true;held.position.copy(hand).add(new THREE.Vector3(0,-.16,0));held.rotation.set(0,0,-Math.PI/2+.25*Math.sin(pr.wig||0))}
    const tipObj=pr.rod?rod:pr.skewer?skewer:pr.spear?spear:null;if(!tipObj)return null;
    const L=pr.rod?1.15:pr.skewer?.86:1.36;tipObj.updateMatrixWorld(true);tipW.set(0,L,0);tipObj.localToWorld(tipW);return tipW.clone()}
  const OP={px,azim:.18,elev:.12};
  function draw(o){const st=o.joints?o:legacy(o);const tip=(()=>{sr.applyPose(st);return placeProps(o)})();
    const r=sr.draw(st,{px:OP.px,azim:o.azim??OP.azim,elev:OP.elev});
    if(tip){const v=tip.clone().project(sr.cam);r.tip=[(v.x+1)/2*r.w,(1-v.y)/2*r.h]}return r}
  function legacy(o){const J={'Head':[o.head||0,o.headTurn||0,o.headTilt||0]};J['Shoulder.R']=o.shR||[0,0,28];J['Shoulder.L']=o.shL||[0,0,-28];J['Elbow.R']=[o.elR??-14,0,0];J['Elbow.L']=[o.elL??-14,0,0];
    ['hipR','kneeR','hipL','kneeL'].forEach(k=>{if(o[k]){const n={hipR:'Hip.R',kneeR:'Knee.R',hipL:'Hip.L',kneeL:'Knee.L'}[k];J[n]=[o[k],0,0]}});return{joints:J,bob:o.bob||0,squash:o.squash||1,lean:o.lean||0,yaw:o.yaw||0,roll:o.roll||0}}
  const r0=sr.draw({joints:{}},OP);return{draw,size:[r0.w,r0.h],feet:.86}}
root.Island3D={init};
})(window);
