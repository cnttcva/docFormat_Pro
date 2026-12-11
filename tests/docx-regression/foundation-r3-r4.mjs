import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { chromium } from 'playwright';
import { build } from 'esbuild';
const folder = process.argv[2] || 'build/f1-01/result';
await mkdir(folder, {
  recursive: true
});
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P = 'http://schemas.openxmlformats.org/package/2006';
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const run = s => '<w:r><w:t xml:space="preserve">' + esc(s) + '</w:t></w:r>';
const para = s => '<w:p><w:pPr><w:spacing w:beforeAutospacing="1" w:afterAutospacing="1" w:line="400" w:lineRule="exact"/></w:pPr>' + run(s) + '</w:p>';
const breakP = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
const section = '<w:p><w:pPr><w:sectPr><w:type w:val="nextPage"/></w:sectPr></w:pPr></w:p>';
const school = 'TRƯỜNG TIỂU HỌC VÀ TRUNG HỌC CƠ SỞ';
const unit = 'NGUYỄN BỈNH KHIÊM';
function tables(n) {
  const widths = [800, 2600, 5400];
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(t => '<w:' + t + ' w:val="single" w:sz="4"/>').join('');
  const rows = [['STT', 'Bộ phận', 'Nhiệm vụ'], ['01', 'Ban tổ chức', 'Điều phối hoạt động và tổng hợp kết quả hội thi.'], ['02', 'Ban giám khảo', 'Chấm thi theo thể lệ và lập biên bản.'], ['03', 'Tổ phục vụ', 'Chuẩn bị vật tư, kiểm tra thiết bị và bàn giao địa điểm sau hội thi.']];
  return '<w:tbl><w:tblPr><w:tblW w:type="dxa" w:w="8800"/><w:tblBorders>' + borders + '</w:tblBorders></w:tblPr><w:tblGrid>' + widths.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' + '<w:tr><w:tc><w:tcPr><w:tcW w:type="dxa" w:w="8800"/><w:gridSpan w:val="3"/></w:tcPr>' + para('Phân công nhiệm vụ – bảng ' + n) + '</w:tc></w:tr>' + rows.map(row => '<w:tr>' + row.map((s, i) => '<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="' + widths[i] + '"/></w:tcPr>' + para(s) + '</w:tc>').join('') + '</w:tr>').join('') + '</w:tbl>';
}
const title = 'DANH SÁCH BAN TỔ CHỨC, BAN GIÁM KHẢO, TỔ PHỤC VỤ';
const ref = '(Ban hành kèm theo Quyết định số 21 ngày 01 tháng 10 năm 2026)';
const annex = (n, heading) => para(heading) + para('HỘI THI CẮM HOA NGHỆ THUẬT') + para(ref) + tables(n);
const defaultAuthority = ['HIỆU TRƯỞNG ' + school, unit];

