<script setup>
import {BAGS,STRING_FACTS,BOARD,WIRING,ROUNDS,EACH_ROUND,CHECKS,LISTING,LOG_FILE} from '~~/src/bench/bench.js';

// The bench test: every pixel string through one Baldrick 8 on the table
// before anything goes on the house. Content lives in src/bench/bench.js;
// the long-form notes are docs/baldrick.md.
definePageMeta({alias:['/bench.html']});
const n=v=>typeof v==='number'?v.toLocaleString('en'):v;
const totals={strings:BAGS.reduce((s,b)=>s+b.strings,0),pixels:BAGS.reduce((s,b)=>s+b.pixels,0)};

const SITE='https://winterlight.alexander-df0.workers.dev';
const TITLE='Winterlight · Bench test';
const DESCRIPTION='Testing every pixel string on the bench: how one power supply and one Baldrick 8 are wired, the strings\' data direction and colours, the controller settings, the test rounds and what to check when a string stays dark.';
useHead({title:TITLE,link:[{rel:'canonical',href:`${SITE}/bench.html`}],bodyAttrs:{class:'bench-page'}});
useSeoMeta({description:DESCRIPTION,ogType:'website',ogSiteName:'Winterlight',ogLocale:'en_GB',ogTitle:TITLE,ogDescription:DESCRIPTION,ogUrl:`${SITE}/bench.html`,
 ogImage:`${SITE}/og-image.jpg`,ogImageType:'image/jpeg',ogImageWidth:1200,ogImageHeight:630,ogImageAlt:'3D model of a house with a wireframe Christmas tree, a peace sign, Christmas circles and HAPPY HOLIDAYS letters lit up',
 twitterCard:'summary_large_image',twitterTitle:TITLE,twitterDescription:DESCRIPTION,twitterImage:`${SITE}/og-image.jpg`});
</script>

