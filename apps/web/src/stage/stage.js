/**
 * The 3D picture: the Earth far behind, the board and its towers in front.
 *
 * - Version: 3.1.0 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 11:38 CST by Marek Babala (a flight says how long it takes, so nothing starts too early)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: puts the pieces together, points the cameras, and draws, but only while something moves. A
 * page that rests costs no battery.
 *
 * Inputs: the canvas, the HTML the lanes have to line up with, and orders from src/show.js. The first order is
 * `meet`: two schools, their towns, and the heights of their towers.
 *
 * Outputs: the picture, and `openStage()`: the orders themselves. It watches the size of the page by itself.
 *
 * Run: loaded by src/main.js, which hands it to src/show.js
 */
import { HalfFloatType, PerspectiveCamera, Scene, Vector2, WebGLRenderer, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BOARD, LANE, LANES, openBoard } from './board.js';
import { openClock } from './clock.js';
import { openEarth } from './earth.js';
import { BLOCKS, openTowers, WIDE } from './towers.js';

/** The same two colors as the marks on the page, so a lit tower is told apart the same way. */
const COLORS = ['#7c6cff', '#f26b21'];
/** The camera stands this many metres in front of the towers: far enough to keep all ten upright. */
const AWAY = 36;
/** Full towers are never taller than this many metres, also when there is a lot of room. */
const TALLEST = 8;
/** From the middle of a beam to the name of its town, in pixels. The style sheet knows it too. */
const BESIDE = 10;
/** Room for two more digits: 110 points are the most a match can have. */
const DIGITS = 16;
/** The part of the room above the towers that belongs to the horizon and the two beams. */
const SKY = 0.27;
/** Dots drawn for each pixel, looks at each dot (more than one makes edges smooth), and whether light glows. A
 * slow computer moves down this list. Measured without a graphics card, in a window of 1280 by 720 pixels on a
 * sharp screen, the five steps took 429, 334, 84, 37 and 20 milliseconds for each picture. */
const QUALITY = [
  { sharpness: 1.5, looks: 4, glow: true },
  { sharpness: 1, looks: 4, glow: true },
  { sharpness: 1, looks: 0, glow: true },
  { sharpness: 1, looks: 0, glow: false },
  { sharpness: 0.7, looks: 0, glow: false },
];

/**
 * How long this screen shows one picture, in seconds: a sixtieth on most, a thirtieth on a phone that saves
 * power. Measured while nothing is drawn yet, so that a slow screen is not taken for a slow computer.
 */
async function measureBeat() {
  const times = [];
  while (times.length < 8) times.push(await new Promise(requestAnimationFrame));
  return Math.min(...times.slice(1).map((time, i) => time - times[i])) / 1000;
}

