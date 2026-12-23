const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// how far a tall section has scrolled past its sticky stage, 0 to 1
const progress = el => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};

/* ---------- ayah: words light up as you scroll ---------- */
const quran = $('#quran'), ayah = $('.ayah');
quran.innerHTML = quran.textContent.trim().split(/\s+/).map(w => `<span>${w}</span>`).join(' ');
const words = [...quran.children];

/* ---------- the recitation: plays once on every visit to the ayah ---------- */
{
  const audio = $('#recitation'), btn = $('#listen'), word = btn.querySelector('b'), stage = $('.ayah-stage');
  const LABEL = { idle: 'Play', blocked: 'Play', paused: 'Resume', playing: 'Pause', ended: 'Replay' };
  let hover = false, inView = false, due = true, stopped = false, raf = 0, fade = 0;
  const state = s => {
    btn.dataset.state = s; btn.setAttribute('aria-label', LABEL[s] + ' the recitation');
    word.textContent = s === 'blocked' ? 'Click to listen' : 'Listen';
  };
  const tick = () => {
    btn.style.setProperty('--left', 1 - (audio.duration ? audio.currentTime / audio.duration : 0));
    raf = audio.paused ? 0 : requestAnimationFrame(tick);
  };
  const play = () => {
    clearInterval(fade); audio.volume = 1;
    return audio.play().then(() => { due = false; }, e => { if (e.name === 'NotAllowedError') state('blocked'); });
  };
  // once per visit, unless the visitor paused it themselves
  const greet = () => { if (hover && inView && due && !stopped && audio.paused) play(); };
  audio.addEventListener('play', () => { if (!raf) tick(); });
  audio.addEventListener('playing', () => state('playing'));
  audio.addEventListener('pause', () => { if (!audio.ended) state('paused'); });
  audio.addEventListener('ended', () => { state('ended'); btn.style.setProperty('--left', 0); });
  btn.addEventListener('click', () => {
    if (audio.paused) { stopped = false; play(); } else { stopped = true; audio.pause(); }
  });
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !hover) { hover = true; greet(); } });
  stage.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; greet(); } });
  stage.addEventListener('pointerleave', () => { hover = false; });
  // browsers refuse sound until the first click or key press on the page: if they refused, that first one starts it
  const unlock = e => {
    if (btn.contains(e.target) || btn.dataset.state !== 'blocked' || !inView) return;
    play();
  };
  addEventListener('click', unlock); addEventListener('keydown', unlock);
  // moving on to another section lowers it gently, and the next visit may play again
  new IntersectionObserver(([e]) => {
    inView = e.intersectionRatio >= .5;
    if (inView) return greet();
    if (e.intersectionRatio > .15) return;
    due = true;
    if (audio.paused) return;
    clearInterval(fade);
    fade = setInterval(() => {
      if (audio.volume > .06) audio.volume -= .05;
      if (audio.volume <= .06 || audio.paused) { clearInterval(fade); audio.pause(); audio.volume = 1; }
    }, 50);
  }, { threshold: [0, .15, .5] }).observe($('#verse'));
}

/* ---------- speakers: the lamp comes up on whoever is speaking ---------- */
const lineup = $('.lineup'), figure = $('#figure');
const talks = [...document.querySelectorAll('.talks article')];
const buttons = [...document.querySelectorAll('#show button')], lamps = [...figure.querySelectorAll('.lit')];
const show = $('#show'), inPlace = matchMedia('(min-width:801px) and (min-height:600px)');
const dots = [...document.querySelectorAll('#dots button')];
let current = null, aim = null, settle = 0;
function shine(t) {
  if (t === current) return;
  current = t;
  lamps.forEach(l => l.classList.toggle('on', l.dataset.who === t.id));
  talks.forEach(a => a.classList.toggle('on', a === t));
  buttons.forEach(b => b.setAttribute('aria-current', b.dataset.go === t.id));
}
// after a click the page scrolls past other talks: hold the light on the chosen one until it stops
const release = () => { aim = null; };
const hold = () => { clearTimeout(settle); settle = setTimeout(release, 220); };
function goTo(id) {
  const t = document.getElementById(id);
  aim = t; shine(t); hold();
  const behavior = calm ? 'auto' : 'smooth';
  if (!inPlace.matches) return t.scrollIntoView({ behavior });
  const r = show.getBoundingClientRect();
  scrollTo({ top: scrollY + r.top + (talks.indexOf(t) + .5) / talks.length * (r.height - innerHeight), behavior });
}
buttons.forEach(b => b.addEventListener('click', () => goTo(b.dataset.go)));