<template>
  <div class="costs-shell">
    <FestiveSky />
    <AppHeader />
    <main class="costs bench">
      <section class="intro">
        <h1>Bench test</h1>
        <p>Every one of the {{ totals.strings }} pixel strings goes through one Baldrick 8 on the table before anything goes on the house: one power supply, eight test leads, and the Pi 4 on the same switch.
          The controller's own settings are on the <a href="/setup.html">Pi and controller setup</a> page; where the parts go afterwards is on the <a href="/wiring.html#boxes">wiring plan</a>.</p>
      </section>

      <p class="callout warn" role="note"><UIcon name="i-lucide-triangle-alert" class="callout-icon" /><span><b>Set Test Mode's target to "configured".</b> With the target left empty the board shows test mode as running but sends black to every pixel: the string flashes for a moment when power arrives and then goes dark. It looks exactly like a wiring or direction fault, and cost us an afternoon on 19 Dec.</span></p>

      <section class="glass card" aria-labelledby="h-strings">
        <h2 id="h-strings">The strings</h2>
        <p class="lead">{{ totals.strings }} strings, {{ n(totals.pixels) }} pixels, from Ray Wu's store on <a :href="LISTING" target="_blank" rel="noopener">AliExpress</a>. Tape-label each string as it comes out of its bag; the test log uses these labels.</p>
        <div class="table-scroll"><table class="narrow">
          <thead><tr><th scope="col">Bag</th><th scope="col" class="num">Strings</th><th scope="col" class="num">Pixels</th><th scope="col">Labels</th></tr></thead>
          <tbody><tr v-for="b in BAGS" :key="b.labels"><td>{{ b.bag }}</td><td class="num">{{ b.strings }}</td><td class="num">{{ n(b.pixels) }}</td><td class="mono">{{ b.labels }}</td></tr></tbody>
        </table></div>
        <dl class="facts">
          <template v-for="f in STRING_FACTS" :key="f.term"><dt>{{ f.term }}</dt><dd v-html="f.html" /></template>
        </dl>
      </section>

      <section class="glass card" aria-labelledby="h-wiring">
        <h2 id="h-wiring">Wiring the bench</h2>
        <p class="lead">One Mean Well LRS-350-12 feeds both of the Baldrick's power inputs through two 20 A fuses, so all eight ports work. Keep the plug out of the strip until every screw terminal is done and covered.</p>
        <figure class="diagram-fig">
          <div class="fig-scroll" tabindex="0" role="group" aria-label="Bench wiring diagram, scrolls sideways on small screens">
            <img src="/media/diagrams/bench-wiring.svg" width="1600" height="1060" loading="lazy" decoding="async"
              alt="Bench wiring: garage socket, plug-in RCD and power strip feed a Mean Well LRS-350-12. Its +V outputs go through fuses F1 and F2 (20 A) in an ESKA SD-6 holder to the Baldrick 8's left and right power inputs, and its −V outputs straight to both inputs. Ports P1 to P8 each have a test lead with a chain of strings. The Baldrick's LAN socket goes to the network switch, which also connects the Pi 4 with Falcon Player and the home router." aria-describedby="bench-steps">
          </div>
          <figcaption>The bench, with the test rotation on the right. On a phone, scroll the drawing sideways or <a href="/media/diagrams/bench-wiring.svg" target="_blank" rel="noopener">open it full size<UIcon name="i-lucide-external-link" class="ext" /></a></figcaption>
        </figure>
        <ol id="bench-steps" class="bench-steps">
          <li v-for="s in WIRING" :key="s.title"><b>{{ s.title }}.</b> <span v-html="s.html" /></li>
        </ol>
      </section>

      <section class="glass card" aria-labelledby="h-board">
        <h2 id="h-board">The Baldrick 8</h2>
        <p class="lead">What we found bringing up the first board. The second one gets the same treatment at its own address.</p>
        <dl class="facts">
          <template v-for="f in BOARD" :key="f.term"><dt>{{ f.term }}</dt><dd v-html="f.html" /></template>
        </dl>
        <p class="callout" role="note"><UIcon name="i-lucide-shield-alert" class="callout-icon" /><span><b>Never plug both ends of one string into two ports.</b> The string's data output would be wired straight into the second port's data output. Test one end at a time.</span></p>
      </section>

      <section class="glass card" aria-labelledby="h-rounds">
        <h2 id="h-rounds">Test rounds</h2>
        <p class="lead">Every string is tested with another string plugged into its output, so both of its plugs are checked: five rounds of at most eight chains. S01–S08 pass first, then ride at the end of every chain as checkers; round 5 checks their own outputs.</p>
        <h3>Each round</h3>
        <ol class="bench-steps">
          <li v-for="(s,i) in EACH_ROUND" :key="i">{{ s }}</li>
        </ol>
        <details class="rounds">
          <summary>The chains, round by round <span class="dim">({{ ROUNDS.length }} rows)</span></summary>
          <div class="table-scroll"><table>
            <caption class="sr-only">Test chains: round, port, chain in data order and pixel count</caption>
            <thead><tr><th scope="col">Round</th><th scope="col">Port</th><th scope="col">Chain, in data order</th><th scope="col" class="num">Pixels</th></tr></thead>
            <tbody><tr v-for="(r,i) in ROUNDS" :key="i" :class="{first:i===0||ROUNDS[i-1].round!==r.round}"><td>{{ r.round }}</td><td>{{ r.port }}</td><td class="mono">{{ r.chain }}</td><td class="num">{{ r.pixels }}</td></tr></tbody>
          </table></div>
        </details>
        <p class="file"><a :href="LOG_FILE" download><UIcon name="i-lucide-download" class="file-icon" />bench-test-log.csv</a><span>A row per string with its round, port and a column for each check.</span></p>
        <p class="lead">After the strings: set the board's input to DDP, port 1 to 50 pixels from channel 1, and run Display Testing in Falcon Player on channels 1–150. If S01 cycles colours, the Pi, the network and the board talk. Then swap in the second Baldrick, give it its address, and run one string through each of its eight ports.</p>
      </section>

      <section class="glass card" aria-labelledby="h-dark">
        <h2 id="h-dark">When a string stays dark</h2>
        <p class="lead">Quickest checks first. A wrong colour order only changes which colour you see; it never leaves a string dark.</p>
        <ol class="checks">
          <li v-for="c in CHECKS" :key="c.title"><b>{{ c.title }}</b><span v-html="c.html" /></li>
        </ol>
      </section>
    </main>
  </div>