export async function openStage({ canvas, view, bands, calm }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const [earth, beat] = await Promise.all([openEarth({ colors: COLORS }), measureBeat()]);
  const board = openBoard();
  const towers = openTowers({ colors: COLORS });
  const clock = openClock();
  const nearby = new Scene();
  nearby.add(board.mesh, towers.group);
  const camera = new PerspectiveCamera(20, 1, 1, 200);

  // First the Earth, then the board over it, then the glow of everything bright.
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType }));
  const behind = new RenderPass(earth.scene, earth.camera);
  const before = new RenderPass(nearby, camera);
  before.clear = false;
  before.clearDepth = true;
  const glow = new UnrealBloomPass(new Vector2(1, 1), 0.4, 0.5, 0.22);
  for (const pass of [behind, before, glow, new OutputPass()]) composer.addPass(pass);

  const signs = COLORS.map((_, side) => {
    const sign = document.createElement('span');
    sign.className = `town ${side === 0 ? 'left' : 'right'}`;
    sign.setAttribute('aria-hidden', 'true');
    sign.append('', document.createElement('b'));
    canvas.after(sign);
    return sign;
  });

  let quality = 0;
  let met = false; // Two schools have met, so there is something to draw.
  let built = 0; // how tall a full tower is, or 0 when all of them have to be built anew
  let rebuilt = () => {};

  /** Lines the lanes up with the columns of the mixer, whatever the size of the window. True if that took
   * new towers. */
  function layout() {
    const [frame, room] = [canvas.parentElement.getBoundingClientRect(), view.getBoundingClientRect()];
    // Whole pixels only: a picture that is stretched by half a pixel looks soft. And at least one, for a page
    // that has no room yet.
    const [width, height] = [frame.width, room.bottom - frame.top].map((size) => Math.max(1, Math.round(size)));
    const middles = bands.map((band) => {
      const { left, width: wide } = band.getBoundingClientRect();
      return left + wide / 2 - frame.left;
    });
    // On a phone the faders are a list. Then the lanes simply share the width.
    const listed = middles.at(-1) - middles[0] < width / 2;
    const lane = listed ? (width * 0.96) / LANES : (middles.at(-1) - middles[0]) / (LANES - 1);
    const middle = listed ? width / 2 : (middles[0] + middles.at(-1)) / 2;
    const metre = lane / LANE; // in pixels, in the middle of a tower

    // All heights are measured at the front of the towers, which is a little nearer and so a little larger.
    const metreInFront = (metre * AWAY) / (AWAY - WIDE / 2);
    // The eye is 2.5 metres above a full tower, and the front of the board just touches the bottom.
    const near = (AWAY - WIDE / 2) / (AWAY - BOARD.depth / 2) - 1;
    const tallest = Math.min(TALLEST, ((room.height * (1 - SKY) - 6) / metreInFront - 2.5 * near) / (1 + near));
    // A block and the gap below it take whole dots of the screen. Otherwise the thin gaps blur.
    const dots = Math.min(devicePixelRatio, QUALITY[quality].sharpness); // for each pixel
    const dot = 1 / (metreInFront * dots); // in metres
    const step = Math.max(2, Math.floor(tallest / dot / BLOCKS)) * dot;
    const gap = Math.max(1, Math.round((step / dot) * 0.2)) * dot;
    const full = step * BLOCKS;
    const eye = full + 2.5;
    const floor = Math.round((height - 6 - eye * metreInFront * near) * dots) / dots;

    camera.position.set(0, eye, AWAY);
    camera.fov = (2 * Math.atan(height / 2 / (AWAY * metre)) * 180) / Math.PI;
    camera.aspect = width / height;
    // Shifts the picture instead of tilting the camera, so that upright things stay upright.
    camera.setViewOffset(width, height, width / 2 - middle, height / 2 + eye * metreInFront - floor, width, height);
    camera.updateProjectionMatrix();

    const ground = floor - full * metreInFront - 3;
    // The names stand on the outer sides of the beams, so the beams make room for the longer name.
    const name = Math.max(...signs.map((sign) => sign.offsetWidth));
    const apart = Math.max(2 * BESIDE, width - 2 * (name + DIGITS + BESIDE + 4));
    earth.frame({ width, height, ground, tall: ground - (room.top - frame.top) - 4, apart });
    renderer.setSize(width, height);
    composer.setSize(width, height);
    setQuality();
    if (Math.abs(full - built) < 0.01) return false;
    towers.build(step, gap);
    built = full;
    return true;
  }

  function setQuality() {
    const { sharpness, looks, glow: glowing } = QUALITY[quality];
    const dots = Math.min(devicePixelRatio, sharpness);
    for (const sheet of [composer.renderTarget1, composer.renderTarget2]) {
      if (sheet.samples === looks) continue;
      sheet.samples = looks;
      sheet.dispose(); // The next picture makes a new one.
    }
    renderer.setPixelRatio(dots);
    composer.setPixelRatio(dots);
    earth.setDots(dots);
    glow.enabled = glowing;
  }

  function placeSigns() {
    signs.forEach((sign, side) => {
      const spot = earth.spot(side);
      sign.hidden = !spot;
      if (spot) {
        sign.style.left = `${spot[0] * 100}%`;
        sign.style.top = `${spot[1] * canvas.clientHeight}px`;
      }
    });
  }

  let running = false;
  let last = null; // when the last picture was drawn, or null after a rest
  let slow = 0;
  let tired = false;

  /** Too many slow pictures in a row? Then draw simpler ones, and in the end none that move. */
  function watchSpeed(seconds) {
    const limit = Math.max(1 / 40, 1.5 * beat);
    slow = seconds > limit ? slow + 1 : Math.max(0, slow - 2);
    if (slow < 40) return;
    slow = 0;
    if (quality < QUALITY.length - 1) {
      quality += 1;
      setQuality();
    } else if (seconds > 2 * limit) {
      tired = true;
      document.documentElement.dataset.picture = 'still';
    }
  }

  function paint(seconds) {
    composer.render(seconds);
    placeSigns();
  }

  function draw(now) {
    const passed = last === null ? 0 : (now - last) / 1000;
    last = now;
    // After a pause, for example in another tab, the story goes on where it was.
    const seconds = Math.min(passed, 0.1);
    clock.advance(seconds);
    // For visitors who ask for less motion everything arrives at once.
    const moves = [earth.advance(seconds, calm()), towers.advance(calm() ? 10 : seconds)];
    paint(seconds);
    watchSpeed(passed);
    running = moves.includes(true) || clock.waiting;
    if (running) requestAnimationFrame(draw);
    else last = null;
  }

  function wake() {
    if (running) return;
    running = true;
    requestAnimationFrame(draw);
  }

  /** Fits the picture to the page again, and draws it at once, so that it is never empty in between. */
  function refit() {
    if (!met) return;
    if (layout()) rebuilt();
    paint(0);
    wake();
  }

  const watcher = new ResizeObserver(refit);
  watcher.observe(view);
  watcher.observe(bands[0]);
  // On another screen a window can keep its size and still have other pixels.
  (function watchPixels() {
    const same = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    const changed = () => {
      refit();
      watchPixels();
    };
    same.addEventListener('change', changed, { once: true });
  })();
  // The graphics card can be taken away from a page and given back. Then everything is drawn anew.
  canvas.addEventListener('webglcontextrestored', refit);

  return {
    /** Two schools take the stage: their numbers become towers, and their towns the end of the next flight. */
    meet({ schools, towns, measures }) {
      // Two schools of one city go by their own names.
      const same = towns[0].town === towns[1].town;
      signs.forEach((sign, side) => {
        sign.firstChild.data = `${same ? schools[side] : towns[side].town} `;
      });
      towers.meet(measures.map(({ heights }) => heights));
      earth.meet(towns);
      met = true;
      built = 0;
      layout();
      wake();
    },
    prepare: towers.prepare,
    /** Tells the show when all towers are new ones, because the page has another size. */
    onRebuild(tell) {
      rebuilt = tell;
    },
    /** Waits in the time of the picture, not in the time on the wall. */
    wait(seconds, signal) {
      wake();
      return clock.wait(seconds, signal);
    },
    /** True once even the simplest picture was too slow. From then on nothing should fall or fly. */
    get tired() {
      return tired;
    },
    /** Sets off to the two towns. Says after how many seconds the match may begin. */
    fly() {
      const seconds = earth.fly();
      wake();
      return seconds;
    },
    land() {
      earth.land();
      wake();
    },
    /** What the picture says without any story: which lanes are in play, and who has how many points. */
    show(mix, score) {
      board.play(mix);
      earth.share(score);
      signs.forEach((sign, side) => {
        sign.lastChild.textContent = score[side];
      });
      wake();
    },
    light(lane, levels) {
      levels.forEach((level, side) => {
        towers.light(lane, side, level);
      });
      wake();
    },
    knockOver(lane, side, goat) {
      towers.knockOver(lane, side, goat);
      wake();
    },
    standUp(lane, side) {
      towers.standUp(lane, side);
      wake();
    },
  };
}
