// Story 15.5: how thick the drawn mist is, every drawn frame, from the puffs on screen (0 none, 1 solid). For `page.evaluate`, once the run is on:
// window.__peaks = [{ n: mists out, t: the youngest's age (s), peak }]. A puff is the FX dust disc: 0.9 in its middle, 0.4 at 55 %, 0 at its edge.
export const RECORD = `(()=>{const G=window.__game.scene.getScene("Game"),v=G.firefighterView,P=window.__peaks=[];
const disc=(q)=>q>=1?0:q<.55?.9-.5*q/.55:.4*(1-q)/.45;
window.__game.events.on("postrender",()=>{const o=v.slots.filter(m=>m.id>=0&&m.t>=0),l=v.puffs.filter(i=>i.visible);if(!o.length||!l.length)return;let peak=0;
for(const m of o)for(let x=m.x-3;x<=m.x+3;x+=.2)for(let y=m.y-3;y<=m.y+3;y+=.2){let k=1;for(const i of l){const q=2*Math.hypot(i.x-x,i.y-y)/i.displayWidth;if(q<1)k*=1-i.alpha*disc(q)}if(1-k>peak)peak=1-k}
P.push({n:o.length,t:Math.min(...o.map(m=>m.t)),peak})})})()`;
/** The thickest while it rolls out (the first 0.8 s) and after, of what was recorded since the last call. */
export const TAKE = `(()=>{const P=window.__peaks.splice(0),m=(l)=>+Math.max(0,...l.map(q=>q.peak)).toFixed(2);return {frames:P.length,early:P.filter(q=>q.t<.8).length,mists:Math.max(0,...P.map(q=>q.n)),rollingOut:m(P.filter(q=>q.t<.8)),after:m(P.filter(q=>q.t>=.8))}})()`;
