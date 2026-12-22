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
function text(x,y,s,size=18,col='ink',weight=400,align='middle',font='sans',track=0,max=0){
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
function close(){add('</svg>');fs.writeFileSync(assets+'/'+f.id+'.svg',a.join('\n')+'\n')}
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
 box(643,274,326,78,'Validate the brief','brief.mjs lint + brief-judge where due','paper')
 arr(545,313,641,313);arr(805,220,805,272)
 pathline('M805 353V372Q805 384 793 384H186Q174 384 174 396V419','ink',1.7,true)
 arr(500,384,500,419);pathline('M805 369V374Q805 384 815 384H816Q826 384 826 394V419','ink',1.7,true)
 ;[[174,'Direct','Small, reversible, local','Failing test, then the fix','No wave ledger'],[500,'Feature wave','A change that needs stages','Plan → tests → build → verify','Each step on its own condition'],[826,'Test only','Existing product under test','Design → run → report','No product edits']].forEach(([cx,b,c,d,e],i)=>{
   node(cx,421,288,72,b,c,i===1?'green':'ink',19,16);arr(cx,494,cx,520);node(cx,522,288,71,d,e,'paper',17.5,16)
 })
 text(28,632,'Enterprise requires 02–03 for UI changes. A non-UI fix restoring an existing rule can skip both.',18,'ink',400,'start')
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
 node(842,430,256,76,'Independent review','intent-reviewer checks|the facts and omissions','paper')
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
 open('5-build','07','Who can change which files?','Stage 05  /  Auto','The lead assigns one writer per file. Independent builders can work concurrently. A separate auditor checks the resulting snapshot.',718,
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
 node(500,482,602,76,'Combine the work and capture a snapshot','The same revision and environment go to CI, reviewers and the auditor.','green',18,16.5)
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
 ;[['CI + critical flows','Run the integrated checks.','P0 normally needs E3.'],['Independent review','Review code on every stage.','Security or speed checks by risk.'],['Independent audit','Try each requirement and','the behaviors marked K-n.']].forEach(([t,u,v],i)=>{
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
 open('orchestration','13','How the lead divides the work','Inside AUTO   /   Orchestration','The lead chooses how to execute each group of tasks. Coupled work stays together, two or more builders form an agent team, and one workflow checks each built stage.',717,
 'One lead updates the ledger. The choice of workers depends on the task, the risk and the available runtime.')
 node(500,143,457,65,'wave route   /   Choose a work group','Count independent items, then check dependencies.','ink',18,16.5)
 let xs=[141,380,620,859];
 pathline('M141 263V242Q141 231 152 231H848Q859 231 859 242V263','ink')
 rule(500,209,500,231,'ink',1.7)
 for(let x of xs)arr(x,242-(x===380||x===620?11:0),x,263)
 ;[['Lead alone','One bounded task|or tightly coupled files','One writer handles|the sequence.'],['Agent team','Two or more builders|each with own files','They settle interfaces|with each other.'],['Subagent','One builder, a lookup|or research','Fresh context,|one result back.'],['Workflow','The check of a stage|never product code','Review, audit, then|challenge the findings.']].forEach(([t,s,d],i)=>{
    const x=xs[i];node(x,265,224,92,t,s,'ink',18,16.2);arr(x,358,x,385);node(x,387,224,72,d,'','paper',16.5)
 })
 pathline('M141 460V474Q141 486 153 486H847Q859 486 859 474V460','ink');rule(380,460,380,486,'ink',1.7);rule(620,460,620,486,'ink',1.7)
 arr(500,487,500,515)
 node(500,517,624,72,'The wave folder keeps who does what','A closed session ends the team. wave resume shows who stopped where.','green',18.3,16.5)
 text(28,631,'Without agent teams or workflows the same missions go to plain subagents.',17.2,'ink',400,'start')
 foot(662,'Role selection','Choose specialists as needed. A separate auditor checks product-code changes.')
 close()
}
collaboration()
// What a closed session keeps and loses, and how the wave goes on.
function resumed(){
 open('resume','19','What a closed session keeps','How a wave runs   /   Resume','A closed session ends the agent team. Code, ticked tasks, handoffs, reviews and the ledger stay on disk. The memory of each member and agreements nobody wrote down are lost. wave resume sorts the builders into done, unfinished, waiting and to repair, and prints the next command.',560,'The agent team ends with the session. The wave goes on from the files.')
 box(28,140,560,104,'Stays on disk','Code, ticked tasks, handoffs, reviews, the ledger|and agreements written into a handoff','green',19,16.5)
 box(612,140,360,104,'Is lost','What each member remembered|and agreements nobody wrote down','paper',19,16.5)
 arr(308,244,308,276)
 text(326,266,'read by a script, not from memory',16,'muted',400,'start')
 box(28,279,944,62,'wave resume','Names every builder, the open findings and the files changed after the last note.','ink',19,16.5)
 const xs=[141,380,620,859]
 for(let x of xs)arr(x,341,x,373)
 ;[['Done','Not started again'],['Unfinished','A replacement goes on|from the next open task'],['Waiting','The lead settles|what it waits for'],['To repair','A replacement gets|the findings to fix']].forEach(([t,s],i)=>node(xs[i],375,224,92,t,s,i==0?'mint':'paper',18,16.2))
 foot(496,'Next','When everyone has handed over, the stage is checked again.')
 close()
}
resumed()
// How the documents before the build rest on each other, and where they are locked.
function chain(){
 open('chain','20','How the files hold each other','How a wave runs   /   Documents','raw.md, discovery.md and decisions.md feed intent.md. Gate 1 freezes it. req.md is built from the frozen intent, storyboard.json from req.md, and a script generates prototype.html. Gate 2 approves req.md and prototype.html together. task.md and spec.md are built from those two.',716,'Each level is built from the one above. After each gate, the next file names exactly what was approved.')
 const xs=[178,500,822]
 ;[['raw.md','The request, as you gave it'],['discovery.md','Facts, each with its source'],['decisions.md','Answers and choices, word for word']].forEach(([a,b],i)=>{node(xs[i],140,300,70,a,b,'paper',18,16);arr(xs[i],210,xs[i],234)})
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
// One figure per flow: who writes, which script refuses, which independent agent challenges, and the way back.
function contest(id,no,title,cat,desc,lead,c){
 const top=156,hh=c.who.length>1?108:88,ry=top+hh+86,rp=46,h=ry+c.rows.length*rp+176
 open(id,no,title,cat,desc,h,lead)
 ;[['Writes',28],['Script refuses',360],['Independent agent challenges',692]].forEach(([s,x])=>label(x,145,s,'muted','start',13))
 box(28,top,270,hh,c.author[0],c.author[1],'ink',18,15.5)
 box(360,top,270,hh,c.script[0],c.script[1],'paper',18,15.5)
 const k=c.who.length,g=6,bh=(hh-g*(k-1))/k
 c.who.forEach(([a,b],i)=>box(692,top+i*(bh+g),280,bh,a,b,'hold',k>1?15.5:18,k>1?13.5:15.5))
 arr(300,top+hh/2,356,top+hh/2);arr(632,top+hh/2,688,top+hh/2)
 const ly=top+hh+28
 pathline('M832 '+(top+hh+2)+'V'+(ly-8)+'Q832 '+ly+' 824 '+ly+'H171Q163 '+ly+' 163 '+(ly-8)+'V'+(top+hh+4),'burn',1.8,true,true)
 rect(498-c.back.length*4.15,ly-14,c.back.length*8.3,28,'p',0);text(498,ly+6,c.back,16.5,'burn',600)
 label(28,ry-12,'What it tries to prove wrong','muted','start',13);label(512,ry-12,'Sent back when','muted','start',13)
 c.rows.forEach(([a,b],i)=>{const y=ry+i*rp;rect(28,y,460,rp-7,'fade',5);text(42,y+25,a,16.2,'ink',400,'start','sans',0,436);arr(490,y+19,508,y+19,'burn');rect(512,y,460,rp-7,'peach',5);text(526,y+25,b,16.2,'ink',400,'start','sans',0,436)})
 const gy=ry+c.rows.length*rp+26
 arr(500,gy-28,500,gy-3)
 box(28,gy,944,64,c.gate[0],c.gate[1],c.gate[2],18,15.5)
 foot(gy+82,c.foot[0],c.foot[1])
 close()
}
function contests(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise',S=solo?' S':' E'
 const stop=solo?'A blocker still open after the last round stops the work.':'A blocker still open after the last round is shown to the product owner.'
 contest('challenge-1-intent-'+ed,'C1'+S,'How intent.md is challenged','Flow 1  /  '+E,
  'The lead writes intent.md, scripts check research and form, an independent reviewer tries to prove it wrong, blockers go back, then Gate 1.',
  'The reviewer starts with a fresh context. It gets the files, not the conversation.',
  {author:['Lead','researches, then writes|intent.md'],script:['lint discovery, lint intent','sources, ten areas,|search behind each question'],who:[['Requirements reviewer','opens the sources and searches|for answers of its own']],
   back:'Blocker: fix the file, check the change. At most 2 more rounds.',
   rows:[['Is every point of the request in it?','A point was dropped'],['Is the problem only the solution in other words?','The real problem is missing'],['Does the cited line really say this?','The source is missing or says otherwise'],['Can I answer the open question myself?','The answer was there to be found'],['Is there a better place for this change?','The person is somewhere else at that moment']],
   gate:solo?['Gate 1   /   passed when the script and the reviewer pass','Recorded in decisions.md. The intent is then frozen.','green']:['Gate 1   /   the product owner merges the pull request','The review is attached. The intent is then frozen.','human'],foot:['Limit',stop]})
 contest('challenge-2-req-'+ed,'C2'+S,'How req.md is challenged','Flow 2  /  '+E,
  'The lead writes req.md from the frozen intent, a script checks sources, an independent reviewer tries to prove each rule wrong, blockers go back.',
  'The requirement is challenged together with the prototype, before anyone approves it.',
  {author:['Lead','compares options, then writes|screens, rules and states'],script:['lint req','every rule has a source,|no number decided alone'],who:[['Requirements reviewer','opens each source and|walks each path']],
   back:'Blocker: change req.md first, check the change. At most 2 more rounds.',
   rows:[['Does the source say what the rule says?','A rule goes further than its source'],['How does the product work today?','A rule breaks it and nobody decided that'],['Did the agent decide this on its own?','Money, limits, rights or wording had no owner'],['What happens on error and on the way back?','A path or state is missing'],['Is every decision of the intent still here?','A decision or question was silently dropped']],
   gate:['Next   /   the prototype shows the same rules on real screens','req.md and prototype.html go to Gate 2 together.','mint'],foot:['Limit',stop]})
 contest('challenge-3-prototype-'+ed,'C3'+S,'How prototype.html is challenged','Flow 2  /  '+E,
  'A script generates the prototype, another clicks every state, a UX reviewer and the requirements reviewer challenge it separately, blockers go back, then Gate 2.',
  'A program clicks through it, then two agents judge it separately.',
  {author:['Lead','draws the screens;|a script generates the page'],script:['proto-check, lint concept','clicks every state, compares|it with req.md'],who:[['UX reviewer','against the real screens'],['Requirements reviewer','against the rules']],
   back:'Blocker: req.md if it is a rule, then the drawing, then a new page.',
   rows:[['Does it look and work like the product today?','A pattern of the product is broken without reason'],['Can people read and use every screen?','Text is cut or unreadable, a step is broken'],['Can I reach every rule and state by clicking?','A dead end, or a rule shown nowhere'],['Did I open every screenshot I judge?','One was not opened: no pass for that screen'],['Is this the version I reviewed?','The page changed after the review']],
   gate:solo?['Gate 2   /   passed when the scripts and both reviewers pass','Recorded in decisions.md. The build starts.','green']:['Gate 2   /   the product owner clicks through it and merges','Policy owners answer their concerns. An open blocker needs a written reason.','human'],foot:['Limit','At most 2 more rounds. '+(solo?'An open blocker then stops the work.':'Open findings are then shown at the gate.')]})
 // The build is challenged at three moments, not one.
 open('challenge-4-build-'+ed,'C4'+S,'How the build is challenged','Flow 3  /  '+E,'Three challenges: the plan before any code, the plan against what was approved, and every built stage. Findings of the stage reviewers are themselves challenged. Failures go back to the owner of the files.',900,
  'Three moments: before any code, against what was approved, and after every stage.')
 const row=(y,h,l,a,s,w,v)=>{label(28,y-11,l,'burn','start',13);box(28,y,214,h,a[0],a[1],'ink',17,14.5);arr(244,y+h/2,270,y+h/2);box(274,y,214,h,s[0],s[1],'paper',16.5,14.5);arr(490,y+h/2,516,y+h/2);box(520,y,452,h,w[0],w[1],'hold',17,15);text(972,y+h+22,v,15.5,'muted',400,'end','sans',0,944)}
 row(160,88,solo?'1  Is the plan sound?  When it carries risk':'1  Is the plan sound?  Every wave',['Lead','plan.md, tasks.md'],['wave check-spec','every criterion has a check'],['Architecture reviewer','Reads it as the engineer who must build it without asking.|At most 5 blockers, each with evidence and the smallest fix.'],'2 rounds, then a last check that answers only: fixed or not fixed.')
 row(304,88,'2  Is it still what was approved?  Every wave',['Lead','spec.md, plan.md'],['lint spec','every rule is there, none new'],['Requirements reviewer','Marks every rule: same, narrowed, widened, changed or missing.|Looks for behaviour that nobody approved.'],'Anything but “same” is corrected in the plan, or the build may not start.')
 row(448,88,'3  Does the stage work?  Every stage',['Builder','code, and for a key rule|a check that failed first'],['Automatic tests','types, lint, unit tests'],['Three checkers on the same build','Code reviewer  ·  Auditor who runs the real app|Security engineer when the plan names the risk'],'Each report names the exact build it looked at.')
 arr(600,540,600,596)
 box(520,600,452,82,'Second look: is the finding itself right?','Another agent tries to refute each blocking finding from the|code. Only a line that proves it wrong removes the finding.','hold',17,15)
 arr(516,641,490,641);box(274,600,214,82,'wave verify','a program decides,|not an agent','paper',16.5,14.5)
 pathline('M272 641H145Q135 641 135 631V540','burn',1.8,true,true);text(40,664,'Fails: back to the',15.5,'burn',600,'start');text(40,684,'owner of the files',15.5,'burn',600,'start')
 arr(381,684,381,724)
 box(28,728,944,64,'Next stage, then close','The auditor’s own observations are not put to a vote: it saw them in the running app.','green',18,15.5)
 foot(818,'Limit','2 repair rounds, up to 4 while it measurably improves. Then a new approach.')
 close()
}
contests(true);contests(false)
function contestQa(){
 contest('challenge-5-qa','C5','How the tests are challenged','Flow 4  /  Both editions',
  'The test designer writes cases from the approved rules, a script checks coverage, a separate reviewer tries to prove the cases weak, then they run on the real app. A defect goes to the builder and is tested again.',
  'A test that cannot fail proves nothing. So the cases are challenged before they run.',
  {author:['Test designer','cases from the approved|rules, never from the code'],script:['qa.mjs lint','every rule and scenario|has a case'],who:[['Test reviewer','did not write the cases,|did not write the code']],
   back:'Weak or missing case: the designer changes it. 2 rounds, then the lead rules.',
   rows:[['Where does the expected result come from?','It was copied from what the code does'],['Would two people reach the same verdict?','The expected result is vague'],['Does the check only read back its own data?','It would pass on a broken product'],['Who else uses the code that changed?','An affected screen or caller has no case'],['What about old data, other roles, limits?','Only the happy path is tested']],
   gate:['Run on the real app   /   a script computes the result','Defect: reproduced twice, repaired by the builder, tested again together with what the repair touches.','green'],
   foot:['Finished','All key cases pass on the final build, at every listed screen size.']})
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
 'Use the strongest level supported by the run. The auditor compares the stated level with the trace.')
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
 ['01   Enterprise','Spec hash','Which plan did the critic read?','The review cites the hash of spec.md.','A later edit needs a dated change entry or another review.'],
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
 open('roles','17','Which specialists take part?','Orchestration  /  Role directory','The lead selects from 22 available roles for research, engineering, independent review and verification. The selected team depends on the scope.',721,
 'These are the 22 available roles across the two source directories. A single wave uses only the roles it needs.')
 node(500,139,524,69,'Lead   /   Scope, delegate and record decisions','The lead stays in the main session and owns the ledger.','ink',18,16)
 const data=[
 ['5   Advise',['Codebase analyst','Business analyst','Solution architect','UI/UX designer','Performance engineer']],
 ['7   Implement',['Software engineer','Frontend engineer','Backend engineer','Mobile engineer','Game developer','Database engineer','DevOps engineer']],
 ['7   Review',['Brief judge','Intent reviewer','Architecture reviewer','UX reviewer','Code reviewer','Security engineer','Test reviewer']],
 ['3   Verify and test',['Wave auditor','Test designer','Test executor']]]
 pathline('M141 260V241Q141 230 152 230H848Q859 230 859 241V260','ink');rule(500,209,500,230,'ink',1.7)
 ;[141,380,620,859].forEach((x,i)=>{
   const[t,items]=data[i];arr(x,i===0||i===3?241:230,x,260)
   lane(x-112,262,224,328,t,i>1)
   items.forEach((s,j)=>{text(x,330+j*39,s,17.4,'ink',500,'middle','sans',0,211);if(j<items.length-1)rule(x-91,346+j*39,x+91,346+j*39,i>1?'sg':'stroke')})
 })
 text(28,631,'A different agent reviews the work. The auditor checks the result against the criteria and the original request.',17.6,'ink',400,'start')
 foot(666,'Source','core/agents contains the intent reviewer. The other 21 role definitions live in base/agents.')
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
function fileflow(id,no,title,cat,desc,lead,rows,gate,after){
 const top=150,pitch=88,rh=74,h=top+rows.length*pitch+(gate?96:0)+86
 open(id,no,title,cat,desc,h,lead)
 label(28,140,'Reads','muted');label(330,140,'Step','muted');label(632,140,'Writes  ·  checked by','muted')
 const mono=s=>/[./<]/.test(s.split(/[ ,]/)[0])
 rows.forEach(([reads,step,who,writes,chk],i)=>{
  const y=top+12+i*pitch
  rect(28,y,270,rh,'fade',6,'stroke',1.1)
  const rl=reads.split('|'),ry=y+rh/2-(rl.length-1)*11+5
  rl.forEach((r,k)=>text(42,ry+k*22,r,mono(r)?14:15,'muted',400,'start',mono(r)?'mono':'sans',0,246))
  arr(300,y+rh/2,326,y+rh/2)
  box(330,y,270,rh,step,who,'ink',17.2,14.6)
  arr(602,y+rh/2,628,y+rh/2)
  rect(632,y,340,rh,'white',6,'stroke',1.3,true)
  const wl=writes.split('|'),n=wl.length+1,wy=y+rh/2-(n-1)*10.5+5
  wl.forEach((w,k)=>text(648,wy+k*21,w,mono(w)?14.5:15,'ink',600,'start',mono(w)?'mono':'sans',0,316))
  text(648,wy+wl.length*21,'✓ '+chk,14.2,'green',600,'start','sans',0,316)
 })
 let y=top+rows.length*pitch+12
 if(gate){box(28,y,944,62,gate[0],gate[1],gate[2],18,15.5);y+=84}
 foot(y-6,after[0],after[1])
 close()
}
function fileflows(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise',S=solo?' S':' E'
 fileflow('files-1-intent-'+ed,'W1'+S,'Intent: which files it reads and writes','How a wave runs  /  '+E,
  'Record the request, research the product, ask only what research cannot settle, write intent.md and pass Gate 1.',
  'Folders as in a wave started with 5.3 (wave paths SLUG prints them). Older waves keep flat files.',
  [['the request, images|earlier messages','Record the request','lead','intent/raw.md','who it is for, at what moment'],
   ['intent/raw.md|wiki, pack, code, help, app','Research today’s product','one agent per whole question','intent/answers/|intent/discovery.md, ref/','lint discovery: questions answered, 10 areas'],
   ['intent/discovery.md|code and web searches','Ask what research|cannot settle',solo?'you, one question at a time':'the PO, at Gate 1','intent/decisions.md','lint: each question shows the search'],
   ['raw.md, discovery.md|decisions.md','Write the intent','lead · intent-reviewer checks','intent/intent.md','lint intent + independent review']],
  solo?['Gate 1   /   independent reviewer passes intent.md','The intent is then frozen: a new goal is a new request.','green']
      :['Gate 1   /   the product owner merges the intent PR','The intent is then frozen: a new goal is a new request.','human'],
  ['Next','req.md and the prototype are built from the approved intent.md.'])
 fileflow('files-2-concept-'+ed,'W2'+S,'Requirement and prototype: what the product will do','How a wave runs  /  '+E,
  'Write req.md, draw the screens with Claude Design or on real controls, generate prototype.html, review both and pass Gate 2.',
  'req.md says what the product does, at the depth a prototype needs. Never how it is built.',
  [['intent.md, discovery.md|decisions.md, UX patterns','Write the requirement','options, screens, rules, states','concept/req.md','lint req: every rule has a source'],
   ['concept/req.md|design system, or controls','Draw with Claude Design','else on the draft of a script','canvas/, places/, storyboard.json','every screen, link, rule, state'],
   ['concept/storyboard.json','Generate the prototype','proto-gen, never by hand','concept/prototype.html','proto-check clicks every state'],
   ['req.md, prototype.html|discovery.md','Two independent reviews','design · content','evidence/review/*.md','lint concept: reviews match the files']],
  solo?['Gate 2   /   reviewers pass req.md and the prototype','Feedback changes req.md first, then the canvas or storyboard, then a new prototype.','green']
      :['Gate 2   /   the product owner tries the prototype and merges','Feedback changes req.md first, then the canvas or storyboard, then a new prototype.','human'],
  ['Next','The build starts from the approved req.md and prototype.html.'])
 fileflow('files-3-build-'+ed,'W3'+S,'Build: from the approved concept to a verified build','How a wave runs  /  '+E,
  'Detail every approved rule in spec.md, plan, split into tasks, check them against the intent, design the test cases, build in parallel groups, verify on the real build, then close.',
  'Automatic after Gate 2: the lead looks things up and decides; a question to a person needs a record (wave ask).',
  [['req.md, prototype.html|code, living spec','Detail every rule','behaviour spec','spec/spec.md|spec/checklists/requirements.md','lint spec: every rule, every screen'],
   ['spec/spec.md, task.md|plan/research/','Plan the build','contracts, stages, screens of each','plan/plan.md',solo?'check-spec; wave-critic when it is needed':'check-spec; wave-critic on every plan'],
   ['plan/plan.md|spec/spec.md','Split into tasks','[P] = no shared file','plan/tasks.md','check-spec: owned files, no clash'],
   ['task.md, req.md, prototype|spec/spec.md, plan/plan.md','Check against the intent','intent-reviewer, fresh context','evidence/review/fidelity-r<n>.md','start refuses on any drift'],
   ['task.md, plan.md, spec.md|prototype.html  (screens)','Design the test cases','while the build runs','.qa/<slug>/testcases.yml|.qa/<slug>/walks.json','a case per rule scenario and screen'],
   ['plan/tasks.md, BRIEF.md','Build as an agent team','one builder per [P] group','product code, unit tests|build/handoff/, build/tasks/','a failing check first for each P0'],
   ['the running build|.qa/<slug>/testcases.yml','Check the stage','one workflow · reviewer, auditor','evidence/  (read INDEX.md first)|.qa/<slug>/runs/  (smoke)','P0 cases pass; approved screens kept'],
   ['all of the above','Final run, retro, close','lead · test-executor','.qa/<slug>/report.html|retro.md, report.md, living spec','wave close: final run on this build']],
  ['A person tries the build','Only their own words accept or return it.','human'],
  ['Limit','Scripts check form and sources. Reviewers and the auditor judge whether the content is right.'])
}
fileflows(false);fileflows(true)

fileflow('files-4-lessons','W4','Lessons: what a wave learns and how the next one uses it','How a wave runs  /  Both editions',
 'At the start a wave reads the product pack lessons that apply. During the wave each event is written down and explained when it happens. At the end the retro turns the events into lessons and writes them back to the pack.',
 'The pack is the product’s knowledge folder: ~/.claude/packs/<product>/ or the one named in discovery.md.',
 [['<pack>/lessons.md|intent/raw.md','Find the lessons|that apply','start · phase-a.mjs lessons','intent/discovery.md  (Pack lessons)','each marked applies or outdated'],
  ['capabilities.md, ux.md|glossary.md, living spec','Use the product knowledge','research, req.md, reviews','sources cited in|discovery.md, req.md, spec.md','lint: cited lines must exist'],
  ['the ledger: repairs, limits,|returns, person’s decisions','Write down each event|and its cause','when it happens · script, lead','retro.md  (events)','start and verify wait for the cause'],
  ['retro.md|the evidence files','Draw lessons','end · significant, valid, applicable','retro.md  (ADD, EDIT, CONFIRM,|OUTDATE, SKILL, NONE)','one line: situation → what to do'],
  ['retro.md|discovery.md verdicts','Write them to the pack','phase-a.mjs lessons apply','<pack>/lessons.md|<pack>/lessons-archive.md','no duplicates; stale rows to the archive'],
  ['spec/spec.md  (approved rules)','Update how the product|behaves','close · living-spec.mjs merge','specs/<domain>/spec.md','refuses an unknown or stale rule id']],
 null,
 ['Skill','A skill defect goes to report.md. The skill changes only when it shows on two products.'])

// How a wave runs, overview: the steps in order, the two gates, and the main file each step leaves.
function waveOverview(solo){
 const ed=solo?'solo':'enterprise',E=solo?'Solo':'Enterprise'
 open('files-0-overview-'+ed,'W0'+(solo?' S':' E'),'How a wave runs, and the file each step leaves','How a wave runs  /  '+E,
  'Before code: intent, then requirement and prototype, each passing a gate. After Gate 2: behaviour spec, plan, tasks and test cases, build, verify and close run automatically.',662,
  solo?'Independent reviewers pass both gates. You answer only business questions research cannot settle.'
      :'The product owner approves both gates. Everything after Gate 2 is automatic.')
 const X=[110,305,500,695,890],W=164
 const chip=(cx,y,t)=>{rect(cx-W/2,y,W,44,'white',6,'stroke',1.3,true);lines(cx,y+(t.split('|').length===1?27:18),t,13.6,'ink',17,600,'middle','mono',W-10)}
 label(28,152,'Before code','muted')
 const g=solo?'green':'human'
 const top=[['Request','your words','intent/raw.md','ink'],['Intent','research, then ask','discovery.md|intent.md','ink'],['Gate 1',solo?'reviewer passes':'PO merges',null,g],
            ['Concept','rules, screens, flow','req.md|prototype.html','ink'],['Gate 2',solo?'reviewers pass':'PO tries and merges',null,g]]
 top.forEach(([t,u,file,tone],i)=>{node(X[i],168,W,62,t,u,tone,18,14.6);if(file)chip(X[i],240,file);if(i<4)arr(X[i]+W/2+2,199,X[i+1]-W/2-3,199)})
 pathline('M890 231V300Q890 312 878 312H122Q110 312 110 324V347','green',1.9,true)
 rect(26,330,948,162,'mint',10)
 label(46,360,'Auto   /   after Gate 2','green')
 const bot=[['Spec','each rule in detail','spec/spec.md'],['Plan','approach, tasks, tests','plan.md|testcases.yml'],['Build','one builder per group','product code'],['Verify','review, audit, smoke','evidence/'],['Close','retro, living spec','retro.md|report.md']]
 bot.forEach(([t,u,file],i)=>{node(X[i],372,W,58,t,u,i===4?'green':'ink',18,14.6);chip(X[i],436-2,file);if(i<4)arr(X[i]+W/2+2,401,X[i+1]-W/2-3,401,'green')})
 // repair loop Verify -> Build, drawn above the row
 pathline('M695 372V354Q695 346 687 346H513Q505 346 505 354V370','burn',1.6,true,true)
 text(600,339,'failed check → repair',13.5,'burn',600)
 arr(890,479,890,514)
 box(408,516,564,54,'A person tries the build','Only their own words accept or return it.','human',18,15)
 pathline('M850 479V497Q850 503 844 503H224Q218 503 218 509V514','green',1.6,true,true)
 box(28,516,360,54,'Product knowledge (pack)','lessons.md, living spec: read by the next wave','mint',17,14)
 foot(598,'Scripts','Playwright and probe scripts stay in .qa/<slug>/probes/, outside the wave folder.')
 close()
}
waveOverview(false);waveOverview(true)

// The pictures of README.vi.md: the same drawings with the words of tools/figures.vi.txt.
function vietnamese(ids){
 const words=new Map(),out=path.join(assets,'vi'),missing=[]
 for(const l of fs.readFileSync(path.join(__dirname,'figures.vi.txt'),'utf8').split('\n')){
  if(!l.trim()||l.startsWith('#'))continue
  const at=l.includes(' == ')?l.lastIndexOf(' == '):l.indexOf(' = ');words.set(l.slice(0,at),l.slice(at+(l.includes(' == ')?4:3)))
 }
 const plain=s=>s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
 const code=s=>/^[\w.\/<>*, -]+$/.test(s)&&/[._\/-]/.test(s)&&!/[a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(s)||/^(lint \w+|wave \w+|lint \w+, lint \w+|proto-check, lint concept|qa\.mjs lint)$/.test(s)
 const tr=s=>{if(words.has(s))return words.get(s);if(/^FIGURE /.test(s))return s.replace('FIGURE','HÌNH');if(!code(s))missing.push(s);return s}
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
vietnamese(['files-0-overview-enterprise','chain','files-1-intent-enterprise','challenge-1-intent-enterprise','files-2-concept-enterprise','challenge-2-req-enterprise','challenge-3-prototype-enterprise','files-3-build-enterprise','challenge-4-build-enterprise','orchestration','resume','challenge-5-qa'])

if(process.env.FW_WRITE_INDEX)fs.writeFileSync(path.join(root,'figures.json'),JSON.stringify(figs,null,2))
