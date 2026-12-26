// Frozen TXT import contract, word-farm PR #28 at bb70d27.
const WORD_MAX=5000;
function wordKey(w){return w.en.trim().replace(/\s+/g,' ').toLowerCase()}
function wordEntry(en,zh){en=String(en||'').trim().replace(/\s+/g,' ');zh=String(zh||'').trim().replace(/[\r\n\t]+/g,' ');if(!en||!zh||en.length>120||zh.length>300||!/[a-z]/i.test(en)||!/[\u3400-\u9fff]/.test(zh))return null;return {en,zh}}
function parseWordText(text){const rows=String(text).replace(/^\uFEFF/,'').split(/\r?\n/);const map=new Map();let skipped=0;for(let raw of rows){raw=raw.trim();if(!raw||raw.startsWith('#'))continue;let m=raw.match(/^(.+?)\t+(.+)$/)||raw.match(/^(.+?)\s*\|\s*(.+)$/)||raw.match(/^"([^"]+)"\s*,\s*"?(.+?)"?$/)||raw.match(/^([^,]+),\s*(.+)$/)||raw.match(/^(.+?)\s+([\u3400-\u9fff].*)$/);if(!m){skipped++;continue}const w=wordEntry(m[1],m[2]);if(!w){skipped++;continue}map.set(wordKey(w),w);if(map.size>WORD_MAX)throw Error('单次导入最多5000词')}return {entries:[...map.values()],skipped}}
module.exports=parseWordText;
