// Run from the project root. A single mipmapped print atlas keeps the type and
// the measured light curves in register at every scale. The photograph is not
// in it: the film takes it from its own last observation, see
// js/voidbound/observation-photo.mjs. Its places stay blank here.
// After a change to the telescope shot, keep the printed papers intact:
// node scripts/render-voidbound-press.mjs --telescope-only
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { withFiles } from './stargazer-render/local-files.mjs';
import launchOptions from './chromium-launch-options.js';

const { graphicsLaunchOptions } = launchOptions;

const directory = 'assets/voidbound/';

// The two papers in English are invented:
// - The Earth Gazette reads like a gaze from Earth, and the game is Stargazer.
// - The Universal Times has the universe in it, and Universal Time, the world's clock.
// The others are famous titles of the past, one from each language. None of them
// has appeared for decades, so that no page borrows the trademark of a living
// paper. All are set in our own type: no masthead is copied either.
const titles = {
  lead: 'The Earth Gazette',
  question: 'The Universal Times',
  ko: '독립신문',                            // 1896 to 1899
  hi: 'उदन्त मार्तण्ड',                        // 1826 to 1827, the first newspaper in Hindi
  'zh-Hans': '申\u3000报',                   // 1872 to 1949. Two characters stand wide apart.
  ja: '萬朝報',                              // 1892 to 1940
  fr: 'Le Moniteur universel',              // 1789 to 1901
  es: 'Gaceta de Madrid',                   // 1697 to 1936
  ar: 'المقتطف',                             // 1876 to 1952
  pt: 'Gazeta do Rio de Janeiro',           // 1808 to 1822
};

