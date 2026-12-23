import {generateTotpSecret} from '../backend/admin-totp.mjs';
if(!process.stdout.isTTY){console.error('Nur im privaten interaktiven Terminal ausführen; Ausgabe ist ein Geheimnis.');process.exitCode=1;}
else console.log('Authenticator, manuelle Eingabe (zeitbasiert, 6 Stellen, 30 Sekunden, SHA1):\n'+generateTotpSecret());
