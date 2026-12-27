<script setup>
import {createScene} from '~~/src/scene.js';
import {OWN_CHANNELS} from '~~/src/props.js';
import {prepareOriginalCues} from '~~/src/original/cues.js';
import {BULBS} from '~~/src/sequences/field.js';
import {SEQUENCES} from '~~/src/sequences/index.js';
import {SHOW_BRIGHTNESS} from '~~/src/software/plan.js';
import {formatTime} from '~/composables/useShowPlayer.js';

// Sequences on our house only: pick one from the playlist and watch it on the
// 3D model. Generated sequences (src/sequences/) run on their own clock; the
// main show follows its soundtrack, as on the light show page.
const SITE='https://winterlight.alexander-df0.workers.dev';
const TITLE='Winterlight · Sequences';
const DESCRIPTION='Play the loops between shows and the main show on the 3D model of our house.';
useHead({title:TITLE,link:[{rel:'canonical',href:`${SITE}/sequences.html`}]});
useSeoMeta({description:DESCRIPTION,ogTitle:TITLE,ogDescription:DESCRIPTION,ogUrl:`${SITE}/sequences.html`,ogImage:`${SITE}/og-image.jpg`,twitterCard:'summary_large_image'});

const REPEAT_TIP='On: the sequence loops. Off: at its end the next sequence in the list starts.';
const route=useRoute();
const viewport=ref(),timeline=ref(),audio=ref();
const state=reactive({current:SEQUENCES[0].id,playing:false,brightness:SHOW_BRIGHTNESS,repeat:true,volume:35,time:'0:00',duration:formatTime(SEQUENCES[0].seconds),sceneError:'',showNote:''});
const current=computed(()=>SEQUENCES.find(s=>s.id===state.current));
let scene=null,cues=null,frameRequest=0;

// The clock: a generated sequence counts seconds from when play was pressed;
// the main show reads its soundtrack.
let started=0,offset=0;
const now=()=>performance.now()/1000;
function time(){
 if(current.value.show)return audio.value?.currentTime||0;
 return state.playing?offset+now()-started:offset;
}
function setTime(t){
 if(current.value.show){if(audio.value)audio.value.currentTime=t;return;}
 offset=t;started=now();
}
async function play(){
 if(current.value.show){
  if(!cues)await loadCues();
  try{await audio.value.play();}catch(error){state.showNote=`Playback could not start: ${error.message}`;return;}
 }else{started=now();}
 state.playing=true;
}
function pause(){
 if(current.value.show)audio.value?.pause();else offset=time();
 state.playing=false;
}
const togglePlay=()=>state.playing?pause():play();
const restart=()=>setTime(0);

// Picking a sequence starts it from the top; a playing playlist keeps playing.
function pick(id,autoplay=state.playing){
 if(state.playing)pause();
 state.current=id;offset=0;state.showNote='';
 if(audio.value)audio.value.currentTime=0;
 state.duration=formatTime(current.value.seconds);
 if(autoplay)play();
}
// Picked by hand, the choice also goes in the URL, so it can be shared and survives a reload.
function choose(id){
 pick(id,true);
 const url=new URL(location.href);if(id===SEQUENCES[0].id)url.searchParams.delete('sequence');else url.searchParams.set('sequence',id);
 history.replaceState(history.state,'',url);
}
function next(){const i=SEQUENCES.findIndex(s=>s.id===state.current);pick(SEQUENCES[(i+1)%SEQUENCES.length].id,true);}

async function loadCues(){
 try{
  const response=await fetch('/outputs/original-house-cues.json');
  if(!response.ok)throw new Error();
  cues=prepareOriginalCues(await response.json(),OWN_CHANNELS);
 }catch{state.showNote='The show\'s cue file could not be loaded.';}
}

