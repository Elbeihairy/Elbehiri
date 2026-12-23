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

/* ---------- the recitation: once on hover, then only when asked ---------- */
{
  const audio = $('#recitation'), btn = $('#listen');
  const LABEL = { idle: 'Play', blocked: 'Play', paused: 'Resume', playing: 'Pause', ended: 'Replay' };
  let heard = false, raf = 0, fade = 0;
  const state = s => { btn.dataset.state = s; btn.setAttribute('aria-label', LABEL[s] + ' the recitation'); };
  const tick = () => {
    btn.style.setProperty('--left', 1 - (audio.duration ? audio.currentTime / audio.duration : 0));
    raf = audio.paused ? 0 : requestAnimationFrame(tick);
  };
  const play = () => {
    clearInterval(fade); audio.volume = 1;
    return audio.play().then(() => { heard = true; }, () => { if (!heard) state('blocked'); });
  };
  audio.addEventListener('play', () => { state('playing'); if (!raf) tick(); });
  audio.addEventListener('pause', () => { if (!audio.ended) state(heard ? 'paused' : 'blocked'); });
  audio.addEventListener('ended', () => { state('ended'); btn.style.setProperty('--left', 0); });
  btn.addEventListener('click', () => audio.paused ? play() : audio.pause());
  // browsers refuse sound before the first click on the page; until one succeeds, each hover asks again
  $('#verse').addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !heard && audio.paused) play(); });
  // moving on to another section lowers it gently
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting || audio.paused) return;
    clearInterval(fade);
    fade = setInterval(() => {
      if (audio.volume > .06) audio.volume -= .05;
      if (audio.volume <= .06 || audio.paused) { clearInterval(fade); audio.pause(); audio.volume = 1; }
    }, 50);
  }, { threshold: .15 }).observe($('#verse'));
}

/* ---------- speakers: the lamp comes up on whoever is speaking ---------- */
const lineup = $('.lineup'), figure = $('#figure');
const talks = [...document.querySelectorAll('.talks article')];
const buttons = [...figure.querySelectorAll('button')], lamps = [...figure.querySelectorAll('.lit')];
let current = null, aim = null, settle = 0;
function shine(t) {
  if (t === current) return;
  current = t;
  lamps.forEach(l => l.classList.toggle('on', l.dataset.who === t.id));
  buttons.forEach(b => b.setAttribute('aria-current', b.dataset.go === t.id));
}
// after a click the page scrolls past other talks: hold the light on the chosen one until it stops
const release = () => { aim = null; };
const hold = () => { clearTimeout(settle); settle = setTimeout(release, 220); };
buttons.forEach(b => b.addEventListener('click', () => {
  const t = document.getElementById(b.dataset.go);
  aim = t; shine(t); hold();
  t.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
}));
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
  if (aim) return hold();
  const line = lineup.getBoundingClientRect().bottom + innerHeight * .2;
  shine(talks.filter(t => t.getBoundingClientRect().top < line).pop() || talks[0]);
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- the gorge: the poster with depth, fog, embers and a walk to the light ---------- */
const FRAG = `
precision highp float;
uniform sampler2D img, dep;
uniform vec2 res, mouse;
uniform float t, p;
const vec2 L = vec2(.567, .235);            // the opening in the rock
const float IMG = 2720. / 1530.;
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
void main(){
  vec2 uv = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / res;
  float asp = res.x / res.y;
  vec2 s = vec2((uv.x - .5) * asp / IMG + .5, uv.y);
  vec2 q = L + (s - L) / (1. + p * 1.1);
  float d = .5;
  for (int i=0;i<5;i++){                    // near rock rushes past, far rock barely moves
    d = texture2D(dep, wrap(q)).r;
    q = L + (s - L) / (1. + p * (.15 + 2.1*d)) + mouse * (d - .42) * vec2(.020, .014);
  }
  vec3 c = texture2D(img, wrap(q)).rgb;
  float over = max(max(-q.x, q.x - 1.), 0.);
  c *= 1. - smoothstep(0., .16, over);

  vec2 a = (s - L) * vec2(IMG, 1.);
  float dist = length(a), ang = atan(a.y, a.x);
  float breathe = .8 + .2*sin(t*.7) + .12*sin(t*1.9);
  float behind = 1. - texture2D(dep, wrap(q)).g;          // speakers, names and title stand in front of the sun
  float turn = ang + t * .055;
  vec2 r1 = vec2(cos(turn), sin(turn)), r2 = vec2(cos(ang - t*.034), sin(ang - t*.034));
  float shafts = smoothstep(.42, .8, noise(r1*5.5 + 3.)) * .75 + smoothstep(.45, .85, noise(r2*11. + 9.)) * .5;
  float rays = shafts * exp(-dist*1.75) * smoothstep(.0, .09, dist) * breathe;
  vec2 dv = vec2(s.x*IMG, s.y);
  float dust = (embers(dv*1.3 + 2., 22., .12) + embers(dv*1.3 + 7., 38., .16)) * smoothstep(.05, .35, rays);
  c += vec3(1., .66, .30) * (exp(-dist*7.5)*.12*breathe + rays*.62 + dust*.8) * behind;

  float fog = fbm(vec2(s.x*4. - t*.05, s.y*7. + t*.02));
  fog = smoothstep(.42, .85, fog) * smoothstep(.45,.68,s.y) * smoothstep(1.,.75,s.y);
  c += vec3(.62,.36,.17) * fog * .34 * (1. - smoothstep(.5,.66,d)*.75);

  vec2 e = vec2(s.x*IMG, s.y);
  c += vec3(1.,.55,.18) * (embers(e, 9., .35) + embers(e+4.3, 16., .5)*.7 + embers(e+9.1, 26., .7)*.45);

  float bloom = smoothstep(0., 1., clamp(p*2.5 - .35 - dist*.75, 0., 1.));
  bloom = max(bloom, smoothstep(.8, .98, p));
  gl_FragColor = vec4(mix(c, vec3(.953,.804,.51), bloom), 1.);
}`;

function gorge() {
  const cv = $('#gorge'), hero = $('.hero');
  const gl = cv.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl || !window.FAQR_TEX) return;               // the still poster stays in place
  const shader = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  };
  const pr = gl.createProgram();
  gl.attachShader(pr, shader(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
  gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a');
  gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
  const u = n => gl.getUniformLocation(pr, n);
  const U = { res: u('res'), mouse: u('mouse'), t: u('t'), p: u('p') };
  gl.uniform1i(u('img'), 0); gl.uniform1i(u('dep'), 1);

  const load = (src, unit) => new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      ok();
    };
    im.onerror = no; im.src = src;
  });

  let tx = 0, ty = 0, mx = 0, my = 0, sp = 0, shown = true, raf = 0, last = 0;
  const size = () => {
    const r = Math.min(devicePixelRatio || 1, 1.75);
    cv.width = Math.round(cv.clientWidth * r); cv.height = Math.round(cv.clientHeight * r);
    gl.viewport(0, 0, cv.width, cv.height);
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

  Promise.all([load(FAQR_TEX.color, 0), load(FAQR_TEX.depth, 1)]).then(() => {
    size(); go(); cv.classList.add('on');
    addEventListener('resize', () => { size(); go(); });
    new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) go(); }).observe(hero);
    if (calm) return;
    addEventListener('pointermove', e => {
      tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
    }, { passive: true });
  }).catch(() => {});
  cv.addEventListener('webglcontextlost', () => cv.classList.remove('on'));
}
try { gorge(); } catch (e) { console.error(e); }
