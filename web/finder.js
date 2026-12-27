/* Finds the right tool for a sentence in English, German or Bangla. Everything runs on the device: word lists, spelling tolerance and a check of which format turns into which. */
const FINDER_IGNORED=new Set(('a an the my me i we you it is are am be do does did how what which where when can could would should will want wanna need needs like to into for of on in at and or but with from by as this that these those some any one please help make get give let us have has just also only so too very file files document documents doc docs pdf pdfs page pages '
 +'ich du er sie es wir ihr mein meine meinen meiner mir mich dir dich der die das den dem des ein eine einen einem einer und oder aber mit von vom aus zu zum zur in im ins an am auf fur fuer bei als wie was wo kann konnte kannst mochte mochten will wollen soll sollte muss bitte brauche ist sind war nicht nur auch mal machen mache mach datei dateien dokument dokumente seite seiten '
 +'আমি আমার আমাকে একটি একটা এই ওই কি কী কিভাবে কীভাবে কেমনে চাই করতে করা করব করবো করুন করে কর থেকে এর এবং ও টি টা ফাইল পিডিএফ পেজ পাতা ami amar ekta kivabe kibhabe kemne chai korte kora korbo koro kore theke ke er').split(' '));
/* Word beginnings: "compress" also finds "compressing", "lösch" also finds "löschen". */
const FINDER_WORDS={
 'edit-pdf':'edit annotat highlight draw comment redact blackout black-out markup write note rewrite correct change text typo typing modify insert bearbeit schreib markier zeichn kommentar schwarz text änder korrigier edit সম্পাদনা এডিট লেখা পরিবর্তন মার্ক edit lekha poriborton',
 'sign-pdf':'sign signature signing autograph initials unterschreib unterschrift signier unterzeichn সই স্বাক্ষর sign soi shakkhor',
 'form-filler':'fill form application complete formular ausfüll ausgefüllt antrag ফর্ম পূরণ form puron',
 'add-watermark':'watermark stamp logo confidential draft wasserzeichen stempel vertraulich জলছাপ',
 'page-numbers':'number numbering numbers seitenzahl nummer nummerier পৃষ্ঠা নম্বর',
 'merge-pdf':'merg combin join together append unite one single zusammen verbind verein kombinier einer eine একসাথে একত্র জোড়া যুক্ত merge eksathe ekshathe jora',
 'split-pdf':'split separat extract divide part apart take-out select trenn teil aufteil herausnehm entnehm extrahier einzeln আলাদা ভাগ split alada bhag',
 'organize-pdf':'organiz organis reorder rearrange order sort move sequence reihenfolge sortier ordne umordne verschieb anordn সাজা ক্রম shajano',
 'delete-pages':'delet remov erase drop pages löschen entfern মুছ বাদ ডিলিট delete muche',
 'rotate-pdf':'rotat turn sideways upside orientation landscape portrait flip dreh gedreht quer hochformat querformat kopf ঘোরা উল্টা rotate ghurano ulta',
 'crop-pdf':'crop trim margin cut border edges zuschneid beschneid rand ränder abschneid কাট ক্রপ মার্জিন crop',
 'n-up-pdf':'print handout slides multiple per sheet several druck folien handzettel mehrere blatt প্রিন্ট স্লাইড',
 'compress-pdf':'compress small smaller reduc shrink size big large upload limit email mb heavy optimi komprimier verkleiner kleiner klein reduzier größe gross groß speicherplatz ছোট সাইজ কমা কমপ্রেস choto komate compress',
 'image-to-pdf':'photo picture image jpg jpeg png gallery camera foto fotos bild bilder aufnahme ছবি ফটো chobi photo',
 'word-to-pdf':'word docx doc letter essay thesis report homework ওয়ার্ড word',
 'excel-to-pdf':'excel xlsx xls spreadsheet table tabelle এক্সেল excel',
 'powerpoint-to-pdf':'powerpoint pptx ppt slides presentation präsentation folien পাওয়ারপয়েন্ট স্লাইড',
 'pdf-to-word':'word docx editable bearbeitbar ওয়ার্ড word',
 'pdf-to-jpg':'export pages images jpg jpeg image picture photo screenshot bild bilder foto ছবি chobi',
 'pdf-to-png':'export pages png image picture bild',
 'pdf-to-excel':'excel xlsx table spreadsheet tabelle এক্সেল',
 'pdf-to-text':'text txt plain klartext',
 'to-pdf':'convert turn into make word excel powerpoint text epub ebook book csv table umwandeln konvertier রূপান্তর convert',
 'from-pdf':'convert turn into word excel picture text editable umwandeln konvertier রূপান্তর convert',
 'office-pdf':'office odt ods odp rtf',
 'protect-pdf':'protect password lock encrypt secure secret safe passwort schütz sperr verschlüssel sicher geheim পাসওয়ার্ড লক সুরক্ষা password lock',
 'unlock-pdf':'unlock decrypt locked open entsperr entschlüssel passwort password আনলক পাসওয়ার্ড unlock password',
 'photo-official':'passport visa biometric biometrisch passbild passfoto bewerbungsfoto official photo id photo application indian india europe european bangladesh stamp size headshot portrait lichtbild ausweis führerschein পাসপোর্ট ভিসা স্ট্যাম্প ছবি pasport passport visa chobi',
 'photo-edit':'edit photo picture image crop brighten bright brightness contrast colour color light mirror sharpen filter selfie foto bild zuschneid heller helligkeit kontrast bearbeit ছবি এডিট ক্রপ chobi edit',
 'photo-background':'background transparent cut out cutout blur white hintergrund freistell durchsichtig weiß unscharf ব্যাকগ্রাউন্ড মুছ background',
 'photo-resize':'resize photo picture image smaller pixels dimension format convert jpg png webp foto bild verkleiner größe pixel ändern ছবি chobi',
 'office-edit':'edit office word docx excel xlsx powerpoint pptx cell slide spreadsheet presentation tabelle präsentation bearbeit änder সম্পাদনা এডিট',
 'share-files':'share send link transfer friend receive whatsapp airdrop drive teile schick verschick versend sende freund empfang শেয়ার পাঠা share pathano pathabo',
 'ocr-pdf':'ocr recogni searchable copy text extract scanned read image handwriting texterkennung erkenn durchsuchbar kopier text auslesen টেক্সট লেখা কপি lekha copy',
 'deskew-pdf':'straighten skew tilted crooked slanted gerade begradig schief schräg সোজা বাঁকা shoja',
 'remove-metadata':'metadata author hidden privacy metadaten autor','compare-pdfs':'compar differen vergleich unterschied তুলনা','repair-pdf':'repair broken corrupt damaged recover fix kaputt beschädigt reparier নষ্ট',
 'extract-images':'extract images pictures photos out bilder extrahier herausholen','header-footer':'header footer kopfzeile fußzeile','remove-blank-pages':'blank empty leere leer খালি','add-blank-page':'blank empty add insert leere leer hinzufüg','extract-tables':'table tabelle extract',
 'pdf-to-greyscale':'grey gray grayscale black white schwarzweiß schwarzweiss graustufen','form-creator':'create build form formular erstell','digital-sign-pdf':'certificate zertifikat','pdf-booklet':'booklet brochure broschüre heft','bookmark':'bookmark outline lesezeichen','invert-colors':'invert dark dunkel','add-stamps':'stamp insert image logo stempel','extract-pages':'extract pages','txt-to-pdf':'text txt','heic-to-pdf':'heic','add-attachments':'attach anhang anhänge'
};
/* Pages of Folio that people also ask for. */
const FINDER_PLACES=[
 ['place-scan','Scan a document','Photograph paper and turn it into a PDF','scan','scan scanner camera paper receipt homework handwritten assignment notes book camscanner photograph document scan kamera papier beleg quittung hausaufgabe abfotografier notizen zettel স্ক্যান ক্যামেরা scan',()=>show('scan')],
 ['place-library','My documents','Find, open and organize your files','folder','my documents library folder find open saved search downloads meine dokumente ordner gespeichert finde öffne wo',()=>show('library')],
 ['place-trash','Trash','Restore deleted documents','folder','trash restore deleted recover undelete lost bin papierkorb wiederherstell gelöscht verloren মুছে ফেরত',()=>{show('library');showTrash()}],
 ['place-account','Account & sync','Sign in, Google Drive and your devices','user','account sign-in login log-in register google drive sync cloud devices username konto anmeld registrier synchronisier geräte অ্যাকাউন্ট লগইন গুগল ড্রাইভ সিঙ্ক login account',()=>show('account')],
 ['place-device','Offline use, backup and install','Install Folio, download it for offline use, or save a backup','devices','offline internet install app home screen homescreen backup restore storage space installier sicherung sichern speicher startbildschirm ইন্টারনেট ব্যাকআপ install backup',()=>show('connect')]
];
const FINDER_FORMATS=[['word',/^(word|docx?|ওয়ার্ড.*)$/],['excel',/^(excel|xlsx?|spreadsheets?|tabellen?|এক্সেল.*)$/],['powerpoint',/^(powerpoints?|pptx?|slides?|presentations?|prasentation(en)?|folien?|পাওয়ারপয়েন্ট.*)$/],['png',/^pngs?$/],['heic',/^hei[cf]s?$/],['csv',/^csv$/],['image',/^(jpe?gs?|images?|pictures?|photos?|pics?|bild(er|ern)?|fotos?|aufnahmen?|ছবি.*|ফটো.*|chobi\w*)$/],['text',/^(txt|text|klartext)$/],['pdf',/^(pdfs?|পিডিএফ.*)$/]];
const FINDER_CONVERSIONS={'word>pdf':['word-to-pdf'],'excel>pdf':['excel-to-pdf'],'powerpoint>pdf':['powerpoint-to-pdf'],'image>pdf':['image-to-pdf','place-scan'],'png>pdf':['image-to-pdf','png-to-pdf'],'heic>pdf':['image-to-pdf','heic-to-pdf'],'csv>pdf':['excel-to-pdf','csv-to-pdf'],'text>pdf':['txt-to-pdf'],'pdf>word':['pdf-to-word'],'pdf>excel':['pdf-to-excel'],'pdf>csv':['pdf-to-csv'],'pdf>image':['pdf-to-jpg','pdf-to-png'],'pdf>png':['pdf-to-png'],'pdf>text':['pdf-to-text','ocr-pdf'],'image>word':['image-to-pdf','ocr-pdf','pdf-to-word'],'image>text':['image-to-pdf','ocr-pdf']};
const finderPlain=s=>s.toLowerCase().replace(/[äöüß]/g,c=>({ä:'a',ö:'o',ü:'u',ß:'ss'})[c]).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').normalize('NFC');
const finderSplit=s=>finderPlain(s).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
/* At most one slip in a word of five letters or more: a wrong, missing, extra or swapped letter. */
function oneSlip(a,b){
 if(a===b)return true;if(Math.abs(a.length-b.length)>1)return false;let i=0;while(i<a.length&&a[i]===b[i])i++;
 const x=a.slice(i),y=b.slice(i);return x.slice(1)===y.slice(1)||x.slice(1)===y||x===y.slice(1)||(x[0]===y[1]&&x[1]===y[0]&&x.slice(2)===y.slice(2))
}
function wordFit(asked,known){
 if(asked===known)return 1;
 if(known.length>=4&&asked.startsWith(known))return .92;
 if(asked.length>=3&&known.startsWith(asked))return .5+.4*asked.length/known.length;
 if(asked.length>=5&&known.length>=5&&(oneSlip(asked,known)||(asked.length>known.length&&oneSlip(asked.slice(0,known.length),known))))return .7;
 return 0
}
let finderIndex=null;
function finderEntries(){
 if(finderIndex)return finderIndex;
 const list=[...tools.map(t=>({id:t[0],label:t[1],note:t[2],icon:t[3],title:finderSplit(t[1]),words:finderSplit(FINDER_WORDS[t[0]]||''),rest:finderSplit(t[2]),main:t[0] in FINDER_WORDS,run:()=>runSuggested(t[0])})),...FINDER_PLACES.map(([id,label,note,ico,words,run])=>({id,label,note,icon:ico,title:finderSplit(label),words:finderSplit(words),rest:finderSplit(note),main:true,run}))];
 const seen=new Map();for(const e of list)for(const w of new Set([...e.title,...e.words]))seen.set(w,(seen.get(w)||0)+1);
 for(const e of list)e.weight=w=>1/(1+Math.log(seen.get(w)||1));
 return finderIndex=list
}
/* Which format becomes which: "PDF from my photos" and "Fotos in PDF umwandeln" mean the same. */
function askedConversion(words){
 const found=[];words.forEach((w,i)=>{const f=FINDER_FORMATS.find(([,p])=>p.test(w));if(f&&found.at(-1)?.format!==f[0])found.push({format:f[0],i})});
 const pair=found.length>1&&found[0].format!==found[1].format?found.slice(0,2):null;if(!pair)return null;
 const between=words.slice(pair[0].i+1,pair[1].i),back=between.some(w=>['from','of','out','aus','von','vom','mit','using','with'].includes(w));
 return back?[pair[1].format,pair[0].format]:[pair[0].format,pair[1].format]
}
const OTHER_ACTIONS=/^(edit|bearbeit|ander|change|korrigier|sign|unterschr|compress|komprimier|merg|combin|zusammen|verbind|split|trenn|extract|extrahier|add|insert|hinzu|einfug|delet|remov|losch|entfern|copy|kopier|crop|zuschneid|rotat|dreh|protect|print|druck|share|send|schick|teil|এডিট|সম্পাদনা|scan)/;
function findTools(query,limit=8){
 const all=finderSplit(query);if(!all.length)return [];
 let asked=all.filter(w=>!FINDER_IGNORED.has(w));const compact=finderPlain(query).trim(),scores=new Map(),entries=finderEntries(),add=(id,n)=>scores.set(id,(scores.get(id)||0)+n);
 const convert=askedConversion(all),acts=all.some(w=>OTHER_ACTIONS.test(w));
 if(convert&&!acts)(FINDER_CONVERSIONS[convert.join('>')]||[]).forEach((id,i)=>add(id,6-i*.8));
 const office=all.some(w=>FINDER_FORMATS.slice(0,3).some(([,p])=>p.test(w))),edits=all.some(w=>/^(edit|bearbeit|ander|change|modif|updat|correct|korrigier|এডিট|সম্পাদনা|পরিবর্তন)/.test(w));
 if(edits&&office&&!convert)add('office-edit',5);
 if(all.some(w=>/^(passw|password|পাসওয়ার্ড)/.test(w))&&all.some(w=>/^(remov|delet|entfern|losch|forgot|without|ohne|unlock|open|মুছ|বাদ)/.test(w)))add('unlock-pdf',4);
 if(all.some(w=>/^(one|einer|einem|eine|single|একটা|একটি|ek)$/.test(w))&&all.some(w=>/^(two|three|several|many|multiple|all|both|zwei|drei|mehrere|alle|beide|notes|files|pdfs|dateien|দুই.*|তিন.*)$/.test(w))&&!all.some(w=>/^(sheet|sheets|blatt|slides?)$/.test(w)))add('merge-pdf',2);
 if(all.some(w=>/^(remov|delet|entfern|losch|মুছ|বাদ)/.test(w))&&all.some(w=>/^(pages?|seiten?|পৃষ্ঠা|পাতা)/.test(w)))add('delete-pages',2);
 if(all.some(w=>/^(annotat|highlight|comment|markier|kommentar)/.test(w)))add('edit-pdf',2);
 if(all.includes('turn')&&all.some(w=>['into','to'].includes(w)))asked=asked.filter(w=>w!=='turn'); // "Turn into" is not about rotating.
 if(!asked.length)asked=all;
 for(const e of entries){
  const title=finderPlain(e.label);let score=title===compact?8:compact.length>2&&title.startsWith(compact)?4:0,hits=0;
  for(const w of asked){
   let best=0;for(const k of e.title)best=Math.max(best,wordFit(w,k)*2.1*Math.max(.35,e.weight(k)));for(const k of e.words)best=Math.max(best,wordFit(w,k)*2.4*Math.max(.35,e.weight(k)));for(const k of e.rest)if(!FINDER_IGNORED.has(k))best=Math.max(best,wordFit(w,k)*.6);
   if(best>.25)hits++;score+=best
  }
  if(hits)score*=.6+.4*hits/asked.length;if(score&&!e.main)score*=.72;if(score)add(e.id,score)
 }
 const ranked=entries.filter(e=>scores.has(e.id)).map(e=>({...e,score:scores.get(e.id)})).sort((a,b)=>b.score-a.score),top=ranked[0]?.score||0;
 /* Several names can lead to the same tool: the best fitting one is enough. */
 const seen=new Set();return top<.55?[]:ranked.filter(e=>{if(e.score<top*.38||seen.has(toolTarget(e.id)))return false;seen.add(toolTarget(e.id));return true}).slice(0,limit)
}
