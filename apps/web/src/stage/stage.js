/**
 * The 3D picture: the globe above, and the towers on their shelf below.
 *
 * - Version: 4.0.0 (6 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (one globe, one shelf, and what rests is sharp)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: puts the pieces together, points the cameras, and draws, but only while something moves. A page that rests
 * costs no battery. On a slow computer what moves is drawn with fewer dots; what rests is always sharp.
 *
 * Inputs: the canvas, the parts of the page it has to line up with, all 18 campuses, and orders from src/show.js. The
 * first order is `meet`: two schools, their towns, and the heights of their towers.
 *
 * Outputs: the picture, and `openStage()`: the orders themselves. It watches the size of the page by itself.
 *
 * Run: loaded by src/main.js, which hands it to src/show.js
 */
import { Matrix4, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { BOARD, LANE, LANES, openBoard } from './board.js';
import { openClock } from './clock.js';
import { openEarth } from './earth.js';
import { openSigns } from './signs.js';
import { BLOCKS, openTowers, WIDE } from './towers.js';

/** The same two colors as the marks on the page, so a tower is told apart the same way. */
const COLORS = ['#1b4fd8', '#d63d06'];
/** We look down on the shelf a little: what lies one metre farther back is drawn this many metres higher. */
const LEAN = 0.1;
/** Full towers are never taller than this many metres, also when there is a lot of room. */
const TALLEST = 8;
/** The air above a full tower, in pixels. */
const AIR = 8;
/** How many dots are drawn for each pixel. While something moves, a slow computer draws half as many, and half as many
 * again, down to this. What rests is always drawn with the most, because people look at it for longer. */
const DOTS = { most: 2, least: 0.7 };
/** So many seconds without any motion, and then a slow computer draws the sharp picture. Often the next motion begins at
 * once, and that picture would have been for nothing. */
const PAUSE = 0.3;

/**
 * How long this screen shows one picture, in seconds: a sixtieth on most, a thirtieth on a phone that saves
 * power. Measured while nothing is drawn yet, so that a slow screen is not taken for a slow computer.
 */
async function measureBeat() {
  const times = [];
  while (times.length < 8) times.push(await new Promise(requestAnimationFrame));
  return Math.min(...times.slice(1).map((time, i) => time - times[i])) / 1000;
}

/** Looks at the towers straight from the front, and at the shelf a little from above. Near and far things look equally
 * large, so all towers have one scale, and the lanes run straight down into the columns of the page. */
function openCamera() {
  const camera = new OrthographicCamera();
  camera.near = -50;
  camera.far = 50;
  return {
    camera,
    /** `metre` is its length in pixels. The point 0, 0, 0 comes to stand at `x` and `y`. */
    aim({ width, height, metre, x, y }) {
      Object.assign(camera, {
        left: -x / metre,
        right: (width - x) / metre,
        top: y / metre,
        bottom: (y - height) / metre,
      });
      camera.updateProjectionMatrix();
      const leaning = new Matrix4().set(1, 0, 0, 0, 0, 1, -LEAN, 0, 0, 0, 1, 0, 0, 0, 0, 1);
      camera.projectionMatrix.multiply(leaning);
    },
  };
}

export async function openStage({ canvas, globe, view, bands, campuses, calm }) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    stencil: true,
    preserveDrawingBuffer: true, // What is not drawn anew stays as it is.
    powerPreference: 'high-performance',
  });
  renderer.autoClear = false;
  /** What the graphics card has to know before the first picture, and forgets when it is taken away from the page: each of
   * the two scenes keeps to its own part of the picture, and where nothing is drawn the page itself is seen. */
  function instruct() {
    renderer.setScissorTest(true);
    renderer.setClearColor(0x000000, 0);
  }
  instruct();
  const [earth, beat] = await Promise.all([openEarth({ campuses }), measureBeat()]);
  const board = openBoard();
  const towers = openTowers({ colors: COLORS });
  const clock = openClock();
  const nearby = new Scene();
  nearby.add(board.mesh, towers.group);
  const front = openCamera();
  const signs = openSigns(canvas);

  let dots = DOTS.most; // for each pixel now, if this screen has that many
  let pace = DOTS.most; // and how many of them come quickly enough while something moves
  let met = false; // Two schools have met, so there is something to draw.
  let built = 0; // how tall a full tower is, or 0 when all of them have to be built anew
  let breakOff = () => {}; // ends the story that is being told
  let settled = false; // The globe is drawn as it is now,
  let marked = false; // and its two signs say what they have to.
  /** Where things are in the picture, in pixels from its upper left corner. */
  let size = { width: 1, height: 1 };
  let room = { left: 0, top: 0, width: 1, height: 1 };
  let shelf = 0;

  /** Lines the lanes up with the columns of the mixer, whatever the size of the window. True if that took
   * new towers. */
  function layout() {
    const frame = canvas.parentElement.getBoundingClientRect();
    const spot = (element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { left: left - frame.left, top: top - frame.top, width, height };
    };
    room = spot(globe);
    const place = spot(view);
    shelf = place.top;
    // Whole pixels only: a picture that is stretched by half a pixel looks soft. And at least one, for a page
    // that has no room yet.
    const [width, height] = [frame.width, place.top + place.height].map((long) => Math.max(1, Math.round(long)));
    size = { width, height };
    const middles = bands.map(spot).map((band) => band.left + band.width / 2);
    // On a phone the faders are a list. Then the lanes simply share the width.
    const listed = middles.at(-1) - middles[0] < width / 2;
    const lane = listed ? (width * 0.96) / LANES : (middles.at(-1) - middles[0]) / (LANES - 1);
    const metre = lane / LANE; // in pixels

    // A block and the gap below it take whole dots of the screen, and the towers stand on a whole one. Otherwise the
    // thin gaps blur. This counts for the sharp picture, the one that rests.
    const dot = 1 / sharpness(DOTS.most); // in pixels
    const [before, lid] = [(BOARD.depth - WIDE) / 2, WIDE].map((deep) => deep * LEAN * metre);
    const tallest = Math.min(TALLEST * metre, place.height - before - lid - AIR);
    const step = Math.max(2, Math.floor(tallest / BLOCKS / dot)) * dot;
    const gap = Math.max(1, Math.round((step / dot) * 0.2)) * dot;
    const foot = Math.floor((height - before) / dot) * dot;
    front.aim({
      width,
      height,
      metre,
      x: listed ? width / 2 : (middles[0] + middles.at(-1)) / 2,
      y: foot - (WIDE / 2) * LEAN * metre,
    });

    earth.frame({ width, height, room });
    renderer.setSize(width, height);
    sharpen();
    const full = (step * BLOCKS) / metre;
    if (Math.abs(full - built) < 0.001) return false;
    towers.build(step / metre, gap / metre);
    built = full;
    return true;
  }

  const sharpness = (many = dots) => Math.min(devicePixelRatio, many);

  function sharpen() {
    renderer.setPixelRatio(sharpness());
    earth.setDots(sharpness());
    settled = false;
  }

  let running = false;
  let turned = false; // The globe turned in the last picture.
  let last = null; // when the last picture was drawn, or null after a rest
  let rested = 0; // for how many seconds nothing has moved
  let [late, slow] = [0, 0]; // how many seconds went into slow pictures lately, and how many pictures that were
  let grounded = false; // This computer is too slow for a flight. The globe jumps to its place.
  let tired = false; // It is too slow for anything that moves.

  /** Too many slow pictures in a row? Then draw simpler ones, and in the end none that move. */
  function watchSpeed(seconds, turning) {
    const limit = Math.max(1 / 40, 1.5 * beat);
    if (seconds > limit) {
      // One long pause says little about a computer, so it counts for a quarter of a second at most.
      late += Math.min(seconds, 0.25);
      slow += 1;
    } else late = Math.max(0, late - 2 * seconds);
    if (late === 0) slow = 0;
    if (late < 1) return;
    const each = late / slow;
    [late, slow] = [0, 0];
    const fewer = sharpness(pace) * Math.SQRT1_2;
    if (fewer >= DOTS.least) pace = fewer;
    else if (each > 2 * limit && turning) {
      // The turning globe is most of the work. Towers may still be able to fall without it.
      grounded = true;
      earth.land();
    } else if (each > 2 * limit && !tired) {
      tired = true;
      document.documentElement.dataset.picture = 'still';
      queueMicrotask(breakOff); // After this picture. What it sets in motion needs the next one.
    }
  }

  /** Draws one of the two scenes into its own part of the picture, from `top` down to `bottom`, and nothing else. */
  function paintPart(scene, camera, top, bottom) {
    renderer.setScissor(0, size.height - bottom, size.width, bottom - top);
    renderer.clear();
    renderer.render(scene, camera);
  }

  /** The globe is in the upper part of the picture, the towers are in the lower one. What lies between them stays clear,
   * and so does the ground behind the towers: there the page itself is seen. */
  function paint() {
    paintPart(nearby, front.camera, shelf, size.height);
    // The globe is most of the work, and it rests while a fader moves or a tower falls. The signs ask the page how wide
    // their names are. So neither is done for nothing.
    if (!settled) paintPart(earth.scene, earth.camera, 0, room.top + room.height);
    if (!settled || !marked) {
      signs.place(
        [0, 1].map((side) => earth.spot(side)),
        { width: size.width, height: room.height },
      );
    }
    [settled, marked] = [true, true];
  }

  function draw(now) {
    const passed = last === null ? 0 : (now - last) / 1000;
    last = now;
    // After a pause, for example in another tab, the story goes on where it was.
    const seconds = Math.min(passed, 0.1);
    clock.advance(seconds);
    // For visitors who ask for less motion everything arrives at once, and so it does on a computer that is too slow.
    const still = calm() || tired;
    const [turning, moving] = [earth, towers].map((part) => part.advance(still ? 10 : seconds));
    if (turning) settled = false;
    watchSpeed(passed, turning);
    // Once the globe rests, a slow computer may try sharper pictures again, now of the towers alone.
    if (turned && !turning) pace = DOTS.most;
    turned = turning;
    const busy = turning || moving || clock.waiting;
    rested = busy ? 0 : rested + seconds;
    const simple = pace < DOTS.most && rested < PAUSE && !still;
    running = busy || simple;
    const wanted = simple ? pace : DOTS.most;
    if (dots !== wanted) {
      dots = wanted;
      sharpen(); // A picture of another sharpness begins empty, so this comes before the drawing.
    }
    paint();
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
    if (layout()) breakOff();
    paint();
  }

  /** Are the towers in sight, nearly all of them, or as much of them as the window can hold? On a phone the bar with the
   * score stays at the upper edge, and the page keeps that strip free when it scrolls to something. */
  function inSight() {
    const { top, bottom } = view.getBoundingClientRect();
    const taken = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    return Math.min(bottom, innerHeight) - Math.max(top, taken) > 0.9 * Math.min(bottom - top, innerHeight - taken);
  }

  // Also the box around all of it: when something above the globe grows, the globe moves and keeps its own size.
  const watcher = new ResizeObserver(refit);
  for (const part of [canvas.parentElement, globe, view, bands[0]]) watcher.observe(part);
  // On another screen a window can keep its size and still have other pixels.
  (function watchPixels() {
    const same = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    const changed = () => {
      refit();
      watchPixels();
    };
    same.addEventListener('change', changed, { once: true });
  })();
  // The graphics card can be taken away from a page and given back. Then everything has to be drawn anew.
  canvas.addEventListener('webglcontextrestored', () => {
    instruct();
    settled = false;
    if (met) paint();
  });

  return {
    /** Two schools take the stage: their numbers become towers, and their towns the end of the next flight. */
    meet({ schools, towns, measures }) {
      signs.meet({ schools, towns });
      towers.meet(measures.map(({ heights }) => heights));
      earth.meet(towns);
      met = true;
      built = 0;
      layout();
      wake();
    },
    prepare: towers.prepare,
    /** Tells the show when its story has to end at once: all towers are new ones, because the page has another size, or
     * this computer is too slow for it. */
    onBreak(tell) {
      breakOff = tell;
    },
    /** Waits in the time of the picture, not in the time on the wall. */
    wait(seconds, signal) {
      wake();
      return clock.wait(seconds, signal);
    },
    inSight,
    /** Waits until somebody scrolls to the towers, but not for a match that was called off. */
    comeInSight(signal) {
      const seen = new AbortController();
      const until = AbortSignal.any([signal, seen.signal]);
      return new Promise((done) => {
        until.addEventListener('abort', done, { once: true });
        const look = () => inSight() && seen.abort();
        for (const event of ['scroll', 'resize']) addEventListener(event, look, { passive: true, signal: until });
      });
    },
    /** True once even the simplest picture was too slow. From then on nothing should fall or fly. */
    get tired() {
      return tired;
    },
    /** Sets off to the two towns. Says after how many seconds the match may begin. */
    fly() {
      settled = false;
      wake();
      if (!grounded) return earth.fly();
      earth.land();
      return 0;
    },
    land() {
      earth.land();
      settled = false;
      wake();
    },
    /** What the picture says without any story: which lanes are in play, and who has how many points. */
    show(mix, score) {
      board.play(mix);
      signs.show(score);
      marked = false;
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