/* pointing at a speaker draws a line of light round them */
{
  const people = [...figure.querySelectorAll('.trace g')];
  let near = null, tour = 0;
  const point = id => {
    if (id === near) return;
    near = id;
    people.forEach(g => g.classList.toggle('near', g.dataset.who === id));
    lamps.forEach(l => l.classList.toggle('near', l.dataset.who === id));
  };
  const stopTour = () => { clearInterval(tour); tour = 0; };
  people.forEach(g => {
    g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { stopTour(); point(g.dataset.who); } });
    g.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') point(null); });
    g.addEventListener('click', () => { stopTour(); point(null); goTo(g.dataset.who); });
  });
  figure.querySelectorAll('button').forEach(b => {
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) point(b.dataset.go); });
    b.addEventListener('blur', () => point(null));
  });
  // the first time they come into view the line visits each of them once: they can be chosen
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    if (calm || near) return;
    const order = talks.map(t => t.id); let i = 0;
    point(order[i++]);
    tour = setInterval(() => { point(order[i++] || null); if (i > order.length) stopTour(); }, 750);
  }, { threshold: .75 });
  seen.observe(figure);
}

/* ---------- the closing pattern lights up under the pointer ---------- */
{
  const close = $('.close'), torch = $('.torch');
  close.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = close.getBoundingClientRect();
    torch.style.setProperty('--x', e.clientX - r.left + 'px'); torch.style.setProperty('--y', e.clientY - r.top + 'px');
    torch.classList.add('on');
  });
  close.addEventListener('pointerleave', () => torch.classList.remove('on'));
}
['wheel', 'touchmove'].forEach(n => addEventListener(n, release, { passive: true }));

/* ---------- the form ---------- */
{
  const form = $('#notify-form'), say = $('#notify-status'), send = form.querySelector('[type=submit]'), country = form.elements.country;
  let auto = '';
  const fill = city => {                       // the city suggests the country, and never overwrites what was typed
    if (country.value && country.value !== auto) return;
    country.value = auto = city === 'Malaysia' ? 'Malaysia' : 'Australia';
  };
  form.querySelectorAll('[name=city]').forEach(r => r.addEventListener('change', () => fill(r.value)));
  document.querySelectorAll('.cities a').forEach(a => a.addEventListener('click', () => {
    const r = [...form.elements.city].find(x => x.value.toLowerCase() === a.dataset.city);
    r.checked = true; fill(r.value); say.textContent = '';
  }));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const url = form.getAttribute('action');
    if (!url) { say.textContent = 'Preview only: registration is not connected yet, so nothing was sent.'; return; }
    send.disabled = true; say.textContent = 'Sending…';
    try {
      const res = await fetch(url, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      if (!res.ok) throw Error(res.status);
      const city = form.elements.city.value;
      form.reset(); auto = '';
      say.textContent = `You’re on the list for ${city}. We’ll email you when the date is confirmed.`;
    } catch {
      say.textContent = 'That didn’t go through. Please check your connection and try again.';
    }
    send.disabled = false;
  });
}