const bodyText = 'Các bộ phận phối hợp thực hiện nhiệm vụ được giao trong kế hoạch năm học.';
const bodyText2 = 'Nhân viên tổng hợp kết quả hoạt động và báo cáo định kỳ theo quy định.';
const clause1 = '1. Quyết định này có hiệu lực kể từ ngày ký.';
const clause2 = '2. Các Phó Hiệu trưởng và tổ trưởng chuyên môn chịu trách nhiệm thi hành Quyết định này.';
const cases = [
  ...[1,1.15,1.5].flatMap(spacing => [
    ['R4-school-'+spacing,{plan:true,spacing}],
    ['R4-party-'+spacing,{plan:true,party:true,spacing}],
    ['R4-department-'+spacing,{plan:true,department:true,spacing}]
  ]),
  ['R3-school-multisummary',{suffix:breakP+annex(1,title)}],
  ['R3-party-multisummary',{party:true,committee:true,suffix:breakP+annex(1,title)}],
  ['R3-school-single-paragraph',{lines:[defaultAuthority.join(' ')],suffix:annex(1,title)}],
];
async function fixture(f) {
  const orgName = f.org || school + ' ' + unit;
  const partyCell = (f.committee ? 'ĐẢNG ỦY ' : 'CHI BỘ ') + (f.sub ? 'TỔ CHUYÊN MÔN 2' : orgName);
  const licensedName = f.licensedName || orgName;
  const licensedParty = f.licensedName ? (f.committee ? 'ĐẢNG ỦY ' : 'CHI BỘ ') + licensedName : partyCell;
  const options = {
    headerType: f.party ? 'PARTY' : 'SCHOOL',
    docSymbol: f.plan ? 'KH' : 'QĐ',
    isDecision: !f.plan,
    orgInfo: {
      orgName: licensedName,
      governingBody: 'UBND XÃ MINH AN',
      location: 'Minh An',
      partyCell: licensedParty,
      partyUpper: f.sub ? 'ĐẢNG BỘ ' + orgName : 'ĐẢNG BỘ XÃ MINH AN'
    },
    signerTitle: f.party ? 'BÍ THƯ' : 'HIỆU TRƯỞNG',
    signerName: 'Trần Văn B',
    archiveReceiver: 'Lưu: VT',
    additionalReceivers: ['Các bộ phận'],
    documentDate: '2026-10-01',
    paragraph: {lineSpacing: f.spacing || 1, after: 6, indent: 1.27},
    ...(f.party ? {
      partyOrganizationKind: f.committee ? 'SCHOOL_PARTY_COMMITTEE' : 'PARTY_CELL',
      docSuffix: f.committee ? 'ĐU' : 'CB',
      docTypeKey: f.plan ? 'PARTY_KE_HOACH' : 'PARTY_QUYET_DINH'
    } : {})
  };
  const lines = f.lines || (f.party ? [f.lead || (f.committee ? 'ĐẢNG ỦY' : 'CHI BỘ'), partyCell.replace(/^(ĐẢNG ỦY|CHI BỘ) /, '')] : defaultAuthority);
  let block = lines.map(para).join(f.gap ? '<w:p/>' : '');
  if (f.soft) block = '<w:p>' + lines.map(run).join('<w:r><w:br/></w:r>') + '</w:p>';
  if (f.runs) block = lines.map(s => '<w:p>' + run(s.slice(0, 4)) + run(s.slice(4)) + '</w:p>').join('');
  let content = para(f.plan ? 'KẾ HOẠCH' : 'QUYẾT ĐỊNH') + para('Về việc thành lập Ban tổ chức hội thi');
  if (!f.plan) content += para('Hội thi chào mừng ngày Nhà giáo Việt Nam') + para('(20/11/1982 - 20/11/2026)');
  content += f.plan ? para('I. NỘI DUNG') + para(bodyText) + para(bodyText2) :
    (f.beforeAuthority ? para(f.beforeAuthority) : '') + block + (f.afterAuthority ? para(f.afterAuthority) : '') +
    para('Căn cứ kế hoạch công tác năm học;') + para('Xét đề nghị của các bộ phận liên quan;') + para('QUYẾT ĐỊNH:') + para('Điều 1. Thành lập Ban tổ chức hội thi cắm hoa nghệ thuật.') + (f.body ? para(f.body) : '') + para('Điều 2. Hiệu lực và trách nhiệm thi hành') + para(clause1) + para(clause2);
  content += (f.ending || '') + (f.suffix || '');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="' + P + '/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="' + P + '/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', '<Relationships xmlns="' + P + '/relationships"><Relationship Id="rIdStyles" Type="' + R + '/styles" Target="styles.xml"/></Relationships>');
  zip.file('word/styles.xml', '<w:styles xmlns:w="' + W + '"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  zip.file('word/document.xml', '<w:document xmlns:w="' + W + '" xmlns:r="' + R + '"><w:body>' + content + '<w:sectPr/></w:body></w:document>');
  return {
    bytes: await zip.generateAsync({
      type: 'base64'
    }),
    options,
    lines
  };
}

const bundle = await build({
  stdin:{contents:"export {processDocx} from './src/services/docxService'; export {DEFAULT_OPTIONS} from './src/services/docUtils';",resolveDir:process.cwd()},
  bundle:true,write:false,format:'iife',globalName:'app'
});
const browser = await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,
  args:['--disable-background-networking','--proxy-server=127.0.0.1:9']});