</template>

<style scoped>
.bench a:not(.file a){color:var(--gold-soft);text-decoration:underline;text-underline-offset:3px}
.card{padding:20px 22px;margin-top:14px}
.callout{display:flex;gap:10px;margin:14px 0 0;padding:12px 14px;border-radius:12px;background:#efc19712;border:1px solid #efc19733;font-size:13px;line-height:1.65;color:#cbd6df;max-width:820px}
.callout.warn{margin-top:30px;background:#f43f4514;border-color:#f43f4555}
.callout b{color:#fbf4e8}
.callout-icon{flex-shrink:0;width:18px;height:18px;color:var(--gold);margin-top:2px}
.lead{margin:0 0 12px;font-size:13px;line-height:1.7;color:#a3b3c3;max-width:820px}
.card h3{font-size:14px;color:#e3e9ee;margin:16px 0 6px}
.table-scroll{overflow-x:auto;margin-bottom:12px}
.table-scroll table{min-width:440px}
.table-scroll table.narrow{max-width:560px;min-width:320px}
.costs th.num,.costs td.num{text-align:right}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em;color:#e8d3b5}
.dim{color:#8397a9;font-weight:400}
.facts{display:grid;grid-template-columns:160px 1fr;gap:10px 18px;margin:16px 0 0;font-size:13px;line-height:1.65;max-width:860px}
.facts dt{color:#e3e9ee;font-weight:600}
.facts dd{margin:0;color:#a3b3c3}
.facts :deep(b){color:#e3e9ee;font-weight:600}
.facts :deep(code),.bench-steps :deep(code),.lead :deep(code){font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.92em;color:#e8d3b5}
.diagram-fig{margin:4px 0 16px}
.fig-scroll{overflow-x:auto;border-radius:12px;scrollbar-width:thin}
.fig-scroll:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.fig-scroll img{display:block;width:100%;min-width:760px;height:auto;border-radius:12px;background:#fff}
.diagram-fig figcaption{font-size:12px;color:#8397a9;margin-top:8px;line-height:1.6}
.ext{width:13px;height:13px;margin-left:3px;vertical-align:-2px}
.bench-steps{margin:0;padding-left:20px;display:grid;gap:8px;font-size:13px;line-height:1.7;color:#a3b3c3;max-width:860px}
.bench-steps b{color:#e3e9ee;font-weight:600}
.bench-steps li::marker{color:var(--gold-soft)}
.rounds{margin:16px 0 4px}
.rounds summary{cursor:pointer;font-size:13px;color:#e3e9ee;padding:6px 0;min-height:32px}
.rounds summary:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:4px}
.rounds tr.first td{border-top:1px solid #ffffff26}
.file{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;font-size:13px;margin:12px 0 14px}
.file a{display:inline-flex;align-items:center;gap:7px;color:var(--gold-soft);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;min-height:32px}
.file a:hover{color:var(--gold)}
.file span{color:#a3b3c3}
.file-icon{width:15px;height:15px;flex-shrink:0}
.checks{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;counter-reset:c}
.checks li{counter-increment:c;display:flex;flex-direction:column;gap:4px;padding:12px 14px 12px 44px;position:relative;border-radius:12px;background:#ffffff06;border:1px solid #ffffff12;font-size:13px;line-height:1.65;color:#a3b3c3}
.checks li::before{content:counter(c);position:absolute;left:14px;top:12px;width:20px;height:20px;border-radius:50%;background:#efc19722;color:var(--gold);font-size:11.5px;font-weight:700;display:grid;place-items:center}
.checks b{color:#e3e9ee;font-weight:600}
.checks :deep(b){color:#e3e9ee}
.lead,.facts,.bench-steps,.callout,.checks{overflow-wrap:anywhere}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media (max-width:720px){.card{padding:16px}.facts{grid-template-columns:1fr;gap:2px}.facts dd{margin-bottom:10px}.checks{grid-template-columns:1fr}}
</style>