/* ---------- days left ---------- */
{
  const n = new Date(), today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const days = Math.round((new Date(2027, 1, 8) - today) / 864e5);
  if (days > 1) $('#count').textContent =
    `About ${days} days to go. Ramadan is expected around 8 February 2027, subject to moon sighting.`;
}

/* ---------- cities: each photo opens inside its own row, as a star from the pointer ---------- */
if (matchMedia('(hover: hover)').matches) {
  const star = (x, y, R) => 'polygon(' + Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? R * .7654 : R, a = Math.PI / 8 * i;
    return `${(x + r * Math.cos(a)).toFixed(1)}px ${(y + r * Math.sin(a)).toFixed(1)}px`;
  }) + ')';
  document.querySelectorAll('.cities a').forEach(row => {
    const photo = row.querySelector('.photo');
    const open = (cx, cy) => {
      if (calm) return;
      const r = row.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
      const R = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) / .7;
      photo.getAnimations().forEach(a => a instanceof CSSTransition || a.cancel());
      photo.animate({ clipPath: [star(x, y, 0), star(x, y, R)] }, { duration: 1000, easing: 'cubic-bezier(.45,0,.2,1)' });
    };
    row.addEventListener('pointerenter', e => open(e.clientX, e.clientY));
    row.addEventListener('focus', () => {
      if (!row.matches(':focus-visible')) return;
      const r = row.getBoundingClientRect(); open(r.left + r.width / 2, r.top + r.height / 2);
    });
  });
}

