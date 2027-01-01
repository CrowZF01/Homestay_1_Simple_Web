/* ==========================================================================
   HOUSE TOUR (index.html, section #tour)
   Each stop has one still photo, and each step between two stops has one short
   video: assets/tour/<stop>.webp and assets/tour/<from>-<to>.mp4.
   Phones get smaller 4:3 copies with the same names from assets/tour/phone/.
   A video is only downloaded when the visitor taps its button.
   Visitors who ask for reduced motion get the photos without the videos.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const player = document.getElementById('tourPlayer');
  if (!player) return;

  // stop: [name, [[left %, top %, button text, next stop], ...]]
  const STOPS = {
    jalan: ['Street view', [[61, 66, 'Enter the gate', 'gerbang']]],
    gerbang: ['Front gate', [[30, 62, 'Mini gym', 'gym'], [64, 70, 'Front door', 'pintu'], [14, 86, 'Street', 'jalan']]],
    gym: ['Mini gym', [[20, 80, 'Back to gate', 'gerbang'], [86, 72, 'Front door', 'pintu']]],
    pintu: ['Front door', [[57, 62, 'Open the door', 'tamu'], [14, 70, 'Back to gate', 'gerbang'], [14, 86, 'Mini gym', 'gym']]],
    tamu: ['Living room', [[37, 34, 'Kitchen', 'dapur'], [37, 48, 'Bunk bed room', 'bunk'], [81, 40, 'Front door', 'pintu'], [82, 63, 'Main bedroom', 'kamar'], [82, 86, 'TV corner', 'tv']]],
    tv: ['TV corner', [[29, 56, 'Main bedroom', 'kamar'], [84, 82, 'Living room', 'tamu']]],
    kamar: ['Main bedroom', [[84, 52, 'Bathroom', 'mandi'], [20, 70, 'Living room', 'tamu'], [20, 86, 'TV corner', 'tv']]],
    mandi: ['Bathroom', [[17, 82, 'Back to bedroom', 'kamar']]],
    bunk: ['Bunk bed room', [[73, 74, 'Kitchen', 'dapur'], [73, 88, 'Living room', 'tamu']]],
    dapur: ['Kitchen', [[73, 44, 'Stairs', 'atas'], [45, 38, 'Living room', 'tamu'], [45, 54, 'Bunk bed room', 'bunk']]],
    atas: ['Upper floor', [[18, 42, 'Upstairs bedroom', 'kamar2'], [73, 56, 'Roof terrace', 'atap'], [50, 88, 'Down to the kitchen', 'dapur']]],
    kamar2: ['Upstairs bedroom', [[18, 84, 'Back to landing', 'atas']]],
    atap: ['Roof terrace', [[82, 86, 'Back inside', 'atas']]]
  };
  const START_LIMIT = 8000; // ms to wait for a video to start before showing the photo instead
  const PLAY_LIMIT = 30000; // ms a whole step may take

  const phone = window.matchMedia('(max-width: 600px)'); // same width as in css/tour.css
  const file = (name) => `assets/tour/${phone.matches ? 'phone/' : ''}${name}`;

  const stage = player.querySelector('.tour-stage');
  const photo = document.getElementById('tourPhoto');
  const video = document.getElementById('tourVideo');
  const cover = document.getElementById('tourCover');
  const points = document.getElementById('tourPoints');
  const caption = document.getElementById('tourName');
  const jump = document.getElementById('tourJump');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let move = 0; // number of the latest move; anything older is ignored
  let timer;
  let spinner;
  let current = null; // stop on screen; null before the start and while walking
  let started = false;

  jump.append(...Object.keys(STOPS).map((key) => new Option(STOPS[key][0], key)));

  function stopTimers() {
    clearTimeout(timer);
    clearTimeout(spinner);
    stage.classList.remove('is-loading');
  }

  function makePoint(from, [x, y, text, to]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tour-point';
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    button.textContent = text;
    button.addEventListener('click', () => walk(from, to));
    return button;
  }

  function arrive(stop) {
    stopTimers();
    const id = ++move;
    const next = new Image();
    next.onload = next.onerror = () => {
      if (id !== move) return;
      const [name, list] = STOPS[stop];
      const hadFocus = points.contains(document.activeElement);
      const source = photo.parentElement.querySelector('source');
      if (source) source.remove(); // from here on the photo is chosen in this file
      photo.src = next.src;
      photo.alt = name;
      current = stop;
      // Two frames later the photo is painted, so the video can go without a flash
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (id === move) video.classList.remove('is-on');
      }));
      caption.textContent = name;
      jump.value = stop;
      points.replaceChildren(...list.map((point) => makePoint(stop, point)));
      points.classList.remove('is-moving');
      if (!started && phone.matches) player.scrollIntoView({ block: 'nearest' }); // bring the buttons into view
      started = true;
      if (hadFocus) points.firstElementChild.focus({ preventScroll: true });
    };
    next.src = file(`${stop}.webp`);
  }

  function walk(from, to) {
    points.classList.add('is-moving');
    current = null;
    if (reduceMotion) { arrive(to); return; }

    stopTimers();
    const id = ++move;
    const finish = () => { if (id === move) arrive(to); };
    caption.textContent = `To: ${STOPS[to][0]}`;
    const show = () => { if (id === move) { stopTimers(); video.classList.add('is-on'); timer = setTimeout(finish, PLAY_LIMIT); } };
    // Show the video only once its first picture is ready, so phones don't flash black
    video.onplaying = () => {
      video.onplaying = null;
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(show);
      setTimeout(show, video.requestVideoFrameCallback ? 300 : 0); // in case that first picture is never reported
    };
    video.onended = finish;
    video.onerror = finish;
    video.src = file(`${from}-${to}.mp4`);
    video.play().catch(finish);
    new Image().src = file(`${to}.webp`); // ready by the time the video ends
    spinner = setTimeout(() => stage.classList.add('is-loading'), 400);
    timer = setTimeout(finish, START_LIMIT);
  }

  document.getElementById('tourStart').addEventListener('click', () => {
    cover.remove();
    arrive('jalan');
  });

  jump.addEventListener('change', () => {
    cover.remove();
    video.pause();
    video.classList.remove('is-on');
    arrive(jump.value);
  });

  // Turning the phone switches between the two photo shapes
  phone.addEventListener('change', () => { if (current) arrive(current); });
});
