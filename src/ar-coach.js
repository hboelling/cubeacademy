// Adaptive guidance is derived only from verified observations, never a self-reported score.
export const initialAr=()=>({version:1,streak:0,bestStreak:0});
export function validAr(a){return a===undefined||!!a&&a.version===1&&Number.isSafeInteger(a.streak)&&Number.isSafeInteger(a.bestStreak)&&a.streak>=0&&a.bestStreak>=a.streak&&a.bestStreak<=1000000;}
export function updateAr(previous,kind){const a=previous||initialAr();const streak=kind==='correct'?Math.min(1000000,a.streak+1):0;return {version:1,streak,bestStreak:Math.max(a.bestStreak,streak)};}
export function coachLevel(live,correction=false){if(correction||live?.pending)return 3;const streak=live?.ar?.streak||0;return streak>=6?1:streak>=3?2:3;}
export const levelInfo={3:{title:'Geführt',text:'Drehpfeil, markierte Ebene und Erklärung helfen dir bei jedem Zug.'},2:{title:'Reduzierte Hilfe',text:'Du erkennst die Ebene selbst. Der Drehpfeil bleibt als Unterstützung.'},1:{title:'Selbstständig',text:'Versuche den Zug zunächst ohne Pfeil. Du kannst jederzeit Hilfe einblenden.'}};