const states=new Uint8Array(OWN_CHANNELS.length),levels=new Uint8Array(OWN_CHANNELS.length),pixels=new Float32Array(BULBS.length*3);
let scrubbing=false,lastUI=0;
function animate(stamp){
 frameRequest=requestAnimationFrame(animate);
 const seq=current.value;let t=time();
 // At the end: loop, or move on to the next sequence in the list.
 if(state.playing&&t>=seq.seconds){
  if(state.repeat||SEQUENCES.length<2){setTime(0);if(seq.show)audio.value.play().catch(()=>{});t=0;}
  else{next();return;}
 }
 if(seq.show){if(cues)cues.stateAt(t,states,levels);else{states.fill(0);levels.fill(0);}scene?.draw(states,levels,state.brightness/100,true);}
 else scene?.drawPixels(seq.pixels(t,pixels),state.brightness/100);
 if(!state.playing||stamp-lastUI>80){
  lastUI=stamp;state.time=formatTime(t);
  const el=timeline.value;if(el){el.max=seq.seconds;if(!scrubbing)el.value=t;el.style.setProperty('--progress',`${Math.min(100,t/seq.seconds*100)}%`);}
 }
}
const scrubStart=()=>{scrubbing=true;};
const scrub=e=>{scrubbing=true;setTime(+e.target.value);};
const scrubDone=e=>{setTime(+e.target.value);scrubbing=false;};

function onKey(e){
 const tag=e.target?.tagName;
 if(e.metaKey||e.ctrlKey||e.altKey||tag==='INPUT'||tag==='TEXTAREA'||tag==='BUTTON')return;
 if(e.key===' '){e.preventDefault();togglePlay();}
}

watch(()=>state.brightness,()=>scene?.setBrightness());
watch(()=>state.volume,v=>{if(audio.value)audio.value.volume=v/100;});
const view=name=>scene?.view(name);

onMounted(()=>{
 try{scene=createScene(viewport.value);scene.view('video');}catch(error){state.sceneError='The 3D scene needs WebGL. Enable hardware acceleration or try a WebGL-capable browser.';console.error(error);}
 // ?sequence= opens a given one. During hydration the router briefly reports the
 // prerendered path without its query, so follow it once it settles.
 watch(()=>route.query.sequence,id=>{if(id!==state.current&&SEQUENCES.some(s=>s.id===id))pick(id,false);},{immediate:true});
 audio.value.volume=state.volume/100;
 audio.value.addEventListener('pause',()=>{if(current.value.show&&!audio.value.ended)state.playing=false;});
 addEventListener('keydown',onKey);
 frameRequest=requestAnimationFrame(animate);
 window.winterlightSequences={get status(){return {sequence:state.current,time:time(),playing:state.playing,lit:current.value.show?[...states].filter(Boolean).length:BULBS.filter(b=>pixels[b.i*3]+pixels[b.i*3+1]+pixels[b.i*3+2]>0).length};},pick,play,pause,setTime};
});
onBeforeUnmount(()=>{cancelAnimationFrame(frameRequest);removeEventListener('keydown',onKey);audio.value?.pause();delete window.winterlightSequences;});
</script>