function onScroll() {
  $('#top-bar').classList.toggle('solid', scrollY > $('.hero').offsetHeight * .22);
  if (!calm) {
    const p = progress(ayah) * 1.5;          // finished before the stage lets go
    words.forEach((w, i) => w.style.setProperty('--o', .22 + .78 * clamp(p * words.length - i + .6)));
  }
  if (inPlace.matches) {                       // each dot fills while its speaker is on
    const at = progress(show) * talks.length;
    dots.forEach((d, i) => d.style.setProperty('--fill', clamp(at - i)));
    $('#dots').classList.toggle('last', at >= talks.length - 1);
  }
  if (aim) return hold();
  if (inPlace.matches) return shine(talks[Math.min(talks.length - 1, Math.floor(progress(show) * talks.length))]);
  const line = innerWidth > 800 ? innerHeight * .5 : lineup.getBoundingClientRect().bottom + innerHeight * .2;
  shine(talks.filter(t => t.getBoundingClientRect().top < line).pop() || talks[0]);
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- the rock: the wide poster in three layers, the tall one with a depth map, fog, embers and a walk to the light ---------- */
// two posters; L is the glowing crack above Shaykh Belal, where the rays start and the scroll leads
const POSTER = { wide: { ratio: 2720 / 1530, light: [.495, .406] }, tall: { ratio: 1440 / 2720, light: [.4927, .3727] } };
const FRAG = `
precision highp float;
#ifdef LAYERED
#define FAR behind
#define RIM (1. - soft)
#else
#define FAR 1.
#define RIM 1.
#endif
uniform sampler2D img, dep, fig;
uniform vec2 res, mouse;
uniform float t, p, IMG;
uniform vec2 L;
uniform vec4 fit;
float hash(vec2 v){ v = fract(v * vec2(123.34, 456.21)); v += dot(v, v + 45.32); return fract(v.x * v.y); }
float noise(vec2 v){ vec2 i = floor(v), f = fract(v); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 v){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*noise(v); v = v*2.03+7.1; a *= .5; } return s; }
vec2 wrap(vec2 q){ return abs(mod(q + 1., 2.) - 1.); }   // mirror past the edges
float embers(vec2 v, float scale, float speed){
  v *= scale; v.y += t * speed; v.x += sin(t*.4 + v.y*.7) * .35;
  vec2 id = floor(v), f = fract(v) - .5;
  float r = hash(id);
  if (r < .72) return 0.;
  vec2 o = (vec2(hash(id+3.1), hash(id+8.7)) - .5) * .7;
  float tw = .45 + .55 * sin(t*(1.5+r*3.) + r*40.);
  return smoothstep(.05*(.4+r), 0., length(f - o)) * tw;
}
#ifdef LAYERED
// the wide poster comes as three real layers: rock (img), title (dep), speakers (fig). The camera walks between them
vec2 sway(){ return mouse + .35*vec2(sin(t*.37), cos(t*.29)); }
vec4 cut(sampler2D l, vec2 v, vec4 r){
  v = (v - r.xy) / r.zw; vec2 i = step(0., v) * step(v, vec2(1.));
  return texture2D(l, v) * i.x * i.y;
}
vec4 titleAt(vec2 v){ return cut(dep, L + (v - L)/(1. + p*.95) + vec2(0., p*p*.16) + sway()*vec2(.004, .003), vec4(0.343015, 0.092810, 0.336397, 0.318954)); }
vec4 peopleAt(vec2 v){ return cut(fig, L + (v - L)/(1. + p*1.7) - vec2(0., p*p*.07) + sway()*vec2(.013, .008), vec4(0.108824, 0.408497, 0.753309, 0.591503)); }
float mask(vec2 v){ return 1. - (1. - titleAt(v).a) * (1. - peopleAt(v).a); }
#endif
void main(){
  vec2 uv = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / res;
  vec2 s = uv * fit.xy + fit.zw;
#ifdef LAYERED
  float d = smoothstep(.1, .8, length((s - L) * vec2(1.2, 1.)));   // the rock closes in towards the sides
  vec2 q = L + (s - L) / (1. + p*(.18 + .42*d)) - sway() * vec2(.009, .006) * (1. - d*.7);
#else
  vec2 q = L + (s - L) / (1. + p * 1.1);
  float d = .5;
  for (int i=0;i<5;i++){                    // near rock rushes past, far rock barely moves
    d = texture2D(dep, wrap(q)).r;
    q = L + (s - L) / (1. + p * (.15 + 2.1*d)) + mouse * (d - .42) * vec2(.020, .014);
  }
#endif
  vec3 c = texture2D(img, wrap(q)).rgb;
  float over = max(max(-q.x, q.x - 1.), 0.);
  c *= (1. - smoothstep(0., .16, over)) * (1. - smoothstep(0., .04, q.y - 1.));

  vec2 a = (s - L) * vec2(IMG, 1.);
  float dist = length(a), ang = atan(a.y, a.x);
  float breathe = .8 + .2*sin(t*.7) + .12*sin(t*1.9);
#ifdef LAYERED
  vec4 ti = titleAt(s), pe = peopleAt(s);                  // colours arrive multiplied by their alpha
  float soft = smoothstep(.1, .75, p);                     // the speakers go out of focus as they near the lens
  if (soft > 0.) {
    for (int i=1;i<28;i++){
      float n = float(i), r = sqrt(n / 28.) * soft * .02;
      pe += peopleAt(s + vec2(cos(n*2.39996) / IMG, sin(n*2.39996)) * r);
    }
    pe /= 28.;
  }
  float behind = (1. - ti.a) * (1. - pe.a);
#else
  float behind = 1. - texture2D(dep, wrap(q)).g;          // speakers, names and title stand in front of the sun
#endif
  float turn = ang + t * .055;
  vec2 r1 = vec2(cos(turn), sin(turn)), r2 = vec2(cos(ang - t*.034), sin(ang - t*.034));
  float shafts = smoothstep(.42, .8, noise(r1*5.5 + 3.)) * .75 + smoothstep(.45, .85, noise(r2*11. + 9.)) * .5;
  // scrolling turns the sun up: it grows behind everyone first, and only at the end is too bright to look at
  float g = smoothstep(.02, .85, p), flood = smoothstep(0., 1., clamp(smoothstep(.5, 1., p)*2.7 - dist*1.15 - (1. - behind)*.6, 0., 1.));
  float hot = smoothstep(.22, .62, c.r) * behind;
#ifdef LAYERED
  c *= 1. + g * .9 + smoothstep(.22, .62, c.r) * g * 2.2;
  c = (c * (1. - ti.a) + ti.rgb) * (1. - pe.a) + pe.rgb;
  vec2 to = normalize(L - s + 1e-4) * .008, sd = vec2(-to.y, to.x);
  float open = 1. - (mask(s + to) + mask(s + to*.4 + sd) + mask(s + to*.4 - sd)) / 3.;
  float shade = 0., jit = hash(gl_FragCoord.xy);           // letters and shoulders cut the light into beams
  for (int i=0;i<8;i++) shade += mask(s + (L - s) * (float(i) + jit) * .085);
  shade = 1. - .1 * shade;
#else
  float shade = 1.;
  c *= 1. + behind * g * .9 + hot * g * 2.2;               // the wall and its golden cracks catch the light
  vec2 to = normalize(L - q + 1e-4) * .011, sd = vec2(-to.y, to.x);
  float open = 1. - (texture2D(dep, wrap(q + to)).g + texture2D(dep, wrap(q + to*.4 + sd)).g + texture2D(dep, wrap(q + to*.4 - sd)).g) / 3.;
#endif
  c += vec3(1., .72, .36) * (1. - behind) * open * g * 1.1 * RIM;  // a lit edge on whoever stands in front of it
  float rays = shafts * exp(-dist*mix(1.75, .75, g)) * smoothstep(.0, .09, dist) * breathe * smoothstep(.93, .66, q.y) * shade;
  vec2 dv = vec2(s.x*IMG, s.y);
  float dust = (embers(dv*1.3 + 2., 22., .12) + embers(dv*1.3 + 7., 38., .16)) * smoothstep(.05, .35, rays);
  c += mix(vec3(1., .66, .30), vec3(1., .7, .46), g) * (exp(-dist*mix(7.5, 1.7, g))*mix(.12, 1.25, g*g)*breathe + rays*(.62 + g*1.1) + dust*.8) * behind;

  float fog = fbm(vec2(s.x*4. - t*.05, s.y*7. + t*.02));
  fog = smoothstep(.42, .85, fog) * smoothstep(.45,.68,s.y) * smoothstep(1.,.75,s.y);
#ifdef LAYERED
  c += vec3(.62,.36,.17) * fog * .4 * mix(.3, 1., behind);  // most of the mist hangs behind the speakers
#else
  c += vec3(.62,.36,.17) * fog * .34 * (1. - smoothstep(.5,.66,d)*.75);
#endif

  vec2 e = vec2(s.x*IMG, s.y);
  c += vec3(1.,.55,.18) * (embers(e, 9., .35) + (embers(e+4.3, 16., .5)*.7 + embers(e+9.1, 26., .7)*.45) * FAR);

  // over-exposure: light piles up near the sun and spills over the figures, until all of it is the next section's gold
  const vec3 GOLD = vec3(.953, .804, .51);
  c = c * (1. + flood*2.5) + vec3(1., .72, .44) * flood * flood * (2.2 + 2.5*flood) * mix(.6, 1., behind);
  vec3 cap = mix(vec3(1., .95, .84), GOLD, flood);
  c = mix(c, cap * (1. - exp(-c / cap * 1.25)), g);
  gl_FragColor = vec4(mix(c, GOLD, smoothstep(.93, 1., p)), 1.);
}`;

function gorge() {
  const cv = $('#gorge'), hero = $('.hero');
  const gl = cv.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) return;               // the still poster stays in place
  const shader = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const made = {};
  let U = null;
  const use = name => {                       // the two posters are drawn differently: one program each, built when needed
    if (!made[name]) {
      const pr = gl.createProgram(), at = { pr };
      gl.attachShader(pr, shader(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, (name === 'wide' ? '#define LAYERED\n' : '') + FRAG));
      gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
      for (const n of ['res', 'mouse', 't', 'p', 'IMG', 'L', 'fit']) at[n] = gl.getUniformLocation(pr, n);
      ['img', 'dep', 'fig'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(pr, n), i));
      made[name] = at;
    }
    U = made[name]; gl.useProgram(U.pr);
  };

  const slots = [0, 1, 2].map(() => gl.createTexture());
  const load = (src, unit) => new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, slots[unit]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      ok();
    };
    im.onerror = no; im.src = src;
  });

  let poster = null, asked = null, tx = 0, ty = 0, mx = 0, my = 0, sp = 0, shown = true, raf = 0, last = 0;
  const size = () => {
    const r = Math.min(devicePixelRatio || 1, 1.75);
    cv.width = Math.round(cv.clientWidth * r); cv.height = Math.round(cv.clientHeight * r);
    gl.viewport(0, 0, cv.width, cv.height);
    if (!poster) return;
    const { ratio, light } = POSTER[poster], asp = cv.width / cv.height;
    let w = asp / ratio, h = 1, y = 0;
    if (poster === 'tall' && w > 1) { h = 1 / w; w = 1; y = (1 - h) * .15; }        // fill the width, trim top and bottom
    if (poster === 'wide' && w < .8) { h = .8 / w; w = .8; }                       // squarish windows: keep all five in view
    gl.uniform4f(U.fit, w, h, .5 - w / 2, y);
    gl.uniform1f(U.IMG, ratio); gl.uniform2f(U.L, light[0], light[1]);
  };
  // the textures travel as scripts, one file per poster, so a phone never downloads the wide one
  const want = () => cv.clientWidth / cv.clientHeight <= .8 ? 'tall' : 'wide';
  const fetchTex = name => new Promise((ok, no) => {
    if (window.FAQR_TEX && FAQR_TEX[name]) return ok(FAQR_TEX[name]);
    const s = document.createElement('script');
    s.src = `assets/textures-${name}.js`; s.onload = () => ok(FAQR_TEX[name]); s.onerror = no;
    document.head.append(s);
  });
  const dress = async () => {
    const name = want(); if (name === asked) return;
    asked = name; cv.classList.remove('on');
    const tex = await fetchTex(name); if (asked !== name) return;
    const maps = name === 'wide' ? [tex.bg, tex.title, tex.people] : [tex.color, tex.depth];
    await Promise.all(maps.map(load)); if (asked !== name) return;
    poster = name; use(name); size(); go(); cv.classList.add('on');
  };
  const draw = now => {
    raf = 0;
    const k = 1 - Math.exp(-Math.min(100, now - last) / 140); last = now;
    mx += (tx - mx) * k; my += (ty - my) * k;
    sp += ((calm ? 0 : progress(hero)) - sp) * Math.min(1, k * 1.8);
    gl.uniform2f(U.res, cv.width, cv.height);
    gl.uniform2f(U.mouse, mx, my);
    gl.uniform1f(U.t, calm ? 4 : now / 1000);
    gl.uniform1f(U.p, sp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const b = $('.hero-btn'), o = clamp(1 - sp * 6);
    b.style.opacity = o; b.style.visibility = o ? 'visible' : 'hidden';
    if (shown && !calm) raf = requestAnimationFrame(draw);
  };
  const go = () => { if (!raf) raf = requestAnimationFrame(draw); };

  dress().then(() => {
    addEventListener('resize', () => { size(); go(); dress().catch(() => {}); });
    new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) go(); }).observe(hero);
    if (calm) return;
    addEventListener('pointermove', e => {
      tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
    }, { passive: true });
  }).catch(() => {});
  cv.addEventListener('webglcontextlost', () => cv.classList.remove('on'));
}
try { gorge(); } catch (e) { console.error(e); }
