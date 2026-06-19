'use strict';

/* ================================================================
   WHEEL OF FORTUNE — wheel.js
   ================================================================ */

/* ── DOM refs ── */
const canvas       = document.getElementById('wheelCanvas');
const ctx          = canvas.getContext('2d');
const spinBtn      = document.getElementById('spinBtn');
const wheelWrapper = document.getElementById('wheelWrapper');
const overlay      = document.getElementById('resultOverlay');
const resultIcon   = document.getElementById('resultIcon');
const resultText   = document.getElementById('resultText');
const closeBtn     = document.getElementById('resultClose');

/* ── Geometry constants ── */
const TAU = Math.PI * 2;

/* ── HiDPI canvas – dynamic sizing tied to CSS --wheel-size ── */
let DPR, SIZE, CX, CY, R;

function setupCanvas() {
  const cssVal = getComputedStyle(document.documentElement)
    .getPropertyValue('--wheel-size').trim();
  const logical = parseInt(cssVal, 10) || 480;
  DPR           = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width  = logical * DPR;
  canvas.height = logical * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  SIZE = logical;
  CX   = SIZE / 2;
  CY   = SIZE / 2;
  R    = CX - 6;
}

setupCanvas();

/* ── Segments ── */
const SEGMENTS = [
  {
    lines:   ['۱ میلیون', 'تومان', 'جایزه'],
    prize:   '۱ میلیون تومان',
    isPrize: true,
  },
  {
    lines:   ['پوچ'],
    prize:   null,
    isPrize: false,
  },
  {
    lines:   ['۱۰ میلیون', 'تومان', 'جایزه'],
    prize:   '۱۰ میلیون تومان',
    isPrize: true,
  },
  {
    lines:   ['پوچ'],
    prize:   null,
    isPrize: false,
  },
  {
    lines:   ['۱۰۰ میلیون', 'تومان', 'جایزه'],
    prize:   '۱۰۰ میلیون تومان',
    isPrize: true,
  },
  {
    lines:   ['پوچ'],
    prize:   null,
    isPrize: false,
  },
];

const N   = SEGMENTS.length;
const ARC = TAU / N;        // arc per segment (radians)

/* ── Palette ── */
const RED      = '#e53935';
const RED_GLOW = 'rgba(229,57,53,0.7)';
const GOLD     = '#ffd600';
const GOLD_DIM = '#c8a000';
const PRIZE_BG = '#190300';
const EMPTY_BG = '#0c0c0c';
const DIVIDER  = '#e53935';

/* ── State ── */
let rotation   = 0;    // current wheel angle (radians)
let isSpinning = false;
let winnerId   = -1;
let rafId      = null;

/* ================================================================
   Drawing
   ================================================================ */
function drawWheel(angle) {
  ctx.clearRect(0, 0, SIZE, SIZE);

  /* base fill */
  ctx.beginPath();
  ctx.arc(CX, CY, R, 0, TAU);
  ctx.fillStyle = EMPTY_BG;
  ctx.fill();

  /* segments */
  for (let i = 0; i < N; i++) {
    const seg   = SEGMENTS[i];
    const start = angle + i * ARC;
    const end   = start + ARC;
    const mid   = start + ARC / 2;

    /* fill */
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.arc(CX, CY, R, start, end);
    ctx.closePath();
    ctx.fillStyle = seg.isPrize ? PRIZE_BG : EMPTY_BG;
    ctx.fill();

    /* border glow */
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.arc(CX, CY, R, start, end);
    ctx.closePath();
    ctx.strokeStyle = DIVIDER;
    ctx.lineWidth   = 2.5;
    ctx.shadowColor = RED_GLOW;
    ctx.shadowBlur  = 14;
    ctx.stroke();
    ctx.restore();

    /* label */
    drawSegmentLabel(seg, mid);
  }

  /* outer neon ring */
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, CY, R, 0, TAU);
  ctx.strokeStyle = RED;
  ctx.lineWidth   = 4;
  ctx.shadowColor = RED;
  ctx.shadowBlur  = 28;
  ctx.stroke();
  ctx.restore();
}

