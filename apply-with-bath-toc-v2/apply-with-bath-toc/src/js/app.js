{
/* ---------- Theory of change data ---------- */
const EXAMPLE=window.TOC_DATA; /* loaded from data/toc-data.js, generated from data/toc-data.json by build.py */

/* ---------- Helpers ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const PAL=["--s0","--s1","--s2","--s3","--s4","--s5"];
const board=$("#board");
let M,byId,ups,downs,locked=null,strandSel=null;

function build(model){
  M=model;byId={};ups={};downs={};locked=null;strandSel=null;
  M.nodes.forEach(n=>{byId[n.id]=n;ups[n.id]=[];downs[n.id]=[]});
  M.edges=M.edges.filter(e=>byId[e[0]]&&byId[e[1]]);
  M.edges.forEach(([a,b])=>{downs[a].push(b);ups[b].push(a)});
  // strands = activities column (or column 1)
  let ac=M.cols.findIndex(c=>/activit/i.test(c));if(ac<0)ac=Math.min(1,M.cols.length-1);
  const acts=M.nodes.filter(n=>n.c===ac);
  M.strands=acts.map((a,i)=>({id:a.id,v:PAL[i%PAL.length],label:short(a.t)}));
  M.nodes.forEach(n=>{
    const s=M.strands.filter(st=>reach(st.id,downs).has(n.id)||reach(st.id,ups).has(n.id)||st.id===n.id);
    n.strand=s.length===1?s[0]:null;
  });
  order();
  $("#title").textContent=M.title||"Theory of change";
  render();
}
function order(){
  // barycentre sweeps: sort each column by the average position of its neighbours to cut crossings
  const nc=M.cols.length,pos=()=>{const p={};for(let c=0;c<nc;c++)M.nodes.filter(n=>n.c===c).forEach((n,i)=>p[n.id]=i);return p};
  const sortCol=(c,map)=>{const p=pos(),ns=M.nodes.filter(n=>n.c===c);
    const key=n=>{const nb=map[n.id];return nb.length?nb.reduce((a,x)=>a+p[x],0)/nb.length:p[n.id]};
    const sorted=ns.map(n=>[n,key(n),p[n.id]]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]).map(x=>x[0]);
    M.nodes=M.nodes.filter(n=>n.c!==c).concat(sorted)};
  for(let k=0;k<3;k++){for(let c=1;c<nc;c++)sortCol(c,ups);for(let c=nc-2;c>=0;c--)sortCol(c,downs)}
  for(let c=1;c<nc;c++)sortCol(c,ups);
}
function short(t){const w=t.split(/\s+/);return w.length>5?w.slice(0,5).join(" ")+"…":t}
function reach(id,map){const seen=new Set(),st=[id];while(st.length){const x=st.pop();for(const y of map[x]||[])if(!seen.has(y)){seen.add(y);st.push(y)}}return seen}

function render(){
  board.style.setProperty("--n",M.cols.length);
  board.innerHTML='<svg id="svg" aria-hidden="true"></svg>'+M.cols.map((c,ci)=>{
    const ns=M.nodes.filter(n=>n.c===ci);
    return `<div class="col"><button class="colh" data-col="${ci}">${esc(c)}<small>${ns.length} item${ns.length===1?"":"s"}</small></button><div class="stack">${
      ns.map(n=>`<button class="node" data-id="${esc(n.id)}" style="${n.strand?`--c:var(${n.strand.v})`:""}">${esc(n.t)}</button>`).join("")
    }</div></div>`}).join("");
  $("#chips").innerHTML=M.strands.map(s=>`<button class="chip" data-strand="${esc(s.id)}" aria-pressed="false" style="--c:var(${s.v})"><i></i>${esc(s.label)}</button>`).join("")+'<span class="hint">Pick a strand to light its whole pathway</span>';
  const dot=(fill,label)=>`<span><svg width="22" height="22"><rect width="22" height="22" rx="5" fill="#291f14"/><circle cx="11" cy="11" r="5.5" fill="${fill}" stroke="#f5f5f5" stroke-width="${fill==="none"?2:1.5}"/></svg>${label}</span>`;
  const name=t=>{const c=t.split(/,| with /)[0].trim();return c.split(/\s+/).length<=6?c:short(t)};
  $("#legend").innerHTML=`<strong class="lk">Circles</strong>`+M.strands.map(s=>dot(`var(${s.v})`,esc(name(byId[s.id].t)))).join("")+dot("none","Shared by more than one strand")+(M.edges.some(e=>e[2])?`<span class="br"></span><strong class="lk">Lines</strong><span><svg width="34" height="8"><path d="M0 4H34" stroke="currentColor" stroke-width="2"/></svg>Link in the source diagram</span><span><svg width="34" height="8"><path d="M0 4H34" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/></svg>Inferred link (not drawn in the source)</span>`:"");
  if($("#review"))$("#review").innerHTML=M.review&&M.review.length?`<h2>Points to check in this theory of change</h2><ul>${M.review.map(r=>`<li>${esc(r)}</li>`).join("")}</ul>`:"";
  draw();setDetail(null);
}

/* ---------- Edges: orthogonal routing, one exit per source, one entry per target ---------- */
/* one-to-one links between neighbouring columns: line the two boxes up so the arrow runs straight */
function align(){
  const els={};board.querySelectorAll(".node").forEach(el=>{el.style.marginTop="";els[el.dataset.id]=el});
  const pairs=M.edges.filter(([a,b])=>byId[b].c-byId[a].c===1&&downs[a].length===1&&ups[b].length===1&&els[a]&&els[b]).map(([a,b])=>[els[a],els[b]]);
  for(let k=0;k<10;k++){let moved=false;
    pairs.forEach(([A,T])=>{const d=A.getBoundingClientRect().top-T.getBoundingClientRect().top;
      if(Math.abs(d)>1){const el=d>0?T:A;el.style.marginTop=(parseFloat(el.style.marginTop)||0)+Math.abs(d)+"px";moved=true}});
    if(!moved)break}
}
function draw(){
  const svg=$("#svg");if(!svg)return;
  align();
  const B=board.getBoundingClientRect();
  const box={};board.querySelectorAll(".node").forEach(el=>{const r=el.getBoundingClientRect();box[el.dataset.id]={l:r.left-B.left,r:r.right-B.left,t:r.top-B.top,b:r.bottom-B.top,cy:r.top-B.top+Math.min(r.height/2,26)}});
  const cols=[...board.querySelectorAll(".col")].map(el=>{const r=el.getBoundingClientRect();return{l:r.left-B.left,r:r.right-B.left}});
  // each edge runs its vertical leg either on its source's lane (fan-out) or its target's lane (fan-in), whichever is busier
  const via={},lanes={};
  M.edges.forEach(e=>{if(byId[e[1]].c-byId[e[0]].c>1)return;const out=downs[e[0]].length,inn=ups[e[1]].length,useT=inn>=out&&inn>1;
    const g=useT?byId[e[1]].c-1:byId[e[0]].c,key=(useT?"t:":"s:")+(useT?e[1]:e[0]);
    via[e.join(">")]=key;(lanes[g]=lanes[g]||new Map()).set(key,{t:useT,y:box[useT?e[1]:e[0]].cy})});
  const laneX={};
  Object.entries(lanes).forEach(([g,m])=>{g=+g;if(!cols[g+1])return;const gl=cols[g].r,gr=cols[g+1].l;
    const list=[...m.entries()].sort((a,b)=>(a[1].t-b[1].t)||(a[1].t?b[1].y-a[1].y:a[1].y-b[1].y));
    list.forEach(([k],i)=>laneX[k]=gl+(gr-gl)*(list.length<2?.5:.2+.6*i/(list.length-1)))});
  const marks=[...new Set(["--neutral",...M.strands.map(s=>s.v)])];
  let h="<defs>"+marks.map(v=>`<marker id="m${v}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 1L10 5L0 9z" fill="var(${v})"/></marker>`).join("")+"</defs>";
  h+=M.edges.map(e=>{
    const a=box[e[0]],b=box[e[1]];if(!a||!b)return"";
    const x1=a.r,y1=a.cy,x2=b.l-1,y2=b.cy,lx=laneX[via[e.join(">")]]??(x1+x2)/2,dy=y2-y1;
    let d;
    if(byId[e[1]].c-byId[e[0]].c>1)d=skip(e,a,b,cols,box);
    else if(Math.abs(dy)<1)d=`M${x1} ${y1}H${x2}`;
    else if(Math.abs(dy)<14&&y2>a.t+8&&y2<a.b-8)d=`M${x1} ${y2}H${x2}`; /* boxes overlap: one straight line, no small step */
    else d=`M${x1} ${y1}H${lx}V${y2}H${x2}`; /* square corners */
    const s=byId[e[0]].strand||byId[e[1]].strand,v=s?s.v:"--neutral";
    return `<path class="e${e[2]?" inf":""}" data-a="${esc(e[0])}" data-b="${esc(e[1])}" d="${d}" stroke="var(${v})" marker-end="url(#m${v})"/>`;
  }).join("");
  svg.innerHTML=h;applyState();
}
/* links that skip a column run through a free gap between that column's boxes, never behind one */
function skip(e,a,b,cols,box){
  const ca=byId[e[0]].c,cb=byId[e[1]].c;
  const iv=M.nodes.filter(n=>n.c>ca&&n.c<cb&&box[n.id]).map(n=>[box[n.id].t-5,box[n.id].b+5]).sort((p,q)=>p[0]-q[0]);
  const free=y=>iv.every(([t,bt])=>y<t||y>bt);
  const cand=[a.cy,b.cy];
  if(iv.length)cand.push(Math.max(...iv.map(v=>v[1]))+22);
  const cost=y=>Math.abs(y-a.cy)+Math.abs(y-b.cy);
  const y=cand.filter(free).sort((p,q)=>cost(p)-cost(q))[0]??a.cy;
  const g1l=cols[ca].r,g1r=cols[ca+1].l,g2l=cols[cb-1].r,g2r=cols[cb].l;
  const lx1=g1l+(g1r-g1l)*.7,lx2=g2l+(g2r-g2l)*.3;
  return rounded([[a.r,a.cy],[lx1,a.cy],[lx1,y],[lx2,y],[lx2,b.cy],[b.l-1,b.cy]]);
}
function rounded(p){
  p=p.filter((q,i,A)=>!i||Math.abs(q[0]-A[i-1][0])+Math.abs(q[1]-A[i-1][1])>.5);
  p=p.filter((q,i,A)=>i===0||i===A.length-1||!((Math.abs(A[i-1][0]-q[0])<.5&&Math.abs(q[0]-A[i+1][0])<.5)||(Math.abs(A[i-1][1]-q[1])<.5&&Math.abs(q[1]-A[i+1][1])<.5)));
  let d=`M${p[0][0]} ${p[0][1]}`;
  for(let i=1;i<p.length-1;i++){const[px,py]=p[i-1],[x,y]=p[i],[nx,ny]=p[i+1],d1=Math.hypot(x-px,y-py),d2=Math.hypot(nx-x,ny-y),r=0;
    d+=`L${x} ${y}`}
  const l=p[p.length-1];return d+`L${l[0]} ${l[1]}`;
}
const ro=new ResizeObserver(()=>draw());ro.observe(board);
document.fonts&&document.fonts.ready.then(draw);

/* ---------- Highlighting ---------- */
let hoverState=null;
function stateFor(kind,id){
  if(kind==="node"){const up=reach(id,ups),dn=reach(id,downs);return{nodes:new Set([id,...up,...dn]),edge:(a,b)=>((up.has(a)||a===id)&&(up.has(b)||b===id))||((dn.has(a)||a===id)&&(dn.has(b)||b===id)),me:id}}
  if(kind==="col"){const c=+id;const ns=new Set(M.nodes.filter(n=>n.c===c).map(n=>n.id));return{nodes:ns,edge:()=>false}}
  if(kind==="strand"){const up=reach(id,ups),dn=reach(id,downs);const ns=new Set([id,...up,...dn]);return{nodes:ns,edge:(a,b)=>((up.has(a)||a===id)&&(up.has(b)||b===id))||((dn.has(a)||a===id)&&(dn.has(b)||b===id))}}
}
function applyState(){
  const s=hoverState||(locked&&stateFor("node",locked))||(strandSel&&stateFor("strand",strandSel));
  board.classList.toggle("focus",!!s);
  board.querySelectorAll(".node").forEach(el=>{const id=el.dataset.id;el.classList.toggle("on",!!s&&s.nodes.has(id));el.classList.toggle("me",!!s&&s.me===id);el.classList.toggle("locked",locked===id)});
  const svg=$("#svg");board.querySelectorAll("path.e").forEach(p=>{const on=!!s&&s.edge(p.dataset.a,p.dataset.b);p.classList.toggle("on",on);if(on)svg.appendChild(p)});
  document.querySelectorAll(".chip").forEach(c=>c.setAttribute("aria-pressed",String(c.dataset.strand===strandSel)));
}
const fine=matchMedia("(hover:hover)").matches;
board.addEventListener("mouseover",ev=>{if(!fine)return;const n=ev.target.closest(".node"),c=ev.target.closest(".colh");
  if(n){hoverState=stateFor("node",n.dataset.id);setDetail(n.dataset.id,true)}else if(c){hoverState=stateFor("col",c.dataset.col)}else return;applyState()});
board.addEventListener("mouseleave",()=>{hoverState=null;applyState();setDetail(locked)});
board.addEventListener("mouseout",ev=>{if(!fine)return;const from=ev.target.closest(".node,.colh"),to=ev.relatedTarget&&ev.relatedTarget.closest&&ev.relatedTarget.closest(".node,.colh");if(from&&!to){hoverState=null;applyState();setDetail(locked)}});
board.addEventListener("focusin",ev=>{const n=ev.target.closest(".node");if(n&&!locked){hoverState=stateFor("node",n.dataset.id);applyState();setDetail(n.dataset.id,true)}});
board.addEventListener("focusout",()=>{hoverState=null;applyState()});
board.addEventListener("click",ev=>{const n=ev.target.closest(".node"),c=ev.target.closest(".colh");
  if(n){locked=locked===n.dataset.id?null:n.dataset.id;strandSel=null;hoverState=null}
  else if(c){hoverState=hoverState?null:stateFor("col",c.dataset.col);locked=null}
  else{locked=null;hoverState=null}
  applyState();setDetail(locked)});
$("#chips").addEventListener("click",ev=>{const c=ev.target.closest(".chip");if(!c)return;strandSel=strandSel===c.dataset.strand?null:c.dataset.strand;locked=null;hoverState=null;applyState();setDetail(null)});
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"){locked=null;strandSel=null;hoverState=null;applyState();setDetail(null)}});

/* ---------- Detail panel ---------- */
function setDetail(id,preview){
  const d=$("#detail");if(!d)return;
  if(!id){d.innerHTML=`<h3>Select a box to see how it connects</h3><p>${fine?"Hover over a box to preview its chain, or click to lock it in place.":"Tap a box to light its chain. Tap it again, or tap empty space, to clear."} The panel lists what each box depends on and what it leads to. Press Esc to clear.</p>`;return}
  const n=byId[id],li=a=>a.length?`<ul>${a.map(x=>`<li>${esc(byId[x].t)}</li>`).join("")}</ul>`:"<p>Nothing in the diagram.</p>";
  d.innerHTML=`<div class="stage">${esc(M.cols[n.c])}${locked===id?" · locked (click again to release)":preview?" · preview":""}</div><h3>${esc(n.t)}</h3>
  <div class="grid"><div><strong>Comes from</strong>${li(ups[id])}</div><div><strong>Leads to</strong>${li(downs[id])}</div></div>${n.note?`<div class="note"><strong>Note:</strong> ${esc(n.note)}</div>`:""}`;
}

/* ---------- draw.io import ---------- */
function clean(v){const t=new DOMParser().parseFromString(v||"","text/html").body.textContent||"";return t.replace(/ /g," ").replace(/\s+/g," ").trim()}
function parseDrawio(xml){
  const doc=new DOMParser().parseFromString(xml,"text/xml");
  if(doc.querySelector("parsererror"))throw new Error("That doesn’t look like draw.io XML.");
  if(!doc.querySelector("mxGraphModel"))throw new Error("No diagram found. If it is compressed, untick File → Properties → Compressed and copy it again.");
  const cells=[...doc.querySelectorAll("mxCell")];
  const geo=c=>{const g=c.querySelector("mxGeometry");return g?{x:+g.getAttribute("x")||0,y:+g.getAttribute("y")||0,w:+g.getAttribute("width")||0,h:+g.getAttribute("height")||0}:null};
  const verts=cells.filter(c=>c.getAttribute("vertex")==="1"&&clean(c.getAttribute("value"))).map(c=>({id:c.getAttribute("id"),t:clean(c.getAttribute("value")),g:geo(c),text:/^text;/.test(c.getAttribute("style")||"")})).filter(v=>v.g);
  const boxes=verts.filter(v=>!v.text);if(!boxes.length)throw new Error("No boxes found.");
  const minY=Math.min(...boxes.map(v=>v.g.y));
  const heads=boxes.filter(v=>v.g.y<=minY+15&&v.g.h<=50).sort((a,b)=>a.g.x-b.g.x);
  if(heads.length<2)throw new Error("Couldn’t find the column headings along the top row.");
  const cx=v=>v.g.x+v.g.w/2,cy=v=>v.g.y+v.g.h/2;
  const nodes=boxes.filter(v=>!heads.includes(v)).map(v=>{let best=0;heads.forEach((h,i)=>{if(Math.abs(cx(h)-cx(v))<Math.abs(cx(heads[best])-cx(v)))best=i});return{id:v.id,c:best,t:v.t,y:v.g.y,v}}).sort((a,b)=>a.c-b.c||a.y-b.y);
  verts.filter(v=>v.text).forEach(tv=>{let best=null,bd=1e9;nodes.forEach(n=>{const d=Math.hypot(cx(n.v)-cx(tv),cy(n.v)-cy(tv));if(d<bd){bd=d;best=n}});if(best)best.note=(best.note?best.note+" ":"")+tv.t});
  const ids=new Set(nodes.map(n=>n.id));
  const edges=cells.filter(c=>c.getAttribute("edge")==="1").map(c=>[c.getAttribute("source"),c.getAttribute("target")]).filter(([a,b])=>ids.has(a)&&ids.has(b));
  nodes.forEach(n=>{delete n.v;delete n.y});
  const unlinked=nodes.filter(n=>!edges.some(e=>e[0]===n.id||e[1]===n.id)).length;
  return{model:{title:"Theory of change",cols:heads.map(h=>h.t),nodes,edges,review:[]},msg:`Built ${nodes.length} boxes in ${heads.length} columns with ${edges.length} links.${unlinked?` ${unlinked} box${unlinked>1?"es have":" has"} no links, so ${unlinked>1?"they":"it"} won’t highlight with anything.`:""}`};
}
$("#load")?.addEventListener("click",()=>{try{const r=parseDrawio($("#xml").value);build(r.model);$("#loadmsg").textContent=r.msg;try{localStorage.setItem("toc-xml",$("#xml").value)}catch(e){}}catch(e){$("#loadmsg").textContent=e.message}});
$("#reset")?.addEventListener("click",()=>{build(structuredClone(EXAMPLE));$("#loadmsg").textContent="Showing the example again.";try{localStorage.removeItem("toc-xml")}catch(e){}});

build(structuredClone(EXAMPLE));
}
