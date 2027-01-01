// What the pages with the live surface do: the surface follows the reading, and a phone comes up when it is clicked. Without scripts
// every word, picture and link is still there.
{
  const root = document.documentElement; const wants = matchMedia('(prefers-color-scheme: dark)');
  const words = (name) => document.querySelector(`[data-${name}]`)?.dataset[name].split('|').map((w) => w.split(' ')) ?? []; // each word on a line of its own
  const signs = words('words'); const canvas = document.getElementById('surface');
  let surface = null; try { surface = window.Surface(canvas, { dark: wants.matches, widest: () => parseFloat(getComputedStyle(root).getPropertyValue('--picture')), words: signs[0], hello: words('hello')[0] }); } catch (e) { console.error(e); }
  if (surface) root.classList.add('live'); else canvas.hidden = true;

  // The surface becomes whatever the visitor is reading.
  const scenes = [...document.querySelectorAll('[data-scene]')]; let current = '';
  const follow = () => {
    let on = scenes[0];
    // The first app takes the place of the first words, where they stand; the others come in from below, with their picture under them.
    for (const s of scenes) if (s.getBoundingClientRect().top < innerHeight * (surface ? (s.classList.contains('second') ? 0.1 : 0.98) : 0.62)) on = s;
    const text = on.querySelector('.words').getBoundingClientRect(); surface?.under(parseFloat(getComputedStyle(on).paddingTop) + text.height, text.bottom, on.classList.contains('told'));
    const name = on.dataset.scene; if (name === current) return; current = name; document.body.className = `on-${name}`; surface?.show(name);
  };
  document.querySelector('.second')?.addEventListener('focusin', (e) => { if (current === 'studio') e.currentTarget.scrollIntoView(); });
  addEventListener('scroll', follow, { passive: true }); addEventListener('resize', follow);
  const start = () => { follow(); surface?.refresh(); };
  // The words on the surface are written with the page's own letters, so it waits for them, but not for long.
  Promise.race([document.fonts.load('800 40px Archivo', 'DISCO'), new Promise((r) => setTimeout(r, 1500))]).then(start, start); follow();
  wants.addEventListener('change', () => surface?.theme(wants.matches));

  if (surface) {
    addEventListener('pointermove', (e) => { if (e.target.closest?.('.devices, footer, dialog')) surface.leave(); else surface.point(e.clientX, e.clientY); }, { passive: true });
    const free = (e) => !e.target.closest?.('a, button, .devices, footer, dialog'); // a finger sends its wave when it lifts, so scrolling sends none
    addEventListener('pointerdown', (e) => { if (free(e)) { surface.point(e.clientX, e.clientY); if (e.pointerType === 'mouse') surface.tap(e.clientX, e.clientY); } }, { passive: true });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && free(e)) surface.tap(e.clientX, e.clientY); }, { passive: true });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.pointerType !== 'mouse') surface.leave(); }, { passive: true });
    root.addEventListener('pointerleave', () => surface.leave());
    let sign = 0; document.querySelector('[data-words] .next')?.addEventListener('click', () => { sign = (sign + 1) % signs.length; surface.word(signs[sign]); });
  }

  // A phone on the table comes up to whoever clicks it, and turns to face them. It goes back where it lay.
  const held = document.getElementById('held');
  if (held) {
    const front = held.querySelector('.front'); const calm = matchMedia('(prefers-reduced-motion: reduce)'); let lying = null; let going = false;
    const middle = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const lain = () => { // the straight phone, laid exactly over the one on the table
      const from = middle(lying); const to = middle(front); const k = lying.offsetWidth / front.querySelector('.glass').offsetWidth; const m = new DOMMatrix(getComputedStyle(lying).transform);
      return { transform: `matrix(${[m.a, m.b, m.c, m.d].map((v) => v * k).join()}, ${from[0] - to[0]}, ${from[1] - to[1]})` };
    };
    const straight = { transform: 'none' };
    const move = (steps, ms) => front.animate(steps, { duration: calm.matches ? 0 : ms, easing: 'cubic-bezier(.3, .75, .2, 1)', fill: 'backwards' }).finished;
    for (const b of document.querySelectorAll('.phone .screen')) b.addEventListener('click', () => {
      if (lying) return; lying = b; const img = b.querySelector('img'); front.querySelector('.glass').src = img.src; held.querySelector('p').textContent = img.alt; held.className = b.closest('.devices').dataset.ground;
      held.showModal(); const at = lain(); b.parentElement.classList.add('up'); held.classList.add('open'); move([at, straight], 750);
    });
    const putBack = async () => { if (!lying || going) return; going = true; held.classList.remove('open'); await move([straight, lain()], 480); lying.parentElement.classList.remove('up'); held.close(); lying = null; going = false; };
    held.addEventListener('cancel', (e) => { e.preventDefault(); putBack(); }); held.addEventListener('click', putBack); held.addEventListener('close', () => { if (lying && !going) { lying.parentElement.classList.remove('up'); lying = null; } });
    held.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  }
}
