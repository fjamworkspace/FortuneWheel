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

/* ── HiDPI canvas setup ── */
const LOGICAL_SIZE = 480;
const DPR          = Math.min(window.devicePixelRatio || 1, 2);
canvas.width  = LOGICAL_SIZE * DPR;
canvas.height = LOGICAL_SIZE * DPR;
ctx.scale(DPR, DPR);

/* ── Geometry constants ── */
const SIZE = LOGICAL_SIZE;
const CX   = SIZE / 2;
const CY   = SIZE / 2;
const R    = CX - 6;        // wheel radius (px)
const TAU  = Math.PI * 2;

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
  ctx.save();
  ctx.translate(CX, CY);
  ctx.rotate(midAngle);

  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  const textX = R * 0.60;  /* radial offset from center */

  if (!seg.isPrize) {
    /* ── پوچ ── */
    ctx.font        = 'bold 28px Vazirmatn, Tahoma, sans-serif';
    ctx.fillStyle   = RED;
    ctx.shadowColor = RED;
    ctx.shadowBlur  = 14;
    ctx.fillText('پوچ', textX, 0);
  } else {
    /* ── Prize ── (3 lines: amount / تومان / جایزه) */
    const lineH = 22;
    const lines  = seg.lines;
    const total  = lines.length;

    lines.forEach((line, li) => {
      const y = (li - (total - 1) / 2) * lineH;

      if (li === 0) {
        /* amount — gold, large */
        ctx.font        = 'bold 20px Vazirmatn, Tahoma, sans-serif';
        ctx.fillStyle   = GOLD;
        ctx.shadowColor = GOLD;
        ctx.shadowBlur  = 16;
      } else if (li === 1) {
        /* تومان — muted */
        ctx.font        = '13px Vazirmatn, Tahoma, sans-serif';
        ctx.fillStyle   = '#bbbbbb';
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur  = 0;
      } else {
        /* جایزه — accent */
        ctx.font        = 'bold 14px Vazirmatn, Tahoma, sans-serif';
        ctx.fillStyle   = '#ff7043';
        ctx.shadowColor = '#ff7043';
        ctx.shadowBlur  = 8;
      }

      ctx.fillText(line, textX, y);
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

/* ── Initial draw ── */
drawWheel(rotation);
