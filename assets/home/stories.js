import reviews from './reviews.js?v=20261221-4';

const root = document.documentElement;
const track = document.querySelector('#stories');
const controls = document.querySelector('.slide-controls');
const play = document.querySelector('#story-play');
const all = document.querySelector('#all-reviews');
const list = document.querySelector('#review-list');
const rails = [...track.querySelectorAll('.rail')];
const buffer = 5;

function card([post, topic, text, photo], duplicate = false) {
  const li = document.createElement('li');
  const story = document.createElement(post ? 'a' : 'div');
  story.className = 'story';
  if (post) {
    story.href = 'https://www.daangn.com/kr/group-post/' + post + '/';
    story.target = '_blank';
    story.rel = 'noopener noreferrer';
  }
  if (duplicate) {
    li.setAttribute('aria-hidden', 'true');
    story.tabIndex = -1;
  }
  const label = document.createElement('strong');
  label.textContent = topic;
  const quote = document.createElement('blockquote');
  quote.textContent = '“' + text + '”';
  const byline = document.createElement('span');
  byline.textContent = post ? '당근 원문 ↗' : '당근 모임 후기';
  story.append(label, quote, byline);
  if (photo) {
    const image = new Image();
    image.src = 'assets/home/' + photo;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    story.append(image);
  }
  li.append(story);
  return li;
}

// A short buffer at the ends keeps native swiping and wrapping seamless.
const rows = rails.map((rail, index) => {
  const items = reviews.filter((_, position) => position % 2 === index);
  if (index) items.reverse();
  const offset = index ? items.length - 3 : 0;
  const ordered = items.slice(offset).concat(items.slice(0, offset));
  rail.replaceChildren(
    ...ordered.slice(-buffer).map(item => card(item, true)),
    ...ordered.map(item => card(item)),
    ...ordered.slice(0, buffer).map(item => card(item, true))
  );
  return {rail, direction:index ? -1 : 1, count:items.length, step:0, carry:0};
});
function measure() {
  for (const row of rows) {
    const {rail, step} = row;
    const rect = n => rail.children[n].getBoundingClientRect().left;
    const position = step ? rail.scrollLeft / step : buffer;
    row.step = rect(1) - rect(0);
    rail.scrollLeft = row.step * position;
  }
}
measure();
new ResizeObserver(measure).observe(track);
controls.hidden = all.hidden = false;
all.textContent = '후기 ' + reviews.length + '개 모아보기';

let frame = 0, last = 0, timer = 0, visible = false;
let stopped = false, hover = false, keyboard = false, holding = false;
function sync() {
  cancelAnimationFrame(frame);
  const paused = stopped || root.dataset.motion !== 'playing';
  play.dataset.paused = String(paused);
  play.setAttribute('aria-label', paused ? '후기 자동 재생' : '후기 일시정지');
  if (paused || !visible || hover || keyboard || holding || timer || list.open || document.hidden) return;
  last = performance.now();
  frame = requestAnimationFrame(animate);
}
function wrap(row) {
  const {rail, step, count} = row;
  if (!step) return;
  const position = rail.scrollLeft / step - buffer;
  if (position >= count) rail.scrollLeft -= step * count;
  else if (position < -0.01) rail.scrollLeft += step * count;
}
function animate(now) {
  const dt = Math.min(60,now - last);
  last = now;
  for (const row of rows) {
    const delta = dt * .022 * row.direction + row.carry;
    const pixels = Math.trunc(delta);
    row.carry = delta - pixels;
    if (pixels) {
      row.rail.scrollLeft += pixels;
      wrap(row);
    }
  }
  frame = requestAnimationFrame(animate);
}
function rest(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => {timer = 0; sync();}, ms);
  sync();
}
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(track);
new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-motion']});
document.addEventListener('visibilitychange',sync);
track.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') {hover = true; sync();}
});
track.addEventListener('pointerleave', () => {hover = false; sync();});
track.addEventListener('pointerdown', () => {holding = true; sync();}, {passive:true});
function release() {
  if (!holding) return;
  holding = false;
  rest(2800);
}
window.addEventListener('pointerup',release,{passive:true});
window.addEventListener('pointercancel',release,{passive:true});
window.addEventListener('blur',release);
track.addEventListener('touchstart', () => {holding = true; sync();},{passive:true});
track.addEventListener('touchend', () => {holding = false; rest(2800);},{passive:true});
track.addEventListener('touchcancel',release,{passive:true});
track.addEventListener('wheel', e => {if (Math.abs(e.deltaX)>0) rest(2500);},{passive:true});
track.addEventListener('focusin', e => {keyboard = e.target.matches(':focus-visible'); sync();});
track.addEventListener('focusout', () => {keyboard = false; sync();});
for (const button of controls.querySelectorAll('[data-move]')) {
  button.addEventListener('click', () => {
    rest(3600);
    for (const row of rows) {
      wrap(row);
      const destination = Math.round(row.rail.scrollLeft / row.step) + Number(button.dataset.move) * row.direction;
      row.rail.scrollTo({left:destination * row.step,behavior:root.dataset.motion === 'playing' ? 'smooth' : 'instant'});
    }
  });
}
play.addEventListener('click', () => {
  stopped = play.dataset.paused !== 'true';
  if (!stopped && root.dataset.motion === 'paused') document.querySelector('#motion-control').click();
  clearTimeout(timer);
  timer = 0;
  sync();
});
all.addEventListener('click', () => {
  const ul = list.querySelector('ul');
  if (!ul.childElementCount) ul.append(...reviews.map(item => card(item)));
  list.showModal();
  list.scrollTop = 0;
  sync();
});
list.querySelector('button').addEventListener('click', () => list.close());
list.addEventListener('click', e => {if (e.target === list) list.close();});
list.addEventListener('close',sync);
sync();
