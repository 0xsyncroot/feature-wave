const fs=require('fs'),path=require('path')
const root=path.resolve(__dirname, '..'), assets=path.join(root,'docs/images/skill-page')
fs.mkdirSync(assets,{recursive:true})
const figs=[];
const C={p:'#faf9f5',ink:'#1c1b18',muted:'#595851',light:'#74716b',panel:'#eeece4',fade:'#f5f4ef',stroke:'#d3cfc3',white:'#fffefa',terra:'#da7958',burn:'#a83e20',peach:'#f6e3d9',green:'#28584a',mint:'#e1ebe3',sg:'#bad0bf',grey:'#dfddd3'}
let f,a
const clean=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const n=x=>Math.round(x*10)/10;
function add(s){a.push(s)}
function rect(x,y,w,h,fill='panel',r=7,stroke=null,width=1,dash=false){
  add('<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" rx="'+r+'" fill="'+(C[fill]||fill)+'"'+(stroke?' stroke="'+C[stroke]+'" stroke-width="'+width+'"':'')+(dash?' stroke-dasharray="5 5"':'')+'/>')
}
// One icon per job title, on a 24 x 24 grid. `*` closes a filled shape. text() puts it before the title wherever a title stands.
const JOBS={
 'Researcher':'<circle cx="10" cy="10" r="7"/><path d="M15.2 15.2 21.5 21.5"/>',
 'Business Analyst':'<path d="M5.5 2.5H14L19 7.5V21.5H5.5ZM8.6 14 11.2 16.6 15.8 11.4"/>',
 'Solution Architect':'<rect x="8" y="2.5" width="8" height="6" rx="1"/><rect x="2.5" y="15.5" width="7" height="6" rx="1"/><rect x="14.5" y="15.5" width="7" height="6" rx="1"/><path d="M12 8.5V12M6 15.5V12H18V15.5"/>',
 'UX Designer':'<path d="M3 21 4.4 15.6 16.2 3.8Q17.6 2.6 19 3.8L20.2 5Q21.4 6.4 20.2 7.8L8.4 19.6ZM14 6 18 10M4.4 15.6 8.4 19.6"/>',
 'Code Reviewer':'<circle cx="10.5" cy="10.5" r="8"/><path d="M16.4 16.4 21.8 21.8M8.8 7.8 6.4 10.5 8.8 13.2M12.2 7.8 14.6 10.5 12.2 13.2"/>',
 'Test Engineer':'<path d="M8.5 2.5H15.5M10 2.5V9L4.6 18.6Q3.4 21.5 6.4 21.5H17.6Q20.6 21.5 19.4 18.6L14 9V2.5M7.4 15H16.6"/>',
 'QA Engineer':'<path d="M8.5 4H4.5V21.5H19.5V4H15.5M8.5 2.3H15.5V6H8.5ZM8.4 13.6 11 16.2 15.8 11"/>',
 'Security Engineer':'<path d="M12 2.2 20 5.2V11.5Q20 18.6 12 21.8 4 18.6 4 11.5V5.2ZM8.6 11.8 11 14.2 15.6 9.4"/>',
 'Backend Engineer':'<rect x="3" y="3" width="18" height="7.5" rx="2"/><rect x="3" y="13.5" width="18" height="7.5" rx="2"/><circle cx="7.4" cy="6.7" r="1.2" *//><circle cx="7.4" cy="17.2" r="1.2" *//>',
 'Frontend Engineer':'<rect x="2" y="3.5" width="20" height="17" rx="2"/><path d="M2 9H22"/><circle cx="5.6" cy="6.3" r="1" *//><circle cx="9" cy="6.3" r="1" *//>',
 'Mobile Engineer':'<rect x="6.5" y="1.8" width="11" height="20.4" rx="2.4"/><path d="M10.6 18.4H13.4"/>',
 'DevOps Engineer':'<circle cx="12" cy="12" r="6.6"/><circle cx="12" cy="12" r="2.2"/><path d="M12 5.4V1.8M12 18.6V22.2M5.4 12H1.8M18.6 12H22.2M7.3 7.3 4.8 4.8M16.7 16.7 19.2 19.2M16.7 7.3 19.2 4.8M7.3 16.7 4.8 19.2"/>',
 'Software Engineer':'<path d="M7.5 6 1.8 12 7.5 18M16.5 6 22.2 12 16.5 18M13.8 4 10.2 20"/>'}
const BUILDERS=['Backend','Frontend','Mobile','DevOps','Software'].map(j=>j+' Engineer')
// A colour per job as well as a shape, so neither carries the difference alone.
const HUE={'Researcher':'#a87400','Business Analyst':'#2f6fd0','Solution Architect':'#7b4fc0','UX Designer':'#cf3f86','Test Engineer':'#0f8683',
 'Code Reviewer':'#2f6fd0','QA Engineer':'#3b8a35','Security Engineer':'#c2332d',
 'Backend Engineer':'#2f6fd0','Frontend Engineer':'#cc5a1b','Mobile Engineer':'#7b4fc0','DevOps Engineer':'#5c6f82','Software Engineer':'#3b8a35'}
/** The badge of a job: a small robot, so that it reads as an agent, with the sign of the job on its chest. Pale on purpose: the steps and files are what the reader follows. */
const pale=c=>'#'+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)*.17+255*.83).toString(16).padStart(2,'0')).join('')
/** The head of a robot with holes for eyes, `w` wide, as a path; the background shows through the eyes. */
const head=(cx,cy,w)=>{const h=w*.6,r=w*.2,e=w*.095,x=cx-w/2,y=cy-h/2,eye=X=>'M'+n(X-e)+' '+n(cy)+'a'+n(e)+' '+n(e)+' 0 1 0 '+n(2*e)+' 0a'+n(e)+' '+n(e)+' 0 1 0 '+n(-2*e)+' 0Z'
 return 'M'+n(x+r)+' '+n(y)+'H'+n(x+w-r)+'q'+n(r)+' 0 '+n(r)+' '+n(r)+'V'+n(y+h-r)+'q0 '+n(r)+' '+n(-r)+' '+n(r)+'H'+n(x+r)+'q'+n(-r)+' 0 '+n(-r)+' '+n(-r)+'V'+n(y+r)+'q0 '+n(-r)+' '+n(r)+' '+n(-r)+'Z'+eye(cx-w*.2)+eye(cx+w*.2)}
