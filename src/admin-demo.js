/** Synthetic in-memory demonstration. Imported only in the static preview build. */
export function createAdminDemo(){
 const now=Date.now(),players=Array.from({length:47},(_,i)=>({id:'demo-'+String(i).padStart(3,'0'),name:i===0?'Alex Würfler':['Mia','Noah','Emilia','Luca','Sofia','Ben','Lea','Paul'][i%8]+' '+['K.','M.','S.','F.'][i%4],email:'spieler'+(i+1)+'@example.invalid',state:i%12===0?'Ausstehend':i%9===0?'Gesperrt':i%17===0?'LöschungBeantragt':'Aktiv',createdAt:now-i*86400000,protected:false,rankingVisible:i%3===0}));
 const events=Array.from({length:6},(_,i)=>({id:'demo-event-'+i,kind:i%2?'tournament':'daily',name:i%2?'Wochen-Cup':'Tagesherausforderung',startsAt:now-(i+1)*3600000,endsAt:now+(i===5?-1:12)*3600000,participants:12+i*7,finished:4+i,registrationClosed:i===3,ended:i===5}));
 let settings={registrationPaused:false,betaMode:'closed',rolesManagedBy:'Serverkonfiguration',revision:0},audit=[];
 let invites=[{id:'demo-invite-2',email:'mia@example.invalid',name:'',fixed:false,protected:false,state:'Eingeladen',invitedAt:now-86400000,expiresAt:now+6*86400000},{id:'demo-invite-1',email:'noah@example.invalid',name:'Noah M.',fixed:false,protected:false,state:'Aktiv',invitedAt:now-9*86400000,expiresAt:now-2*86400000}];
 const add=action=>audit.push({id:'a'+(audit.length+1),action,actorKey:'demo',targetKey:'',state:'Erfolgreich',createdAt:Date.now(),finishedAt:Date.now()});
 const page=(rows,cursor)=>{const index=cursor?rows.findIndex(x=>x.id===cursor)+1:0;return {rows:rows.slice(index,index+20),next:rows.length>index+20?rows[index+19].id:null};};
 return async(action,input={})=>{
  if(action==='status'||action==='unlock')return {roles:['betrieb','konten','lernen'],unlocked:true,name:'Demo-Administration',expiresAt:now+3600000};
  if(action==='lock')return {ok:true};
  if(action==='dashboard')return {accounts:['Aktiv','Ausstehend','Gesperrt','LöschungBeantragt'].map(state=>({state,count:Math.min(20,players.filter(p=>p.state===state).length),more:players.filter(p=>p.state===state).length>20})),settings,system:{requests:1240,serverErrors:0,activeWork:3,rejected:0,draining:false,uptimeSeconds:42000,memoryBytes:69730304,dependency:{objydb:{ok:1020,error:0,rejected:3},smtp:{ok:32,error:0}}},serverNow:now};
  if(action==='players')return page(players.filter(p=>(!input.email||p.email===input.email)&&(!input.state||p.state===input.state)),input.cursor);
  if(action==='player-state'){const p=players.find(p=>p.email===input.email);if(!p)throw Error('NOT_FOUND');p.state=input.state;add('Konto '+(p.state==='Aktiv'?'freigegeben':'gesperrt'));return p;}
  if(action==='revoke-sessions'){add('Sitzungen widerrufen');return players.find(p=>p.email===input.email);}
  if(action==='invites')return {...page(invites,input.cursor),closed:true,limit:100,total:invites.length,registrationPaused:settings.registrationPaused};
  if(action==='invite'){const expiresAt=Date.now()+input.days*86400000;invites=[{id:'demo-invite-'+Date.now(),email:input.email,name:'',fixed:false,protected:false,state:'Eingeladen',invitedAt:Date.now(),expiresAt},...invites.filter(i=>i.email!==input.email)];add('Einladung erstellt');return {email:input.email,account:null,mailed:true,expiresAt,link:'',text:'Beispieltext: In der Vorschau wird keine Einladung verschickt.'};}
  if(action==='invite-revoke'){invites=invites.filter(i=>i.email!==input.email);add('Einladung zurückgezogen');return {email:input.email,revoked:true};}
  if(action==='events')return page(events.filter(e=>!input.kind||e.kind===input.kind),input.cursor);
  if(action==='event-state'){const e=events.find(e=>e.id===input.id);e.registrationClosed=input.registrationClosed;add('Wettbewerbsanmeldung '+(e.registrationClosed?'geschlossen':'geöffnet'));return e;}
  if(action==='settings')return settings;
  if(action==='settings-update'){settings={...settings,registrationPaused:input.registrationPaused,revision:settings.revision+1};add('Registrierung '+(settings.registrationPaused?'pausiert':'freigegeben'));return settings;}
  if(action==='audit')return page(audit.filter(a=>!input.state||a.state===input.state),input.cursor);
  if(action==='learning')return {state:'Bereit',participants:18,paired:{count:12,pre:2.1,post:4.7},challenge:{count:12,solved:8},concepts:[{title:'Drehrichtung',errors:9,base:18,repeat:3,drillRepeat:3},{title:'Kanten und Ecken',errors:7,base:18,repeat:2,drillRepeat:2}]};
  throw Error('NOT_FOUND');
 };
}
