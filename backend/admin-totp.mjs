import {createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
const ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function encodeBase32(bytes){
 let bits=0,value=0,out='';
 for(const b of bytes){value=(value<<8)|b;bits+=8;while(bits>=5){out+=ALPHABET[(value>>>(bits-5))&31];bits-=5;}}
 if(bits)out+=ALPHABET[(value<<(5-bits))&31];
 return out;
}
export function decodeBase32(secret){
 if(!/^[A-Z2-7]{32}$/.test(secret))throw Error('INVALID_TOTP_SECRET');
 let bits=0,value=0;const out=[];
 for(const ch of secret){value=(value<<5)|ALPHABET.indexOf(ch);bits+=5;if(bits>=8){out.push((value>>>(bits-8))&255);bits-=8;}}
 return Buffer.from(out);
}
export const generateTotpSecret=()=>encodeBase32(randomBytes(20));
export function totp(secret,step){
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));
 const mac=createHmac('sha1',decodeBase32(secret)).update(counter).digest(),offset=mac.at(-1)&15;
 return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
export function matchingStep(secret,code,now){
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const current=Math.floor(now/30000);
 for(const step of [current,current-1])if(step>=0&&timingSafeEqual(Buffer.from(totp(secret,step)),Buffer.from(code)))return step;
 return null;
}
