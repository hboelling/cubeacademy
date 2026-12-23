// Device-only, opt-in browser speech. Half-duplex prevents the coach hearing its own words.
export function createVoiceRuntime({makeRecognition,makeUtterance,synth,onState=()=>{},onCommand=()=>{},onError=()=>{},schedule=setTimeout,unschedule=clearTimeout}={}){
 let listening=false,speaking=false,closed=false,recognition=null,timer=null,utterance=null,speechTimer=null;
 const emit=()=>onState({listening,speaking,recognizing:!!recognition});
 function cancelTimer(){if(timer!==null)unschedule(timer);timer=null;}
 function clearSpeechTimer(){if(speechTimer!==null)unschedule(speechTimer);speechTimer=null;}
 function abortRecognition(){cancelTimer();const old=recognition;recognition=null;if(old)try{old.abort();}catch{}emit();}
 function restart(){cancelTimer();if(closed||!listening||speaking||recognition)return;timer=schedule(()=>{timer=null;startRecognition();},450);}
 function startRecognition(){
  if(closed||!listening||speaking||recognition||!makeRecognition)return;
  let r;try{r=makeRecognition();recognition=r;r.lang='de-DE';r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
   r.onresult=e=>{if(recognition!==r||!listening||speaking)return;for(let i=e.resultIndex||0;i<e.results.length;i++){const result=e.results[i];if(result.isFinal){const transcript=result[0]?.transcript;if(typeof transcript==='string'){abortRecognition();onCommand(transcript);restart();}break;}}};
   r.onerror=e=>{if(recognition!==r)return;if(['no-speech','aborted'].includes(e.error))return;listening=false;abortRecognition();onError(e.error||'recognition');};
   r.onend=()=>{if(recognition!==r)return;recognition=null;emit();restart();};r.start();emit();
  }catch{listening=false;abortRecognition();onError('recognition');}
 }
 function startMic(){if(closed||!makeRecognition)return false;if(listening)return true;listening=true;emit();if(!speaking)startRecognition();return true;}
 function stopMic(){listening=false;abortRecognition();}
 function stopSpeech(){clearSpeechTimer();const old=utterance;utterance=null;speaking=false;if(old)try{synth.cancel();}catch{}emit();restart();}
 function speak(text,rate=1){if(closed||!makeUtterance||!synth||!text)return false;cancelTimer();clearSpeechTimer();speaking=true;abortRecognition();const old=utterance;utterance=null;if(old)try{synth.cancel();}catch{}
  try{const u=makeUtterance(text);utterance=u;u.lang='de-DE';u.rate=rate;const voices=synth.getVoices?.()||[];const german=voices.find(v=>v.lang?.toLowerCase()==='de-de')||voices.find(v=>v.lang?.toLowerCase().startsWith('de'));if(german)u.voice=german;
   const done=(error)=>{if(utterance!==u)return;clearSpeechTimer();utterance=null;speaking=false;emit();if(error)onError('synthesis');restart();};u.onend=()=>done(false);u.onerror=()=>done(true);speechTimer=schedule(()=>{if(utterance===u){done(true);try{synth.cancel();}catch{}}},Math.max(12000,Math.min(60000,text.length*120/rate+8000)));synth.speak(u);emit();return true;
  }catch{clearSpeechTimer();utterance=null;speaking=false;emit();onError('synthesis');restart();return false;}
 }
 function dispose(){closed=true;stopMic();stopSpeech();cancelTimer();}
 return {startMic,stopMic,speak,stopSpeech,dispose,canSpeak:!!(makeUtterance&&synth),canListen:!!makeRecognition};
}
