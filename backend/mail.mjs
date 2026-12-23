export const singleMailbox=value=>typeof value==='string'&&value.length<=254&&/^[^\s@,;:<>()[\]"\\\p{Cc}]+@[^\s@,;:<>()[\]"\\\p{Cc}]+\.[^\s@,;:<>()[\]"\\\p{Cc}]+$/u.test(value);
/** Shared by the invitation mail and the copyable text in the Administration Center. */
export function invitation({origin,to,code,expiresAt}){
 const link=new URL('/#invite='+encodeURIComponent(code),origin).href;
 const until=new Date(expiresAt).toLocaleString('de-DE',{timeZone:'Europe/Berlin',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
 return {link,subject:'Cube Academy – Einladung zum Test',text:'Hallo,\n\ndu bist zum Test von Cube Academy eingeladen.\n\n1. Öffne deinen persönlichen Link. Der Einladungscode ist dort schon eingetragen:\n'+link+'\n\n2. Trage diese E-Mail-Adresse ein: '+to+'\n3. Denk dir einen Namen und ein Passwort mit mindestens 14 Zeichen aus und sende das Formular ab.\n4. Klicke auf den Bestätigungslink in der nächsten E-Mail (sieh auch im Spam-Ordner nach) und melde dich an.\n\nDer Link gilt bis '+until+' Uhr und nur für diese E-Mail-Adresse. Bitte gib ihn nicht weiter.\nWenn du die Einladung nicht erwartest, ignoriere die Nachricht.\n\nWie wir mit deinen Daten umgehen: '+new URL('/datenschutz.html',origin).href};
}
export async function createMailer(config,env=process.env,monitor){
 const {SMTP_HOST,SMTP_PORT,SMTP_SECURE,SMTP_USER,SMTP_PASS,EMAIL_FROM}=env;
 const port=Number(SMTP_PORT);
 if(!SMTP_HOST||!SMTP_USER||!SMTP_PASS||!singleMailbox(EMAIL_FROM)||!['true','false'].includes(SMTP_SECURE)||!Number.isInteger(port)||port<1||port>65535)throw Error('SMTP_CONFIGURATION_INCOMPLETE');
 const {default:nodemailer}=await import('nodemailer');
 const transport=nodemailer.createTransport({host:SMTP_HOST,port,secure:SMTP_SECURE==='true',requireTLS:SMTP_SECURE==='false',auth:{user:SMTP_USER,pass:SMTP_PASS},tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},logger:false,debug:false,connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000});
 return {verify:()=>transport.verify(),async send({to,kind,token,expiresAt}){
  if(!singleMailbox(to))throw Error('INVALID_RECIPIENT');
  const invite=kind==='invite'?invitation({origin:config.origin,to,code:token,expiresAt}):null;
  const link=new URL('/#'+kind+'='+encodeURIComponent(token),config.origin);
  const subject=invite?invite.subject:kind==='confirm'?'Cube Academy – E-Mail bestätigen':'Cube Academy – Passwort zurücksetzen';
  const text=invite?invite.text:(kind==='confirm'?'Bitte bestätige deine Anmeldung innerhalb von 24 Stunden:':'Du kannst dein Passwort innerhalb von 30 Minuten zurücksetzen:')+'\n'+link+'\nWenn du diese Anfrage nicht gestellt hast, ignoriere die Nachricht.';
  try{const result=await transport.sendMail({from:EMAIL_FROM,to,subject,text});if(result.accepted?.length!==1||result.rejected?.length)throw Error('SMTP_RECIPIENT_NOT_ACCEPTED');monitor?.dependencyResult('smtp',true);
  }catch(error){monitor?.dependencyResult('smtp',false);throw error;}
 },close:()=>transport.close()};
}
