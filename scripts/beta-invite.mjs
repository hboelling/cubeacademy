// Run only on a trusted operator machine. Invite output is a secret.
import {loadLocalEnv,readConfig} from '../backend/config.mjs';
import {issueBetaInvite} from '../backend/beta-access.mjs';
try{
 loadLocalEnv();
 const [address,days='7',...extra]=process.argv.slice(2);
 if(!address||extra.length)throw Error('USAGE');
 const email=address.trim().toLowerCase();
 const code=issueBetaInvite(readConfig(),email,Number(days));
 process.stdout.write(code+'\n');
}catch{console.error('Einladung nicht erstellt. Benutzung: npm run beta:invite -- <freigegebene E-Mail> [1–30 Tage]. Closed-Beta-Konfiguration prüfen.');process.exitCode=1;}