const page=await browser.newPage({serviceWorkers:'block'});
await page.route('**/*',r=>r.abort());
let failures=0;
try {
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for (const [id,f] of cases) {
  try {
   const input=await fixture(f);
   if(f.department) Object.assign(input.options,{headerType:'DEPARTMENT',departmentName:'TỔ CHUYÊN MÔN',signerTitle:'TỔ TRƯỞNG',approverTitle:'HIỆU TRƯỞNG',approverName:'Nguyễn Văn A'});
   let bytes=input.bytes;
   for(let round=0;round<(f.plan?1:2);round++){
    bytes=await page.evaluate(async ({bytes,options})=>{
      const r=await app.processDocx(new File([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],'source.docx'),{...app.DEFAULT_OPTIONS,...options},[]);
      if(!r.success)throw Error(r.logs.join(' '));
      return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(r.blob);});
    },{bytes,options:input.options});
    const out=Buffer.from(bytes,'base64');
    await writeFile(path.join(folder,id+'-'+(round+1)+'.docx'),out);
    const xml=await (await JSZip.loadAsync(out,{checkCRC32:true})).file('word/document.xml').async('string');
    const result=await page.evaluate(({xml,W})=>{
      const d=new DOMParser().parseFromString(xml,'application/xml');
      if(d.querySelector('parsererror'))throw Error('Invalid XML');
      const all=(e,n)=>Array.from(e.getElementsByTagNameNS(W,n));
      const attr=(e,n)=>e?.getAttributeNS(W,n);
      const txt=e=>all(e,'t').map(n=>n.textContent).join('').replace(/\s+/g,' ').trim();
      const blocks=Array.from(all(d,'body')[0].children);
      return {ps:blocks.filter(b=>b.localName==='p').map(p=>{
        const sp=all(p,'spacing')[0],ind=all(p,'ind')[0],jc=all(p,'jc')[0];
        const r=all(p,'r').filter(r=>txt(r));
        return {text:txt(p),line:attr(sp,'line'),rule:attr(sp,'lineRule'),before:attr(sp,'before'),after:attr(sp,'after'),ba:attr(sp,'beforeAutospacing'),aa:attr(sp,'afterAutospacing'),align:attr(jc,'val'),first:attr(ind,'firstLine'),bold:r.some(x=>all(x,'b').some(b=>!['0','false','off'].includes(attr(b,'val'))))};
      }),text:blocks.map(txt),merges:all(d,'gridSpan').length};
    },{xml,W});
    const find=text=>{const matches=result.ps.filter(p=>p.text===text);assert.equal(matches.length,1,'Missing/duplicated: '+text);return matches[0];};
    if(f.plan){
      for(const text of [bodyText,bodyText2]){
        const p=find(text);
        assert.deepEqual([p.line,p.rule,p.before,p.after],[String(Math.round(f.spacing*240)),'auto','0','120'],text+' spacing');
        for(const v of [p.ba,p.aa])assert.ok(v===null||['0','false','off'].includes(v),'Auto spacing enabled');
      }
    }else{
      for(const line of input.lines){const p=find(line);assert.equal(p.align,'center');assert.equal(p.first,'0');}
      const p=find(clause1);find(clause2);if(!f.party)assert.equal(p.bold,false,'Clause 1 falsely bold');
      assert.ok(result.text.includes(title),'Missing annex title');
      assert.equal(result.merges,1,'Merged cell count');
    }
   }
   console.log('PASS '+id);
  }catch(e){failures++;console.error('FAIL '+id+' '+String(e.message).replace(/\s+/g,' ').slice(0,500));}
 }
}finally{await browser.close();}
console.log((cases.length-failures)+'/'+cases.length+' passed');
if(failures)process.exitCode=1;