async function print(titles) {
  const { records, traceStart, traceEnd } = await import('/js/voidbound/reaction-cues.mjs');
  const { dimLength, lastPrime } = await import('/js/voidbound/count.mjs');

  // Keep the page layouts in design units. Rasterize the paths and shaped
  // type at twice that density before making the compact edition.
  const density = 2;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 2048*density;
  const g = sheet.getContext('2d', { willReadFrequently:true });
  g.scale(density,density);
  g.imageSmoothingQuality = 'high';
  const black = '#1c2022', red = '#9a2d21', ivory = '#f6f1df';
  const numbers = [...records.map(group=>group.count), '· · ·', lastPrime];
  const sequence = numbers.join('   ');
  function box(x,y,w,h,color) {
    g.fillStyle = color;
    g.fillRect(x,y,w,h);
  }
  // Sets a line in FONT, or in a smaller size of it if the line is longer than
  // LIMIT. The browser would squeeze the letters instead.
  function type(value,x,y,font,limit,color=black,align='center') {
    g.fillStyle = color;
    g.font = font;
    g.textAlign = align;
    const { width } = g.measureText(value);
    if (width > limit) g.font = font.replace(/([\d.]+)px/,(_,size)=>size*limit/width+'px');
    g.fillText(value,x,y);
  }
  // Sets the name of a paper between two rules. Scripts reach up and down
  // differently, so measure the ink itself and leave the same air on both sides.
  function masthead(value,top,bottom,font,limit,color=black) {
    const air = 7, room = bottom-top-2*air;
    g.font = font;
    g.textAlign = 'center';
    let ink = g.measureText(value);
    const fit = Math.min(1, limit/ink.width, room/(ink.actualBoundingBoxAscent+ink.actualBoundingBoxDescent));
    g.font = font.replace(/([\d.]+)px/,(_,size)=>size*fit+'px');
    ink = g.measureText(value);
    g.fillStyle = color;
    g.fillText(value,512,(top+bottom+ink.actualBoundingBoxAscent-ink.actualBoundingBoxDescent)/2);
  }
  function column(copy,x,y,w) {
    const font='23px Georgia, serif';
    g.font = font;
    let line = '';
    for (const word of copy.split(' ')) {
      if (g.measureText(line + word).width > w) {
        type(line.trim(),x,y,font,w,black,'left');
        y += 27;
        line = '';
      }
      line += word + ' ';
    }
    if (line) type(line.trim(),x,y,font,w,black,'left');
  }
  function curve(x,y,w,h,groups=records) {
    const end=groups.at(-1).end + (traceEnd-records.at(-1).end);
    const pos=t=>x+w*(t-traceStart)/(end-traceStart);
    for (let i=0;i<=4;i++) box(x,y+i*h/4,w,1,'#95a1a0');
    g.strokeStyle = '#34576b';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(x,y);
    for (const {pulses} of groups) {
      for (const start of pulses) {
        for(let i=0;i<=24;i++) {
          g.lineTo(pos(start+dimLength*i/24),y+h*Math.sin(Math.PI*i/24)**2);
        }
      }
    }
    g.lineTo(x+w,y);
    g.lineWidth = 3;
    g.stroke();
    return pos;
  }

  // By now Sophia has already told us the pattern and its restart.
  // No speculation about its cause appears in the press.
  box(0,0,1024,1216,ivory);
  box(32,30,960,5,black);
  masthead(titles.lead,35,128,'bold 96px "Baskerville", Georgia, serif',910);
  box(32,128,960,2,black);
  type('S C I E N C E',33,151,'bold 20px Arial',290,red,'left');
  type('THE NIGHT SKY',512,151,'bold 18px Georgia',260);
  type('SPECIAL EDITION',990,151,'bold 20px Arial',290,red,'right');
  box(32,161,960,4,black);
  type('A star that counts',512,255,'bold 116px Georgia',964);
  type(sequence,512,897,'bold 81px Georgia',940);
  box(32,923,960,3,black);
  type('Observers trace a pattern in the starlight',512,970,'italic bold 44px Georgia',940);
  const stories = [
    'First the star dimmed twice. After a pause it dimmed three times. Then five, seven and eleven times.',
    'Each number is a prime. A stretch of steady light separates each group of dips from the next.',
    'At 157 the star paused again. Then came two dips in the light. The count had begun again.'
  ];
  stories.forEach((s,i)=>column(s,32+326*i,1023,301));
  for(const x of [345,671]) box(x,999,1,165,black);
  box(32,1184,960,3,black);

  // Two columns of four half-size front pages. Use local faces for the
  // mastheads and let the browser shape each entire line in one pass.
  function edition(slot,language,family,name,title,ink,caption) {
    g.save();
    g.translate(1024+512*(slot%2),304*Math.floor(slot/2));
    g.scale(.5,.5);
    g.direction=language==='ar'?'rtl':'ltr';
    sheet.lang=language;
    box(0,0,1024,608,slot%2?'#eee9df':'#f4ebd8');
    box(30,25,964,7,ink);
    masthead(titles[language],32,149,'bold 94px '+family,886,ink);
    box(30,149,964,40,ink);
    type(name,512,177,'bold 27px '+family,836,ivory);
    type(title,512,295,'bold 95px '+family,900);
    // The film puts its photograph beside the numbers of these three.
    if(slot%3===1) {
      type(numbers.join(' '),675,436,'bold 80px Georgia',606,ink);
    } else {
      curve(42,343,940,63);
      type(sequence,512,486,'bold 74px Georgia',902,ink);
    }
    box(32,506,960,3,black);
    type(caption,512,556,'36px '+family,944);
    box(32,580,960,2,black);
    g.restore();
  }
  edition(0,'ko','"Apple SD Gothic Neo"','과학 특집','숫자를 세는 별','#14365b','157까지 센 뒤 다시 2부터 시작한다.');
  edition(1,'hi','"Kohinoor Devanagari", "Devanagari MT"','विज्ञान विशेषांक','गिनती करता एक तारा','#8a3521','157 के बाद फिर 2 से शुरुआत।');
  edition(2,'zh-Hans','"Songti SC"','科学特刊','一颗会数数的星星',red,'数到 157，又从 2 开始。');
  edition(3,'ja','"Hiragino Mincho ProN"','科学特集','数をかぞえる星','#1b2839','157まで数えると、また2から始まる。');
  edition(4,'fr','Georgia','É D I T I O N    S P É C I A L E','L’étoile qui compte','#263d53','Après 157, le compte reprend à deux.');
  edition(5,'es','Georgia','E D I C I Ó N    E S P E C I A L','Una estrella que cuenta',red,'Después del 157, la cuenta vuelve a empezar en dos.');
  edition(6,'ar','"Geeza Pro"','ملحق العلوم','نجم يعدّ الأعداد الأولية','#234b43','بعد ١٥٧ يعود العدّ إلى ٢ من جديد.');
  edition(7,'pt','Georgia','E D I Ç Ã O    E S P E C I A L','Uma estrela que conta','#352823','Depois do 157, a contagem recomeça no dois.');
  sheet.lang='en';

  // Personal effects on the cork board, kept separate from the light on the set.
  g.save();
  g.translate(1024,1216);
  box(0,0,476,432,ivory);
  type('That night',238,414,'42px "Bradley Hand", cursive',380);
  g.translate(476,0);
  box(0,0,548,432,'#eadab5');
  for(let i=18;i<548;i+=19) box(i,0,1,432,'#c4b999');
  for(let i=18;i<432;i+=19) box(0,i,548,1,'#c4b999');
  const sample = records.slice(0,4);
  const at = curve(22,98,500,87,sample);
  for (const {count,pulses,end} of sample) {
    type(count,at((pulses[0]+end)/2),79,'49px "Bradley Hand", cursive',72);
  }
  type('11    13    17    19    23   …',274,263,'43px "Bradley Hand", cursive',510);
  type('…  149   151   157     2',264,356,'46px "Bradley Hand", cursive',505,red);
  g.strokeStyle=red;
  g.lineWidth=4;
  g.beginPath();
  g.ellipse(485,340,39,38,-.19,0,Math.PI*2);
  g.stroke();
  g.restore();
  g.save();
  g.translate(1024,1648);
  box(0,0,1024,400,'#efddba');
  box(25,28,974,6,black);
  masthead(titles.question,34,101,'bold 72px Baskerville, Georgia',900);
  box(25,101,974,2,black);
  type('WHO IS COUNTING?',512,207,'bold 106px Georgia',977);
  box(25,232,974,4,black);
  type(sequence,512,316,'bold 78px Georgia',922);
  box(25,352,974,2,black);
  box(25,358,974,4,black);
  g.restore();

  // Grain belongs to the paper material. Encoding it alongside the ink
  // spends most of the file on noise and damages fine strokes.
  const compact=document.createElement('canvas');
  compact.width=compact.height=2048;
  const proof=compact.getContext('2d');
  proof.imageSmoothingQuality='high';
  proof.drawImage(sheet,0,0,compact.width,compact.height);
  const encode=canvas=>canvas.toDataURL('image/webp',.97).split(',')[1];
  return { press:encode(compact), 'retina/press':encode(sheet) };
}

