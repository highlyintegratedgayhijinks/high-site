// Cards that come alive: a card with `data-live` gets the class `is-live`
// while it should move, and fires a `card-live` event (detail: true/false)
// each time that changes, for the card's own script.
//
// - On a screen that can hover: while the pointer is over it, or while it
//   holds keyboard focus.
// - On a touch screen: the one card nearest the middle of the screen, one at
//   a time, while the page scrolls past.
// - With reduced motion: never.
//
// A clip (`video.card-clip` in the card, `preload="none"`) loads nothing
// until the card first goes live. Its poster is its first frame and stands
// as the card's still; live, it plays, and on leave pauses where it is.
// With `card-clip--fade` it sits hidden over a different still instead,
// fades in once it has a frame, and fades out on leave.
//
// `data-live-settle="<keyframes name>"`: on leave, the card's animation runs
// on to the end of its cycle (which is its rest state) before it stops,
// instead of freezing where it was: the card keeps `is-settling` until that
// animation next starts a cycle.

const cards = [...document.querySelectorAll<HTMLElement>('.project-card[data-live]')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const hover = matchMedia('(hover: hover) and (pointer: fine)');

// Only a backstop, so longer than the longest cycle (Atlas's, 14 s): cutting a
// cycle short freezes the card away from its rest state.
const SETTLE_MAX = 20000;

function setLive(card: HTMLElement, on: boolean) {
  if (on && still.matches) on = false;
  if (card.classList.contains('is-live') === on) return;
  card.classList.toggle('is-live', on);

  const settle = card.dataset.liveSettle;
  if (settle) {
    if (on) card.classList.remove('is-settling');
    else {
      card.classList.add('is-settling');
      const done = (e?: AnimationEvent) => {
        if (e && e.animationName !== settle) return;
        card.removeEventListener('animationiteration', done);
        clearTimeout(timer);
        if (!card.classList.contains('is-live')) card.classList.remove('is-settling');
      };
      const timer = setTimeout(done, SETTLE_MAX);
      card.addEventListener('animationiteration', done);
    }
  }

  card.querySelectorAll<HTMLVideoElement>('video.card-clip').forEach((v) => clip(v, on));
  card.dispatchEvent(new CustomEvent('card-live', { detail: on }));
}

const pauseTimers = new WeakMap<HTMLVideoElement, ReturnType<typeof setTimeout>>();

function clip(v: HTMLVideoElement, on: boolean) {
  clearTimeout(pauseTimers.get(v));
  if (on) {
    // A clip the card doesn't show at this width (it has one per size)
    // isn't fetched at all.
    if (!v.offsetWidth) return;
    if (!v.dataset.bound) {
      v.dataset.bound = '1';
      // It may only start once the pointer has gone again.
      v.addEventListener('playing', () => {
        if (v.closest('.project-card')!.classList.contains('is-live')) v.classList.add('is-playing');
      });
    }
    // Back before the fade's pause: it never stopped, so it won't fire
    // `playing` again.
    if (!v.paused && v.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) v.classList.add('is-playing');
    v.play().catch(() => {});
  } else {
    v.classList.remove('is-playing');
    // A clip that fades over a different still pauses once it has faded
    // out; one whose poster is its own first frame pauses where it is.
    if (v.classList.contains('card-clip--fade')) pauseTimers.set(v, setTimeout(() => v.pause(), 400));
    else v.pause();
  }
}

// ---- Hover and keyboard focus ----

function bindPointer() {
  for (const card of cards) {
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') setLive(card, true); });
    card.addEventListener('pointerleave', () => { if (!card.querySelector(':focus-visible')) setLive(card, false); });
    card.addEventListener('focusin', () => { if (card.querySelector(':focus-visible')) setLive(card, true); });
    card.addEventListener('focusout', (e) => {
      if (!card.contains(e.relatedTarget as Node) && !card.matches(':hover')) setLive(card, false);
    });
  }
}

// ---- Touch: the card nearest the middle of the screen ----

let middle: HTMLElement | null = null;
let frame = 0;
const onScreen = new Set<HTMLElement>();

function pickMiddle() {
  frame = 0;
  const mid = innerHeight / 2;
  let best: HTMLElement | null = null;
  let bestD = Infinity;
  for (const card of onScreen) {
    const r = card.getBoundingClientRect();
    // Only a card whose middle is in the middle half of the screen.
    const d = Math.abs(r.top + r.height / 2 - mid);
    if (d < innerHeight / 4 && d < bestD) { best = card; bestD = d; }
  }
  if (best === middle) return;
  if (middle) setLive(middle, false);
  middle = best;
  if (middle) setLive(middle, true);
}

const schedule = () => { if (!frame) frame = requestAnimationFrame(pickMiddle); };

let io: IntersectionObserver | null = null;

function bindTouch() {
  io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) onScreen.add(e.target as HTMLElement);
      else onScreen.delete(e.target as HTMLElement);
    }
    schedule();
  });
  cards.forEach((c) => io!.observe(c));
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
}

function unbindTouch() {
  io?.disconnect();
  io = null;
  onScreen.clear();
  removeEventListener('scroll', schedule);
  removeEventListener('resize', schedule);
  if (middle) setLive(middle, false);
  middle = null;
}

if (cards.length) {
  bindPointer();
  if (!hover.matches) bindTouch();
  hover.addEventListener('change', () => (hover.matches ? unbindTouch() : bindTouch()));
  still.addEventListener('change', () => { if (still.matches) cards.forEach((c) => setLive(c, false)); });
}
