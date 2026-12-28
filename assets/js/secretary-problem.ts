import { parseClamped, shuffle } from './lib/math';

function main() {
  'use strict';

  const numberEl = document.getElementById('sp-number')!;
  const scoreEl = document.getElementById('sp-score')!;
  const bestLabelEl = document.getElementById('sp-best-label')!;
  const messageEl = document.getElementById('sp-message')!;
  const nInput = document.getElementById('sp-n') as HTMLInputElement | null;
  if (!numberEl || !messageEl) return;

  let candidates: number[] = [];
  let current = 0;
  let bestSeen = 0;
  let hired = -1;
  let gameActive = false;
  let gamesPlayed = 0;
  let wins = 0;

  const statEls = {
    games: document.getElementById('sp-games')!,
    wins: document.getElementById('sp-wins')!,
    rate: document.getElementById('sp-rate')!,
  };

  // Also writes the value back, so the input shows the number in use.
  function readInput(input: HTMLInputElement | null, fallback: number): number {
    if (!input) return fallback;
    const value = parseClamped(input.value, fallback, Number(input.min), Number(input.max));
    input.value = String(value);
    return value;
  }

  function newGame() {
    const n = readInput(nInput, 20);
    candidates = [];
    for (let i = 1; i <= n; i++) candidates.push(i);
    shuffle(candidates);
    current = 0;
    bestSeen = 0;
    hired = -1;
    gameActive = true;
    showCandidate();
  }

  function showCandidate() {
    if (current >= candidates.length) {
      hired = candidates.length - 1;
      endGame();
      return;
    }
    const score = candidates[current];
    bestSeen = Math.max(bestSeen, score);
    numberEl.textContent = 'candidate ' + (current + 1) + ' of ' + candidates.length;
    scoreEl.textContent = 'score: ' + score;
    const isBest = score >= bestSeen;
    bestLabelEl.textContent = isBest ? '\u2605 best so far' : 'best seen: ' + bestSeen;
    bestLabelEl.className = 'sp-best-so-far' + (isBest ? ' is-best' : '');
    messageEl.textContent = 'hire or pass?';
    messageEl.className = 'game-message';
  }

  function endGame() {
    gameActive = false;
    const best = candidates.length;
    const pickedScore = candidates[hired];
    const won = pickedScore === best;
    const bestIdx = candidates.indexOf(best);

    gamesPlayed++;
    if (won) wins++;

    messageEl.textContent = won
      ? 'hired #' + (hired + 1) + ' (score ' + pickedScore + ') \u2014 the best!'
      : 'hired #' + (hired + 1) + ' (score ' + pickedScore + '). best was #' + (bestIdx + 1) + ' (score ' + best + ')';
    messageEl.className = 'game-message' + (won ? '' : ' loss');

    numberEl.textContent = 'done';
    scoreEl.textContent = 'picked: ' + pickedScore + ' / ' + best;
    bestLabelEl.textContent = won ? '\u2605 perfect hire' : 'missed by ' + (best - pickedScore);
    bestLabelEl.className = 'sp-best-so-far' + (won ? ' is-best' : '');
    updateGameStats();
  }

  function updateGameStats() {
    statEls.games.textContent = String(gamesPlayed);
    statEls.wins.textContent = String(wins);
    statEls.rate.textContent = gamesPlayed > 0
      ? (wins / gamesPlayed * 100).toFixed(1) + '%' : '\u2014';
  }

  document.getElementById('sp-hire')!.addEventListener('click', () => {
    if (gameActive) { hired = current; endGame(); }
  });
  document.getElementById('sp-pass')!.addEventListener('click', () => {
    if (!gameActive) return;
    current++;
    if (current >= candidates.length) { hired = candidates.length - 1; endGame(); }
    else showCandidate();
  });
  document.getElementById('sp-new')!.addEventListener('click', newGame);

  // MC Simulation
  const canvas = document.getElementById('sp-canvas') as HTMLCanvasElement;
  if (!canvas) return;
  const ctx = canvas.getContext('2d')!;
  const CW = canvas.width, CH = canvas.height;

  interface SimResult { results: { threshold: number; successRate: number }[]; trialsPerThreshold: number; }
  let simData: SimResult | null = null;
  let simRunning = false;

  const simEls = {
    trials: document.getElementById('sp-trials')!,
    peak: document.getElementById('sp-peak')!,
    peakRate: document.getElementById('sp-peak-rate')!,
  };

  function runTrial(n: number, rejectCount: number): boolean {
    const vals = new Float64Array(n);
    for (let i = 0; i < n; i++) vals[i] = Math.random();

    let bestVal = -1, bestIdx = 0;
    for (let i = 0; i < n; i++) {
      if (vals[i] > bestVal) { bestVal = vals[i]; bestIdx = i; }
    }

    let bestInRejected = -1;
    for (let i = 0; i < rejectCount; i++) {
      if (vals[i] > bestInRejected) bestInRejected = vals[i];
    }

    let picked = n - 1;
    for (let i = rejectCount; i < n; i++) {
      if (vals[i] > bestInRejected) { picked = i; break; }
    }

    return picked === bestIdx;
  }

  // Works in short slices, so a large run does not freeze the page.
  function runSimulation(n: number, trialsPerThreshold: number, onDone: (sim: SimResult) => void): void {
    const results: { threshold: number; successRate: number }[] = [];
    const steps = 50;
    let t = 0, trial = 0, successes = 0;

    function slice() {
      const end = performance.now() + 30;
      while (performance.now() < end) {
        if (runTrial(n, Math.floor((t / steps) * n))) successes++;
        if (++trial < trialsPerThreshold) continue;

        results.push({
          threshold: Math.round((t / steps) * 100),
          successRate: successes / trialsPerThreshold,
        });
        trial = 0;
        successes = 0;
        if (++t > steps) {
          onDone({ results, trialsPerThreshold });
          return;
        }
      }
      setTimeout(slice, 0);
    }
    slice();
  }

  function drawChart() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, CW, CH);

    const pad = { top: 20, right: 20, bottom: 40, left: 50 };
    const pw = CW - pad.left - pad.right;
    const ph = CH - pad.top - pad.bottom;

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + ph);
    ctx.lineTo(pad.left + pw, pad.top + ph);
    ctx.stroke();

    ctx.fillStyle = '#555';
    ctx.font = '10px JetBrains Mono';
    ctx.textAlign = 'right';
    for (let p = 0; p <= 50; p += 10) {
      const y = pad.top + ph - (p / 50) * ph;
      ctx.fillText(p + '%', pad.left - 5, y + 3);
      ctx.strokeStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + pw, y);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#555';
    for (let p = 0; p <= 100; p += 20) {
      const x = pad.left + (p / 100) * pw;
      ctx.fillText(p + '%', x, pad.top + ph + 15);
    }
    ctx.fillText('rejection threshold', pad.left + pw / 2, CH - 5);

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#333';
    const xe = pad.left + (1 / Math.E) * pw;
    ctx.beginPath(); ctx.moveTo(xe, pad.top); ctx.lineTo(xe, pad.top + ph); ctx.stroke();

    const ye = pad.top + ph - ((100 / Math.E) / 50) * ph;
    ctx.beginPath(); ctx.moveTo(pad.left, ye); ctx.lineTo(pad.left + pw, ye); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#444';
    ctx.textAlign = 'left';
    ctx.fillText('1/e \u2248 37%', xe + 4, pad.top + 12);
    ctx.fillText('1/e', pad.left + 4, ye - 4);

    if (!simData) {
      ctx.fillStyle = '#333';
      ctx.font = '11px JetBrains Mono';
      ctx.textAlign = 'center';
      ctx.fillText('click "run" to find optimal threshold', pad.left + pw / 2, pad.top + ph / 2);
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top + ph);
    for (const d of simData.results) {
      const x = pad.left + (d.threshold / 100) * pw;
      const y = pad.top + ph - (d.successRate * 100 / 50) * ph;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(pad.left + pw, pad.top + ph);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 212, 170, 0.12)';
    ctx.fill();

    ctx.beginPath();
    ctx.strokeStyle = '#00d4aa';
    ctx.lineWidth = 2;
    for (let i = 0; i < simData.results.length; i++) {
      const d = simData.results[i];
      const x = pad.left + (d.threshold / 100) * pw;
      const y = pad.top + ph - (d.successRate * 100 / 50) * ph;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    let peakIdx = 0;
    simData.results.forEach((d, i) => {
      if (d.successRate > simData!.results[peakIdx].successRate) peakIdx = i;
    });
    const peakD = simData.results[peakIdx];
    const peakX = pad.left + (peakD.threshold / 100) * pw;
    const peakY = pad.top + ph - (peakD.successRate * 100 / 50) * ph;
    ctx.beginPath();
    ctx.arc(peakX, peakY, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#00d4aa';
    ctx.fill();
  }

  document.getElementById('sp-run')!.addEventListener('click', () => {
    if (simRunning) return;
    simRunning = true;
    const n = readInput(document.getElementById('sp-sim-n') as HTMLInputElement | null, 100);
    const trials = readInput(document.getElementById('sp-sim-trials') as HTMLInputElement | null, 5000);

    simEls.trials.textContent = 'running';
    runSimulation(n, trials, sim => {
      simData = sim;
      simEls.trials.textContent = trials.toLocaleString();

      let peak = sim.results[0];
      sim.results.forEach(d => { if (d.successRate > peak.successRate) peak = d; });
      simEls.peak.textContent = peak.threshold + '%';
      simEls.peakRate.textContent = (peak.successRate * 100).toFixed(1) + '%';

      drawChart();
      simRunning = false;
    });
  });

  document.getElementById('sp-sim-reset')!.addEventListener('click', () => {
    if (simRunning) return;
    simData = null;
    simEls.trials.textContent = '0';
    simEls.peak.textContent = '\u2014';
    simEls.peakRate.textContent = '\u2014';
    drawChart();
  });

  drawChart();
}

main();