<template>
  <div id="app" class="show-page sequences-page">
    <FestiveSky />
    <AppHeader />

    <main class="show-main">
      <section class="stage" data-mode="ours" aria-label="3D model of our house">
        <div class="panes">
          <section class="pane" data-house="ours">
            <div ref="viewport" class="viewport" />
            <div class="scene-heading">
              <h1 class="eyebrow scene-title"><span class="dot" /> Our house</h1>
              <p>{{ current.name }}</p>
            </div>
          </section>
        </div>
        <div class="scene-controls">
          <UButton size="xs" color="neutral" variant="soft" icon="i-lucide-scan-eye" label="Street view" @click="view('video')" />
          <UButton size="xs" color="neutral" variant="soft" icon="i-lucide-trees" label="Garden view" @click="view('orbit')" />
          <UButton size="xs" color="neutral" variant="soft" icon="i-lucide-footprints" label="Yard view" @click="view('yard')" />
        </div>
        <div class="scene-footer"><span>Drag to orbit · Scroll to zoom · Space plays or pauses</span></div>
        <div v-if="state.sceneError" id="scene-error">{{ state.sceneError }}</div>
      </section>

      <aside class="sidebar">
        <div class="field-title playlist-title">Playlist <InfoTip text="Every sequence drives every prop, so props that aren't built or connected yet simply stay dark on the real house. Tap a sequence to play it." label="About the playlist" /></div>
        <ul class="playlist" aria-label="Sequences">
          <li v-for="(s,k) in SEQUENCES" :key="s.id">
            <button type="button" class="seq" :class="{current:s.id===state.current}" :aria-current="s.id===state.current?'true':undefined" :data-sequence="s.id" @click="choose(s.id)">
              <span class="seq-number">
                <UIcon v-if="s.id===state.current&&state.playing" name="i-lucide-audio-lines" class="seq-playing" />
                <template v-else>{{ k+1 }}</template>
              </span>
              <span class="seq-text"><strong>{{ s.name }}</strong><small>{{ s.summary }}</small></span>
              <span class="seq-length">{{ formatTime(s.seconds) }}<UIcon v-if="s.loop" name="i-lucide-repeat" class="seq-loop" title="Loops" /></span>
            </button>
          </li>
        </ul>
        <div class="seq-about">
          <span class="label-with-tip">{{ current.name }} <InfoTip :text="current.about" :label="`About ${current.name}`" /></span>
          <a v-if="!current.show" class="text-button download" :href="`/outputs/fpp/${current.id}.fseq`" download><UIcon name="i-lucide-download" /> {{ current.id }}.fseq</a>
        </div>
        <p v-if="state.showNote" class="note">{{ state.showNote }}</p>

        <div class="settings">
          <label class="range-label" for="brightness"><span class="label-with-tip">Light intensity <InfoTip :text="`Starts at ${SHOW_BRIGHTNESS}%, the intensity the Falcon Player files are exported at. Moving it only changes this page.`" label="About light intensity" /></span> <span>{{ state.brightness }}%</span></label>
          <USlider id="brightness" v-model="state.brightness" :min="5" :max="100" size="sm" aria-label="Light intensity" />
          <div class="switch-row">
            <span class="label-with-tip">Repeat this sequence <InfoTip :text="REPEAT_TIP" label="About repeat" /></span>
            <USwitch id="repeat" v-model="state.repeat" aria-label="Repeat this sequence" />
          </div>
        </div>
      </aside>
    </main>

    <footer class="transport">
      <button id="play" class="play-button" :class="{playing:state.playing}" :aria-label="state.playing?'Pause':'Play'" @click="togglePlay">
        <UIcon :name="state.playing?'i-lucide-pause':'i-lucide-play'" />
      </button>
      <UButton id="restart" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="lg" aria-label="Back to the start" @click="restart" />
      <div class="timeline-wrap">
        <div class="timeline-top"><strong>{{ current.name }}</strong><span><b>{{ state.time }}</b> / <span>{{ state.duration }}</span></span></div>
        <input id="timeline" ref="timeline" class="timeline" type="range" aria-label="Position" min="0" :max="current.seconds" step="0.01" value="0"
          @pointerdown="scrubStart" @input="scrub" @change="scrubDone">
        <div class="timeline-labels"><span>0:00</span><span>{{ current.loop?'loops':'end' }}</span></div>
      </div>
      <label v-show="current.show" class="volume" aria-label="Volume"><UIcon name="i-lucide-volume-2" /><USlider v-model="state.volume" :min="0" :max="100" size="xs" aria-label="Volume" /></label>
    </footer>
    <audio ref="audio" preload="none" src="/media/wizards-in-winter.m4a" />
  </div>
</template>

<style scoped>
.playlist-title{margin-top:0;display:flex;align-items:center;gap:4px}
.playlist{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.seq{width:100%;display:flex;align-items:center;gap:12px;text-align:left;padding:10px 12px;border-radius:12px;cursor:pointer;color:inherit;
 background:#ffffff06;border:1px solid var(--hairline);transition:background .2s,border-color .2s,box-shadow .2s}
.seq:hover{background:#ffffff0d}
.seq.current{background:linear-gradient(135deg,#1b2a40cc,#142033cc);border-color:#efc19755;box-shadow:0 0 18px #efc19722}
.seq-number{display:grid;place-items:center;width:28px;height:28px;flex-shrink:0;border-radius:8px;font-size:12px;color:#9fb0c1;background:#ffffff0a;font-variant-numeric:tabular-nums}
.seq.current .seq-number{color:#2a1a0c;background:linear-gradient(135deg,#f6d3a8,#e7a96c)}
.seq-playing{width:15px;height:15px}
.seq-text{flex:1;min-width:0}
.seq-text strong{display:block;font-size:13px;font-weight:600}
.seq-text small{display:block;font-size:10px;color:var(--ui-text-muted);margin-top:3px}
.seq-length{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:#9fb0c1;font-variant-numeric:tabular-nums}
.seq-loop{width:12px;height:12px;color:var(--gold-soft)}
.seq-about{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;font-size:12px;color:#b8c7d3}
.download{display:inline-flex;align-items:center;gap:6px;font-size:12px}
</style>
