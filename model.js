"use strict";
const Voice=(()=>{
const K=1e15, RATE=32768, REF=440*2**(-9/12), NFFT=131072, LIMIT=25000;
const NOTES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const scales={minor:[0,2,3,5,7,8,10],major:[0,2,4,5,7,9,11],dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],minorPentatonic:[0,3,5,7,10],majorPentatonic:[0,2,4,7,9],blues:[0,3,5,6,7,10],majorBlues:[0,2,3,4,7,9],phrygian:[0,1,3,5,7,8,10]};
const scaleLabels={minor:'Natural minor',major:'Major',dorian:'Dorian',mixolydian:'Mixolydian',minorPentatonic:'Minor pentatonic',majorPentatonic:'Major pentatonic',blues:'Minor blues',majorBlues:'Major blues',phrygian:'Phrygian'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), sum=a=>a.reduce((s,x)=>s+x,0), hz=m=>440*2**((m-69)/12), note=m=>NOTES[(m%12+12)%12]+(Math.floor(m/12)-1);
function parse(raw){const lines=String(raw).replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(l=>l.trim());const sep=lines[0]?.includes('\t')?'\t':lines[0]?.includes(';')?';':',';const fields=l=>l.split(sep).map(v=>v.trim().replace(/^"|"$/g,''));const first=fields(lines[0]||'');if(!Number.isFinite(Number(first[0])))lines.shift();if(!lines.length)throw Error('No spectral peaks found.');const rows=lines.map((l,i)=>{const a=fields(l),m=Number(a[0]),v=Number(a[1]);if(a.length<2||!a[0]||!a[1]||!Number.isFinite(m)||m<=0||!Number.isFinite(v)||v<0)throw Error('Invalid m/z or intensity on row '+(i+1));return [m,v]});return canonical(rows)}
function canonical(rows){const byMass=new Map();for(const [m,i] of rows){if(!Number.isFinite(m)||m<=0||!Number.isFinite(i)||i<0)throw Error('Invalid peak.');if(i>0)byMass.set(m,(byMass.get(m)||0)+i)}const a=[...byMass].sort((a,b)=>a[0]-b[0]);if(!a.length)throw Error('No positive peaks.');if(a.length>LIMIT)throw Error('Please use an m/z intensity list with up to 25,000 positive data points.');if(!a.every(r=>Number.isFinite(r[1])))throw Error('Peak intensities are too large.');return a}
function descriptor(rows){const peak=Math.max(...rows.map(r=>r[1]));const p=rows.map(([mz,I],id)=>({mz,I,id,f:Math.sqrt(K/mz)/(2*Math.PI),a:I/peak}));const strength=sum(p.map(x=>x.a));for(const x of p){x.w=x.a/strength;x.log=Math.log2(x.f/80000)}const center=sum(p.map(x=>x.w*x.log));const sd=Math.sqrt(sum(p.map(x=>x.w*(x.log-center)**2)));const skew=sd>1e-10?sum(p.map(x=>x.w*((x.log-center)/sd)**3)):0;const H=-sum(p.map(x=>x.w*Math.log(x.w))),concentration=p.length>1?clamp(1-H/Math.log(p.length),0,1):1;
// Stable reference for composition, until an actual dominant partial is required for timbre.
const anchor=p.reduce((a,b)=>b.a>a.a?b:a);const spread=Math.tanh(sd/.16),asym=Math.tanh(skew/1.5);
return {p,anchor,center,centerHz:80000*2**center,sd,skew,spread,concentration,entropy:H}}
// The same note assignment is shared by every style. No octave folding of individual peaks.
const pc=m=>((m%12)+12)%12;
const parents={minor:'minor',major:'major',dorian:'dorian',mixolydian:'mixolydian',phrygian:'phrygian',minorPentatonic:'minor',majorPentatonic:'major',blues:'minor',majorBlues:'major'};
const styles={piano:{label:'Tranquil piano',scales:['major','minor','dorian','mixolydian','majorPentatonic','minorPentatonic'],tempo:[70,84],room:.17},jazz:{label:'Melodic jazz',scales:['dorian','mixolydian','major','minor','majorBlues','blues'],tempo:[104,128],room:.10},blues:{label:'Blues',scales:['blues','majorBlues','minorPentatonic','majorPentatonic','mixolydian'],tempo:[82,106],room:.12}};
function composition(profile,settings={},kind='native'){
 const style=settings.style||'piano',cfg=styles[style]||styles.piano;
 const absoluteMidi=Math.round(69+12*Math.log2(profile.anchor.f/440)),root=pc(absoluteMidi),tonic=60+root;
 // Unchanged physical conversion and fixed, monotonic peak-to-note assignment.
 const peaks=profile.p.map(p=>{const raw=tonic+18*(2/Math.PI)*Math.atan(Math.log2(p.f/profile.anchor.f)/.055);return {...p,raw,midi:clamp(Math.round(raw),40,84)}});
 const byMidi=new Map();
 for(const p of peaks){let g=byMidi.get(p.midi);if(!g){g={midi:p.midi,weight:0,logSum:0,peak:p};byMidi.set(p.midi,g)}g.weight+=p.w;g.logSum+=p.w*p.log;if(p.a>g.peak.a)g.peak=p}
 const groups=[...byMidi.values()].sort((a,b)=>b.weight-a.weight||a.midi-b.midi),maxWeight=groups[0].weight;
 for(const g of groups){g.log=g.logSum/g.weight;g.strength=.68*Math.sqrt(g.weight/maxWeight)+.32*Math.sqrt(g.peak.a)}
 // Select a compatible scale, never retune a peak. Distinct supported notes count,
 // not barely detectable tail samples. The main ion always retains its pitch.
 const palette=cfg.scales.map((mode,i)=>{const eligible=groups.filter(g=>scales[mode].includes(pc(g.midi-root)));return {mode,eligible,coverage:sum(eligible.map(g=>g.weight)),salient:eligible.filter(g=>g.strength>=.22).length,i}}).sort((a,b)=>Number(b.salient>=Math.min(3,groups.length))-Number(a.salient>=Math.min(3,groups.length))||b.coverage-a.coverage||a.i-b.i)[0];
 const pool=palette.eligible.length?palette.eligible:groups,mode=palette.mode,scale=scales[parents[mode]],strong=pool.find(g=>g.midi===tonic)||pool[0];
 const ranked=pool.slice().sort((a,b)=>b.strength-a.strength||a.midi-b.midi);
 let material=ranked.filter(g=>g===strong||g.weight>=maxWeight*.035||g.peak.a>=.075);
 for(const g of ranked)if(material.length<Math.min(3,pool.length)&&!material.includes(g))material.push(g);
 material=material.sort((a,b)=>a.midi-b.midi);
 const total=sum(material.map(g=>g.weight)),effective=1/sum(material.map(g=>(g.weight/total)**2));
 // Select several distinct spectral landmarks. Their support and physical
 // separation, rather than a prewritten musical contour, determine the motifs.
 const seeds=[strong];
 const seedCount=Math.min(material.length,clamp(Math.round(1.7+Math.sqrt(effective)),2,5));
 while(seeds.length<seedCount){
  const available=material.filter(g=>!seeds.includes(g));
  const value=g=>g.strength*(.35+.65*clamp(Math.min(...seeds.map(s=>Math.abs(s.midi-g.midi)))/9,0,1));
  available.sort((a,b)=>value(b)-value(a)||b.weight-a.weight||a.midi-b.midi);seeds.push(available[0]);
 }
 function makeMotif(seed,index){
  const close=material.filter(g=>Math.abs(g.midi-seed.midi)<=9);
  const localSupport=sum(close.map(g=>g.weight))/total;
  // Less prominent real peaks can connect nearby landmarks. Do not select
  // tiny background points merely to fill a prescribed melodic interval.
  const connectors=pool.filter(g=>Math.abs(g.midi-seed.midi)<=11&&(material.includes(g)||g.strength>=.11||g.peak.a>=.025));
  const n=Math.min(connectors.length,clamp(Math.round(2.5+Math.sqrt(effective)*.85+1.6*localSupport),3,7));
  const out=[seed];let direction=sum(material.map(g=>g.weight*Math.sign(g.midi-seed.midi)))>=0?1:-1;
  while(out.length<n){
   const last=out.at(-1),earlier=out.at(-2);let choices=connectors.filter(g=>!out.includes(g)&&Math.abs(g.midi-last.midi)<=7);
   if(!choices.length&&out.length<3)choices=connectors.filter(g=>!out.includes(g)&&material.includes(g)&&Math.abs(g.midi-last.midi)<=12);
   if(!choices.length)break;
   const value=g=>{const leap=Math.abs(g.midi-last.midi),fromFocus=Math.abs(g.midi-seed.midi),sign=Math.sign(g.midi-last.midi),reverse=earlier&&Math.sign(last.midi-earlier.midi)!==sign;return g.strength*1.25+.13*(sign===direction)+.15*Boolean(reverse)-.065*leap-.025*fromFocus};
   choices.sort((a,b)=>value(b)-value(a)||a.midi-b.midi);const pick=choices[0];out.push(pick);direction=-Math.sign(pick.midi-last.midi)||direction;
  }
  // A return is stepwise or a small leap. Very distant landmarks get their
  // own phrase instead of being forced into a jarring single-note jump.
  if(index===0&&out.length>1&&Math.abs(out.at(-1).midi-seed.midi)<=12)out.push(seed);
  const gapMetric=sum(out.slice(1).map((g,i)=>Math.abs(g.log-out[i].log)))/Math.max(1,out.length-1);
  const length=style==='piano'?clamp(Math.round((out.length*.95+1.1+2.2*localSupport+2*profile.spread)/4)*4,4,12):clamp(Math.round((out.length*.8+1.6)/4)*4,4,8);
  return {notes:out,seed,length,localSupport,gapMetric};
 }
 const motifs=seeds.map(makeMotif);
 const pace=clamp(.53*profile.spread+.30*(1-profile.concentration)+.17*clamp(effective/10,0,1),0,1),bpm=Math.round(cfg.tempo[0]+(cfg.tempo[1]-cfg.tempo[0])*pace),beat=60/bpm;
 const target=settings.study?30:kind==='bup'?(profile.p.length<=4?15:profile.p.length<=24?27:40):125,bars=clamp(Math.round((target-2.6)/(4*beat)),2,80),duration=bars*4*beat+2.6;
 const events=[],phrases=[];const add=(at,m,d,v,role,peak=null,passing=false,phrase=0,motif=0)=>{if(d<=0)return;const start=at*beat;events.push({start,duration:d*beat,end:start+d*beat,midi:m,peak,velocity:v,role,phrase,motif,passing})};
 const pitchOrder=seeds.map((g,i)=>({i,m:g.midi})).sort((a,b)=>a.m-b.m).map(x=>x.i),pivot=pitchOrder.indexOf(0);
 const low=pitchOrder.slice(0,pivot).reverse(),high=pitchOrder.slice(pivot+1),lowMass=sum(low.map(i=>seeds[i].weight)),highMass=sum(high.map(i=>seeds[i].weight));
 const first=lowMass>highMass?low:high,second=lowMass>highMass?high:low;
 // The form follows landmarks away from and back toward the main spectral ion.
 // Number of landmarks, their order, and repetitions depend on the spectrum.
 const route=[0,...first,...(second.length?[0,...second]:[]),0],expanded=[];
 for(const i of route){expanded.push(i);if(i!==0&&seeds[i].strength>=.76*strong.strength)expanded.push(i)}
 const phraseAtBar=[];let cursor=0,phraseIndex=0,routePos=0;
 function rhythmicSlots(notes,span,variant,final){
  const step=style==='piano'?.5:1/3;
  const gap=notes.map((g,i)=>i+1<notes.length?Math.abs(notes[i+1].log-g.log):Math.max(.006,profile.sd*.32));
  const spacing=gap.map(x=>clamp(x/(.01+.70*profile.sd),0,2));
  // Prominent ions hold longer; larger spectral separations leave more space.
  const weights=notes.map((g,i)=>(.25+2.6*g.peak.a**.65+.55*Math.sqrt(g.weight/maxWeight))*(.85+.22*spacing[i]));
  const breath=style==='piano'?(notes[0].strength>.85?0:.5):0;
  const available=Math.max(step*notes.length,span-breath-.5),units=Math.round(available/step),base=1;
  const extra=Math.max(0,units-base*notes.length),ws=sum(weights);
  let ticks=weights.map(w=>base+Math.floor(extra*w/ws)),unused=units-sum(ticks);
  const rank=weights.map((w,i)=>({i,frac:extra*w/ws-Math.floor(extra*w/ws)})).sort((a,b)=>b.frac-a.frac||a.i-b.i);
  for(let i=0;i<unused;i++)ticks[rank[i%rank.length].i]++;
  let at=breath;return notes.map((g,i)=>{let onset=at;const slot=ticks[i]*step;at+=slot;const sustain=style==='piano'?.68+.24*Math.sqrt(g.peak.a):.51+.28*Math.sqrt(g.peak.a);let d=Math.max(.12,Math.min(slot-.055,slot*sustain/(1+.08*spacing[i])));if(i===notes.length-1&&final)d=Math.max(d,span-onset-.14);if(style==='piano'&&i>0&&i!==notes.length-1)onset+=.025*(spacing[i]-.7);return {g,at:onset,d,slot}});
 }
 while(cursor<bars*4){
  const remaining=bars*4-cursor,closing=remaining<=motifs[0].length;
  const cycle=Math.floor(routePos/expanded.length),index=closing?0:expanded[routePos%expanded.length],motif=motifs[index];
  const span=Math.min(motif.length,remaining);let sequence=motif.notes.slice();
  // Development is a real rearrangement of measured notes, retaining their
  // fixed pitches. No transposition, fabricated lead notes, or PRNG is used.
  const smooth=ns=>ns.every((g,i)=>!i||Math.abs(g.midi-ns[i-1].midi)<=7);
  if(cycle%3===1&&index!==0&&sequence.length>=4){const alternate=[sequence[0],...sequence.slice(1,-1).reverse(),sequence.at(-1)];if(smooth(alternate))sequence=alternate}
  if(cycle%3===2&&index!==0&&sequence.length>=5){const weakest=sequence.slice(1,-1).sort((a,b)=>a.strength-b.strength||a.midi-b.midi)[0],alternate=sequence.filter(g=>g!==weakest);if(smooth(alternate))sequence=alternate}
  const capacity=Math.max(1,Math.floor(span*(style==='piano'?1.5:2)));
  if(sequence.length>capacity)sequence=sequence.slice(0,capacity);
  if(closing&&sequence.length>1){while(sequence.length>1&&Math.abs(sequence.at(-1).midi-strong.midi)>7)sequence.pop();if(sequence.at(-1)!==strong&&sequence.length<capacity)sequence.push(strong);else if(sequence.at(-1)!==strong&&sequence.length>1&&Math.abs(sequence.at(-2).midi-strong.midi)<=7)sequence[sequence.length-1]=strong;}
  // A brief chromatic bridge is allowed only if that exact fixed pitch exists in the spectrum.
  if(style!=='piano'&&sequence.length<capacity&&cycle%2===1){for(let i=1;i<sequence.length;i++){const a=sequence[i-1].midi,b=sequence[i].midi;if(Math.abs(a-b)===2){const g=byMidi.get((a+b)/2);if(g&&g.strength>=.19&&!scales[mode].includes(pc(g.midi-root))){sequence.splice(i,0,g);break}}}}
  const rhythm=rhythmicSlots(sequence,span,cycle,closing),phrase={index,focus:motif.seed.midi,start:cursor*beat,end:(cursor+span)*beat,bar:cursor/4,bars:span/4,notes:sequence.map(g=>g.midi),rhythm:rhythm.map(x=>x.at)};phrases.push(phrase);
  for(let j=cursor/4;j<(cursor+span)/4;j++)phraseAtBar[j]=phraseIndex;
  for(let i=0;i<rhythm.length;i++){const {g,at,d}=rhythm[i],passing=!scales[mode].includes(pc(g.midi-root)),arch=.87+.13*Math.sin(Math.PI*(cursor+at)/(bars*4)),vel=(.57+.26*Math.sqrt(g.peak.a)+(i===0?.045:0))*arch;add(cursor+at,g.midi,passing?Math.min(d,.22):d,vel,'lead',g.peak.id,passing,phraseIndex,index)}
  cursor+=span;phraseIndex++;routePos++;
 }
 const lead=events.slice(),noteClass=degree=>pc(root+scale[(degree+70)%7]);
 const chords=[];
 // Styles define the harmonic vocabulary, not a progression.
 if(style==='blues'){for(const k of [0,5,7]){const r=pc(root+k);chords.push({r,pcs:[r,pc(r+4),pc(r+7),pc(r+10)],degree:k})}}
 else for(let i=0;i<7;i++){const r=noteClass(i),pcs=[r,noteClass(i+2),noteClass(i+4)];if(style==='jazz')pcs.push(noteClass(i+6));else if(style==='piano'&&pc(pcs[2]-r)!==7)continue;chords.push({r,pcs,degree:i})}
 const hist=new Array(12).fill(0);for(const g of groups)hist[pc(g.midi)]+=g.weight;
 const histMax=Math.max(...hist)||1,near=(k,target,lo=36,hi=69)=>{const a=[];for(let m=lo;m<=hi;m++)if(pc(m)===k)a.push(m);return a.sort((a,b)=>Math.abs(a-target)-Math.abs(b-target)||a-b)[0]};
 const circleDistance=(a,b)=>Math.min(pc(a-b),pc(b-a));
 const contexts=Array.from({length:bars},(_,bar)=>{const b=bar*4*beat,e=b+4*beat,h=lead.filter(n=>n.start<e&&n.end>b),phrase=phrases[phraseAtBar[bar]],focus=phrase.focus;const local=material.map(g=>({g,w:g.weight*Math.exp(-Math.abs(g.midi-focus)/5.5)})),localTotal=sum(local.map(x=>x.w))||1;return {bar,phrase,focus,h,local,localTotal,first:bar===phrase.bar,last:bar===phrase.bar+phrase.bars-1}});
 function fit(c,x){
  const begin=x.bar*4*beat,end=begin+4*beat;
  let weight=0,penalty=0;
  for(const n of x.h){const w=Math.max(.08,Math.min(n.end,end)-Math.max(n.start,begin))*(n.passing?.22:1)*n.velocity,member=c.pcs.includes(pc(n.midi)),nearSemitone=c.pcs.some(k=>circleDistance(k,pc(n.midi))===1),extension=[2,5,9].includes(pc(n.midi-c.r));weight+=w;penalty+=w*(member?-.72:extension?.15:nearSemitone?1.38:.77)}
  const melodic=weight?penalty/weight:0,global=sum(c.pcs.map(k=>hist[k])),regional=sum(x.local.filter(a=>c.pcs.includes(pc(a.g.midi))).map(a=>a.w))/x.localTotal;
  const bassEvidence=hist[c.r]/histMax;
  return 1.55*melodic-.78*regional-.57*global-.23*bassEvidence+(x.first&&!c.pcs.includes(pc(x.focus))?.20:0)+(x.bar===0&&c.r!==root?.35:0)+(x.bar===bars-1&&c.r!==root?.70:0);
 }
 function transition(a,b,x){const common=a.pcs.filter(k=>b.pcs.includes(k)).length,dist=circleDistance(a.r,b.r);if(a.r===b.r){const newFocus=x.first&&x.bar>0&&x.focus!==contexts[x.bar-1].focus;return newFocus?.48:style==='piano'?-.17:.03}return .11+.05*dist-.095*common+(x.first?-.12:.12)}
 // Optimize harmony across the whole piece, allowing held chords and new tonal
 // centers of gravity when the measured motif changes. This is not a fixed sequence.
 let dp=contexts.map(()=>new Float64Array(chords.length)),back=contexts.map(()=>new Int16Array(chords.length));
 for(let k=0;k<chords.length;k++)dp[0][k]=fit(chords[k],contexts[0]);
 for(let bar=1;bar<bars;bar++)for(let k=0;k<chords.length;k++){let best=Infinity,arg=0;for(let j=0;j<chords.length;j++){let v=dp[bar-1][j]+transition(chords[j],chords[k],contexts[bar]);if(v<best){best=v;arg=j}}dp[bar][k]=best+fit(chords[k],contexts[bar]);back[bar][k]=arg}
 let lastIndex=chords.findIndex(c=>c.r===root);if(lastIndex<0){lastIndex=0;for(let k=1;k<chords.length;k++)if(dp[bars-1][k]<dp[bars-1][lastIndex])lastIndex=k;}const path=new Array(bars);for(let b=bars-1;b>=0;b--){path[b]=chords[lastIndex];if(b)lastIndex=back[b][lastIndex]}
 const harmony=[];let previousVoicing=null,previousBass=null;
 for(let bar=0;bar<bars;bar++){
  const b=bar*4,last=bar===bars-1,c=path[bar],x=contexts[bar],changed=bar===0||path[bar-1].r!==c.r,phrase=x.phrase,focus=phrase.focus,local=x.h,leadMid=local.length?sum(local.map(n=>n.midi))/local.length:focus;
  const bass=near(c.r,previousBass===null?42+Math.round(profile.spread*3):clamp(previousBass,37,48),32,52);previousBass=bass;
  const voicingCenter=clamp(Math.round(leadMid-7-3*profile.spread),49,63),prev=previousVoicing||[];
  // Prioritize chord tones found in the spectrum, with quiet upper voices below melody.
  let upper=c.pcs.filter(k=>k!==c.r).sort((a,b)=>hist[b]-hist[a]||a-b).map((k,i)=>near(k,prev[i]??(voicingCenter+i*3),45,Math.max(50,Math.min(69,Math.floor(leadMid-2)))));
  upper=upper.filter(m=>Number.isFinite(m)&&!local.some(n=>n.duration>.75*beat&&Math.abs(n.midi-m)===1));if(!upper.length)upper=[near(c.r,voicingCenter,45,65)];previousVoicing=upper;
  harmony.push({bar,root:c.r,notes:c.pcs.slice(),changed,phrase:phraseAtBar[bar]});const fifth=near(pc(c.r+7),bass+5,32,55),third=near(c.pcs[1],bass+3,32,55),v=i=>upper[i%upper.length];
  const arch=.83+.17*Math.sin(Math.PI*(bar+.5)/bars),rolePhrase=phraseAtBar[bar];
  if(style==='piano'){
   // Bass lasts across harmonic holds, with a lightly renewed pulse only after
   // two bars. The upper accompaniment occupies the gaps in the melodic line.
   const phraseStart=x.first,renew=changed||phraseStart||bar%3===0;
   if(renew){let run=1;while(bar+run<bars&&run<2&&path[bar+run].r===c.r&&!contexts[bar+run].first)run++;add(b,bass,Math.min(last?3.7:run*4-.22,6.7),(.38+.07*Math.sqrt(hist[c.r]/histMax))*arch,'bass',null,false,rolePhrase)}
   const starts=local.filter(n=>n.start>=b*beat&&n.start<(b+4)*beat).map(n=>(n.start/beat)-b).sort((a,b)=>a-b),boundaries=[0,...starts,4],slots=[];
   for(let i=0;i<boundaries.length-1;i++){const a=boundaries[i],z=boundaries[i+1],gap=z-a;if(gap>=.65)slots.push(a+Math.min(gap*.42,.65+profile.spread*.2));}
   if(!slots.length)slots.push(1.5+profile.spread*.5);
   // Sparse spectra tend to spacious sustained harmony, wider spectra produce
   // more interlocking responses; no common six-note arpeggio is imposed.
   const limit=clamp(Math.round(1+effective*.25+profile.spread*.9),1,4),picked=slots.slice(0,limit);
   for(let i=0;i<picked.length;i++){const at=picked[i],next=picked[i+1]??4,space=next-at,which=(i+(x.focus-tonic+120)%upper.length)%upper.length,d=Math.max(.22,Math.min(last?2.8:1.75,space*.88));add(b+at,v(which),d,(.22+.07*Math.sqrt(hist[pc(v(which))]/histMax))*arch,'arp',null,false,rolePhrase)}
   if((changed||last)&&upper.length>1){const at=Math.min(picked[0]??.5,.75);const m=v(1);add(b+at+.055,m,Math.min(2.5,3.8-at),.18*arch,'arp',null,false,rolePhrase)}
  }else if(style==='jazz'){
   const walk=hist[pc(third)]>=hist[pc(fifth)]?[bass,third,fifth,near(path[Math.min(bar+1,bars-1)].r,bass+4,32,55)]:[bass,fifth,third,near(path[Math.min(bar+1,bars-1)].r,bass+4,32,55)];for(let i=0;i<4;i++)add(b+i,walk[i],.58,(i===0?.46:.34)*arch,'bass',null,false,rolePhrase);for(const at of changed?[.67,2.67]:[1.67,3.33])for(let i=0;i<upper.length;i++)add(b+at,v(i),.43,.14*arch,'arp',null,false,rolePhrase)
  }else{
   for(const at of [0,1,2,3]){add(b+at,at%2?fifth:bass,.56,.40*arch,'bass',null,false,rolePhrase);if(changed||hist[pc(fifth)]>.14*histMax)add(b+at+.67,bass,.21,.23*arch,'bass',null,false,rolePhrase)}for(const at of changed?[.67,2.67]:[1.67,3.33])for(let i=0;i<upper.length;i++)add(b+at,v(i),.46,.15*arch,'arp',null,false,rolePhrase)
  }
 }
 events.sort((a,b)=>a.start-b.start||a.role.localeCompare(b.role));return {events,phrases,duration,root,mode,bpm,tonic,groups,peaks,bars,style,room:cfg.room,coverage:palette.coverage,themes:motifs.map(m=>m.notes.map(g=>g.midi)),harmony};
}
function harmonicPartials(profile){const out=new Map();for(const p of profile.p){const d=Math.log2(p.f/profile.anchor.f),a=Math.sqrt(p.a),h=1+(d<0?11:15)*(1-Math.exp(-Math.abs(d)/.10)),lo=Math.floor(h),frac=h-lo;for(const [n,w] of [[lo,1-frac],[lo+1,frac]])if(w>0)out.set(n,(out.get(n)||0)+a*w)}return [...out].sort((a,b)=>a[0]-b[0]).map(([k,a])=>({k,f:REF*k,a:a/Math.sqrt(k)}))}
const phase=k=>(Math.sin(k*127.1+3.1)*43758.5453%1+1)*Math.PI*2;
function pianoTables(partials){const size=4096,ref=partials.find(x=>x.k===1)?.a||1;return [.095,.34,.57].map(shade=>{const a=new Float64Array(size);for(const h of partials){const gain=h.a*Math.exp(-shade*(h.k-1)),ph=phase(h.k);for(let i=0;i<size;i++)a[i]+=gain*Math.sin(2*Math.PI*h.k*i/size+ph)}return Float32Array.from(a,x=>x/ref)})}
function instrument(profile){const partials=harmonicPartials(profile);return {mode:'tonal',partials,tables:pianoTables(partials),profile}}
function render(inst,score,room=score.room,sampleRate=44100,audition=false){const duration=audition?4:score.duration,n=Math.ceil(duration*sampleRate),l=new Float32Array(n),r=new Float32Array(n);const events=audition?[{start:0,duration:2.65,midi:60,velocity:.9,role:'lead',phrase:0}]:score.events;
 for(const e of events){const freq=hz(e.midi),start=Math.round(e.start*sampleRate),hold=e.duration,tail=(e.role==='bass'?.62:e.role==='lead'?.83:.68)*(score.style==='piano'?1:.58),len=Math.min(n-start,Math.ceil((hold+tail)*sampleRate)),peak=e.role==='lead'?.245:e.role==='bass'?.22:e.role==='spark'?.10:.16,attack=e.role==='bass'?.042:e.role==='lead'?.018:.013,pluck=(e.role==='lead'?.57:e.role==='bass'?.60:.40)+(score.style==='piano'?0:.13),brightness=e.role==='bass'?.07:e.role==='lead'?.55:.35,pan=e.role==='bass'?-.10:e.role==='lead'?.06:e.role==='spark'?.33:e.midi%2?.18:-.22;
  const a=inst.tables[0],b=inst.tables[e.role==='bass'?2:1],step=freq*a.length/sampleRate;const gl=Math.sqrt((1-pan)/2),gr=Math.sqrt((1+pan)/2),transientStep=Math.exp(-1/(sampleRate*.13)),fastStep=Math.exp(-1/(sampleRate*.28)),slowStep=Math.exp(-1/(sampleRate*1.65));let pos=0,transient=1,fast=1,slow=1;const gain=peak*e.velocity;
  for(let i=0;i<len;i++){const t=i/sampleRate,att=Math.min(1,t/attack);let env=att*att*(3-2*att)*(pluck*fast+(1-pluck)*slow);fast*=fastStep;slow*=slowStep;if(t>hold){const release=Math.max(0,1-(t-hold)/tail);env*=release*release}const j=Math.floor(pos),f=pos-j,j2=(j+1)%a.length;const bval=b[j]+(b[j2]-b[j])*f,aval=a[j]+(a[j2]-a[j])*f,value=(bval+(aval-bval)*brightness*transient)*gain*env;transient*=transientStep;l[start+i]+=value*gl;r[start+i]+=value*gr;pos+=step;if(pos>=a.length)pos%=a.length;}
 }
 // Same damped stereo feedback hall as the short listening studies.
 if(room>0){const dryL=l.slice(),dryR=r.slice();for(const [channel,dry,other,delays] of [[l,dryL,dryR,[.0371,.0533,.0719,.0899,.1133,.1399]],[r,dryR,dryL,[.0411,.0599,.0677,.0973,.1277,.1499]]]){const wet=new Float32Array(n);for(let z=0;z<delays.length;z++){const d=Math.round(delays[z]*sampleRate),ring=new Float32Array(d),fb=10**(-3*delays[z]/1.8);let j=0,filtered=0;for(let i=0;i<n;i++){const o=ring[j];filtered=.45*o+.55*filtered;ring[j]=.72*dry[i]+.28*other[i]+fb*filtered;wet[i]+=o*(z%2===0?.14:.12);if(++j===d)j=0;}}for(let i=0;i<n;i++)channel[i]=channel[i]+room*2*wet[i];}}
 let max=0,rms=0;for(let i=0;i<n;i++){const fade=Math.max(0,Math.min(1,i/(.03*sampleRate),(n-1-i)/(.42*sampleRate)));l[i]*=fade;r[i]*=fade;max=Math.max(max,Math.abs(l[i]),Math.abs(r[i]));rms+=(l[i]*l[i]+r[i]*r[i])*.5}const gain=Math.min(.86/(max||1),.095/(Math.sqrt(rms/n)||1));for(let i=0;i<n;i++){l[i]*=gain;r[i]*=gain}return {l,r,sampleRate,duration};}
function envelope(audio,width=700){const out=[];for(let j=0;j<width;j++){let peak=0;const a=Math.floor(j*audio.l.length/width),b=Math.floor((j+1)*audio.l.length/width);for(let i=a;i<b;i++)peak=Math.max(peak,Math.abs(audio.l[i]),Math.abs(audio.r[i]));out.push(peak)}return out}
return {K,REF,NOTES,scales,scaleLabels,styles,parse,canonical,descriptor,score:composition,partials:harmonicPartials,instrument,render,envelope,hz,note};})();