function drawSegmentLabel(seg, midAngle) {
  const dist  = R * 0.60;
  const tx    = CX + dist * Math.cos(midAngle);
  const ty    = CY + dist * Math.sin(midAngle);
  const scale = SIZE / 480;
  const px    = (n) => Math.max(1, Math.round(n * scale));

  ctx.save();
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  if (!seg.isPrize) {
    ctx.font        = `bold ${px(28)}px Vazirmatn, Tahoma, sans-serif`;
    ctx.fillStyle   = RED;
    ctx.shadowColor = RED;
    ctx.shadowBlur  = 14;
    ctx.fillText('پوچ', tx, ty);
  } else {
    const lineH = px(22);
    const lines  = seg.lines;
    const total  = lines.length;

    lines.forEach((line, li) => {
      const y = ty + (li - (total - 1) / 2) * lineH;

      if (li === 0) {
        ctx.font        = `bold ${px(20)}px Vazirmatn, Tahoma, sans-serif`;
        ctx.fillStyle   = GOLD;
        ctx.shadowColor = GOLD;
        ctx.shadowBlur  = 16;
      } else if (li === 1) {
        ctx.font        = `${px(13)}px Vazirmatn, Tahoma, sans-serif`;
        ctx.fillStyle   = '#bbbbbb';
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur  = 0;
      } else {
        ctx.font        = `bold ${px(14)}px Vazirmatn, Tahoma, sans-serif`;
        ctx.fillStyle   = '#ff7043';
        ctx.shadowColor = '#ff7043';
        ctx.shadowBlur  = 8;
      }

      ctx.fillText(line, tx, y);
    });
  }

  ctx.shadowBlur = 0;
  ctx.restore();
}

/* ================================================================
   Spin logic
   ================================================================ */

/* quartic ease-out: fast start, graceful deceleration */
function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

function spin() {
  if (isSpinning) return;

  isSpinning = true;
  spinBtn.disabled = true;
  wheelWrapper.classList.add('spinning');

  /* pick a random winner before the spin */
  winnerId = Math.floor(Math.random() * N);

  /*
   * Compute total rotation so that winner's midpoint lands exactly
   * under the pointer (pointer = top of wheel = 3π/2 in canvas coords).
   */
  const POINTER    = (3 / 2) * Math.PI;
  const winMid     = (winnerId + 0.5) * ARC;
  const alignExtra = ((POINTER - winMid - rotation) % TAU + TAU) % TAU;
  const fullSpins  = (6 + Math.floor(Math.random() * 5)) * TAU;  /* 6–10 rotations */
  const totalDelta = fullSpins + alignExtra;
  const duration   = 4800 + Math.random() * 1600;                 /* 4.8–6.4 s */

  const startAngle = rotation;
  const t0         = performance.now();

  function frame(now) {
    const t  = Math.min((now - t0) / duration, 1);
    rotation = startAngle + totalDelta * easeOutQuart(t);
    drawWheel(rotation);

    if (t < 1) {
      rafId = requestAnimationFrame(frame);
    } else {
      rotation = startAngle + totalDelta;
      drawWheel(rotation);
      isSpinning = false;
      wheelWrapper.classList.remove('spinning');
      setTimeout(showResult, 500);
    }
  }

  rafId = requestAnimationFrame(frame);
}

/* ================================================================
   Result modal
   ================================================================ */
function showResult() {
  const seg = SEGMENTS[winnerId];

  if (seg.isPrize) {
    resultIcon.textContent = '🎉';
    resultText.innerHTML   = `
      <p class="result-congrats">تبریک!</p>
      <p class="result-prize">${seg.prize}</p>
      <p class="result-sub">برنده شدید 🏆</p>
    `;
  } else {
    resultIcon.textContent = '😔';
    resultText.innerHTML   = `
      <p class="result-congrats" style="color:#999">متأسفانه...</p>
      <p class="result-prize no-prize">پوچ!</p>
      <p class="result-sub">شانست رو دوباره امتحان کن</p>
    `;
  }

  overlay.classList.add('visible');
}

/* ================================================================
   Events
   ================================================================ */
spinBtn.addEventListener('click', spin);

closeBtn.addEventListener('click', () => {
  overlay.classList.remove('visible');
  spinBtn.disabled = false;
});

/* ── Resize / orientation handling ── */
let _resizeTimer;
function onResize() {
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => {
    setupCanvas();
    drawWheel(rotation);
  }, 150);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 200));

/* ── Initial draw ── */
drawWheel(rotation);
