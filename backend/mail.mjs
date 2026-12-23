export const singleMailbox=value=>typeof value==='string'&&value.length<=254&&/^[^\s@,;:<>()[\]"\\\p{Cc}]+@[^\s@,;:<>()[\]"\\\p{Cc}]+\.[^\s@,;:<>()[\]"\\\p{Cc}]+$/u.test(value);
export async function createMailer(config,env=process.env,monitor){
 const {SMTP_HOST,SMTP_PORT,SMTP_SECURE,SMTP_USER,SMTP_PASS,EMAIL_FROM}=env;
 const port=Number(SMTP_PORT);
 if(!SMTP_HOST||!SMTP_USER||!SMTP_PASS||!singleMailbox(EMAIL_FROM)||!['true','false'].includes(SMTP_SECURE)||!Number.isInteger(port)||port<1||port>65535)throw Error('SMTP_CONFIGURATION_INCOMPLETE');
 const {default:nodemailer}=await import('nodemailer');
 const transport=nodemailer.createTransport({host:SMTP_HOST,port,secure:SMTP_SECURE==='true',requireTLS:SMTP_SECURE==='false',auth:{user:SMTP_USER,pass:SMTP_PASS},tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},logger:false,debug:false,connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000});
 return {verify:()=>transport.verify(),async send({to,kind,token}){
  if(!singleMailbox(to))throw Error('INVALID_RECIPIENT');
  const link=new URL('/#'+kind+'='+encodeURIComponent(token),config.origin);
  const subject=kind==='confirm'?'Cube Academy – E-Mail bestätigen':'Cube Academy – Passwort zurücksetzen';
  const text=(kind==='confirm'?'Bitte bestätige deine Anmeldung innerhalb von 24 Stunden:':'Du kannst dein Passwort innerhalb von 30 Minuten zurücksetzen:')+'\n'+link+'\nWenn du diese Anfrage nicht gestellt hast, ignoriere die Nachricht.';
  try{const result=await transport.sendMail({from:EMAIL_FROM,to,subject,text});if(result.accepted?.length!==1||result.rejected?.length)throw Error('SMTP_RECIPIENT_NOT_ACCEPTED');monitor?.dependencyResult('smtp',true);
  }catch(error){monitor?.dependencyResult('smtp',false);throw error;}
 },close:()=>transport.close()};
}
