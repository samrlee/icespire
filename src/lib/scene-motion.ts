/** Source-space masks, inspected against these exact 1672 × 941 paintings. */
export type SceneMask = { feather: number; bounds?: [number,number,number,number]; path?: string; ellipse?: [number,number,number,number]; rect?: [number,number,number,number]; inward?: boolean };
type LightScene = { kind: 'light'; name: string; flames: SceneMask[]; reflections: SceneMask[]; coupling: number };
type DustScene = { kind: 'dust'; name: string; beam: SceneMask; motes: [number,number,number][] };
type TextureScene = { kind: 'texture'; name: string; mask: SceneMask; mode: 'displace'|'translate'; amplitude: number; duration: number; frequency?: string; seed?: number; horizontal?: boolean };
export type SceneMotion = LightScene | DustScene | TextureScene;
const flame8: SceneMask = {bounds:[288,230,27,65],path:'M302 230C303 244 315 262 313 278C311 290 304 295 299 289C288 282 290 265 295 249Z',feather:1.8};
const sceneMotion: Record<string,SceneMotion> = {
  '/images/sessions/session-0.webp': {
    kind:'light',name:'candle',coupling:.33,
    flames:[{bounds:[1330,0,65,180],path:'M1356 0C1352 22 1346 37 1356 58C1368 87 1330 91 1341 139C1345 164 1354 179 1368 179C1389 161 1383 129 1387 109C1392 75 1365 43 1362 0Z',feather:3}],
    reflections:[{ellipse:[1390,392,180,85],feather:25},{ellipse:[1420,495,160,55],feather:30}],
  },
  '/images/sessions/session-1.webp': {
    kind:'light',name:'campfire',coupling:.33,
    flames:[{bounds:[66,529,269,345],path:'M131 529C104 575 132 607 153 628C94 650 109 701 128 728C95 758 66 800 71 846L331 874C333 832 295 801 282 773C283 729 248 707 240 669C223 643 208 605 181 585C180 616 161 623 156 604Z',feather:5}],
    reflections:[{ellipse:[174,829,180,70],feather:20},{ellipse:[420,803,105,67],feather:24}],
  },
  '/images/sessions/session-2.webp': {
    kind:'light',name:'lantern',coupling:.33,
    flames:[{bounds:[129,405,48,57],path:'M133 405L177 407L175 462L129 461Z',feather:2}],
    reflections:[{ellipse:[76,418,68,87],feather:25}],
  },
  '/images/sessions/session-3.webp': {
    kind:'light',name:'chandelier',coupling:.33,
    flames:[{ellipse:[986,44,12,25],feather:1.8},{ellipse:[1162,21,12,25],feather:1.8},{ellipse:[1221,56,12,25],feather:1.8}],
    reflections:[{ellipse:[1010,275,180,58],feather:30}],
  },
  '/images/sessions/session-4.webp': {
    kind:'texture',name:'grass',mode:'displace',amplitude:14,duration:5000,horizontal:true,
    mask:{ellipse:[150,845,100,125],feather:20,inward:true},
  },
  '/images/sessions/session-5.webp': {
    kind:'texture',name:'jelly',mode:'displace',amplitude:32,duration:4800,frequency:'.006 .009',seed:17,
    mask:{ellipse:[435,565,145,120],feather:22},
  },
  '/images/sessions/session-6.webp': {
    kind:'dust',name:'doorway-dust',beam:{path:'M1190 20H1275V535H1165L1170 380L1180 200Z',feather:14},
    motes:[[1208,70,2.2],[1239,110,3.1],[1196,157,2.0],[1242,199,5.7],[1202,248,2.4],[1228,287,2.1],[1189,332,3.0],[1230,379,5.5],[1197,425,2.2]],
  },
  '/images/sessions/session-7.webp': {
    kind:'dust',name:'dust',beam:{path:'M956 0H1200L1145 590H790Z',feather:16},
    motes:[[1062,72,2.3],[1135,110,6.8],[1014,145,1.9],[1098,186,2.7],[981,220,6.5],[1153,240,2.1],[1046,280,2.9],[999,318,2.0],[1110,354,6.2],[974,386,2.4],[1060,428,1.9],[925,460,6.6],[1017,490,2.2],[901,521,2.6]],
  },
  '/images/sessions/session-8.webp': {
    kind:'light',name:'candle',coupling:.33,flames:[flame8],
    reflections:[{ellipse:[320,428,78,38],feather:10},{ellipse:[345,501,140,62],feather:25}],
  },
  '/images/sessions/session-9.webp': {
    kind:'texture',name:'clouds',mode:'translate',amplitude:18,duration:6000,
    mask:{path:'M32 15H700V98L684 103L626 135L596 120L530 166L462 154L394 178L320 167L280 181L204 167L128 176L80 166L32 180Z',feather:14,inward:true},
  },
};
export function sceneMotionFor(source: string): SceneMotion | undefined { return sceneMotion[source]; }

/** Shared, phase-aligned source-light gains are emitted into native SVG. */
export function sceneLightSignals(count: number, coupling: number) {
  const flame = [.98,.92,1.03,.94,.87,.99,1.04,.96,.90,1.01,.95,.82,.94,1.02,.97,.91,1.06,.99,.93,1.01,.88,.96,1.03,.95,.89,.99,1.05,.97,.92,1.01,.96,.98];
  const core = flame.slice(0,-1);
  const flames = Array.from({length:count},(_,index) => {
    const shift = Math.floor(index * core.length / count);
    const signal = core.map((_,position) => core[(position+shift)%core.length]);
    return [...signal,signal[0]];
  });
  const reflection = flame.map((_,index) => 1 + (flames.reduce((sum,signal)=>sum+signal[index],0)/flames.length-.98)*coupling);
  return {flames,reflection,duration:9700};
}