// Render the reduced-motion exposures through the same camera using the
// new atlas. Choose quiet moments when the papers are fully readable.
async function stills(telescopeOnly) {
  const { createVista } = await import('/js/voidbound/vista.mjs');
  const { sceneTime, timing } = await import('/js/voidbound/edit.mjs');
  const { reactionStill, question, study, starCues } = await import('/js/voidbound/reaction-cues.mjs');
  const camera=createVista(()=>{},3840);
  const stage=document.createElement('div');
  const images={};
  // The exterior after the papers is captured with the other hull plates.
  const times = [study+.8, starCues.enormously];
  if (!telescopeOnly) times.unshift(question-.97, study-1.7);
  for(const t of times) {
    const elapsed=sceneTime('shipyard',t+timing('shipyard').lead/1000);
    const shot=reactionStill(t)?.shot ?? 'yard';
    const start=performance.now();
    while(!camera(stage,'yard',elapsed,{filmLevel:2},undefined,undefined,1000/60,t)) {
      if(camera.needsFallback() || performance.now()-start>15000) throw Error('Cannot expose '+shot);
      await new Promise(requestAnimationFrame);
    }
    images[shot]=stage.querySelector('canvas').toDataURL('image/webp',.94).split(',')[1];
  }
  return images;
}

const telescopeOnly = process.argv.includes('--telescope-only');
const browser=await chromium.launch(graphicsLaunchOptions());
try {
  const page=await browser.newPage();
  const frames = await withFiles({ project:process.cwd() }, async origin => {
    await page.goto(origin);
    if (!telescopeOnly) {
      const editions=await page.evaluate(print,titles);
      for (const [name,data] of Object.entries(editions)) {
        await writeFile(directory+name+'.webp',Buffer.from(data,'base64'));
      }
    }
    return page.evaluate(stills,telescopeOnly);
  });
  for (const [name,data] of Object.entries(frames)) {
    await writeFile(directory+'flight/'+name+'.webp',Buffer.from(data,'base64'));
  }
} finally {
  await browser.close();
}
