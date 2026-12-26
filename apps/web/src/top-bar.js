/**
 * Underlines in the bar at the top which part of the page is on the screen.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:21 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:21 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the page is long. Whoever scrolls through it should always know where they are.
 *
 * Inputs: the links of src/top-bar.astro, the parts they lead to, and how far the page is scrolled.
 *
 * Outputs: `aria-current` at one of the links. On a phone the list closes when somebody has chosen from it.
 *
 * Run: loaded by src/top-bar.astro
 */
const list = document.querySelector('#parts');
const links = [...list.querySelectorAll('a')].map((link) => ({ link, part: document.querySelector(link.hash) }));

function mark() {
  // The part that has reached the upper third of the window. At the very end it is the last one, however short it is.
  const end = scrollY + innerHeight > document.documentElement.scrollHeight - 2;
  const here = links.findLast(({ part }) => end || part.getBoundingClientRect().top < innerHeight / 3) ?? links[0];
  for (const { link } of links) {
    if (link === here.link) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

let asked = false;
const ask = () => {
  if (asked) return;
  asked = true;
  requestAnimationFrame(() => {
    asked = false;
    mark();
  });
};
for (const event of ['scroll', 'resize']) addEventListener(event, ask, { passive: true });
const close = () => {
  if (list.matches(':popover-open')) list.hidePopover();
};
list.addEventListener('click', close);
// Whoever walks on with the Tab key has left the list. It would lie on what they come to next.
const parts = list.closest('nav');
parts.addEventListener('focusout', ({ relatedTarget }) => {
  if (relatedTarget && !parts.contains(relatedTarget)) close();
});
mark();
