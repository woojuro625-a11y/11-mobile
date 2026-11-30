/* Star Runner on the athletics track, rendered live from the 3D model (three.js + the Star Runner GLB rig).
   Race kit: a white race bib on the chest (navy number under a brick strip).
   Track3D.init(canvas,{px}) -> {draw(state,{azim}), size, feet}; states come from the shared motion library SRM (starrunner_motions.js). */
(function(root){
function bibTex(num){const c=document.createElement('canvas');c.width=256;c.height=192;const g=c.getContext('2d');
  g.fillStyle='#F7F5F0';g.fillRect(0,0,256,192);g.fillStyle='#C2553F';g.fillRect(0,0,256,30);
  g.fillStyle='#13233A';g.font='700 108px Oswald, Arial Narrow, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(num,128,116);
  [[18,14],[238,14],[18,176],[238,176]].forEach(([x,y])=>{g.fillStyle='#B9B4A8';g.beginPath();g.arc(x,y,6,0,7);g.fill()});
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return t}
async function init(canvas,{px=300,bib='10'}={}){
  const sr=await StarRunner.create(canvas,{style:'toon',outline:0.016,antialias:true,pixelRatio:1,frameW:3.4,frameH:3.4,feet:.86});
  // race bib: a slightly curved card on the chest (body space: chest front z ~ .38, the neck ring y .76~.85)
  const bg=new THREE.PlaneGeometry(.38,.28,8,1);const p=bg.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i);p.setZ(i,-.55*x*x)}bg.computeVertexNormals();
  const bibM=new THREE.Mesh(bg,new THREE.MeshToonMaterial({map:bibTex(bib),side:THREE.DoubleSide}));bibM.position.set(0,.5,.395);bibM.rotation.x=-.12;sr.nodes.Body.add(bibM);
  const OP={px,azim:.18,elev:.12};
  function draw(st,o={}){return sr.draw(st,{px:OP.px,azim:o.azim??OP.azim,elev:o.elev??OP.elev})}
  const r0=sr.draw({joints:{}},OP);return{draw,size:[r0.w,r0.h],feet:.86,sr}}
root.Track3D={init};
})(window);
