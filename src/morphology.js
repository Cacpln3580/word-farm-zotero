// ECDICT is split by initial. Retain at most three decoded buckets.
const extras={scale:['水垢','规模','刻度','比例尺'],evaporator:['蒸发器'],'two-phase':['双相的；两阶段的'],measure:['测量','措施']};
const spelling=s=>s.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[‐‑]/g,'-');
const tokens=/[A-Za-z]+(?:['’‘‐‑-][A-Za-z]+)*/g;
function guesses(w){
 const list=[];
 for(const [re,tail] of [[/ies$/,'y'],[/ied$/,'y'],[/ing$/,''],[/ed$/,''],[/es$/,''],[/s$/,''],[/'s$/,'']]){
  if(!re.test(w))continue;
  const root=w.replace(re,tail);
  if(root.length<2)continue;
  list.push(root);
  if(/(ing|ed)$/.test(w))list.push(root+'e',root.replace(/([^aeiou])\1$/,'$1'));
 }
 return [...new Set(list)];
}
