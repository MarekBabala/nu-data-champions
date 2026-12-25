/**
 * The signs of the two towns on the globe: a pole on each place, and its name and points on top.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 20:28 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 20:28 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: says where the two schools are, and how the points in play are shared: a pole is as long as the share of its
 * school. Signs are HTML and not part of the picture, so that their letters are as sharp as all others.
 *
 * Inputs: the names of two schools and their towns, their points, and where the towns are in the picture.
 *
 * Outputs: `openSigns()`: the orders `meet`, `show` and `place`.
 *
 * Run: used by src/stage/stage.js. How the signs look is written in src/styles/page.css.
 */

const SIDES = ['first', 'second'];
/** The pole of a town that has all the points, as a part of the room of the globe. */
const POLE = 0.3;
/** Two poles stand at least this far apart, in pixels. */
const APART = 16;
/** A name reaches this far beyond the middle of its pole, toward the other one: just as far as the pole does. */
const OVER = 4;
/** And it stays this far away from the edge of the window. */
const EDGE = 6;

/**
 * Where two names begin so that each stands on its own pole and none on the other one. They grow away from each other.
 * All in pixels from the left edge of the window: `poles` are the places of the two poles, the one in the west first,
 * and `wide` how wide their names are. Null if there is no room for both.
 */
function arrange(poles, wide, width) {
  const inside = (left, i) => Math.max(EDGE, Math.min(width - EDGE - wide[i], left));
  const [west, east] = [poles[0] + OVER - wide[0], poles[1] - OVER].map(inside);
  return west + wide[0] < east ? [west, east] : null;
}

function openSign(side) {
  const [sign, pole, name, mark, town, points] = ['span', 'i', 'span', 'i', 'span', 'b'].map((tag) =>
    document.createElement(tag),
  );
  sign.className = `town ${side}`;
  sign.setAttribute('aria-hidden', 'true');
  pole.className = 'pole';
  name.className = 'name';
  mark.className = `mark ${side}`;
  name.append(mark, town, points);
  sign.append(pole, name);
  /** How wide the name is, with the town in it and without. */
  const measure = () =>
    [false, true].map((alone) => {
      town.hidden = alone;
      return name.offsetWidth;
    });
  return { sign, town, points, measure };
}

/** Puts two signs into the page, right behind the canvas they belong to. */
export function openSigns(canvas) {
  const signs = SIDES.map(openSign);
  canvas.after(...signs.map(({ sign }) => sign));
  let share = [0, 0]; // the part of the points in play that each side has

  return {
    meet({ schools, towns }) {
      // Two schools of one city go by their own names.
      const same = towns[0].town === towns[1].town;
      signs.forEach(({ town }, side) => {
        town.textContent = `${same ? schools[side] : towns[side].town} `;
      });
    },
    show(score) {
      // A full pole is never less than one whole fader. Otherwise 1 to 0 would look like 11 to 0.
      const all = Math.max(11, score[0] + score[1]);
      share = score.map((points) => points / all);
      signs.forEach(({ points }, side) => {
        points.textContent = score[side];
      });
    },
    /** Puts both signs on their `spots` in a picture of this width. `height` is that of the room for the globe. */
    place(spots, { width, height }) {
      const flying = spots.includes(null);
      for (const { sign } of signs) sign.hidden = flying;
      if (flying) return;
      const order = spots[0][0] <= spots[1][0] ? [0, 1] : [1, 0]; // the one in the west first
      const push = Math.max(0, APART - Math.abs(spots[0][0] - spots[1][0])) / 2;
      const poles = order.map((side, i) => spots[side][0] + (i === 0 ? -push : push));
      const widths = order.map((side) => signs[side].measure());
      const [named, alone] = [0, 1].map((k) =>
        arrange(
          poles,
          widths.map((wide) => wide[k]),
          width,
        ),
      );
      const lefts = named ?? alone ?? poles;
      order.forEach((side, i) => {
        const { sign, town } = signs[side];
        town.hidden = named === null;
        sign.style.left = `${poles[i]}px`;
        sign.style.top = `${spots[side][1]}px`;
        sign.style.setProperty('--tall', `${Math.round(share[side] * POLE * height)}px`);
        sign.style.setProperty('--aside', `${lefts[i] - poles[i]}px`);
      });
    },
  };
}
