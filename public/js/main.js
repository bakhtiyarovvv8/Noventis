// Главная: дрон-пролёт, параллакс, горизонтальный скролл
gsap.registerPlugin(ScrollTrigger);

// NV задаётся в index.html (до отрисовки): touch — телефон/планшет, lite — облегчённый режим
const NV = window.NV || { touch: false, lite: false, reduced: false };
const LITE = NV.lite;
gsap.config({ force3D: true });
ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load' });
gsap.ticker.lagSmoothing(0);

// Плавная прокрутка (Lenis) — только мышь/трекпад на ПК. На сенсорных и в облегчённом режиме — родная прокрутка браузера.
let lenis = null;
if (!NV.touch && !LITE) {
  lenis = new Lenis({ duration: .9, easing: t => 1 - Math.pow(1 - t, 3), smoothWheel: true, syncTouch: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000)); // единственный raf: им управляет ticker GSAP
}

// кнопки-якоря: короткая прокрутка на ПК, мгновенный переход там, где анимация тяжёлая
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const target = document.querySelector(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(target, { offset: -20, duration: .9, lock: true });
  else if (NV.reduced || NV.touch) window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 20, behavior: 'auto' });
  else window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 20, behavior: 'smooth' });
}));

// ресайз: один пересчёт с задержкой и только при смене ширины (адресная строка телефона не считается)
let lastW = innerWidth, rzT;
addEventListener('resize', () => {
  clearTimeout(rzT);
  rzT = setTimeout(() => { if (innerWidth !== lastW) { lastW = innerWidth; ScrollTrigger.refresh(); } }, 300);
});

// --- треки. У вошедшего на карточке — сколько раз тест уже пройден
function renderTracks() {
  const grid = document.getElementById('tracks-grid');
  // Пока вместо трёх карточек одна кнопка (карточки по CATEGORIES и isHidden() вернутся, если раскрыть 'work'/'prep')
  grid.style.display = 'flex';
  grid.style.justifyContent = 'center';
  grid.style.alignItems = 'center';
  grid.style.flexWrap = 'wrap';
  grid.style.gap = '14px';
  grid.innerHTML = `<a href="/test" class="btn btn-gold btn-lg"><span>${t('start')}</span><span class="arrow">→</span></a>
    <a href="/start" class="btn btn-ghost"><span>${t('fav_find')}</span></a>`;
}

// --- блок «Перейти на Pro» в самом низу, под всей анимацией (виден и гостю, и вошедшему)
function renderPro() { document.getElementById('pro-box').innerHTML = proHtml(); }

// --- заголовок героя построчно; у вошедшего — приветствие «Начнём путь»
function splitHero() {
  const h = document.querySelector('.hero-title');
  const u = ME || document.body.classList.contains('user-home');
  h.innerHTML = t(u ? 'home_title' : 'hero_title').split('<br>').map(l => `<span class="line"><span>${l}</span></span>`).join('');
  if (u) {
    if (ME) document.querySelector('.hero .kicker').textContent = `${t('hello')}, ${ME.name}`;
    document.querySelector('.hero .sub').innerHTML = t('home_sub');
  }
  return h.querySelectorAll('.line > span');
}

function intro() {
  const lines = splitHero();
  gsap.timeline({ delay: .3 })
    .from(lines, { yPercent: 110, duration: 1.4, stagger: .12, ease: 'expo.out' })
    .from('.hero-anim', { y: 30, opacity: 0, duration: 1.1, stagger: .12, ease: 'expo.out' }, '-=1.0')
    .from('.nav', { y: -30, opacity: 0, duration: 1, ease: 'expo.out' }, '-=1.1');
  if (LITE) return; // на телефонах и слабых устройствах героя при скролле не двигаем
  // уход героя при скролле: камера «взлетает» (transform/opacity; на время работы — will-change)
  const media = document.querySelector('.hero-media img');
  gsap.to(media, { scale: 1.35, yPercent: 8, ease: 'none', force3D: true,
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: .4,
      onToggle: s => media.style.willChange = s.isActive ? 'transform' : 'auto' } });
  gsap.to('.hero-content', { y: -120, opacity: 0, ease: 'none', force3D: true,
    scrollTrigger: { trigger: '.hero', start: 'top top', end: '70% top', scrub: .4 } });
}

