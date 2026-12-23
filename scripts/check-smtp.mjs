import {loadLocalEnv,readConfig} from '../backend/config.mjs';
import {createMailer} from '../backend/mail.mjs';
loadLocalEnv();
try{const cfg=readConfig();if(!cfg.enabled)throw Error('OBJYDB_CONFIGURATION_INCOMPLETE');const mailer=await createMailer(cfg);try{await mailer.verify();console.log('SMTP-Verbindung erfolgreich.');}finally{mailer.close();}}catch(e){console.error('SMTP-Prüfung fehlgeschlagen:',e.code||e.message);process.exitCode=1;}