function badge(job,cx,cy,r){
 const u=r/12,k=u*10.8/24,c=HUE[job]
 add('<g><path d="M'+n(cx)+' '+n(cy-10*u)+'V'+n(cy-11.6*u)+'" stroke="'+c+'" stroke-width="'+n(1.5*u)+'" stroke-linecap="round"/><path fill-rule="evenodd" fill="'+c+'" d="'+head(cx,cy-6.4*u,12.4*u)+'"/>'
  +'<rect x="'+n(cx-9.4*u)+'" y="'+n(cy-1.6*u)+'" width="'+n(18.8*u)+'" height="'+n(13.4*u)+'" rx="'+n(3.4*u)+'" fill="'+pale(c)+'" stroke="'+c+'" stroke-width="'+n(1.3*u)+'"/>'
  +'<g transform="translate('+n(cx-12*k)+' '+n(cy+5.1*u-12*k)+') scale('+Math.round(k*1000)/1000+')" fill="none" stroke="'+c+'" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round">'+JOBS[job].replaceAll('*//>','fill="'+c+'"/>')+'</g></g>')
}
// Width of a line of Arial, near enough to place an icon before centred words.
const wide=(s,size,bold)=>[...s].reduce((w,ch)=>w+(/[ilj.,'|]/.test(ch)?.23:/[ftrI ·]/.test(ch)?.29:/[mM]/.test(ch)?.84:/[wA-HJ-LN-Z]/.test(ch)?.7:.55),0)*size*(bold?1.05:1)
/** Job titles alone ("Code Reviewer, QA Engineer") or a line that begins with one: [[title, words]], else null. */
function titled(s,align){
 const parts=String(s).split(/, |  ·  /)
 if(align!=='end'&&parts.every(w=>JOBS[w]))return parts.map(w=>[w,w])
 const at=align==='start'&&Object.keys(JOBS).find(j=>s.startsWith(j+' ')||s.startsWith(j+','))
 return at?[[at,s]]:null
}
function text(x,y,s,size=18,col='ink',weight=400,align='middle',font='sans',track=0,max=0,plain=false){
 const jobs=!plain&&font==='sans'&&titled(s,align)
 if(jobs){
  const ic=size*1.46,step=ic+size*.3,w=jobs.map(([,q])=>step+wide(q,size,weight>=600)),gap=size*1.1
  let X=align==='middle'?x-(w.reduce((p,q)=>p+q)+gap*(jobs.length-1))/2:x
  jobs.forEach(([job,q],i)=>{badge(job,X+ic/2,y-size*.36,ic/2);text(X+step,y,q,size,col,weight,'start',font,track,max&&jobs.length===1?max-step:0,true);X+=w[i]+gap})
  return
 }
 const ff={sans:'Arial, Liberation Sans, sans-serif',serif:'Georgia, Liberation Serif, Times New Roman, serif',mono:'Liberation Mono, Courier New, monospace'}[font];
 add('<text x="'+n(x)+'" y="'+n(y)+'" text-anchor="'+align+'" font-family="'+ff+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+(C[col]||col)+'"'+(track?' letter-spacing="'+track+'"':'')+(max?' data-width="'+max+'"':'')+'>'+clean(s)+'</text>')
}
function lines(x,y,ss,size=18,col='muted',gap=23,w=400,align='middle',font='sans',max=0){
 if(typeof ss==='string')ss=ss.split('|')
 ss.forEach((s,i)=>text(x,y+gap*i,s,size,col,w,align,font,0,max))
}
function label(x,y,s,col='muted',align='start',size=14){text(x,y,s.toUpperCase(),size,col,700,align,'sans',1.45)}
function pathline(d,c='ink',sw=1.7,head=false,dash=false){
 add('<path d="'+d+'" fill="none" stroke="'+C[c]+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round"'+(head?' marker-end="url(#ar-'+c+')"':'')+(dash?' stroke-dasharray="5 6"':'')+'/>')
}
function arr(x,y,X,Y,c='ink',dash=false){pathline('M'+x+' '+y+'L'+X+' '+Y,c,1.8,true,dash)}
/** A line that runs the way the work goes. The main way lies on a pale track, a side way (back, or on to the next wave) has none.
 *  CSS inside the SVG, because GitHub shows the file in an <img>, where no script runs. With reduced motion the main way is a plain line. */
const RUN='<style>.run{stroke-dasharray:7 5;animation:run .8s linear infinite}@keyframes run{from{stroke-dashoffset:12}to{stroke-dashoffset:0}}.say,.ask{stroke-dasharray:4 4}.say{animation:say .64s linear infinite}@keyframes say{from{stroke-dashoffset:8}to{stroke-dashoffset:0}}.ask{animation:ask 1.6s ease-in-out infinite alternate}@keyframes ask{to{stroke-dashoffset:-32}}@media (prefers-reduced-motion:reduce){.run,.say,.ask{animation:none}.main,.say,.ask{stroke-dasharray:none}}</style>'
function run(d,c='ink',side=false){
 const line=(cls,col,w,end)=>add('<path'+(cls&&' class="'+cls+'"')+' d="'+d+'" fill="none" stroke="'+C[col]+'" stroke-width="'+w+'" stroke-linejoin="round"'+(end?' marker-end="url(#ar-'+c+')"':'')+'/>')
 if(!side)line('',c==='green'?'sg':'stroke',2.4)
 line(side?'run':'run main',c,side?1.8:2.4,true)
}
function rule(x,y,X,Y,c='stroke',sw=1.25){pathline('M'+x+' '+y+'L'+X+' '+Y,c,sw)}
function box(x,y,w,h,title,sub='',tone='ink',size=18,ss=16){
 const [bg,fg,subc,edge]=({ink:['ink','white','#dad8ce',null],human:['terra','ink','ink',null],paper:['white','ink','muted','stroke'],green:['green','white','#eaf4f1',null],mint:['mint','green','green','sg'],soft:['panel','ink','muted',null],hold:['peach','burn','ink',null],line:['p','ink','muted','stroke']})[tone]
 rect(x,y,w,h,bg,6,edge,1.35)
 const ts=title.split('|'),bs=sub?sub.split('|'):[]
 const lt=size+4,lb=ss+4,count=ts.length*lt+bs.length*lb+(bs.length?3:0),top=y+(h-count)/2
 lines(x+w/2,top+size*.8+1,ts,size,fg,lt,600,'middle','sans',w-12)
 if(sub)lines(x+w/2,top+ts.length*lt+ss*.8+4,bs,ss,subc,lb,400,'middle','sans',w-12)
}
function block(x,y,w,h,title,sub='',tone='ink',size=18,ss=16){box(x,y,w,h,title,sub,tone,size,ss)}
function node(cx,y,w,h,title,sub='',tone='ink',size=18,ss=16){box(cx-w/2,y,w,h,title,sub,tone,size,ss)}
// Who does a step: one symbol per way of working, the same in every picture.
const WHO={lead:'Lead',sub:'Subagent',team:'Agent team',flow:'Workflow',script:'Script',person:'Person'}
function mark(kind,cx,cy,col='white',s=1){
 const c=C[col]||col,g=[],dot=(x,y,r)=>g.push('<circle cx="'+n(cx+x*s)+'" cy="'+n(cy+y*s)+'" r="'+n(r*s)+'" fill="'+c+'"/>')
 const ring=(x,y,r)=>g.push('<circle cx="'+n(cx+x*s)+'" cy="'+n(cy+y*s)+'" r="'+n(r*s)+'" fill="none" stroke="'+c+'" stroke-width="'+n(1.8*s)+'"/>')
 const ln=d=>g.push('<path d="'+d.replace(/(-?[\d.]+) (-?[\d.]+)/g,(_,x,y)=>n(cx+x*s)+' '+n(cy+y*s))+'" fill="none" stroke="'+c+'" stroke-width="'+n(1.8*s)+'" stroke-linecap="round" stroke-linejoin="round"/>')
 const sq=(x,y,w)=>g.push('<rect x="'+n(cx+(x-w/2)*s)+'" y="'+n(cy+(y-w/2)*s)+'" width="'+n(w*s)+'" height="'+n(w*s)+'" rx="'+n(1.4*s)+'" fill="none" stroke="'+c+'" stroke-width="'+n(1.8*s)+'"/>')
 // an agent is a robot, as in the badges: alone, with a crown, or three of them
 const bot=(x,y,k,crown)=>{
  g.push('<path fill-rule="evenodd" fill="'+c+'" d="'+head(cx+x*s,cy+(y-3.6*k)*s,13.6*k*s)+'"/><path fill="'+c+'" d="M'+n(cx+(x-9.4*k)*s)+' '+n(cy+(y+10.6*k)*s)+'v'+n(-4.6*k*s)+'q0 '+n(-3.8*k*s)+' '+n(3.8*k*s)+' '+n(-3.8*k*s)+'h'+n(11.2*k*s)+'q'+n(3.8*k*s)+' 0 '+n(3.8*k*s)+' '+n(3.8*k*s)+'v'+n(4.6*k*s)+'Z"/>')
  if(crown)g.push('<path d="'+'M-6 -9.2L-7 -14.4L-3.2 -11.8L0 -15.4L3.2 -11.8L7 -14.4L6 -9.2Z'.replace(/(-?[\d.]+) (-?[\d.]+)/g,(_,X,Y)=>n(cx+(x+X*k)*s)+' '+n(cy+(y+Y*k)*s))+'" fill="'+c+'"/>')
  else{ln('M'+x+' '+(y-8*k)+'L'+x+' '+(y-10*k));dot(x,y-11*k,1.5*k)}}
 if(kind==='lead')bot(0,2,.95,true)
 if(kind==='sub')bot(0,.6,1)
 if(kind==='team'){bot(0,-5.8,.54);bot(-8.2,7,.54);bot(8.2,7,.54)}
 if(kind==='flow'){sq(-10.4,0,6);sq(0,0,6);sq(10.4,0,6);ln('M-6.4 0L-4 0');ln('M4 0L6.4 0')}
 if(kind==='script'){g.push('<rect x="'+n(cx-10.5*s)+'" y="'+n(cy-8*s)+'" width="'+n(21*s)+'" height="'+n(16*s)+'" rx="'+n(2.4*s)+'" fill="none" stroke="'+c+'" stroke-width="'+n(1.8*s)+'"/>');ln('M-6 -3.4L-2.4 0L-6 3.4');ln('M.6 3.6L5.8 3.6')}
 if(kind==='person'){dot(0,-5,4.4);g.push('<path d="M'+n(cx-8*s)+' '+n(cy+10*s)+'a'+n(8*s)+' '+n(8*s)+' 0 0 1 '+n(16*s)+' 0Z" fill="'+c+'"/>')}
 add('<g>'+g.join('')+'</g>')
}
/** What the symbols mean, once for a whole page: the ways of working, the job badges under each, and the arrangement. */
function key(){
 const h=122
 f={id:'key',no:'',title:'What the icons in the pictures mean',h};a=[];figs.push(f)
 add('<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title description" viewBox="0 0 1000 '+h+'" width="1000" height="'+h+'">')
 add('<title id="title">'+f.title+'</title>\n<desc id="description">A robot with a crown is the lead. One robot is a subagent, three robots are an agent team, boxes in a row are a workflow. A command window is a script, a figure is a person, a dashed line marks what the plan decides. Every job is a small robot with its own coloured sign on the chest.</desc>')
 rect(0,0,1000,h,'p',12)
 const way=(x,y,k,t,m,w)=>{if(k)mark(k,x+13,y,'muted',.85);else rect(x+3,y-7,20,14,'none',3,'light',1.3,true);text(x+33,y+4.5,t,13,'muted',600,'start');text(x+33+wide(t,13,true)+9,y+4.5,m,12.4,'light',400,'start','sans',0,w)}
 way(14,24,'lead','Lead','plans, decides',100);way(14,50,'person','Person','approves',90);way(14,76,'script','Script','only checks',90);way(14,102,null,'Dashed','the plan picks',80)
 const names=(x,w,rows,jobs)=>jobs.forEach((q,i)=>text(x+Math.floor(i/rows)*w,52+(i%rows)*24,q,12.8,'muted',400,'start','sans',0,w-2))
 way(204,24,'sub','Subagent','one agent does one job',190);names(208,146,3,['Business Analyst','Solution Architect','UX Designer'])
 way(450,24,'team','Agent team','agents who talk to each other',170);names(454,132,3,['Researcher',...BUILDERS,'Test Engineer'])
 way(826,24,'flow','Workflow','by a script',60);names(830,142,3,['Code Reviewer','QA Engineer','Security Engineer'])
 add('</svg>');fs.writeFileSync(assets+'/key.svg',a.join('\n')+'\n')
}
/** Moves the rest of the picture up or down, and its height with it. */
function shift(by){f.down=by;add('<g transform="translate(0 '+n(by)+')">')}
function open(id,no,title,cat,desc,h,lead){
 f={id,no,title,cat,desc,h,lead};a=[];figs.push(f)
 add('<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title description" viewBox="0 0 1000 '+h+'" width="1000" height="'+h+'">')
 add('<title id="title">'+clean(title)+'</title>\n<desc id="description">'+clean(desc)+'</desc>')
 add('<defs>'+['ink','muted','burn','green','light','terra'].map(c=>'<marker id="ar-'+c+'" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse" viewBox="0 0 8 8"><path d="M0 0 8 4 0 8Z" fill="'+C[c]+'"/></marker>').join('')+'</defs>')
 rect(0,0,1000,h,'p',12);
 label(27,36,'Figure '+no,'burn');label(971,36,cat,'muted','end',13)
 text(26,79,title,37,'ink',500,'start','serif',-.6,944)
 if(lead)text(28,111,lead,18,'muted',400,'start','sans',0,946)
}
function close(){
 if(f.down!==undefined){ // the key pushed the picture down
  add('</g>');const H=f.h+f.down
  for(const i of [0,3])a[i]=a[i].replaceAll('height="'+f.h+'"','height="'+n(H)+'"').replace('0 0 1000 '+f.h,'0 0 1000 '+n(H))
  f.h=H
 }
 add('</svg>');fs.writeFileSync(assets+'/'+f.id+'.svg',a.join('\n')+'\n')}
function band(x,y,w,heading,words,isauto=false){
 rect(x,y,w,39,isauto?'green':'grey',6)
 label(x+16,y+25,heading,isauto?'white':'ink','start',15)
 text(x+w-15,y+25,words,16,isauto?'white':'ink',400,'end')
}
function foot(y,tag,desc){rule(28,y,972,y);label(28,y+30,tag,'burn','start',13);text(970,y+30,desc,17,'ink',400,'end','sans',0,766)}
function over(solo){
 const ed=solo?'Solo':'Enterprise'
 open('0-'+ed.toLowerCase(),solo?'01 S':'01 E',solo?'How Solo handles a change':'How Enterprise handles a change','Feature Wave  /  5.3    ·    Default mode',solo?'The lead routes a request. Agents review new intent and prototypes. A scoped fix can skip those checks. Plan, build and verify run automatically. A demo in chat lets a person accept or return the work.':'A new rule requires two product owner merges. A scoped non-UI fix skips both. The automated loop plans, builds, checks, repairs and closes the work. A person can then accept or return a build.',765,
 solo?'Agents review product decisions and carry out the work. You can intervene at any time.':'The product owner approves the goal and the prototype for a new rule. Agents then plan, build and verify.')
 const top=solo?'AUTO   /   Scope and design':'Scope and design'
 label(28,152,top,solo?'green':'muted')
 text(971,152,solo?'For a new journey or an open product decision':'For new behavior or UI work',16.7,'muted',400,'end')
 const X=[157,500,843]
 node(157,173,258,86,'01   Scope the request','Capture each ask and|what must keep working.','ink',19,17)
 node(500,173,277,86,'02   Agree on the goal',solo?'An independent reviewer|checks intent.md.':'Gate 1   /   The owner merges|the intent pull request.',solo?'green':'human',19,17)
 node(843,173,259,86,'03   Try the prototype',solo?'Agents check the rules,|screens and interactions.':'Gate 2   /   The owner tests|the flow and merges its PR.',solo?'green':'human',19,17)
 arr(287,216,359,216);arr(640,216,711,216)
 text(323,202,'New',15.3,'muted',600)
 pathline('M843 260V280Q843 296 827 296H171Q157 296 157 310V337','ink',1.9,true)
 rect(355,279,311,34,'p',4)
 text(510,302,'Compile the agreed brief · task.md',17,'ink',600)
 pathline('M88 260V336','muted',1.8,true,true)
 text(103,278,solo?'Known fix':'Known fix, no UI change',15.4,'muted',700,'start')
 rect(26,339,948,230,'mint',10)
 label(46,370,'AUTO   /   Engineering', 'green')
 text(950,370,'Checks can stop work. No routine product approval is needed here.',16.6,'green',400,'end')
 const xx=[146,382,618,854]
 const data=[['04   Plan','Define checks, risks|and file owners.'],['05   Build','Write tests and code|in small stages.'],['06   Verify','Run checks and an|independent audit.'],['Close the wave','Retro, then scope|and required QA.']]
 xx.forEach((c,i)=>{node(c,392,200,84,data[i][0],data[i][1],i===3?'green':'ink',19,16.8);if(i<3)arr(c+101,434,c+134,434,'green')})
 pathline('M618 478V497Q618 511 604 511H396Q382 511 382 497V478','burn',1.9,true)
 text(500,540,'Failed check   →   repair the affected work and verify again',17,'burn',600)
 pathline('M854 477V604','green',1.9,true)
 label(28,594,'Human acceptance','burn')
 node(854,606,233,74,solo?'Demo in chat':'Draft pull request','Build ID + test steps','green',18,16.8)
 arr(736,643,633,643,'green')
 text(684,629,'Ready',15.4,'green',600)
 node(500,606,260,74,'You try the build','Confirm or report a problem.','human',18,16.3)
 arr(368,643,261,643)
 text(315,629,'Confirm',15.4,'muted',600)
 node(144,606,230,74,'ACCEPTED','Recorded for this build','paper',18,16.8)
 pathline('M500 681v16q0 9 9 9H551','burn',1.7,true)
 text(567,712,'Problem? Reopen the affected work and retest.',16.5,'burn',600,'start')
 text(28,748,'This path shows a build ready to try. Limited or internal work is marked separately. No reply means no acceptance.',16.7,'muted',400,'start')
 close()
}
over(false);over(true)
function lane(x,y,w,h,t,auto=false){
 rect(x,y,w,h,auto?'mint':'panel',8)
 label(x+w/2,y+28,t,auto?'green':'muted','middle',14)
}
function autoFig(){
 open('auto','02','Inside AUTO','Feature Wave  /  Engineering loop','After a scoped brief the lead plans the change, assigns separate owners, builds it, checks the exact revision and closes only when evidence holds. A failed check returns to its owner.',731,
 'A scoped brief enters planning. Only eligible builds with a way to open them are ready for a human trial.')
 const xx=[142,381,620,859],width=200,tiers=['04   Plan','05   Build','06a   Verify','06b   Close'];
 xx.forEach((x,i)=>lane(x-113,145,226,387,tiers[i],true))
 const cols=[
 [['Read the brief','task.md'],['Write the spec','Criteria + contracts'],['Check the plan','check-spec + review'],['Assign stages','Files + dependencies']],
 [['Start a stage','wave start'],['Write the test','Fail first for P0 or fixes'],['Implement changes','Parallel if independent'],['Take a snapshot','Files + environment']],
 [['Run CI and P0','Checks on this revision'],['Review the change','Code + risk reviews'],['Audit independently','Criteria + old behavior'],['Verify the stage','wave verify']],
 [['Identify final build','All stages verified'],['Recompute QA','Full or linked runs'],['Check scope','Git + audit + requests'],['Retro + close','Lessons + report']]]
 const ys=[192,277,362,447]
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  node(xx[i],ys[j],width,62,...cols[i][j],(j===0||j===3)?(j===3&&i===3?'green':'ink'):'paper',17.3,15.7);
  if(j<3)arr(xx[i],ys[j]+63,xx[i],ys[j+1]-2)
 }
 for(let i=0;i<3;i++){
  let start=xx[i]+101,mid=xx[i]+119,end=xx[i+1]-101;
  pathline('M'+start+' 478H'+(mid-6)+'q6 0 6-6V229q0-6 6-6H'+end,'green',2,true)
 }
 pathline('M620 511V560Q620 572 608 572H286Q274 572 274 560V406Q274 394 280 394H280','burn',2,true)
 text(500,600,'Code defect? Repair the stage and check again.',18,'burn',600);
 pathline('M859 511V547','green',1.9,true)
 rect(761,549,209,44,'green',6)
 text(865,577,'Ready? Invite a tester',17.8,'white',600)
 text(28,637,'The lead can start another stage only when its dependencies are verified. Independent stages can overlap.',17.5,'ink',400,'start')
 foot(664,'Stop condition','Missing authority or an unresolved blocker stops the affected work.')
 close()
}
autoFig()
function route(){
 open('1-intake','03','Choose the route before writing code','Stage 01  /  task-brief','The original request is separated into asks. Visible behavior enters intent and prototype. Routine changes are scoped and linted. Direct fixes and test-only work have separate exits.',730,
 'Keep each ask in the requester’s words. Identify what must change, what must still work and what is out of scope.')
 node(139,148,222,70,'Original request','raw.md · A1, A2…')
 arr(251,183,282,183);node(413,148,259,70,'Check the scope','Needs product review?','ink')
 arr(544,183,636,183);text(590,170,'Yes',16,'green',700)
 node(804,148,331,70,'02–03   Intent and prototype','Complete task.md after review','green')
 arr(413,220,413,272);text(431,252,'No',16,'muted',600,'start')
 box(28,274,221,78,'Existing behavior','Inspect the application|and project rules','paper',18,16)
 arr(251,313,280,313);box(282,274,262,78,'Write the brief','task.md · ACs, exclusions,|regression checks and risk','paper')
 box(643,274,326,78,'Validate the brief','brief.mjs lint, then Business Analyst','paper')
 arr(545,313,641,313);arr(805,220,805,272)
 pathline('M805 353V372Q805 384 793 384H186Q174 384 174 396V419','ink',1.7,true)
 arr(500,384,500,419);pathline('M805 369V374Q805 384 815 384H816Q826 384 826 394V419','ink',1.7,true)
 ;[[174,'Direct','Every step light','Short plan → build → quick test','No wave ledger'],[500,'Feature wave','A change that needs stages','Plan → tests → build → verify','Each step on its own condition'],[826,'Test only','Existing product under test','Design → run → report','No product edits']].forEach(([cx,b,c,d,e],i)=>{
   node(cx,421,288,72,b,c,i===1?'green':'ink',19,16);arr(cx,494,cx,520);node(cx,522,288,71,d,e,'paper',17.5,16)
 })
 text(28,632,'Enterprise requires 02–03 for UI changes that are not direct. A fix restoring an existing rule can skip both.',18,'ink',400,'start')
 foot(663,'Brief review','Only direct skips the separate brief judge. New behavior goes to discovery first.')
 close()
}
route()
function intent(){
 open('2-intent','04','What problem are we solving?','Stage 02  /  Intent','Research the request against product sources, identify the user and entry point, resolve open questions and review intent independently before the first product decision.',713,
 'The shop wants free shipping on new orders. Does the threshold include shipping or only the items?')
 lane(28,143,257,388,'Research in order')
 const li=['Product pack and lessons','Original request','Code and existing tests','Product documentation','Running application','Previous decisions']
 li.forEach((s,i)=>{
   text(48,212+i*52,'0'+i,15,'burn',600,'start','mono')
   text(82,212+i*52,s,16.4,'ink',500,'start','sans',0,196)
   if(i<5)rule(47,232+i*52,265,232+i*52)
 })
 arr(286,191,335,191)
 node(466,156,260,69,'Record the facts','discovery.md · sources','paper')
 arr(466,226,466,293)
 node(466,295,260,80,'Locate the problem','Who is affected, when,|and on which screen?','ink')
 arr(466,376,466,428)
 node(466,430,260,76,'Resolve unknowns','Check alternatives and|open business questions','paper')
 pathline('M597 468H647Q659 468 659 456V203Q659 191 671 191H713','ink',1.7,true)
 node(842,156,256,69,'Write intent.md','Goal, scope and constraints','ink')
 arr(842,226,842,293)
 node(842,295,256,80,'Run phase-a.mjs lint','Check sources, gaps and|entry points','paper')
 arr(842,376,842,428)
 node(842,430,256,76,'Independent review','Business Analyst checks|the facts and omissions','paper')
 pathline('M842 508V539Q842 550 831 550H260Q249 550 249 561V573','ink',1.7,true)
 arr(746,550,746,573)
 node(249,575,442,73,'Enterprise   /   Gate 1','Product owner merges the intent PR','human',19,17)
 node(746,575,448,73,'Solo   /   Independent check','Lead records the decision and assumptions','green',19,17)
 foot(665,'On rejection','Revise the intent and review it again before moving to the prototype.')
 close()
}
intent()
function proto(){
 open('3-prototype','05','What did the prototype actually prove?','Stage 03  /  Concept and prototype','Generate a clickable prototype, explore reachable controls and capture each place at 1440 and 390. Reviewers decide usability and remaining UX questions. Resolve findings before the product decision.',727,
 'The prototype uses the product’s controls and example data. The working build is tested separately.')
 const x=[175,500,825]
 ;[['Rules and examples','req.md · R-1, R-2…'],['Screens and paths','storyboard.json'],['Generated prototype','prototype.html']].forEach(([t,s],i)=>{node(x[i],147,289,68,t,s,'ink',18.5,16.5);if(i)arr(x[i]-179,181,x[i]-146,181)})
 pathline('M825 216V229Q825 242 812 242H188Q175 242 175 255V273','ink',1.8,true)
 arr(500,242,500,273)
 pathline('M814 242H815Q825 242 825 252V273','ink',1.8,true)
 ;[['Interaction checks','Explore reachable controls,|screen targets and rule IDs.'],['Layout checks','Blank screens and side scroll|at 1440 and 390 px.'],['Product UX rules','Test patterns when present.|Flag checks needing judgment.']].forEach(([t,s],i)=>node(x[i],275,289,87,t,s,'paper',18,16.6))
 pathline('M175 363V376Q175 386 185 386H815Q825 386 825 376V363','ink')
 arr(500,363,500,405)
 node(500,407,647,73,'Independent reviewers inspect the concept and UX','Does the right content appear? Resolve each issue the automation left open.','ink',18.5,16.5)
 arr(500,481,500,505)
 node(500,507,647,52,'Rebuild, compare files and check the latest answer per UX rule','','paper',17.6)
 pathline('M500 560V565Q500 577 488 577H263Q251 577 251 589V597','ink',1.8,true)
 pathline('M500 563V565Q500 577 512 577H737Q749 577 749 589V597','ink',1.8,true)
 node(251,599,445,63,'Enterprise   /   Gate 2','The product owner tries the flow and merges the PR.','human',18,16.2)
 node(749,599,445,63,'Solo   /   Review passes','The lead logs the decision and states assumptions.','green',18,16.2)
 foot(676,'Limit','Visible text can be just a header. Check the actual screen content before approval.')
 close()
}
proto()
function plan(){
 open('4-plan','06','How the brief becomes a build plan','Stage 04  /  Auto','A request, an observable outcome and an existing obligation feed the spec and plan. The plan and its risks are checked before work begins.',720,
 'Every criterion gets a priority, a way to verify it and a stage. Existing behavior gets its own checks.')
 const X=[174,500,826],W=288
 ;[['A1   Request','Free shipping on new orders'],['AC-1   Required result','No fee from ₫500,000 in items'],['K-1   Keep working','Old invoices keep the original fee']].forEach(([u,v],i)=>node(X[i],152,W,73,u,v,'paper',18,16.4))
 pathline('M174 226V244Q174 254 184 254H816Q826 254 826 244V226','ink')
 arr(500,226,500,280)
 node(500,282,572,74,'plan.md   /   Reuse existing pricing logic','Define contracts, risks, rollback and the stage plan.','ink',19,17)
 pathline('M500 357V373Q500 383 490 383H184Q174 383 174 393V410','ink',1.8,true)
 arr(500,380,500,410)
 pathline('M500 372V373Q500 383 510 383H816Q826 383 826 393V410','ink',1.8,true)
 ;[['wave check-spec','Missing test or priority?','Stop before building.'],['Plan review','Enterprise checks every plan.','Solo: contracts, data, owners.'],['Risk checks','Flag sensitive paths and set','performance budgets if needed.']].forEach(([t,u,v],i)=>node(X[i],412,W,87,t,u+'|'+v,'paper',18,16.6))
 pathline('M174 500V518Q174 528 184 528H816Q826 528 826 518V500','ink');arr(500,500,500,551);
 node(500,553,558,68,'wave start   /   Begin the first eligible stage','An approved plan still needs owners and valid dependencies.','green',18,16.5)
 text(28,653,'Enterprise ties its review to the plan’s hash. A changed rule goes back to the product decision.',17.7,'ink',400,'start')
 foot(672,'Plan review','After two unsuccessful rounds, stop and report the open issues.')
 close()
}
plan()
function build(){
 open('5-build','07','Who can change which files?','Stage 05  /  Auto','The lead assigns one writer per file. Independent builders can work concurrently. A separate QA Engineer checks the resulting snapshot.',718,
 'Example assignments for a shipping rule. Each owner has separate files and stable dependencies.')
 const xx=[175,500,825]
 ;[['Lock shared contracts','API, types and data rules'],['Assign one owner per file','wave assign · inputs + writes'],['Write tasks and tests','P0 and fixes start with a failure']].forEach(([s,t],i)=>{node(xx[i],150,292,73,s,t,'ink',17.6,16);if(i<2)arr(xx[i]+147,186,xx[i+1]-148,186)})
 pathline('M825 224V239Q825 252 812 252H188Q175 252 175 265V284','ink',1.8,true)
 arr(500,252,500,284)
 pathline('M813 252H815Q825 252 825 262V284','ink',1.8,true)
 ;[['Frontend engineer','Cart and checkout','cart.tsx'],['Backend engineer','Threshold calculation','shipping.ts'],['Test engineer','Boundary and regression cases','shipping.spec.ts']].forEach(([s,t,file],i)=>{
   const x=xx[i];lane(x-146,286,292,140,'Owner 0'+(i+1));node(x,329,262,58,s,t,'paper',17,16);text(x,411,file,16,'muted',400,'middle','mono')
 })
 pathline('M175 427V444Q175 454 185 454H815Q825 454 825 444V427','ink')
 arr(500,428,500,480)
 node(500,482,602,76,'Combine the work and capture a snapshot','The same revision and environment go to CI, reviewers and the QA Engineer.','green',18,16.5)
 text(28,601,'Builders record tasks and evidence for the lead. A dependent stage waits until its prerequisite verifies.',17.8,'ink',400,'start')
 text(28,634,'File ownership controls writes. Reviewers report findings back to the lead and the engineer responsible.',17.8,'ink',400,'start')
 foot(665,'Limit','The CLI checks the written RED entry. It cannot prove the test ran before the fix.')
 close()
}
build()
function verify(){
 open('6-verify','08','Which checks can stop a handoff?','Stage 06  /  Auto','CI, review and independent audit use the same snapshot. Verify rejects stale or inadequate evidence. Close rechecks scope and QA, then records the handoff.',740,
 'Each code review belongs to one revision. Changed code or a new review round can invalidate earlier results.')
 const xx=[174,500,826]
 node(500,148,526,66,'wave snapshot   /   Identify the work under review','Declared files, inputs and the execution environment','ink',18,16.4)
 pathline('M174 266V248Q174 238 184 238H816Q826 238 826 248V266','ink')
 arr(500,215,500,265);for(const x of [174,826])arr(x,250,x,265)
 ;[['CI + critical flows','Run the integrated checks.','P0 normally needs E3.'],['Independent review','Review code on every stage.','Security or speed checks by risk.'],['Independent QA','Try each requirement and','the behaviors marked K-n.']].forEach(([t,u,v],i)=>{
    node(xx[i],267,290,89,t,u+'|'+v,'paper',18.5,16.6)
 })
 pathline('M174 357V368Q174 380 186 380H814Q826 380 826 368V357','ink');arr(500,357,500,404)
 node(500,406,355,69,'wave verify','Current reviews and evidence pass','ink',18,16)
 arr(321,440,250,440,'burn')
 node(139,406,218,69,'Failed check','Repair and verify again','hold',17,16)
 pathline('M678 441H721','green',1.8,true)
 node(848,406,250,69,'More stages?','Unlock eligible work','mint',18,16)
 arr(500,477,500,526);text(517,507,'All stages verified',16,'green',600,'start')
 node(500,528,356,74,'wave close','Recheck QA, scope, requests and K-n','green',18.5,16.6)
 node(150,528,245,74,'Build ID + QA','Recompute linked runs','paper',18,16)
 arr(274,565,320,565);arr(679,565,725,565,'green')
 node(849,528,244,74,'Technical handoff','Report + build ID','green',18,16.2)
 text(27,642,'Git changes need an owner or a reason tied to the file contents. With no Git baseline, report the limitation.',17.5,'ink',400,'start')
 foot(676,'Proof check','Missing K-n audit rows or failing linked QA can stop technical close.')
 close()
}
verify()
function qa(){
 open('qa','09','Desktop passed. Can the wave close?','Evidence  /  Acceptance testing','A controlled Chromium test passes desktop but fails on mobile in run 002. Run 001 is collected late and does not hide the failure. A new complete run passes both sizes.',716,
 'One critical test requires both viewports. Here the mobile list is deliberately shown in the wrong order.')
 const xp=[139,378,620,860]
 ;[['Design cases','testcases.yml'],['Register run','qa.mjs start + build ID'],['Run and collect','Browser or manual'],['Recompute','qa.mjs status --json']].forEach(([u,v],i)=>{node(xp[i],148,222,70,u,v,'ink',17.8,16.1);if(i<3)arr(xp[i]+112,183,xp[i+1]-113,183)})
 label(28,259,'Observed in Chromium','burn');text(971,259,'Feature wave  /  Both editions  /  Local test page',16.4,'muted',400,'end')
 const widths=[195,146,143,245,215],left=[28,223,369,512,757]
 ;['Registration','Desktop','Mobile','Collection order','Can close?'].forEach((s,i)=>label(left[i]+14,304,s,'muted','start',13))
 const rows=[
 ['001','Pass','Pass','Second · older run','No · 002 still fails'],
 ['002','Pass','Fail','First · latest run','No · blocked'],
 ['003','Pass','Pass','Third · new run','Yes · QA passes']]
 rows.forEach((r,j)=>{
   const y=321+j*57;
   rect(28,y,944,52,j===1?'peach':j===2?'mint':'panel',5)
   r.forEach((s,i)=>text(left[i]+14,y+33,s,17.6,i===2&&j===1||i===4&&j===1?'burn':j===2&&i===4?'green':'ink',i===0||i===4||i===2?600:400,'start','sans',0,widths[i]-18))
 })
 node(240,553,423,79,'Run 002 still counts','Collecting 001 late cannot erase a failure.','hold',18,16.5)
 arr(454,593,543,593,'green')
 node(759,553,423,79,'Run 003 passes both viewports','The wave can advance to a human trial.','green',18,16.5)
 text(28,522,'Runs are ordered by registration. A changed case requires a new run, even if its old screenshot still exists.',17.7,'ink',400,'start')
 foot(662,'Scope','Real Chromium and CLI. The test page, review decisions and replies were simulated.')
 close()
}
qa()
function repair(){
 open('repair','10','Where does a failed check go?','AUTO   /   Repair loop','Each failure has a stable ID and a category. The lead sends the issue to the right owner. Product fixes and missing environment or evidence have separate retry limits.',726,
 'Record the failure before the next attempt. Fix the cause, keep the original test expectation and verify again.')
 node(165,146,273,71,'A check fails','CI, review, QA or audit','ink')
 arr(303,181,360,181)
 node(500,146,276,71,'Log the failure','wave retry · stable issue ID','ink')
 arr(640,181,697,181)
 node(835,146,272,71,'Diagnose the cause','Route by failure class','ink')
 pathline('M835 218V231Q835 244 822 244H310Q298 244 298 256V269','ink',1.8,true)
 arr(798,244,798,269)
 lane(28,271,543,284,'Product and test repairs')
 lane(588,271,384,284,'Environment and evidence')
 const r=[['impl','The owner fixes code and reruns the check.'],['harness','Fix the test setup. Keep the product rule.'],['solution','Revise the spec and reopen dependent stages.'],['requirement','Revisit the brief and any affected approval.']]
 r.forEach(([t,u],i)=>{
  let y=323+i*44;rect(42,y,113,35,'ink',5);text(98,y+23,t,14.5,'white',600,'middle','mono');text(169,y+23,u,16.6,'ink',400,'start','sans',0,391)
 })
 text(299,534,'2 rounds by default, up to 4 with measured progress',16.5,'burn',600)
 node(780,323,352,75,'infra','Restore it. Not possible here: record|the limit (wave limit) and go on.','paper',18,16.5)
 node(780,410,352,75,'evidence','Rerun missing or stale checks on this build.','paper',18,16.5)
 text(780,534,'Separate budget of 3 retries',16.5,'burn',600)
 pathline('M300 556V568Q300 578 311 578H770Q780 578 780 568V556','ink')
 arr(300,578,300,602,'green');arr(780,578,780,602,'burn')
 node(300,604,542,65,'Resolved   →   Verify the affected stages again','Rerun critical flows and relevant regressions.','green',18,16.5)
 node(780,604,384,65,'Held   →   One more way, the lead decides','Fresh diagnosis first. Held again: a person.','hold',18,16.5)
 foot(683,'Early stop','The same failure twice without progress can stop work before the ceiling.')
 close()
}
repair()
function handoff(){
 open('uat','11','Technical close and human acceptance','After AUTO   /   Human trial','Technical close can leave limitations, exempt an internal change or make a build ready to try. A genuine user response records acceptance. A rejection returns the wave for repair and retest.',749,
 'Enterprise shares the invitation in a draft PR. Solo shares it in chat. Neither edition infers acceptance from a test.')
 const xx=[173,500,827]
 node(500,137,396,58,'wave close   /   Record the delivery','Build ID, evidence and any limits','ink',18,16.5)
 pathline('M173 238V226Q173 216 183 216H817Q827 216 827 226V238','ink')
 arr(500,196,500,239);arr(173,226,173,239);arr(827,226,827,239)
 node(173,241,289,81,'VERIFIED · limits','For example, E2 only, no Git|baseline or no demo steps.','paper',17.7,16.4)
 node(500,241,289,81,'READY_FOR_UAT','E3+ across stages, clean scope,|a demo and no open limits.','green',17.7,16.4)
 node(827,241,289,81,'CLOSED · UAT n/a','Internal work with no user flow.|Record the reason.','paper',17.7,16.4)
 arr(500,323,500,370)
 node(500,372,315,71,'You try the actual build','Use the ID and scenarios provided.','human',18,16)
 node(158,372,257,71,'No reply or no access','Acceptance stays open.','paper',17.5,16)
 arr(341,407,288,407)
 node(842,372,257,71,'Different ID supplied','Keep the reply as history.','paper',17.5,16)
 arr(659,407,711,407)
 pathline('M500 444V456Q500 467 489 467H259Q248 467 248 478V494','ink',1.8,true)
 pathline('M500 449V456Q500 467 511 467H740Q751 467 751 478V494','ink',1.8,true)
 node(248,496,439,78,'“It works”   →   ACCEPTED','The lead records your exact reply|for this build and delivery round.','mint',18,16.5)
 node(751,496,439,78,'“Still wrong”   →   OPEN','wave return reopens the affected work.|Recheck, close and invite a focused retest.','hold',18,16.5)
 rect(28,596,943,65,'panel',7)
 text(46,623,'STALE',16,'burn',700,'start','mono')
 text(147,623,'Changed delivery inputs or a later linked QA failure invalidate the handoff.',17.5,'ink',500,'start')
 text(147,647,'Reopen, fix and verify before asking anyone to try it again.',16.4,'muted',400,'start')
 foot(690,'Trust boundary','The CLI trusts quotes and can record one even on a limited or exempt build.')
 close()
}
handoff()
function trace(){
 open('trace','12','Follow one rule from request to evidence','Worked example   /   Existing product','A new spending threshold and an existing invoice rule are tracked separately from the brief through the plan, tests, independent audit and trial.',735,
 'Illustrative change for an existing shop. New orders get free shipping from ₫500,000. Never reprice an old order.')
 const left=367,right=772,rows=[
 ['01   Request','Offer free shipping on new orders','Keep finalized invoices unchanged'],
 ['02–03   Rule','Use the subtotal of a new order','Use the fee stored on the invoice'],
 ['04   Plan','AC-1   Check both sides of the threshold','K-1   Reopen an invoice created earlier'],
 ['05   Build','Apply the threshold at checkout','Leave saved order totals untouched'],
 ['06   Verify','₫499,000 → ₫15,000  /  ₫500,000 → ₫0','Old invoice still includes its ₫15,000 fee'],
 ['Human trial','Try both carts on the delivered build','Compare the old invoice with its original']]
 band(28,140,944,'Two checks','Each flows from the brief to the final build',true)
 node(left,193,391,50,'New behavior   /   AC-1','','ink',18);node(right,193,391,50,'Keep working   /   K-1','','ink',18)
 for(let i=0;i<6;i++){
   const y=264+62*i
   text(28,y+27,rows[i][0],16.5,'muted',600,'start','sans',0,139)
   for(const [c,k] of [[left,1],[right,2]]){
    arr(c,y-20,c,y-2,i===5?'burn':'muted');
    node(c,y,391,42,rows[i][k],'',i===5?'human':i===4?'mint':'paper',16.4)
   }
 }
 text(28,658,'The plan check needs a K-1 row with a check. Close needs the audit to record K-1 as MET.',18,'ink',400,'start')
 foot(682,'Coverage limit','The checks can only trace old behavior that the brief identified in the first place.')
 close()
}
trace()
function collaboration(){
 open('orchestration','13','How the lead divides the work','How a wave runs   /   Who works','The lead chooses how to execute each group of tasks. Coupled work stays together, whoever builds or tests is in the agent team, and so are researchers who need each other’s findings, and one workflow checks each built stage.',876,
 'You talk to the lead. For each piece of work it picks one of four ways to get it done.')
 node(500,143,457,65,'The lead looks at the work','Which parts can go on at once? Which must wait?','ink',18,16.5)
 const xs=[141,380,620,859]
 pathline('M141 263V242Q141 231 152 231H848Q859 231 859 242V263','ink')
 rule(500,209,500,231,'ink',1.7)
 for(const x of xs)arr(x,242-(x===380||x===620?11:0),x,263)
 ;[['lead','Lead alone','One bounded task|or tightly coupled files'],['sub','Subagent','One lookup or|one review: result back'],['team','Agent team','Whoever builds or tests,|and research across sources'],['flow','Workflow','A script starts the checkers|and challenges findings']].forEach(([k,t,s],i)=>{
  rect(xs[i]-112,265,224,128,'ink',6);mark(k,xs[i],290,'white',1.2)
  text(xs[i],328,t,18,'white',600);lines(xs[i],351,s,14.6,'#dad8ce',19,400,'middle','sans',212);arr(xs[i],394,xs[i],416)
 })
 ;[['writes the documents','plans, decides, asks|the person, commits'],['Review and advice','Business Analyst|Solution Architect|UX Designer'],['Research, build, test','Researcher|Backend Engineer|Frontend Engineer|Mobile Engineer|DevOps Engineer|Software Engineer|Test Engineer'],['Stage check','Code Reviewer|QA Engineer|Security Engineer|(if the plan names|a security risk)']].forEach(([t,s],i)=>{
  rect(xs[i]-112,418,224,218,'white',6,i===2?'muted':'stroke',1.35,i===2)
  text(xs[i],444,t,15.6,'ink',600)
  const gap=s.split('|').length>6?22.6:23.5
  s.split('|').forEach((w,k)=>JOBS[w]?text(xs[i]-80,470+k*gap,w,14.2,'ink',400,'start','sans',0,210):text(xs[i],470+k*23.5,w,14.6,'muted',400,'middle','sans',0,212))
 })
 text(xs[2],627,'picked by the plan',13.6,'burn',600)
 pathline('M141 637V647Q141 657 153 657H847Q859 657 859 647V637','ink');rule(380,637,380,657,'ink',1.7);rule(620,637,620,657,'ink',1.7)
 arr(500,658,500,678)
 node(500,680,624,72,'Progress is written to files','Close the session, and the next one goes on from there.','green',18.3,16.5)
 text(28,790,'Whoever reviews is a fresh agent: it did not write or propose what it reads.',16.4,'muted',400,'start','sans',0,944)
 foot(820,'Fallback','Without agent teams or workflows the same agents run as plain subagents.')
 close()
}
collaboration()
// What a closed session keeps and loses, and how the wave goes on.
function resumed(){
 open('resume','19','What a closed session keeps','How a wave runs   /   Resume','A closed session ends the agent team. Code, ticked tasks, handoffs, reviews and the ledger stay on disk. The memory of each member and agreements nobody wrote down are lost. wave resume sorts the builders into done, unfinished, waiting and to repair, and prints the next command.',560,'The agent team ends with the session. The wave goes on from the files.')
 box(28,140,560,104,'Stays on disk','Code, ticked tasks, handoffs, reviews, the ledger|and agreements written into a handoff','green',19,16.5)
 box(612,140,360,104,'Is lost','What each member remembered|and agreements nobody wrote down','paper',19,16.5)
 mark('team',640,164,'burn')
 arr(308,244,308,276)
 text(326,266,'read by a script, not from memory',16,'muted',400,'start')
 box(28,279,944,62,'wave resume','Names every builder, the open findings and the files changed after the last note.','ink',19,16.5)
 mark('script',62,310,'white',1.15)
 const xs=[141,380,620,859]
 for(let x of xs)arr(x,341,x,373)
 ;[['Done','Not started again'],['Unfinished','A replacement goes on|from the next open task'],['Waiting','The lead settles|what it waits for'],['To repair','A replacement gets|the findings to fix']].forEach(([t,s],i)=>node(xs[i],375,224,92,t,s,i==0?'mint':'paper',18,16.2))
 foot(496,'Next','When everyone has handed over, the stage is checked again.')
 close()
}
resumed()
// How the documents before the build rest on each other, and where they are locked.
function chain(){
 open('chain','20','How the files hold each other','How a wave runs   /   Documents','raw.md, needs.md and decisions.md feed intent.md. Gate 1 freezes it. req.md is built from the frozen intent, storyboard.json from req.md, and a script generates prototype.html. Gate 2 approves req.md and prototype.html together. task.md and spec.md are built from those two.',716,'Each level is built from the one above. After each gate, the next file names exactly what was approved.')
 const xs=[178,500,822]
 ;[['raw.md','The request, as you gave it'],['needs.md','The request made clear, with sources'],['decisions.md','Answers and choices, word for word']].forEach(([a,b],i)=>{node(xs[i],140,300,70,a,b,'paper',18,16);arr(xs[i],210,xs[i],234)})
 box(28,237,944,62,'intent.md','The problem, the goal and the journey. Every fact cites a line above.','ink',19,16.5)
 arr(500,299,500,323)
 box(28,326,944,50,'Gate 1   /   the intent is approved and frozen','','human',18)
 arr(178,376,178,412);text(196,399,'fingerprint of intent.md',15.5,'muted',400,'start')
 ;[['req.md','Screens, rules and states,|each with its source'],['storyboard.json','The same screens and rules|on real controls'],['prototype.html','Generated by a script,|never edited by hand']].forEach(([a,b],i)=>node(xs[i],415,276,88,a,b,'ink',18,16))
 arr(317,459,359,459);arr(639,459,681,459)
 arr(178,503,178,527);arr(822,503,822,527)
 box(28,530,944,50,'Gate 2   /   req.md and prototype.html are approved together','','human',18)
 arr(500,580,500,606);text(518,599,'fingerprints of both',15.5,'muted',400,'start')
 text(500,630,'task.md and spec/spec.md: the build starts here',17.5,'green',600)
 foot(652,'Feedback','Enters at the highest file it touches and goes down from there.')
 close()
}
chain()
/** Where a request goes: done directly, or a wave. */
function routes(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise',W=125,X=[211,339,467,595,723,851],c=i=>X[i]+W/2-3
 open('routes-'+ed,'21'+(solo?' S':' E'),'How big is this feature?','Get started   /   '+E,'Every request goes through intent, prototype, plan, build, test and hand-over. Four counts from the code say how deep each step goes: what the feature adds, what it changes, how many places it reaches, and who loses what when it is wrong.',640,'Counted from the code, once the request is clear. Each count says which steps need more.')
 ;['Intent','Prototype','Plan','Build','Test','Hand over'].forEach((s,i)=>{box(X[i],134,W-6,40,s,'','ink',16,14);if(i<5)arr(X[i]+W-5,154,X[i+1]-1,154)})
 const row=(y,name,sub,fill,cells)=>{text(28,y+27,name,17,'ink',700,'start');sub.split('|').forEach((s,k)=>text(28,y+46+k*17,s,14,'muted',400,'start'))
  cells.forEach((s,i)=>{rect(X[i],y,W-6,66,s?fill:'fade',6);if(s){const q=s.split('|');q.forEach((v,k)=>text(c(i),y+(q.length>1?29:38)+k*19,v,14.2,'ink'))}})}
 row(188,'Small on all four','one box, one column,|one fault','mint',['five lines','screen before|and after','ten lines','one agent','quick test|on the real app','what changed,|what was tried'])
 row(284,'Adds a lot','new screens, steps,|tables, rules','peach',['intent.md','page to|click through','spec, data,|tasks','more builders','a case for|each new flow',''])
 row(358,'Changes a lot','flows and rules|that run today','peach',['who gets what|that is different','the old screens|with the change','rules it breaks','','the old flows|once more','what is different|from today'])
 row(432,'Reaches far','other screens,|programs, teams','peach',['','','the contract|first','one builder|per program','every place|that uses it',''])
 row(506,'Hurts when wrong','money, stored data,|access, privacy','peach',['who decides','','the way back','','limits, roles,|old data','what to|watch'])
 text(28,276,'A count is big: add what its row says.',14.5,'burn',600,'start')
 foot(592,'Example','A search box adds 1 box, changes 0 flows, reaches 1 screen, nobody loses anything: all small.')
 close()
}
routes(false);routes(true)
/** Which screens get a prototype: only those the product has no example of. */
function draworbuild(){
 open('draw-or-build','22','Draw it first, or build it directly?','Flow 2   /   Both editions','For every screen of req.md the lead looks up five parts in the help pages, the code and the running program. All five found: the screen is built directly from those places. One missing: that screen is drawn in the prototype. Both ways meet at Gate 2.',648,'Not how big or how new a screen is counts, but whether the product shows it somewhere already.')
 box(28,140,250,64,'Every screen in req.md','new ones too','ink',18,15.5)
 run('M278 172H312')
 rect(316,140,656,200,'panel',8)
 mark('lead',340,168,'burn',.85);text(362,174,'Does the product have this already?',18,'ink',700,'start')
 text(954,174,'help pages  →  code  →  running program',14.6,'muted',400,'end')
 ;[['Layout','the same regions, for the same kind of job'],['Controls','every button, field, table, message'],['Way of working','what a click does, when it checks and saves'],['In, out and back','what is lost when somebody leaves half-way'],['States','empty, error, many rows, "in use" or only "chosen"']].forEach(([t,s],i)=>{
  const y=204+i*28;add('<circle cx="341" cy="'+(y-5)+'" r="3.4" fill="'+C.burn+'"/>');text(362,y,t,16,'ink',600,'start');text(512,y,s,15,'muted',400,'start','sans',0,440)})
 box(28,232,250,64,'lint req','each place it cites is there','paper',17,15);mark('script',52,250,'ink',.7)
 run('M312 264H282','muted',true)
 run('M472 340V398','green');run('M812 340V398','burn')
 text(488,376,'all five found',15.5,'green',700,'start');text(828,376,'one is missing',15.5,'burn',700,'start')
 box(316,402,312,92,'Build it directly','the builder gets the places|and a fixed set of instructions','green',18.5,15.5)
 box(652,402,320,92,'Draw that screen','prototype.html, to click through','hold',18.5,15.5)
 text(28,424,'Turns out a part is missing',14.8,'muted',600,'start');text(28,444,'after all? The builder says so,',14.8,'muted',400,'start');text(28,464,'and that part is drawn.',14.8,'muted',400,'start')
 run('M472 494V528','ink');run('M812 494V528','ink')
 box(316,532,656,50,'Gate 2   /   click what is new, see the real screen the others follow','','human',17)
 foot(600,'Tried on','38 screens of five earlier waves: 15 needed no drawing.')
 close()
}
draworbuild()
// One figure per flow: who writes, which script refuses, which independent agent challenges, and the way back.
function contest(id,no,title,cat,desc,lead,c){
 const top=204,hh=c.who.length>1?108:92,ry=top+hh+86,rp=46,h=ry+c.rows.length*rp+176+(c.note?26:0)
 open(id,no,title,cat,desc,h,lead)
 shift(-44)
 ;[['Writes',28],['Script refuses',360],[c.third??'Independent agent challenges',692]].forEach(([s,x])=>label(x,190,s,'muted','start',13))
 box(28,top,270,hh,c.author[0],c.author[1],'ink',18,15.5)
 box(360,top,270,hh,c.script[0],c.script[1],'paper',18,15.5)
 if(!titled(c.author[0]))mark(c.by??'lead',49,top+19,'white',.85);mark('script',375,top+14,'ink',.7)
 const k=c.who.length,g=6,bh=(hh-g*(k-1))/k
 c.who.forEach(([a,b],i)=>box(692,top+i*(bh+g),280,bh,a,b,'hold',k>1?15.5:17,k>1?13.5:15.5))
 c.who.forEach(([q],i)=>{if(!titled(q))mark('sub',714,top+i*(bh+g)+17,'burn',.8)}) // a job title brings its own robot
 arr(300,top+hh/2,356,top+hh/2);arr(632,top+hh/2,688,top+hh/2)
 const ly=top+hh+28
 pathline('M832 '+(top+hh+2)+'V'+(ly-8)+'Q832 '+ly+' 824 '+ly+'H171Q163 '+ly+' 163 '+(ly-8)+'V'+(top+hh+4),'burn',1.8,true,true)
 const bw=wide(c.back,16.5,true)+44;rect(498-bw/2,ly-14,bw,28,'p',0);text(498,ly+6,c.back,16.5,'burn',600)
 label(28,ry-12,c.heads?.[0]??'What it tries to prove wrong','muted','start',13);label(512,ry-12,c.heads?.[1]??'Sent back when','muted','start',13)
 c.rows.forEach(([a,b],i)=>{const y=ry+i*rp;rect(28,y,460,rp-7,'fade',5);text(42,y+25,a,16.2,'ink',400,'start','sans',0,436);arr(490,y+19,508,y+19,'burn');rect(512,y,460,rp-7,'peach',5);text(526,y+25,b,16.2,'ink',400,'start','sans',0,436)})
 const gy=ry+c.rows.length*rp+26
 arr(500,gy-28,500,gy-3)
 box(28,gy,944,64,c.gate[0],c.gate[1],c.gate[2],18,15.5)
 if(c.gate[2]!=='mint')mark(c.gate[2]==='human'?'person':c.by?'script':'sub',62,gy+32,c.gate[2]==='human'?'ink':'white',1.15)
 foot(gy+82,c.foot[0],c.foot[1])
 if(c.note)text(970,gy+140,c.note,15.5,'light',400,'end','sans',0,944) // what is done only sometimes: pale, outside the flow
 close()
}
function contests(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise',S=solo?' S':' E'
 const stop=solo?'A blocker still open after the last round stops the work.':'A blocker still open after the last round is shown to the product owner.'
 contest('challenge-1-intent-'+ed,'C1'+S,'How intent.md is challenged','Flow 1  /  '+E,
  'The lead writes intent.md, scripts check research and form, an independent reviewer tries to prove it wrong, blockers go back, then Gate 1.',
  'The reviewer starts with a fresh context. It gets the files, not the conversation.',
  {author:['Lead','researches, then writes|intent.md'],script:['lint discovery, lint intent','sources, ten areas,|search behind each question'],who:[['Business Analyst','opens the sources and searches|for answers of its own']],
   back:'Blocker: fix the file, check the change. At most 2 more rounds.',
   rows:[['Is every point of the request in it?','A point was dropped'],['Is the problem only the solution in other words?','The real problem is missing'],['Would this still be true with another solution?','It describes a solution: that is for req.md'],['Does the cited line really say this?','The source is missing or says otherwise'],['Can I answer the open question myself?','The answer was there to be found'],['Is there a better place for this change?','The person is somewhere else at that moment']],
   gate:solo?['Gate 1   /   passed when the script and the reviewer pass','Recorded in decisions.md. The intent is then frozen.','green']:['Gate 1   /   the product owner merges the pull request','Two fresh agents have read it first, to see if it is clear. Then it is frozen.','human'],foot:['Limit',stop]})
 contest('challenge-2-req-'+ed,'C2'+S,'How req.md is challenged','Flow 2  /  '+E,
  'The lead writes req.md from the frozen intent, a script checks sources, an independent reviewer tries to prove each rule wrong, blockers go back.',
  'The requirement is challenged together with the prototype, before anyone approves it.',
  {author:['Lead','compares options, then writes|screens, rules and states'],script:['lint req','every rule has a source,|no number decided alone'],who:[['Business Analyst','opens each source and|walks each path']],
   back:'Blocker: change req.md first, check the change. At most 2 more rounds.',
   rows:[['Does the source say what the rule says?','A rule goes further than its source'],['How does the product work today?','A rule breaks it and nobody decided that'],['Did the agent decide this on its own?','Money, limits, rights or wording had no owner'],['What happens on error and on the way back?','A path or state is missing'],['Is every decision of the intent still here?','A decision or question was silently dropped']],
   gate:['Next   /   the prototype shows the same rules on real screens','req.md and prototype.html go to Gate 2 together.','mint'],foot:['Limit',stop]})
 contest('challenge-3-prototype-'+ed,'C3'+S,'How prototype.html is challenged','Flow 2  /  '+E,
  'A script generates the prototype, another clicks every state, a UX designer and the business analyst challenge it separately, blockers go back, then Gate 2.',
  'A program clicks through it, then two agents judge it separately.',
  {author:['Lead','draws the screens;|a script generates the page'],script:['proto-check, lint concept','clicks every state, compares|it with req.md'],who:[['UX Designer','against the real screens'],['Business Analyst','against the rules']],
   back:'Blocker: req.md if it is a rule, then the drawing, then a new page.',
   rows:[['Does it look and work like the product today?','A pattern of the product is broken without reason'],['Can people read and use every screen?','Text is cut or unreadable, a step is broken'],['Can I reach every rule and state by clicking?','A dead end, or a rule shown nowhere'],['Did I open every screenshot I judge?','One was not opened: no pass for that screen'],['Is this the version I reviewed?','The page changed after the review']],
   gate:solo?['Gate 2   /   passed when the scripts and both reviewers pass','Recorded in decisions.md. The build starts.','green']:['Gate 2   /   the product owner clicks through it and merges','Policy owners answer their concerns. An open blocker needs a written reason.','human'],foot:['Limit','At most 2 more rounds. '+(solo?'An open blocker then stops the work.':'Open findings are then shown at the gate.')]})
 // The build is challenged at three moments, not one.
 open('challenge-4-build-'+ed,'C4'+S,'How the build is challenged','Flow 3  /  '+E,'Three challenges: the plan before any code, the plan against what was approved, and every built stage. Findings of the stage reviewers are themselves challenged. Failures go back to the owner of the files.',952,
  'Three moments: before any code, against what was approved, and after every stage.')
 shift(-44)
 const row=(y,h,l,a,s,w,v,k,j,slot)=>{label(28,y-11,l,'burn','start',13);box(28,y,214,h,a[0],a[1],'ink',17,14.5);arr(244,y+h/2,270,y+h/2);box(274,y,214,h,s[0],s[1],'paper',16.5,14.5);arr(490,y+h/2,516,y+h/2);box(520,y,452,h,w[0],w[1],'hold',17,15);text(972,y+h+22,v,15.5,'muted',400,'end','sans',0,944)
  if(slot)rect(33,y+5,204,h-10,'none',5,'sg',1.4,true)
  mark(k,49+(slot?4:0),y+19+(slot?4:0),'white',.85);mark('script',293,y+17,'ink',.8);if(j!=='sub')mark(j,542,y+18,'burn',.85)}
 row(206,88,solo?'1  Is the plan sound?  When it carries risk':'1  Is the plan sound?  Every wave',['Lead','plan.md, tasks.md'],['wave check-spec','every criterion has a check'],['Solution Architect','Reads it as the engineer who must build it without asking.|At most 5 blockers, each with evidence and the smallest fix.'],'2 rounds, then a last check that answers only: fixed or not fixed.','lead','sub')
 row(352,88,'2  Is it still what was approved?  Every wave',['Lead','spec.md, plan.md'],['lint spec','every rule is there, none new'],['Business Analyst','Marks every rule: same, narrowed, widened, changed or missing.|Looks for behaviour that nobody approved.'],'Anything but “same” is corrected in the plan, or the build may not start.','lead','sub')
 row(498,88,'3  Does the stage work?  Every stage',['Build team','code, and for a key rule|a check that failed first'],['Automatic tests','types, lint, unit tests'],['Code Reviewer  ·  QA Engineer','One script starts both; the QA Engineer runs the real app.|Security Engineer joins when the plan names the risk.'],'Each report names the exact build it looked at.','team','flow',true)
 arr(600,590,600,646)
 box(520,650,452,82,'Second look: is the finding itself right?','A second Code Reviewer tries to refute each blocking finding.|Only a line of code that proves it wrong removes the finding.','hold',17,15)
 mark('flow',542,668,'burn',.85)
 arr(516,691,490,691);box(274,650,214,82,'wave verify','a program decides,|not an agent','paper',16.5,14.5)
 mark('script',293,667,'ink',.8)
 pathline('M272 691H145Q135 691 135 681V590','burn',1.8,true,true);text(40,714,'Fails: back to the',15.5,'burn',600,'start');text(40,734,'owner of the files',15.5,'burn',600,'start')
 arr(381,734,381,774)
 box(28,778,944,64,'Next stage, then close','The QA Engineer’s own observations are not put to a vote: it saw them in the running app.','green',18,15.5)
 foot(868,'Limit','2 repair rounds, up to 4 while it measurably improves. Then a new approach.')
 close()
}
contests(true);contests(false)
function contestQa(){
 contest('challenge-5-qa','C5','How the tests are challenged','Flow 4  /  Both editions',
  'One Test Engineer writes cases from the approved rules, a script checks coverage, then the same agent uses the running app freely and runs the cases. A defect goes to the builder and is tested again. A QA Engineer reviews the cases only when a wrong one would cost money, data or access.',
  'A test that cannot fail proves nothing. So every case has to answer these questions.',
  {by:'team',author:['Test Engineer','cases from the approved|rules, never from the code'],script:['qa.mjs lint','every rule covered, a reason|when there are many cases'],who:[['Test Engineer','the same agent uses the app|freely, then runs the cases']],third:'The running app answers',
   back:'The app shows a rule that no case covers: a case is added.',heads:['What every case has to answer','Changed or dropped when'],
   rows:[['Which wrong build does only this case catch?','None: the case is folded or dropped'],['Where does the expected result come from?','It was copied from what the code does'],['Would two people reach the same verdict?','The expected result is vague'],['Does the check only read back its own data?','It would pass on a broken product'],['Who else uses the code that changed?','An affected screen or caller has no case'],['What about old data, other roles, limits?','Only the happy path is tested'],['Does each reported defect have its own check?','A check goes red for something else too']],
   gate:['Run on the real app   /   a script computes the result','Defect: reproduced twice, repaired by the builder, tested again together with what the repair touches.','green'],
   foot:['Finished','All key cases pass on the final build, at every listed screen size.'],
   note:'Only when a wrong case would cost money, data or access: a QA Engineer reviews the cases first.'})
}
contestQa()
function boundary(){
 open('auto-boundary','01B','Where AUTO starts and stops','Feature Wave  /  Enterprise + Solo','Enterprise requires two product decisions for changed behavior. An eligible non-UI fix skips them. Solo has independent checks throughout. The human trial comes after technical close in all three routes.',632,
 'In AUTO, agents plan, build, check and repair within the agreed scope. A person still tries the delivered build.')
 const cx=[82,224,366,508,650,792,925]
 
 const draw=(y,t,sub,route)=>{
   text(28,y,t,22,'ink',700,'start','serif',-.1)
   text(972,y,sub,16.2,'muted',400,'end')
   const cy=y+54
   const list=route===0?[['Intake','Scope'],['Gate 1','Approve goal'],['Gate 2','Approve flow'],['Plan','Spec'],['Build','Code + tests'],['Verify','Tests + close'],['You','Try it']]:route===1?[['Intake','Scope'],null,null,['Plan','Spec'],['Build','Code + tests'],['Verify','Tests + close'],['You','Try it']]:[['Intake','Scope'],['Intent','AI review'],['Prototype','AI review'],['Plan','Spec'],['Build','Code + tests'],['Verify','Tests + close'],['You','Try it']]
   const widths=[107,121,126,106,114,114,94],auto=route===2?0:3
   const l=cx[auto]-widths[auto]/2,r=cx[5]+widths[5]/2
   for(let i=0;i<7;i++){
     if(!list[i])continue
     let tone=i===6||route===0&&(i===1||i===2)?'human':i>=auto?'green':'ink'
     node(cx[i],cy-31,widths[i],62,...list[i],tone,17.6,15.4)
     if(i<6&&!(route===1&&i===0))arr(cx[i]+widths[i]/2+1,cy,cx[i+1]-widths[i+1]/2-2,cy,'ink')
   }
   if(route===1){arr(139,cy,452,cy,'muted',true);rect(192,cy-17,208,34,'p',5);text(296,cy+6,'Skip intent and prototype',16.3,'muted',600)}
   pathline('M'+l+' '+(cy+39)+'v4q0 6 6 6H'+(r-6)+'q6 0 6-6v-4','green',1.55)
   rect((l+r)/2-102,cy+35,204,28,'p',0)
   label((l+r)/2,cy+54,route===2?'Auto  /  Intake to close':'Auto  /  Plan to close','green','middle',13.3)
 }
 draw(166,'Enterprise   /   New business rule','The product owner merges two PRs.',0)
 draw(304,'Enterprise   /   Non-UI fix for a known rule','Both product approvals are skipped.',1)
 draw(442,'Solo   /   New business rule','Independent agents review both decisions.',2)
 rule(28,578,971,578)
 rect(28,599,14,14,'green',3);text(52,612,'AUTO',16,'green',700,'start')
 rect(142,599,14,14,'terra',3);text(166,612,'Human action',16,'ink',500,'start')
 text(970,612,'If a check fails, repair and verify again. Record acceptance only after a human reply.',16.5,'ink',400,'end')
 close()
}
boundary()
function evidence(){
 open('evidence','14','How much does a passing check prove?','Evidence  /  Policy defaults','Evidence levels range from a claim through tests on real data and the target environment. The default for critical flows is E3. The script checks the record and an independent auditor examines the underlying run.',704,
 'Use the strongest level supported by the run. The QA Engineer compares the stated level with the trace.')
 ;[['E0','Claim only','An agent says the behavior works.'],['E1','Static or unit checks','Read the code, lint it or exercise isolated units with test doubles.'],['E2','Integration','Run the real handler or service. External dependencies may be simulated.'],['E3','Running application','Use a real end-to-end path with representative data in a safe environment.'],['E4','Target environment','Observe the behavior in the target environment, such as staging.']].forEach(([lv,title,sub],i)=>{
   let y=144+i*77
   rect(28,y,944,67,i===3?'mint':'panel',6)
   rect(39,y+10,57,47,i>=3?'green':'ink',6)
   text(67.5,y+40,lv,18,'white',700,'middle','mono')
   text(114,y+40,title,18.3,'ink',600,'start')
   text(339,y+40,sub,16.7,'ink',400,'start','sans',0,618)
 })
 node(247,553,437,75,'P0 default   /   E3 or above','The critical path runs in the actual app.','green',18,16.3)
 node(749,553,443,75,'Exception   /   Lower level with a reason','Report the limit while the stage remains below E3.','paper',18,16.3)
 foot(651,'Data','Representative synthetic records are allowed. A mocked application path is below E3.')
 close()
}
evidence()
function identity(){
 open('identity','15','Is this the revision that passed review?','Evidence  /  Revision history','A plan review points to the specification. Each stage has a snapshot. A build ID combines verified stages with the brief and spec. Git scope is checked separately.',707,
 'Three identifiers answer different questions. Changing a file may require new evidence before the wave can close.')
 const data=[
 ['01   Enterprise','Spec hash','Which plan did the reviewer read?','The review cites the hash of spec.md.','A later edit needs a dated change entry or another review.'],
 ['02   Each stage','Snapshot','Which code did the reviewers check?','Stage inputs and the environment identify the review target.','A changed file or a later round can force verification again.'],
 ['03   Whole wave','Build ID','Which build did QA and the user try?','Combine the wave, brief, spec and verified stage records.','Register QA before execution and identify the build in the invitation.']]
 data.forEach(([l,h,q,a,b],i)=>{
   const y=144+129*i
   node(163,y,269,95,h,l,'ink',20,16)
   arr(299,y+47,353,y+47)
   rect(355,y,616,95,'panel',7)
   text(374,y+26,q,18.2,'ink',600,'start')
   lines(374,y+54,[a,b],16.6,'muted',22,400,'start','sans',574)
   if(i<2)arr(163,y+96,163,y+127)
 })
 rect(28,550,944,75,'mint',7)
 text(47,578,'Separate Git scope check',18.5,'green',600,'start')
 text(47,605,'Declare changed files or record a content-bound reason for excluding them. Review untracked files too.',17.3,'ink',400,'start')
 foot(652,'Limit','Build ID alone does not prove every changed file was declared or every test was run.')
 close()
}
identity()
function checks(){
 open('qa-rules','16','What makes a QA run eligible?','Evidence  /  QA exit criteria','Three groups of checks cover test definitions, execution and product defects. All groups must pass for the current build. Pending runs, stale reports and missing test points are blockers.',715,
 'A report is a view of the results. At close, the wave asks the QA script to recalculate the verdict for this build.')
 const cols=[
 ['01   Coverage',[['Every requirement','At least one ready test'],['Every required viewport','Last run covers each test point'],['Current definitions','Edited cases need a fresh run']]],
 ['02   Test results',[['P0   ·   Critical','100% pass, including required|negative or security coverage'],['P1   ·   High priority','At least 95% pass'],['Critical browser paths','No console or HTTP 5xx errors']]],
 ['03   Defects and proof',[['Severity 1 and 2','No open defects'],['Severity 3 and 4','Deferral needs recorded consent'],['Pass evidence','Notes or evidence for each pass.|Referenced files must exist.']]]]
 ;[175,500,825].forEach((x,i)=>{
   const[t,r]=cols[i];lane(x-146,145,292,326,t)
   r.forEach(([u,v],j)=>node(x,192+j*91,269,77,u,v,'paper',17,15.8))
 })
 pathline('M175 472V488Q175 498 185 498H815Q825 498 825 488V472','ink')
 arr(500,472,500,522)
 node(500,524,760,69,'Only complete records for this build qualify','Collect all registered runs or abort with a reason. Regenerate any supplied report for the final run.','green',18.3,16.2)
 text(28,632,'Every wave needs a passing final run on its build. Each stage first passes its own P0 cases as a smoke.',17.6,'ink',400,'start')
 foot(659,'Failure','Fix the cause and run the affected scenarios again. A stale HTML report cannot pass.')
 close()
}
checks()
function roles(){
 open('roles','17','Which specialists take part?','Orchestration  /  Role directory','The lead selects from 13 roles for research, review, engineering and testing. The selected team depends on the scope.',600,
 'Thirteen job titles, one clear job each. A single wave uses only the roles it needs.')
 node(500,139,524,69,'Lead   /   Scope, delegate and record decisions','The lead stays in the main session and owns the ledger.','ink',18,16)
 const data=[
 ['Analyse',['Researcher','Business Analyst','Solution Architect','UX Designer']],
 ['Build',BUILDERS],
 ['Check a stage',['Code Reviewer','QA Engineer','Security Engineer']],
 ['Test',['Test Engineer']]]
 pathline('M141 260V241Q141 230 152 230H848Q859 230 859 241V260','ink');rule(500,209,500,230,'ink',1.7)
 ;[141,380,620,859].forEach((x,i)=>{
   const[t,items]=data[i];arr(x,i===0||i===3?241:230,x,260)
   lane(x-112,262,224,212,t,i>1)
   items.forEach((s,j)=>text(x-84,322+j*32,s,15.4,'ink',500,'start','sans',0,190))
 })
 text(28,503,'A different agent reviews the work. The QA Engineer checks the result against the criteria and the original request.',17.6,'ink',400,'start')
 foot(530,'Source','The Researcher is the general-purpose agent of Claude Code. The other 12 are files of this package.')
 close()
}
roles()
function newproof(){
 open('prototype-proof','18','A visible header can hide a missing result','Browser check   /   Both editions','In a local Chromium example, the invoice body is hidden on mobile. The default text check flags a blank page but allows the same missing result if a shared header remains visible.',691,
 'We hid the invoice total at 390 px. Only the last variant kept a visible shared header. These are schematic views.')
 const xx=[178,500,822]
 ;['Desktop · 1440 px','Mobile · 390 px','Mobile · 390 px'].forEach((s,i)=>{
  const x=xx[i]
  label(x,171,s,'muted','middle',14)
  rect(x-144,190,288,231,'panel',9)
  const w=i===0?249:138, left=x-w/2
  rect(left,207,w,197,'white',7,'stroke',1.3)
  rect(left,208,w,29,'ink',6)
  for(let a=0;a<3;a++)rect(left+10+a*10,220,5,5,'white',2.5)
  if(i===2){rect(left+1,238,w-2,33,'grey',0);text(x,260,'Order history',14.5,'ink',600)}
  if(i===0){
   text(x-101,275,'Invoice total',16.6,'muted',400,'start')
   text(x-101,311,'₫215,000',27,'ink',700,'start')
   rule(x-101,339,x+101,339,'stroke',1.2)
  }
 })
 node(178,440,288,63,'Visible total','Text check passes','green',18,16)
 node(500,440,288,63,'No visible content','Text check blocks the flow','hold',18,16)
 node(822,440,288,63,'Header only','Text check still passes','hold',18,16)
 text(29,547,'The script detects visible text. The reviewer needs to verify that the expected value itself is visible.',18,'ink',400,'start')
 text(29,582,'The blank-screen check runs at both widths, with or without saved screenshots.',17.7,'ink',400,'start')
 foot(626,'Evidence','Controlled Chromium run with a sample invoice. No customer data or real approval.')
 close()
}
newproof()

// How a wave runs: for each part, the files a step reads (left) and writes (right), and the check on what it writes.
// A row: reads · step · who does it (symbol, names) · writes · who checks it (symbol, how) · true when the plan of the wave decides who · true for a side step most waves skip.
function fileflow(id,no,title,cat,desc,lead,rows,gate,after){
 const top=200,pitch=90,more=r=>r[7]?6:r[8]?19:0,extra=rows.reduce((s,r)=>s+more(r),0),h=top+rows.length*pitch+extra+(gate?96:0)+86
 let below=0
 open(id,no,title,cat,desc,h,lead)
 shift(-44)
 label(28,188,'Reads','muted');label(278,188,'Step  ·  who does it','muted');label(652,188,'Writes  ·  checked by','muted')
 const mono=s=>/[./<]/.test(s.split(/[ ,]/)[0])
 rows.forEach(([reads,step,kind,who,writes,by,chk,slot,side],i)=>{
  const add=more(rows[i]),y=top+i*pitch+below,rh=76+add,m=y+rh/2
  below+=add
  rect(28,y,218,rh,'fade',6,'stroke',1.1)
  const rl=reads.split('|'),ry=m-(rl.length-1)*11+5
  rl.forEach((r,k)=>text(40,ry+k*22,r,mono(r)?13:14,'muted',400,'start',mono(r)?'mono':'sans',0,198))
  arr(248,m,274,m)
  if(side)rect(278,y,342,rh,'none',6,'stroke',1.4,true);else rect(278,y,342,rh,'ink',6)
  if(slot)rect(340,y+6,274,rh-12,'none',5,'sg',1.4,true)
  mark(kind,306,m,side?'light':'white',1.12);if(!slot)pathline('M334 '+(y+12)+'V'+(y+rh-12),side?'stroke':'muted',1)
  const wl=who.split('|'),bots=wl.filter(w=>titled(w,'start')).length,lead=bots>1?23:19,sy=m-(slot?2:wl.length)*lead/2+(bots>1?6:4)
  text(350,sy,step,16.6,side?'muted':'white',600,'start','sans',0,258)
  if(slot)BUILDERS.forEach((j,k)=>{const x=350+(k%3)*88,Y=sy+22+Math.floor(k/3)*19;badge(j,x+7,Y-4.6,8.6);text(x+20,Y,j.split(' ')[0],13,'#dad8ce',400,'start','sans',0,67)})
  else wl.forEach((w,k)=>text(350,sy+21+k*lead,w,14,side?'light':'#dad8ce',400,'start','sans',0,258))
  arr(622,m,648,m)
  rect(652,y,320,rh,'white',6,'stroke',1.3,true)
  const ol=writes.split('|'),cy=m-ol.length*10.5+5
  ol.forEach((w,j)=>text(666,cy+j*21,w,mono(w)?13.6:14.6,'ink',600,'start',mono(w)?'mono':'sans',0,296))
  const ky=cy+ol.length*21
  const job=by==='sub'&&titled(chk,'start')
  if(job);else if(by)mark(by,674,ky-5,'green',.62);else text(668,ky,'✓',13.8,'green',600,'start')
  text(job?664:690,ky,chk,13.8,'green',600,'start','sans',0,280)
 })
 let y=top+rows.length*pitch+extra+2
 if(gate){box(28,y,944,62,gate[0],gate[1],gate[2],18,15.5);mark(gate[2]==='human'?'person':'sub',62,y+31,gate[2]==='human'?'ink':'white',1.15);y+=84}
 foot(y-6,after[0],after[1])
 close()
}
function fileflows(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise',S=solo?' S':' E'
 fileflow('files-1-intent-'+ed,'W1'+S,'Intent: which files it reads and writes','How a wave runs  /  '+E,
  'Record the request, make it clear by putting it into today\'s program, look for gaps, answer the open points, write intent.md with the few questions that are left, stop once for them and pass Gate 1.',
  'Folders as in a wave started with 5.3 (wave paths SLUG prints them). Older waves keep flat files.',
  [['the request, images|earlier messages','Record the request','lead','the lead alone','intent/raw.md',null,'who it is for, at what moment'],
   ['intent/raw.md, decisions|wiki, code, running app','Make the request clear','team','Researcher|or the lead: a case, tried in the app','intent/needs.md','script','lint needs: case, source, what breaks'],
   ['intent/needs.md|help, pack, earlier waves','Look for gaps','lead','ten areas, lessons, screens','intent/needs.md|intent/discovery.md, ref/','script','lint discovery: 10 areas, unknowns'],
   ['needs.md, discovery.md|the same researchers again','Answer the open points','lead','a source says it, or|something points to one answer','intent/discovery.md, decisions.md','script','lint: how each open point ended'],
   ['needs.md, discovery.md|decisions.md','Write the intent','lead','the lead alone, with the few|questions nothing answers','intent/intent.md','sub','Business Analyst, after lint'],
   ...(solo?[['the page, all questions at once','Questions left? One stop','person','you, whenever you come back','intent/decisions.md','script','lint: nothing is asked twice',false,true]]:[])],
  solo?['Gate 1   /   independent reviewer passes intent.md','The intent is then frozen: a new goal is a new request.','green']
      :['Gate 1   /   the product owner merges the intent PR','The intent is then frozen: a new goal is a new request.','human'],
  ['Next','req.md and the prototype are built from the approved intent.md.'])
 fileflow('files-2-concept-'+ed,'W2'+S,'Requirement and prototype: what the product will do','How a wave runs  /  '+E,
  'Write req.md, look up which screens the product has every part of already, draw the others with Claude Design or on real controls, generate prototype.html, review both and pass Gate 2.',
  'req.md says what the product does, at the depth a prototype needs. Never how it is built.',
  [['intent.md, needs.md|decisions.md, UX patterns','Write the requirement','lead','options, screens, rules, states','concept/req.md','script','lint req: sources, no trap lost'],
   ['help pages, code|the running program','Look up what exists','lead','each screen: five parts','concept/req.md','script','lint req: each cited place is there'],
   ['concept/req.md|design system, or controls','Draw the other screens','lead','Claude Design, or a script\'s draft','canvas/, places/, storyboard.json',null,'every screen, link, rule, state'],
   ['concept/storyboard.json','Generate the prototype','script','proto-gen, never by hand','concept/prototype.html','script','proto-check clicks every state'],
   ['req.md, prototype.html|discovery.md','Two independent reviews','sub','UX Designer|Business Analyst','evidence/review/*.md','script','lint concept: reviews match the files']],
  solo?['Gate 2   /   reviewers pass req.md and the prototype','Feedback changes req.md first, then the canvas or storyboard, then a new prototype.','green']
      :['Gate 2   /   the product owner tries the prototype and merges','Feedback changes req.md first, then the canvas or storyboard, then a new prototype.','human'],
  ['Next','The build starts from the approved req.md and prototype.html.'])
 fileflow('files-3-build-'+ed,'W3'+S,'Build: from the approved concept to a verified build','How a wave runs  /  '+E,
  'Detail every approved rule in spec.md, plan, split into tasks, check them against the intent, design the test cases, build in parallel groups, verify on the real build, then close.',
  'Automatic after Gate 2: the lead looks things up and decides; what is left for a person goes out as a card with options.',
  [['req.md, prototype.html|code, living spec','Detail every rule','lead','behaviour spec','spec/spec.md|spec/checklists/requirements.md','script','lint spec: every rule, every screen'],
   ['spec/spec.md, task.md|plan/research/','Plan the build','lead','contracts, stages, screens of each','plan/plan.md','sub',solo?'Solution Architect, for a risky plan':'Solution Architect, on every plan'],
   ['plan/plan.md|spec/spec.md','Split into tasks','lead','[P] = no shared file','plan/tasks.md','script','check-spec: owned files, no clash'],
   ['task.md, req.md|spec.md, plan.md','Check against the intent','sub','Business Analyst','evidence/review/fidelity-r<n>.md','script','start refuses on any drift'],
   ['plan.md, spec.md|prototype.html','Design the test cases','team','Test Engineer|while the build runs','.qa/<slug>/testcases.yml|.qa/<slug>/walks.json','script','qa.mjs lint: every rule has a case'],
   ['plan/tasks.md, BRIEF.md','Build team','team','','product code, unit tests|build/handoff/, build/tasks/','script','a failing check first for each P0',true],
   ['the running build|.qa/<slug>/testcases.yml','Stage check','flow','Code Reviewer, QA Engineer|Security Engineer, for a risk','evidence/  (read INDEX.md first)|.qa/<slug>/runs/  (smoke)','script','wave verify: P0 cases, screens'],
   ['.qa/<slug>/testcases.yml|the finished build','Final run','team','Test Engineer','.qa/<slug>/report.html','script','qa.mjs: result from the runs'],
   ['all of the above','Retro and close','lead','the lead alone','retro.md, report.md|living spec','script','wave close: final run on this build']],
  ['A person tries the build','Only their own words accept or return it.','human'],
  ['Limit','Scripts check form and sources. Reviewers and the QA Engineer judge whether the content is right.'])
}
fileflows(false);fileflows(true)

fileflow('files-4-lessons','W4','Lessons: what a wave learns and how the next one uses it','How a wave runs  /  Both editions',
 'At the start a wave reads the product pack lessons that apply. During the wave each event is written down and explained when it happens. At the end the retro turns the events into lessons and writes them back to the pack.',
 'The pack is the product’s knowledge folder: ~/.claude/packs/<product>/ or the one named in discovery.md.',
 [['<pack>/lessons.md|intent/raw.md','Find the lessons that apply','lead','start · phase-a.mjs lessons','intent/discovery.md',null,'each marked applies or outdated'],
  ['capabilities.md, ux.md|glossary.md, living spec','Use the product knowledge','lead','research, req.md, reviews','sources cited in|discovery.md, req.md, spec.md','script','lint: cited lines must exist'],
  ['the ledger: repairs, limits,|returns, decisions','Write down each event','script','when it happens|the lead adds the cause','retro.md  (events)','script','start and verify wait for the cause'],
  ['retro.md|the evidence files','Draw lessons','lead','significant, valid, applicable','retro.md  (ADD, EDIT, CONFIRM,|OUTDATE, SKILL, NONE)',null,'one line: situation → what to do'],
  ['retro.md|discovery.md verdicts','Write them to the pack','script','phase-a.mjs lessons apply','<pack>/lessons.md|<pack>/lessons-archive.md',null,'no duplicates; stale rows archived'],
  ['spec/spec.md|the approved rules','Update the living spec','script','living-spec.mjs merge, at close','specs/<domain>/spec.md',null,'refuses an unknown or stale rule id']],
 null,
 ['Skill','A skill defect goes to report.md. The skill changes only when it shows on two products.'])

// How a wave runs, overview: the steps in order, the two gates, and the main file each step leaves.
// Who works in each step, without a word: the way the badges stand is the way the work runs, and so do the lines between them.
// Under the lead: subagents, the line runs out with the job and back with the answer. Ring: a team, messages go round. Under the script: a workflow, one way only.
const SMALL=9.5
/** A line between two who work together, in the colour of the one it belongs to. `kind`: ask (out and back) or say (one way). */
function link(d,job,kind){
 add('<path d="'+d+'" fill="none" stroke="'+pale(HUE[job])+'" stroke-width="1.8"/><path class="'+kind+'" d="'+d+'" fill="none" stroke="'+HUE[job]+'" stroke-width="1.8"/>')
}
/** The line from one point to another, short of both by `a` and `b`. */
const span=(x,y,X,Y,a,b)=>{const l=Math.hypot(X-x,Y-y),u=(X-x)/l,v=(Y-y)/l;return 'M'+n(x+u*a)+' '+n(y+v*a)+'L'+n(X-u*b)+' '+n(Y-v*b)}
/** One or two subagents beside the lead. */
function beside(cx,cy,jobs){
 const one=jobs.length===1,L=one?cx-27:cx,to=one?[cx+27]:[cx-52,cx+52]
 jobs.forEach((j,i)=>link(span(L,cy,to[i],cy,14,12),j,'ask'))
 mark('lead',L,cy+1,'light',.85);jobs.forEach((j,i)=>badge(j,to[i],cy,SMALL))
}
/** A team of two beside the lead: they write to each other, there and back. `other`: a subagent on the lead's other side. */
function pair(cx,cy,job,other){
 const [a,b,L]=other?[-62,-26,16]:[-42,-6,38]
 link('M'+n(cx+a+4)+' '+n(cy-10)+'Q'+n(cx+(a+b)/2)+' '+n(cy-21)+' '+n(cx+b-4)+' '+n(cy-10),job,'say');link('M'+n(cx+b-4)+' '+n(cy+12)+'Q'+n(cx+(a+b)/2)+' '+n(cy+21)+' '+n(cx+a+4)+' '+n(cy+12),job,'say')
 link(span(cx+L,cy,cx+b,cy,14,12),job,'ask');if(other)link(span(cx+L,cy,cx+62,cy,14,12),other,'ask')
 mark('lead',cx+L,cy+1,'light',.85);badge(job,cx+a,cy,SMALL);badge(job,cx+b,cy,SMALL);if(other)badge(other,cx+62,cy,SMALL)
}
/** More subagents, in a row under the lead. */
function under(cx,cy,jobs){
 const x=i=>cx+(i-(jobs.length-1)/2)*32,Y=cy+27
 jobs.forEach((j,i)=>link(span(cx,cy-27,x(i),Y,17,13),j,'ask'))
 mark('lead',cx,cy-31,'light',.9);jobs.forEach((j,i)=>badge(j,x(i),Y,SMALL))
}
function ring(cx,cy,jobs,rx=56,ry=33){
 const at=i=>{const q=(-90+360*i/jobs.length)*Math.PI/180;return [cx+rx*Math.cos(q),cy+ry*Math.sin(q)]}
 jobs.forEach((j,i)=>{const [x,y]=at(i),[X,Y]=at(i+1);link('M'+n(x)+' '+n(y)+'A'+rx+' '+ry+' 0 0 1 '+n(X)+' '+n(Y),j,'say')})
 mark('team',cx,cy+1,'light',.95)
 jobs.forEach((j,i)=>{const [x,y]=at(i);badge(j,x,y,SMALL)})
}
function fan(cx,cy){
 const all=[['Code Reviewer',-46],['QA Engineer',0],['Security Engineer',46]]
 all.forEach(([j,d])=>{link(span(cx,cy-39,cx+d,cy-2,d?16:9,13),j,'say');link(span(cx+d,cy-2,cx,cy+37,13,d?15:12),j,'say')})
 mark('flow',cx,cy-39,'light',.85);all.forEach(([j,d])=>badge(j,cx+d,cy-2,SMALL));badge('Code Reviewer',cx,cy+37,SMALL)
}
function waveOverview(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise',R='Business Analyst',U='UX Designer'
 open('files-0-overview-'+ed,'W0'+(solo?' S':' E'),'How a wave runs, and who works in each step','How a wave runs  /  '+E,
  'Before code: intent, then requirement and prototype, each passing a gate. The intent step first makes the request clear in needs.md, with the program of today running, and then writes intent.md from it. After Gate 2: behaviour spec, plan, tasks and test cases, build, verify and close run automatically. Small badges under each step show who works in it: the lead alone, subagents beside or under the lead, two researchers who write to each other, the build team of five engineers as a ring, the stage check as a script that starts three checkers and then a second look. The lines run the way the work goes: from step to step, out from the lead to the subagents and back, round the build team, and from the script through its checkers.',908,
  solo?'Independent reviewers pass both gates. You answer only business questions research cannot settle.'
      :'The product owner approves both gates. Everything after Gate 2 is automatic.')
 shift(-124)
 add(RUN)
 const X=[113,306.5,500,693.5,887],W=162,g=solo?'green':'human'
 const step=(cx,y,t,u,tone,ph,who,file)=>{
  const l=cx-W/2,human=tone==='human'
  rect(l,y,W,54,human?'terra':tone,6);text(cx,y+23,t,18,human?'ink':'white',600);text(cx,y+43,u,14.2,human?'ink':'#dad8ce',400,'middle','sans',0,W-10)
  who(cx,y+54+ph/2)
  if(file){rect(l,y+54+ph,W,44,'white',6,'stroke',1.2,true);const f=file.split('|');lines(cx,y+54+ph+(f.length===1?27:18),file,13.6,'ink',17,600,'middle','mono',W-10)}
 }
 const person=(x,y)=>mark('person',x,y,'light',.85),lead=(x,y)=>mark('lead',x,y+1,'light',.85)
 const pass=(...jobs)=>(x,y)=>jobs.forEach((j,i)=>badge(j,x+(i-(jobs.length-1)/2)*28,y,SMALL))
 const helped=(...jobs)=>(x,y)=>beside(x,y,jobs)
 label(28,268,'Before code','muted')
 ;[['Request','your words','ink',person,'intent/raw.md'],
   ['Intent','clarify, then ask once','ink',(x,y)=>pair(x,y,'Researcher',solo?null:R),'needs.md|intent.md'],
   ['Gate 1',solo?'reviewer passes':'PO merges',g,solo?pass(R):person,null],
   ['Requirement','rules, screens, flow','ink',solo?lead:helped(R,U),'req.md|prototype.html'],
   ['Gate 2',solo?'reviewers pass':'PO tries and merges',g,solo?pass(R,U):person,null]]
 .forEach(([t,u,tone,who,file],i)=>{step(X[i],308,t,u,tone,36,who,file);if(i<4)run('M'+(X[i]+W/2+1)+' 335H'+(X[i+1]-W/2-2))})
 run('M887 402V442Q887 454 875 454H125Q113 454 113 466V471','green')
 rect(16,474,968,264,'mint',10)
 label(28,500,'Auto   /   after Gate 2','green')
 ;[['Spec','each rule in detail','ink',lead,'spec/spec.md'],
   ['Plan','approach, tasks, tests','ink',(x,y)=>under(x,y,['Solution Architect',R,'Test Engineer','Researcher']),'plan.md|testcases.yml'],
   ['Build','each owns their files','ink',(x,y)=>ring(x,y+2,BUILDERS),'product code'],
   ['Verify','on the running build','ink',fan,'evidence/'],
   ['Close','final test, lessons','green',helped('Test Engineer'),'retro.md|report.md']]
 .forEach(([t,u,tone,who,file],i)=>{step(X[i],516,t,u,tone,100,who,file);if(i<4)run('M'+(X[i]+W/2+1)+' 543H'+(X[i+1]-W/2-2),'green')})
 // repair loop Verify -> Build, drawn above the row
 run('M693.5 516V498Q693.5 490 685 490H508Q500 490 500 498V514','burn',true)
 rect(526,479,142,20,'mint',0);text(597,494,'failed check → repair',13.5,'burn',600)
 run('M887 716V754')
 box(408,756,564,54,'A person tries the build','Only their own words accept or return it.','human',18,15);mark('person',440,783,'ink',.95)
 run('M850 716V737Q850 744 843 744H225Q218 744 218 750V754','green',true)
 box(28,756,360,54,'Product knowledge (pack)','lessons.md, living spec: read by the next wave','mint',17,14)
 foot(834,'When needed',solo?'Solution Architect and Security Engineer join when the plan carries a risk.':'Researcher for an open question about the code; Security Engineer when the plan names a risk.')
 close()
}
waveOverview(false);waveOverview(true)

key()

// The pictures of README.vi.md: the same drawings with the words of tools/figures.vi.txt.
function vietnamese(ids){
 const titles=new Set(Object.values(JSON.parse(fs.readFileSync(path.join(root,'base/skills/feature-wave/roles.json'),'utf8'))).map(r=>r.title)),words=new Map(),out=path.join(assets,'vi'),missing=[]
 for(const l of fs.readFileSync(path.join(__dirname,'figures.vi.txt'),'utf8').split('\n')){
  if(!l.trim()||l.startsWith('#'))continue
  const at=l.includes(' == ')?l.lastIndexOf(' == '):l.indexOf(' = ');words.set(l.slice(0,at),l.slice(at+(l.includes(' == ')?4:3)))
 }
 const plain=s=>s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
 const code=s=>/^[\w.\/<>*, -]+$/.test(s)&&/[._\/-]/.test(s)&&!/[a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(s)||/^(lint \w+|wave \w+|lint \w+, lint \w+|proto-check, lint concept|qa\.mjs lint)$/.test(s)
 const tr=s=>{if(!s.trim()||s.split(/, |  ·  /).every(w=>titles.has(w)))return s;if(words.has(s))return words.get(s);if(/^FIGURE /.test(s))return s.replace('FIGURE','HÌNH');if(!code(s))missing.push(s);return s}
 fs.mkdirSync(out,{recursive:true})
 for(const id of ids){
  const s=fs.readFileSync(path.join(assets,id+'.svg'),'utf8')
   .replace(/(<text [^>]*>)(.*?)(<\/text>)/g,(_,o,w,c)=>o+clean(tr(plain(w)))+c)
   .replace(/(<title id="title">)(.*?)(<\/title>)/,(_,o,w,c)=>o+clean(tr(plain(w)))+c)
   .replace(/\n<desc id="description">.*?<\/desc>/,'').replace('aria-labelledby="title description"','aria-labelledby="title" lang="vi"')
  fs.writeFileSync(path.join(out,id+'.svg'),s)
 }
 if(missing.length)throw new Error('No Vietnamese in tools/figures.vi.txt for:\n'+[...new Set(missing)].join('\n'))
}
vietnamese(['key','routes-enterprise','files-0-overview-enterprise','chain','files-1-intent-enterprise','challenge-1-intent-enterprise','files-2-concept-enterprise','challenge-2-req-enterprise','challenge-3-prototype-enterprise','draw-or-build','files-3-build-enterprise','challenge-4-build-enterprise','orchestration','resume','challenge-5-qa'])

if(process.env.FW_WRITE_INDEX)fs.writeFileSync(path.join(root,'figures.json'),JSON.stringify(figs,null,2))