// --- дрон-пролёт
function flight() {
  const scenes = gsap.utils.toArray('.flight .scene');
  const imgs = scenes.map(s => s.querySelector('img'));
  const caps = gsap.utils.toArray('.flight .caption');
  const N = scenes.length;

  // движение камеры в каждой сцене: [from, to]
  const moves = [
    [{ scale: 1, rotate: 0 }, { scale: 2.4, rotate: 8 }],                 // космос → ныряем к Земле
    [{ scale: 1.25, yPercent: -6 }, { scale: 1.05, yPercent: 6 }],        // над облаками, летим вперёд
    [{ scale: 1.15, rotate: -2, xPercent: 3 }, { scale: 1.5, rotate: 3, xPercent: -3 }], // облёт Лондона
    [{ scale: 1.25, xPercent: -6 }, { scale: 1.25, xPercent: 6 }],        // боковой пролёт Гонконга
    [{ scale: 1.05, yPercent: 4 }, { scale: 1.45, yPercent: -2 }],        // подлёт к кампусу
    [{ scale: 1.6, yPercent: -4 }, { scale: 1.02, yPercent: 0 }],         // отлёт назад: выпускной
  ];

  const flightEl = document.querySelector('.flight');

  if (LITE) {
    // Облегчённый пролёт: без pin и scrub. Шесть кадров идут друг за другом, подпись проявляется при входе в кадр.
    flightEl.classList.add('flight-lite');
    scenes.forEach((s, i) => s.appendChild(caps[i]));
    imgs.forEach(img => gsap.set(img, { scale: 1.08 }));
    gsap.set(caps, { opacity: 0, y: 32 });
    caps.forEach(cap => ScrollTrigger.create({
      trigger: cap.parentElement, start: 'top 65%', once: true,
      onEnter: () => gsap.to(cap, { opacity: 1, y: 0, duration: .9, ease: 'power3.out', overwrite: true }),
    }));
    return;
  }

  imgs.forEach((img, i) => gsap.set(img, { transformOrigin: '50% 55%', ...moves[i][0] }));
  gsap.set(scenes, { autoAlpha: 0 });
  gsap.set(scenes[0], { autoAlpha: 1 });
  gsap.set(caps, { opacity: 0, y: 50 });

  const tl = gsap.timeline({
    defaults: { ease: 'none', force3D: true },
    scrollTrigger: {
      trigger: flightEl, start: 'top top', end: `+=${N * 110}%`, pin: true, scrub: .6, anticipatePin: 1,
      // will-change — только пока пролёт на экране
      onToggle: s => flightEl.classList.toggle('flying', s.isActive),
    },
  });

  // только transform и opacity: размытие и яркость кадров (filter) убраны — именно они грузили видеокарту
  for (let i = 0; i < N; i++) {
    tl.to(imgs[i], { ...moves[i][1], duration: 1.2 }, i);
    tl.to(caps[i], { opacity: 1, y: 0, duration: .25, ease: 'power2.out' }, i + .12);
    if (i < N - 1) {
      tl.to(caps[i], { opacity: 0, y: -50, duration: .2, ease: 'power2.in' }, i + .72);
      // переход между кадрами: плавная смена прозрачности
      tl.to(scenes[i], { autoAlpha: 0, duration: .3 }, i + .85);
      tl.fromTo(scenes[i + 1], { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }, i + .85);
    }
  }
  tl.to('.flight-progress span', { scaleX: 1, duration: N + .2 }, 0);
}

// --- горизонтальный пролёт по городам
function world() {
  if (LITE) return; // на телефоне галерея — обычный горизонтальный свайп (стили html.lite в style.css)
  const track = document.querySelector('.world-track');
  const dist = () => track.scrollWidth - innerWidth + 32;
  const tween = gsap.to(track, {
    x: () => -dist(), ease: 'none', force3D: true,
    scrollTrigger: { trigger: '.world', start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: .5, anticipatePin: 1, invalidateOnRefresh: true,
      onToggle: s => track.style.willChange = s.isActive ? 'transform' : 'auto' },
  });
  gsap.utils.toArray('.city img').forEach(img => {
    gsap.fromTo(img, { xPercent: -16 }, {
      xPercent: 0, ease: 'none', force3D: true,
      scrollTrigger: { trigger: img.parentElement, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
    });
  });
}

function reveals() {
  ScrollTrigger.batch('.reveal', {
    start: 'top 88%',
    onEnter: els => gsap.to(els, { opacity: 1, y: 0, duration: 1.2, stagger: .12, ease: 'expo.out', overwrite: true }),
  });
  document.querySelectorAll('[data-count]').forEach(el => {
    const end = +el.dataset.count, plus = el.hasAttribute('data-plus') ? '+' : '';
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => gsap.to({ v: 0 }, { v: end, duration: 2, ease: 'power3.out', onUpdate() { el.textContent = Math.round(this.targets()[0].v) + plus; } }),
    });
  });
  if (!LITE) gsap.fromTo('.cta .bg', { yPercent: -10 }, { yPercent: 10, ease: 'none', force3D: true, scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'bottom top', scrub: .4 } });
}

document.addEventListener('DOMContentLoaded', async () => {
  // вошедший пользователь сразу видит три теста; пролёт и рассказ о сайте — только для гостей
  // Главная рисуется сразу, не ждём сервер. Вид (гость / вошедший) берём из подсказки в localStorage,
  // а настоящий ответ /api/me приходит в фоне; если подсказка не совпала — страница перезагружается один раз.
  renderPro();
  let hint = false;
  try { hint = localStorage.getItem('kj_home_user') === '1'; } catch {}
  if (hint) {
    document.body.classList.add('user-home');
    renderTracks();
    intro();
    reveals();
  } else {
    renderTracks();
    intro();
    flight();
    world();
    reveals();
  }
  loadMe().then(me => {
    if (!ME_OK) return; // сервер не ответил надёжно (502/429/403) — ничего не меняем
    if (me) {
      const k = document.querySelector('.hero .kicker');
      if (k) k.textContent = `${t('hello')}, ${me.name}`;
      if (!hint) setHomeHint(true); // в следующий раз главная сразу нарисуется как для вошедшего
      return;
    }
    // подсказка устарела (вышел на другом устройстве): снимаем и перезагружаем, но не больше раза за вкладку
    // и только если подсказка реально снялась и sessionStorage работает
    if (!hint) return;
    let once = false;
    try { once = sessionStorage.getItem('kj_home_reload') === '1'; sessionStorage.setItem('kj_home_reload', '1'); if (sessionStorage.getItem('kj_home_reload') !== '1') once = true; } catch { once = true; }
    const cleared = setHomeHint(false); // подсказку снимаем всегда
    if (!once && cleared) location.reload();
  }).catch(() => {});
  // пересчёт после загрузки картинок делает сам ScrollTrigger (событие load, см. autoRefreshEvents)
});

document.addEventListener('langchange', () => {
  renderPro();
  renderTracks();
  document.querySelectorAll('#tracks-grid .reveal').forEach(el => gsap.set(el, { opacity: 1, y: 0 }));
  splitHero();
  ScrollTrigger.refresh();
});
