
'use strict';

const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

document.querySelectorAll('.tab[data-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    const target='panel-'+button.dataset.tab;
    document.querySelectorAll('.tab[data-tab]').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelectorAll('.panel').forEach((panel) => panel.classList.toggle('active', panel.id === target));
  });
});
$('backToLauncher').addEventListener('click', () => {
  if(document.body.classList.contains('app-exit'))return;
  document.body.classList.add('app-exit');
  const delay=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:320;
  window.setTimeout(()=>window.maunnLauncher.openApp('home'),delay);
});

const KEY_ROOTS = {'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11};
const MAJOR_SCALE = [0,2,4,5,7,9,11];
const MINOR_SCALE = [0,2,3,5,7,8,10];
const GENRE_PROGRESSIONS = {
  'House':[0,4,5,3],
  'Techno':[0,5,2,6],
  'Trap':[0,5,3,4],
  'Hip-Hop':[0,5,3,4],
  'Drum & Bass':[0,5,3,6],
  'Trance':[0,5,2,6],
  'Ambient':[0,3,5,4],
  'Synthwave':[0,5,3,4],
  'Pop':[0,4,5,3],
  'R&B':[1,4,0,5],
  'Cinematic':[0,5,3,6]
};
const MELODY_SHAPES = {
  'House':[0,2,4,2,1,2,4,6],
  'Techno':[0,0,2,3,2,0,4,3],
  'Trap':[0,4,2,6,4,2,1,0],
  'Hip-Hop':[0,2,3,2,4,2,1,0],
  'Drum & Bass':[0,2,4,6,4,3,2,1],
  'Trance':[0,2,4,6,5,4,2,1],
  'Ambient':[0,2,4,6,4,2,1,0],
  'Synthwave':[0,2,4,5,4,2,6,4],
  'Pop':[0,2,4,2,5,4,2,1],
  'R&B':[0,2,3,5,4,3,2,0],
  'Cinematic':[0,4,6,5,4,2,1,0]
};
function makeRandom(seedText) {
  let seed = 2166136261;
  for (let i=0;i<seedText.length;i++) seed = Math.imul(seed ^ seedText.charCodeAt(i),16777619);
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15,1 | seed);
    t = t + Math.imul(t ^ t >>> 7,61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function midiKeyInfo(label) {
  const parts = label.split(' ');
  return {root:KEY_ROOTS[parts[0]]||0,minor:parts[1]==='Minor',scale:parts[1]==='Minor'?MINOR_SCALE:MAJOR_SCALE};
}
function scaleNote(info, degree, base) {
  const octave = Math.floor(degree/7);
  const index = ((degree%7)+7)%7;
  return base + info.root + info.scale[index] + octave*12;
}
function addNote(track,tick,duration,note,velocity=80) {
  track.push({tick:Math.max(0,Math.round(tick)),duration:Math.max(1,Math.round(duration)),note:Math.max(0,Math.min(127,Math.round(note))),velocity:Math.max(1,Math.min(127,Math.round(velocity)))});
}
function vlq(value) {
  let v=Math.max(0,Math.floor(value));
  let buffer=v&0x7f;
  const bytes=[];
  while((v>>=7)){buffer<<=8;buffer|=((v&0x7f)|0x80)}
  while(true){bytes.push(buffer&0xff);if(buffer&0x80)buffer>>=8;else break}
  return bytes;
}
function textBytes(value) { return Array.from(new TextEncoder().encode(value)); }
function trackChunk(name,channel,program,notes) {
  const events=[];
  const nameBytes=textBytes(name);
  events.push({tick:0,order:-2,data:[0xff,0x03,...vlq(nameBytes.length),...nameBytes]});
  if(program!==null&&program!==undefined)events.push({tick:0,order:-1,data:[0xc0|(channel&15),program&127]});
  notes.forEach(note=>{
    events.push({tick:note.tick,order:1,data:[0x90|(channel&15),note.note,note.velocity]});
    events.push({tick:note.tick+note.duration,order:0,data:[0x80|(channel&15),note.note,0]});
  });
  events.sort((a,b)=>a.tick-b.tick||a.order-b.order);
  let previous=0;
  const body=[];
  events.forEach(event=>{body.push(...vlq(event.tick-previous),...event.data);previous=event.tick});
  body.push(0,0xff,0x2f,0);
  return [0x4d,0x54,0x72,0x6b,(body.length>>>24)&255,(body.length>>>16)&255,(body.length>>>8)&255,body.length&255,...body];
}
function buildMidi(tracks,bpm=120) {
  const ppq=480, micro=Math.round(60000000/Math.max(1,bpm));
  const conductor=[0x4d,0x54,0x72,0x6b,0,0,0,0,0,0xff,0x03,10,77,65,85,78,78,32,84,69,77,80,0,0xff,0x51,3,(micro>>>16)&255,(micro>>>8)&255,micro&255,0,0xff,0x58,4,4,2,24,8,0,0xff,0x2f,0];
  const len=conductor.length-8;
  conductor[4]=(len>>>24)&255;conductor[5]=(len>>>16)&255;conductor[6]=(len>>>8)&255;conductor[7]=len&255;
  const count=tracks.length+1;
  const header=[0x4d,0x54,0x68,0x64,0,0,0,6,0,1,(count>>>8)&255,count&255,1,0xe0];
  const out=[...header,...conductor];
  tracks.forEach(track=>out.push(...trackChunk(track.name,track.channel,track.program,track.notes)));
  return new Uint8Array(out);
}
function bytesToBase64(bytes) {
  let binary='';
  const step=0x8000;
  for(let i=0;i<bytes.length;i+=step)binary+=String.fromCharCode(...bytes.subarray(i,i+step));
  return btoa(binary);
}
async function saveMidiBytes(bytes,filename) {
  const result=await window.maunnProduction.saveMidi({filename,dataBase64:bytesToBase64(bytes)});
  if(result.canceled)return false;
  return true;
}
function createArrangement(settings) {
  const info=midiKeyInfo(settings.key),content=settings.contentMode||'chords+melody';
  const random=makeRandom([settings.bpm,settings.key,settings.bars,settings.genre,settings.artist,content].join('|'));
  const progression=GENRE_PROGRESSIONS[settings.genre]||[0,4,5,3];
  const melodyShape=MELODY_SHAPES[settings.genre]||MELODY_SHAPES.Pop;
  const chordNotes=[],bassNotes=[],leadNotes=[],arpNotes=[];
  const ticksPerBar=1920;
  const sparse=['Ambient','Cinematic'].includes(settings.genre);
  const trap=['Trap','Hip-Hop'].includes(settings.genre);
  const wantsChords=content==='chords'||content==='chords+melody';
  const wantsBass=content==='bassline';
  const wantsMelody=content==='melody'||content==='chords+melody';
  const wantsArp=content==='arp';
  for(let bar=0;bar<settings.bars;bar++){
    const start=bar*ticksPerBar,degree=progression[bar%progression.length];
    const chord=[scaleNote(info,degree,48),scaleNote(info,degree+2,48),scaleNote(info,degree+4,48)];
    if(['Ambient','R&B','Cinematic'].includes(settings.genre))chord.push(scaleNote(info,degree+6,48));
    if(wantsChords){
      chord.forEach((note,i)=>addNote(chordNotes,start,ticksPerBar-50,note+(i===2&&settings.genre==='Trance'?12:0),i===0?76:66));
    }
    if(wantsBass){
      const bassRoot=scaleNote(info,degree,36);
      const bassPattern=trap?[0,720,960,1440]:['House','Disco'].includes(settings.genre)?[0,480,960,1440]:[0,960];
      bassPattern.forEach((beat,index)=>{
        const pitch=index===2&&random()>.55?scaleNote(info,degree+4,36):bassRoot;
        const duration=trap?180:Math.min(420,ticksPerBar-beat-20);
        addNote(bassNotes,start+beat,duration,pitch,trap?86:77);
      });
    }
    if(wantsMelody){
      const shape=melodyShape.slice();
      const steps=trap?[0,2,4,6]:[0,1,2,3,4,5,6,7];
      steps.forEach((step,index)=>{
        const chance=sparse?(index%2===0?.72:.32):trap?.75:.88;
        if(random()>chance)return;
        const offset=shape[(bar+index)%shape.length];
        const variation=random()>.74?(random()>.5?2:-2):0;
        const pitch=scaleNote(info,degree+offset+variation,72);
        const tick=start+step*240;
        const duration=(trap?120:180)+Math.floor(random()*90);
        addNote(leadNotes,tick,duration,pitch,65+Math.floor(random()*25));
      });
    }
    if(wantsArp){
      const arpDegrees=[degree,degree+2,degree+4,degree+2,degree+4,degree+6,degree+4,degree+2];
      const arpSteps=trap?12:8;
      for(let step=0;step<arpSteps;step++){
        const degreeOffset=arpDegrees[step%arpDegrees.length];
        const octave=step>=4?12:0;
        const note=scaleNote(info,degreeOffset,72)+octave;
        const tick=start+step*(ticksPerBar/arpSteps);
        addNote(arpNotes,tick,Math.round(ticksPerBar/arpSteps*.78),note,68+Math.floor(random()*18));
      }
    }
  }
  const tracks=[];
  if(wantsChords)tracks.push({name:'MAUNN - Chords',channel:0,program:4,notes:chordNotes});
  if(wantsBass)tracks.push({name:'MAUNN - Bassline',channel:1,program:38,notes:bassNotes});
  if(wantsMelody)tracks.push({name:'MAUNN - Melody',channel:2,program:81,notes:leadNotes});
  if(wantsArp)tracks.push({name:'MAUNN - Arpeggio',channel:3,program:10,notes:arpNotes});
  return tracks;
}

$('randomizeMidi').addEventListener('click',()=>{
  const keys=['C Major','A Minor','D Minor','F Major','G Minor','E Minor','G Major','B Minor'];
  const genres=Object.keys(GENRE_PROGRESSIONS);
  $('midiBpm').value=String(80+Math.floor(Math.random()*81));
  $('midiKey').value=keys[Math.floor(Math.random()*keys.length)];
  $('midiLength').value=String([4,8,16,24][Math.floor(Math.random()*4)]);
  $('midiGenre').value=genres[Math.floor(Math.random()*genres.length)];
  $('midiStatus').textContent='A new starting point is ready. Add an artist reference or generate the MIDI.';
});
$('generateMidi').addEventListener('click',async()=>{
  const bpm=Number($('midiBpm').value),bars=Number($('midiLength').value),key=$('midiKey').value,genre=$('midiGenre').value,artist=$('midiArtist').value.trim(),contentMode=$('midiContent').value;
  if(!Number.isFinite(bpm)||bpm<40||bpm>240){$('midiStatus').textContent='BPM must be between 40 and 240.';$('midiStatus').className='status error';return}
  if(!Number.isInteger(bars)||bars<1||bars>64){$('midiStatus').textContent='Length must be 1 to 64 bars.';$('midiStatus').className='status error';return}
  const button=$('generateMidi');button.disabled=true;$('midiStatus').className='status';$('midiStatus').textContent='Creating your original MIDI arrangement…';
  try{
    const tracks=createArrangement({bpm,bars,key,genre,artist,contentMode});
    const bytes=buildMidi(tracks,bpm);
    const saved=await saveMidiBytes(bytes,'MAUNN-'+contentMode+'-'+genre.replace(/[^A-Za-z0-9]+/g,'-')+'-'+key.replace(/ /g,'-')+'.mid');
    if(saved){
      $('previewTempo').textContent=String(bpm);$('previewKey').textContent=key;$('previewBars').textContent=String(bars);$('previewTracks').textContent=String(tracks.length);
      $('midiStatus').textContent='MIDI saved with '+tracks.length+' track'+(tracks.length===1?'':'s')+' for '+$('midiContent').selectedOptions[0].textContent+'. Assign instruments in FL Studio.';$('midiStatus').className='status good';
    }else{$('midiStatus').textContent='Save cancelled.';}
  }catch(error){$('midiStatus').textContent='MIDI export failed: '+(error.message||error);$('midiStatus').className='status error'}
  finally{button.disabled=false}
});

let audioFile=null;
$('audioFile').addEventListener('change',()=>{
  audioFile=$('audioFile').files&&$('audioFile').files[0]||null;
  $('convertAudio').disabled=!audioFile;
  $('audioStatus').textContent=audioFile?('Selected: '+audioFile.name+' · '+(audioFile.size/1024/1024).toFixed(1)+' MB'):'No audio file selected.';
  $('audioResult').textContent='';
});
function detectPitch(frame,sampleRate) {
  let energy=0;
  for(let i=0;i<frame.length;i+=2)energy+=frame[i]*frame[i];
  const rms=Math.sqrt(energy/(frame.length/2));
  if(rms<0.009)return null;
  const minLag=Math.max(2,Math.floor(sampleRate/1000));
  const maxLag=Math.min(190,Math.floor(sampleRate/58));
  let bestLag=-1,bestCorr=0;
  const values=new Float32Array(maxLag+1);
  for(let lag=minLag;lag<=maxLag;lag++){
    let sum=0,a=0,b=0;
    for(let i=0;i<frame.length-lag;i+=2){
      const x=frame[i],y=frame[i+lag];sum+=x*y;a+=x*x;b+=y*y;
    }
    const corr=sum/Math.sqrt((a*b)||1);
    values[lag]=corr;
    if(corr>bestCorr){bestCorr=corr;bestLag=lag}
  }
  if(bestLag<0||bestCorr<0.48)return null;
  const left=values[Math.max(minLag,bestLag-1)],middle=values[bestLag],right=values[Math.min(maxLag,bestLag+1)];
  const denom=left-2*middle+right;
  const shift=denom?0.5*(left-right)/denom:0;
  const period=bestLag+Math.max(-0.5,Math.min(0.5,shift));
  const frequency=sampleRate/period;
  if(frequency<55||frequency>1100)return null;
  return Math.round(69+12*Math.log2(frequency/440));
}
function medianNote(frames,index){
  const values=[frames[index-1],frames[index],frames[index+1]].filter(value=>value!==null&&value!==undefined).sort((a,b)=>a-b);
  return values.length?values[Math.floor(values.length/2)]:null;
}
function pitchFramesToNotes(frames,hop,rate,bpm){
  const notes=[];let current=null,start=0,last=-1;
  const secondsPerFrame=hop/rate,ticksPerSecond=480*bpm/60;
  for(let i=0;i<frames.length;i++){
    const note=medianNote(frames,i);
    if(note!==current){
      if(current!==null&&last>=start){
        const duration=(last-start+1)*secondsPerFrame;
        if(duration>=0.085)notes.push({tick:Math.round(start*secondsPerFrame*ticksPerSecond),duration:Math.max(45,Math.round(duration*ticksPerSecond)),note:current,velocity:82});
      }
      current=note;start=i;
    }
    last=i;
  }
  if(current!==null){
    const duration=(last-start+1)*secondsPerFrame;
    if(duration>=0.085)notes.push({tick:Math.round(start*secondsPerFrame*ticksPerSecond),duration:Math.max(45,Math.round(duration*ticksPerSecond)),note:current,velocity:82});
  }
  return notes;
}
$('convertAudio').addEventListener('click',async()=>{
  if(!audioFile)return;
  const button=$('convertAudio');button.disabled=true;$('audioStatus').className='status';$('audioResult').textContent='';
  let context=null;
  try{
    $('audioStatus').textContent='Decoding audio…';
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)throw new Error('Web Audio is not available in this app.');
    context=new AudioCtx();
    const raw=await audioFile.arrayBuffer();
    const decoded=await context.decodeAudioData(raw.slice(0));
    const originalRate=decoded.sampleRate;
    const seconds=Math.min(decoded.duration,45);
    const sourceSamples=Math.floor(seconds*originalRate);
    const factor=Math.max(1,Math.floor(originalRate/11025));
    const rate=originalRate/factor;
    const mono=new Float32Array(Math.ceil(sourceSamples/factor));
    const channels=[];
    for(let c=0;c<decoded.numberOfChannels;c++)channels.push(decoded.getChannelData(c));
    for(let i=0,j=0;i<sourceSamples;i+=factor,j++){
      let sum=0;
      for(let c=0;c<channels.length;c++)sum+=channels[c][i]||0;
      mono[j]=sum/channels.length;
    }
    const frameSize=2048,hop=1024,frames=[];
    const total=Math.max(0,Math.floor((mono.length-frameSize)/hop)+1);
    for(let frameNo=0;frameNo<total;frameNo++){
      const start=frameNo*hop;
      frames.push(detectPitch(mono.subarray(start,start+frameSize),rate));
      if(frameNo%24===0){$('audioStatus').textContent='Analysing pitch… '+Math.min(99,Math.round(frameNo/Math.max(1,total)*100))+'%';await new Promise(resolve=>setTimeout(resolve,0));}
    }
    const notes=pitchFramesToNotes(frames,hop,rate,120);
    if(!notes.length)throw new Error('No stable pitched notes were detected. Try a cleaner single-note melody or bass line.');
    const bytes=buildMidi([{name:'Audio - Estimated Melody',channel:0,program:80,notes}],120);
    const saved=await saveMidiBytes(bytes,(audioFile.name.replace(/\.[^.]+$/,'')||'audio')+'-melody.mid');
    if(saved){
      $('audioStatus').textContent='MIDI export saved.';
      $('audioStatus').className='status good';
      $('audioResult').textContent=notes.length+' note events extracted from approximately '+seconds.toFixed(1)+' seconds. '+(decoded.duration>45?'Only the first 45 seconds were analysed.':'');
    }else{$('audioStatus').textContent='Save cancelled.'}
  }catch(error){$('audioStatus').textContent=error.message||'Audio conversion failed.';$('audioStatus').className='status error'}
  finally{if(context){try{await context.close()}catch{}}button.disabled=!audioFile}
});

const SHORTCUTS = [
['Global','Ctrl/Cmd+Alt/Opt+Z','Undo step-by-step'],
['Global','Ctrl/Cmd+Z','Undo / redo last edit'],
['File operations','Alt/Opt+0…9','Open recent files'],
['File operations','Ctrl/Cmd+N','Save new version'],
['File operations','Ctrl/Cmd+O','Open file'],
['File operations','Ctrl/Cmd+R','Export WAV'],
['File operations','Ctrl/Cmd+S','Save file'],
['File operations','Ctrl/Cmd+Shift+H','Arrange windows'],
['File operations','Ctrl/Cmd+Shift+M','Export MIDI'],
['File operations','Ctrl/Cmd+Shift+R','Export MP3'],
['File operations','Ctrl/Cmd+Shift+S','Save As'],
['Pattern selector','1…9 (Numpad)','Select patterns 1…9'],
['Pattern selector','+ / -','Next / previous pattern'],
['Pattern selector','Ctrl/Cmd+F4','Next empty pattern'],
['Pattern selector','F2','Rename selected pattern'],
['Pattern selector','F4','Next empty pattern with naming dialog'],
['Channel Rack','1…9, 0','Mute / unmute first 10 channels'],
['Channel Rack','Up / Down','Select channel above / below'],
['Channel Rack','Page Up / Page Down','Next / previous channel group'],
['Channel Rack','Alt/Opt+C','Clone selected channels'],
['Channel Rack','Alt/Opt+Del','Delete selected channels'],
['Channel Rack','Alt/Opt+Up / Down','Move selected channels'],
['Channel Rack','Alt/Opt+G','Group selected channels'],
['Channel Rack','Alt/Opt+M','Toggle Mixer track selectors'],
['Channel Rack','Alt/Opt+U','Unzip selected channels'],
['Channel Rack','Alt/Opt+Z','Zip selected channels'],
['Channel Rack','Ctrl/Cmd+1…9, 0','Solo / unsolo first 10 channels'],
['Channel Rack','Ctrl/Cmd+Alt/Opt+R','Force restretch audio clip channels'],
['Channel Rack','Ctrl/Cmd+C / V / X','Copy / paste / cut channel steps'],
['Channel Rack','Ctrl/Cmd+L','Route channels to free Mixer tracks'],
['Channel Rack','Ctrl+Enter / Cmd+Return','Focus Playlist'],
['Channel Rack','Shift+Ctrl/Cmd+Left / Right','Shift steps left / right'],
['Channel Rack','Shift+Up / Down','Move channel selection'],
['Channel Rack','Shift+Mouse-wheel','Move selected channel / change pattern'],
['Transport','0 (Numpad)','Fast forward'],
['Transport','* / / (Numpad)','Next / previous bar in Song mode'],
['Transport','L','Switch Pattern / Song mode'],
['Transport','R','Toggle recording'],
['Transport','Backspace','Toggle Line / None snap'],
['Transport','Space','Start / stop playback'],
['Transport','Ctrl/Cmd+B','Toggle blend notes'],
['Transport','Ctrl/Cmd+E','Toggle Step Edit mode'],
['Transport','Ctrl/Cmd+H','Stop sound (panic)'],
['Transport','Ctrl/Cmd+I','Wait for input to start recording'],
['Transport','Ctrl/Cmd+M','Toggle metronome'],
['Transport','Ctrl/Cmd+P','Recording metronome precount'],
['Transport','Ctrl/Cmd+Space','Start / pause playback'],
['Transport','Ctrl/Cmd+T','Toggle typing keyboard to piano keyboard'],
['Window navigation','Enter','Maximize / minimize Playlist'],
['Window navigation','Esc','Close a window'],
['Window navigation','F1','Help'],
['Window navigation','F5 / F6 / F7','Playlist / Step Sequencer / Piano roll'],
['Window navigation','F8','Plugin Picker'],
['Window navigation','F9','Show / hide Mixer'],
['Window navigation','F10','Show / hide MIDI settings'],
['Window navigation','F11','Song info window'],
['Window navigation','F12','Close all windows'],
['Window navigation','Tab','Cycle nested windows'],
['Window navigation','Alt/Opt+F8','Show / hide Sample Browser'],
['Mixer','S','Solo current track'],
['Mixer','Alt/Opt+L','Select channels linked to selected Mixer track'],
['Mixer','Alt/Opt+Left / Right','Move selected Mixer tracks'],
['Mixer','Alt/Opt+R','Render armed tracks to WAV'],
['Mixer','Alt/Opt+S','Alt Solo routed tracks'],
['Mixer','Alt/Opt+W','Toggle peak-meter Wave view'],
['Mixer','Ctrl/Cmd+A','Select all Mixer tracks'],
['Mixer','Ctrl/Cmd+L','Link selected channels to Mixer track'],
['Mixer','Ctrl/Cmd+Shift+Left-click','Select multiple Mixer tracks'],
['Mixer','Ctrl/Cmd+Shift+S','Save Mixer track state'],
['Mixer','Ctrl+Enter / Ctrl+Return','Show / hide Mixer track properties'],
['Mixer','F2','Rename selected Mixer track'],
['Mixer','Shift+Mouse-wheel','Move selected Mixer tracks left / right'],
['Mixer','Shift+Ctrl/Cmd+L','Link channels starting from selected Mixer track'],
['Playlist','5','Zoom on selection'],
['Playlist','6','Zoom on Performance Clips'],
['Playlist','7 / 8','Transpose down / up'],
['Playlist','9','Reverse audio clips'],
['Playlist','B / C / D / E','Paint / Slice / Delete / Select tool'],
['Playlist','P / S / T / Y / Z','Draw / Slip / Mute / Playback / Zoom tool'],
['Playlist','Alt','Temporarily bypass snap'],
['Playlist','Backspace','Toggle Global Snap'],
['Playlist','Del','Delete selected clip / pattern data'],
['Playlist','Double left-click','Open clip / pattern properties'],
['Playlist','Double right-click','Activate Mute tool'],
['Playlist','Home','Move playback marker to start'],
['Playlist','Insert','Slice clip at cursor'],
['Playlist','Right-click','Activate Delete tool'],
['Playlist','Alt/Opt+* / /','Jump to next / previous song marker'],
['Playlist','Alt/Opt+G','Ungroup selection'],
['Playlist','Alt/Opt+M','Mute selection'],
['Playlist','Alt/Opt+P','Open Picker Panel'],
['Playlist','Alt/Opt+Right-click','Audition selected clip'],
['Playlist','Alt/Opt+Shift+M','Unmute selection'],
['Playlist','Alt/Opt+T','Add time marker'],
['Playlist','Ctrl/Cmd+A','Select all'],
['Playlist','Ctrl/Cmd+Alt/Opt+C','Consolidate selected clips from first clip'],
['Playlist','Ctrl/Cmd+Alt/Opt+G','Grid color'],
['Playlist','Ctrl/Cmd+Alt/Opt+Home','Toggle resizing from left'],
['Playlist','Ctrl/Cmd+Alt/Opt+Shift+C','Consolidate from Playlist start'],
['Playlist','Ctrl/Cmd+B','Duplicate selection right'],
['Playlist','Ctrl/Cmd+C / V / X','Copy / paste / cut selection'],
['Playlist','Ctrl/Cmd+D','Deselect selection'],
['Playlist','Ctrl/Cmd+Delete','Delete timeline space in selection'],
['Playlist','Ctrl/Cmd+F8','Open Project Picker'],
['Playlist','Ctrl/Cmd+Insert','Add timeline space in selection'],
['Playlist','Ctrl/Cmd+Left / Right','Select time before / after selection'],
['Playlist','Ctrl/Cmd+Left-click','Select'],
['Playlist','Ctrl/Cmd+P','Toggle Performance Mode'],
['Playlist','Ctrl/Cmd+Right-click','Zoom on selection'],
['Playlist','Ctrl/Cmd+Shift+Left-click','Add to selection'],
['Playlist','Ctrl/Cmd+Shift+Right-click','Zoom to selected clip'],
['Playlist','Ctrl/Cmd+T','Add time marker'],
['Playlist','Ctrl+Enter / Cmd+Return','Select time around selection'],
['Playlist','Shift+0','Center Playlist on play-head'],
['Playlist','Shift+1…3','Horizontal zoom levels'],
['Playlist','Shift+4','Horizontal zoom: show all'],
['Playlist','Shift+5','Zoom to selection'],
['Playlist','Shift+6','Fit Performance Zone'],
['Playlist','Shift+Mouse-wheel','Reorder clip tracks'],
['Playlist','Shift+Alt/Opt+Mouse-wheel','Nudge clip position'],
['Playlist','Shift+Alt/Opt+T','Set time signature'],
['Playlist','Shift+C','Select clips by source'],
['Playlist','Shift+G','Group selected clips'],
['Playlist','Shift+I','Invert selection'],
['Playlist','Shift+Left / Right','Move selection left / right'],
['Playlist','Shift+Left-click','Clone selection'],
['Playlist','Shift+M','Switch stretch mode'],
['Playlist','Shift+Q','Quick quantize clip start times'],
['Playlist','Shift+Up / Down','Move selection up / down'],
['Piano roll','B / C / D / E','Paint / Slice / Delete / Select tool'],
['Piano roll','F','Show next event-lane property'],
['Piano roll','G / K','Select channel above / below'],
['Piano roll','H / J','Select next / previous channel with notes'],
['Piano roll','M','Toggle keyboard view mode'],
['Piano roll','O','Toggle portamento'],
['Piano roll','P','Draw tool'],
['Piano roll','S','Toggle slide note'],
['Piano roll','T / Y / Z','Mute / Playback / Zoom tool'],
['Piano roll','Alt','Temporarily bypass snap'],
['Piano roll','Backspace','Toggle Global Snap'],
['Piano roll','Del / Right-click','Delete selected notes'],
['Piano roll','Double left-click note','Open note properties'],
['Piano roll','PgUp / PgDown','Zoom in / out'],
['Piano roll','Alt/Opt+A','Arpeggiator'],
['Piano roll','Alt/Opt+Arrow keys','Nudge position'],
['Piano roll','Alt/Opt+B','View note helpers'],
['Piano roll','Alt/Opt+C','Change note color'],
['Piano roll','Alt/Opt+E','Riff machine'],
['Piano roll','Alt/Opt+F','Flam'],
['Piano roll','Alt/Opt+G','Ungroup selected notes'],
['Piano roll','Alt/Opt+K','Limit tool'],
['Piano roll','Alt/Opt+L','Articulate tool'],
['Piano roll','Alt/Opt+M','Mute selection'],
['Piano roll','Alt/Opt+Mouse-wheel','Change selected note property'],
['Piano roll','Alt/Opt+N','Switch waveform helper view'],
['Piano roll','Alt/Opt+O','LFO tool'],
['Piano roll','Alt/Opt+Q','Quantize'],
['Piano roll','Alt/Opt+R','Randomize tool'],
['Piano roll','Alt/Opt+S','Strum tool'],
['Piano roll','Alt/Opt+Shift+M','Unmute selection'],
['Piano roll','Alt/Opt+U','Chop tool'],
['Piano roll','Alt/Opt+V','Toggle Ghost Channels'],
['Piano roll','Alt/Opt+W','Claw Machine tool'],
['Piano roll','Alt/Opt+X','Scale Levels tool'],
['Piano roll','Alt/Opt+Y','Score Flipper tool'],
['Piano roll','Ctrl/Cmd+A','Select all'],
['Piano roll','Ctrl/Cmd+Alt/Opt+G','Grid color'],
['Piano roll','Ctrl/Cmd+Alt/Opt+Home','Allow resizing from left'],
['Piano roll','Ctrl/Cmd+B','Duplicate selection right'],
['Piano roll','Ctrl/Cmd+C / V / X','Copy / paste / cut selection'],
['Piano roll','Ctrl/Cmd+D','Deselect selection'],
['Piano roll','Ctrl/Cmd+Delete','Delete space equal to selection'],
['Piano roll','Ctrl/Cmd+G','Glue selected notes'],
['Piano roll','Ctrl/Cmd+I','Insert current controller value'],
['Piano roll','Ctrl/Cmd+Insert','Insert space equal to selection'],
['Piano roll','Ctrl/Cmd+L','Quick legato'],
['Piano roll','Ctrl/Cmd+Left / Right','Select time before / after selection'],
['Piano roll','Ctrl/Cmd+Left-click','Select'],
['Piano roll','Ctrl/Cmd+M','Import MIDI file'],
['Piano roll','Ctrl/Cmd+Q','Quick Quantize'],
['Piano roll','Ctrl/Cmd+Return','Select time around selection'],
['Piano roll','Ctrl/Cmd+Right-click','Zoom on selection'],
['Piano roll','Ctrl/Cmd+Shift+Left-click','Add to selection'],
['Piano roll','Ctrl/Cmd+U','Quick Chop'],
['Piano roll','Ctrl/Cmd+Up / Down','Transpose selection one octave'],
['Piano roll','Draw tool + Shift','Extend note length'],
['Piano roll','Left-Alt/Opt+Right-click','Audio preview'],
['Piano roll','Left-Shift+Left-click','Add and resize notes'],
['Piano roll','Left-Shift+Right-click','Pan view'],
['Piano roll','Middle mouse click','Pan view (hold and drag)'],
['Piano roll','Middle mouse + right-click','Piano roll context tool menu'],
['Piano roll','Right-Alt/Opt+Right-click','Quantize selected notes'],
['Piano roll','Right-Shift+Left-click','Slice notes'],
['Piano roll','Right-Shift+Right-click','Slice notes and delete smallest part'],
['Piano roll','Shift+0','Center Playlist on play-head'],
['Piano roll','Shift+1…3','Horizontal zoom levels'],
['Piano roll','Shift+4 / Shift+5','Show all / zoom to selection'],
['Piano roll','Shift+Alt/Opt+Mouse-wheel','Nudge notes on mouse-over'],
['Piano roll','Shift+Alt/Opt+T','Set time signature'],
['Piano roll','Shift+C','Select by color'],
['Piano roll','Shift+Ctrl/Cmd+V','Paste from MIDI clipboard'],
['Piano roll','Shift+D','Discard selected note lengths'],
['Piano roll','Shift+F','Cycle through note properties'],
['Piano roll','Shift+G','Group selected'],
['Piano roll','Shift+H / Shift+K','Select next channel with notes / next channel'],
['Piano roll','Shift+I','Invert selection'],
['Piano roll','Shift+Left / Right','Move selection left / right'],
['Piano roll','Shift+Left-click','Clone selection'],
['Piano roll','Shift+M','Select groups of notes at random'],
['Piano roll','Shift+N','Turn off selected chord'],
['Piano roll','Shift+R','Select at random'],
['Piano roll','Shift+Up / Down','Move selection up / down'],
['Browser','Enter / Return','Replace channel with Browser item'],
['Browser','Ctrl+Alt+Click','Replace channel with Browser item'],
['Browser','Right-click / Shift+Left-click','Start playback from cursor'],
['Browser','Shift+Up / Down','Step through items with preview'],
['Browser','Shift+Left-click','Select multiple Browser items'],
['Miscellaneous','F3','Open tool selector for active window'],
['Miscellaneous','Right-click','Open multi-select menu options'],
['Miscellaneous','Alt/Opt+Ctrl/Cmd+Space','Add a long space while entering text'],
['Miscellaneous','Alt/Opt+Numpad 2…6','Change typing-keyboard octave'],
['Miscellaneous','Alt/Opt+Shift+Space','Add a short space while entering text']
];
function renderShortcuts() {
  const query=$('shortcutSearch').value.trim().toLowerCase();
  const category=$('shortcutCategory').value;
  const list=SHORTCUTS.filter(row=>(category==='all'||row[0]===category)&&(!query||row.join(' ').toLowerCase().includes(query)));
  $('shortcutCount').textContent=list.length+' / '+SHORTCUTS.length+' REFERENCE ENTRIES';
  if(!list.length){$('shortcutResults').innerHTML='<p class="lede">No matching shortcuts. Try a different search.</p>';return}
  const groups=new Map();
  list.forEach(row=>{if(!groups.has(row[0]))groups.set(row[0],[]);groups.get(row[0]).push(row)});
  let html='';
  for(const [name,rows] of groups){
    html+='<div class="shortcut-category">'+escapeHtml(name)+'</div><div class="shortcut-list">';
    rows.forEach(row=>{html+='<div class="shortcut-row"><div class="shortcut-key">'+escapeHtml(row[1])+'</div><div class="shortcut-action">'+escapeHtml(row[2])+'</div></div>'});
    html+='</div>';
  }
  $('shortcutResults').innerHTML=html;
}
[...new Set(SHORTCUTS.map(row=>row[0]))].forEach(name=>{
  const option=document.createElement('option');option.value=name;option.textContent=name;$('shortcutCategory').append(option);
});
$('shortcutSearch').addEventListener('input',renderShortcuts);
$('shortcutCategory').addEventListener('change',renderShortcuts);
renderShortcuts();
