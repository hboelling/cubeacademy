import {aggregateBetaFeedback} from '../src/beta.js';
import {betaAllowed,closedBeta} from './beta-access.mjs';
import {emailId} from './auth.mjs';
import {aggregatePilot} from '../src/pilot.js';
export const isPilotAdmin=(config,player)=>!!player&&Array.isArray(config.pilotAdmins)&&config.pilotAdmins.includes(player.email);
export async function pilotReport(db,config){
 const ids=[...new Set((config.pilotCohort||[]).filter(email=>betaAllowed(config,email)).map(emailId))].slice(0,100),profiles=[],feedback=[];
 for(let i=0;i<ids.length;i+=5){
  const chunk=ids.slice(i,i+5);
  const approved=closedBeta(config)?(await Promise.all(chunk.map(async id=>({id,player:(await db.read('players',id))?.data})))).filter(({player})=>player?.state==='Aktiv'&&betaAllowed(config,player.email)).map(({id})=>id):chunk;
  const rows=await Promise.all(approved.map(id=>db.read('playerProgress',id)));
  for(const row of rows){if(row?.data?.profile?.pilot)profiles.push(row.data.profile.pilot);if(row?.data?.profile?.beta)feedback.push(row.data.profile.beta);}
 }
 return {...aggregatePilot(profiles),betaFeedback:aggregateBetaFeedback(feedback)};
}
