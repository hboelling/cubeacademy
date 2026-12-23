import {verifiedRoute} from './beginner-path-coach.js';
import {practiceGoal} from './solution-analysis.js';

/** Verify a full beginner route, then retain only the prefix that first
 * achieves the user's target and all goals that were already complete. */
export function verifiedAnalysisRoute(c,state,phases){
 const full=verifiedRoute(state,phases);
 if(!full)return null;
 if(practiceGoal(c,state))return [];
 const end=full.findIndex(step=>practiceGoal(c,step.after));
 return end<0?null:full.slice(0,end+1);
}
