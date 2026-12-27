/* Convert to PDF and Convert from PDF: one tool each. A file finds its own way by its ending. */
const TO_PDF={
 image:['jpg','jpeg','png','webp','heic','heif','bmp','gif'],
 office:[...OFFICE_CONVERT_TYPES,...OFFICE_TEXT_TYPES],
 advanced:['epub','mobi','fb2','cbz','xps','oxps','svg','tif','tiff','jp2','xml']
};
const TO_PDF_TYPES=Object.values(TO_PDF).flat();
const wayToPdf=name=>Object.keys(TO_PDF).find(way=>TO_PDF[way].includes(extensionOf(name)));
/* These need questions of their own, so they keep their page. */
const OWN_PAGE={psd:['psd-to-pdf','PSD to PDF'],md:['markdown-to-pdf','Markdown to PDF'],json:['json-to-pdf','JSON to PDF'],eml:['email-to-pdf','Email to PDF'],msg:['email-to-pdf','Email to PDF'],cbr:['cbz-to-pdf','CBZ to PDF']};
/* Tried and found not to work with any converter that runs in a browser. */
const NOT_CONVERTIBLE={pages:'Pages: open it on an Apple device and export it as PDF or Word.',vsd:'Visio: save it as PDF in Visio.',vsdx:'Visio: save it as PDF in Visio.',pub:'Publisher: save it as PDF in Publisher.',wps:'Works: save it as Word first.',wpd:'WordPerfect: save it as Word first.'};
/* The many single converters of before lead here. Their names still work in the search and as favorites. */
const TOOL_ALIAS={
 ...Object.fromEntries(['word','excel','powerpoint','office','tiff','svg','txt','csv','xml','epub','mobi','fb2','cbz','xps','odt','ods','odp','odg','rtf'].map(x=>[x==='office'?'office-pdf':x+'-to-pdf',['to-pdf']])),
 ...Object.fromEntries(['jpg','png','webp','heic','bmp'].map(x=>[x+'-to-pdf',['image-to-pdf']])),
 'pdf-to-word':['from-pdf','word'],'pdf-to-jpg':['from-pdf','jpg'],'pdf-to-png':['from-pdf','png'],'pdf-to-text':['from-pdf','text'],'pdf-to-markdown':['from-pdf','markdown']
};
const toolTarget=id=>TOOL_ALIAS[id]?.[0]||id;
const FROM_PDF=[['word','Word','A document you can edit. The layout may shift a little'],['jpg','JPG pictures','One picture for each page'],['png','PNG pictures','Sharper lines, larger files'],['text','Plain text','Only the words'],['excel','Excel','Tables from the pages'],['markdown','Markdown','Text with headings, for notes and websites']];
/* The download a file needs before it can be converted. */
const MODULES={office:['The Office part','75 MB'],advanced:['The part for e-books and Word','69 MB'],ocr:['Text recognition','48 MB']};
function modulesFor(id,files,options){
 if(id==='to-pdf')return ['office','advanced'].filter(m=>files.some(f=>wayToPdf(f.name)===m));
 if(id==='from-pdf')return ['word','markdown'].includes(options.kind)?['advanced']:[];
 return EXTRA_PACKS[id]?[EXTRA_PACKS[id].id]:[]
}
async function onePdf(file,progress){
 const way=wayToPdf(file.name);if(way==='office')return officeBytes(file,progress);
 if(way==='image')return (await pdfExport('image-to-pdf',[file],{},progress))[0].blob;
 progress('Loading the converter…');const mu=await muEngine();progress('Converting '+file.name+'…');const pdf=await mu.convertToPdf(file,{filetype:extensionOf(file.name)});
 if(!pdf?.size||!(await pdf.slice(0,5).text()).startsWith('%PDF-'))throw Error('The file could not be read.');return pdf
}
async function toPdf(files,options,progress){
 const done=[],failed=[];
 for(const f of files)try{done.push({name:stem(f.name)+'.pdf',blob:await onePdf(f,progress)})}catch(e){if(files.length===1||options.join==='one')throw Error(f.name+': '+e.message);failed.push(f.name)}
 if(!done.length)throw Error('None of these files could be read.');if(failed.length)toast('Could not be read: '+failed.join(', '));
 if(options.join!=='one'||done.length<2)return done;
 progress('Joining the pages…');const {PDFDocument}=await pdfLib(),all=await PDFDocument.create();
 for(const d of done){const doc=await PDFDocument.load(await d.blob.arrayBuffer(),{updateMetadata:false});for(const page of await all.copyPages(doc,doc.getPageIndices()))all.addPage(page)}
 return [resultPDF(stem(files[0].name)+' and '+(files.length-1)+' more.pdf',await all.save())]
}
async function pdfText(file,pages,progress){
 const m=await pdfModule(),task=m.getDocument({data:new Uint8Array(await file.arrayBuffer()),...libraryPdfOptions}),out=[];
 try{const doc=await task.promise;for(const i of pageOrder(pages||'',doc.numPages)){progress('Reading page '+(i+1)+'…');const page=await doc.getPage(i+1);out.push((await page.getTextContent()).items.map(x=>(x.str||'')+(x.hasEOL?'\n':'')).join('').trim());page.cleanup()}}finally{await task.destroy().catch(()=>{})}
 if(!out.some(Boolean))throw Error('This PDF holds only pictures of text. Use “Extract text” instead.');return out.join('\n\n')
}
async function fromPdf(files,options,progress){
 const kind=options.kind,pages=files.length===1?options.pages:'',results=[];
 for(const f of files){
  const name=stem(f.name);
  if(kind==='jpg'||kind==='png'){const type=kind==='jpg'?'image/jpeg':'image/png';await rasterPages(f,pages,Number(options.quality||1.5),async(canvas,index)=>{progress('Drawing page '+(index+1)+'…');results.push({name:name+'-page-'+(index+1)+'.'+kind,blob:await canvasBlob(canvas,type)})})}
  else if(kind==='text')results.push({name:name+'.txt',blob:new Blob([await pdfText(f,pages,progress)],{type:'text/plain'})});
  else{progress('Loading the converter…');const mu=await muEngine();progress('Converting '+f.name+'…');if(kind==='word')results.push({name:name+'.docx',blob:await mu.pdfToDocx(f)});else{const text=await mu.pdfToMarkdown(f);results.push({name:name+'.md',blob:text instanceof Blob?text:new Blob([text],{type:'text/markdown'})})}}
 }return results
}
/* ---- tables ---- */
/* Windows programs still save text in the old Western European encoding. */
async function textOf(file){const data=new Uint8Array(await file.arrayBuffer());for(const [mark,name] of [[[255,254],'utf-16le'],[[254,255],'utf-16be']])if(mark.every((b,i)=>data[i]===b))return new TextDecoder(name).decode(data);try{return new TextDecoder('utf-8',{fatal:true}).decode(data)}catch{return new TextDecoder('windows-1252').decode(data)}}
function readTable(text){
 const plain=text.slice(0,20000).replace(/"[^"]*"/g,''),mark=[',',';','\t','|'].map(m=>[m,plain.split(m).length]).sort((a,b)=>b[1]-a[1])[0][0],rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+=c;i++}else quoted=false}else cell+=c}
  else if(c==='"'&&!cell)quoted=true;else if(c===mark){row.push(cell);cell=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}return rows.filter(r=>r.some(c=>c.trim()))
}
/* LibreOffice stops at a question window when it opens CSV, and nobody can answer it. So the table is handed over as a spreadsheet, sized to fit the paper's width. */
async function tableFile(file){
 const rows=readTable((await textOf(file)).replace(/^\uFEFF/,'')),cols=rows.reduce((n,r)=>Math.max(n,r.length),0);if(!cols)throw Error('The table is empty.');if(rows.length>20000||cols>200)throw Error('This table is too large for a PDF. Open it in Excel and choose the part you need.');
 const safe=s=>s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
 const wide=Array.from({length:cols},(_,i)=>Math.min(7,Math.max(1.4,rows.slice(0,500).reduce((n,r)=>Math.max(n,(r[i]||'').length),0)*.2+.4))),across=wide.reduce((a,b)=>a+b)>18,number=/^[-+]?[\d.,' ]*\d\s*[%€$£৳]?$/;
 const ns=['office','style','text','table'].map(n=>`xmlns:${n}="urn:oasis:names:tc:opendocument:xmlns:${n}:1.0"`).join(' ')+' xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"';
 const cellStyle=(name,end,bold)=>`<style:style style:name="${name}" style:family="table-cell"><style:table-cell-properties fo:wrap-option="wrap" fo:border="0.5pt solid #bbbbbb" fo:padding="0.08cm" style:vertical-align="top"${end?' style:text-align-source="fix"':''}/>${end?'<style:paragraph-properties fo:text-align="end"/>':''}${bold?'<style:text-properties fo:font-weight="bold" style:font-weight-complex="bold"/>':''}</style:style>`;
 const body=rows.map((r,i)=>'<table:table-row>'+wide.map((_,k)=>{const v=(r[k]||'').trim();return `<table:table-cell table:style-name="${!i?'head':number.test(v)?'num':'cell'}" office:value-type="string">${v.split('\n').map(x=>`<text:p>${safe(x)}</text:p>`).join('')}</table:table-cell>`}).join('')+'</table:table-row>');
 const xml=`<?xml version="1.0" encoding="UTF-8"?><office:document ${ns} office:version="1.2" office:mimetype="application/vnd.oasis.opendocument.spreadsheet"><office:automatic-styles>${wide.map((w,i)=>`<style:style style:name="c${i}" style:family="table-column"><style:table-column-properties style:column-width="${w.toFixed(2)}cm"/></style:style>`).join('')}<style:style style:name="rows" style:family="table-row"><style:table-row-properties style:use-optimal-row-height="true"/></style:style><style:style style:name="sheet" style:family="table" style:master-page-name="paper"/>${cellStyle('head',false,true)}${cellStyle('num',true)}${cellStyle('cell')}<style:page-layout style:name="layout"><style:page-layout-properties fo:page-width="${across?29.7:21}cm" fo:page-height="${across?21:29.7}cm" style:print-orientation="${across?'landscape':'portrait'}" fo:margin="1.5cm" style:scale-to-X="1" style:scale-to-Y="0"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="paper" style:page-layout-name="layout"/></office:master-styles><office:body><office:spreadsheet><table:table table:name="Table" table:style-name="sheet">${wide.map((_,i)=>`<table:table-column table:style-name="c${i}"/>`).join('')}<table:table-header-rows>${body[0]}</table:table-header-rows>${body.slice(1).join('')}</table:table></office:spreadsheet></office:body></office:document>`;
 return new File([xml],stem(file.name)+'.fods')
}
