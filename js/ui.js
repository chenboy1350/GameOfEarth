/**
 * Game of Earth (Board Game Edition)
 * UI Renderer: SVG Buildings, Interactive City Grid, Fade Modals, Phase Controls, SVG History Chart
 */

const engine = new GameEngine();
let lastBuiltTileId = null;
let highlightPickerAttention = false;
let isOnStartScreen = true;
let startPreviewSeason = 'spring';
const BEST_RECORD_KEY = 'gameOfEarth_bestRecord_v1';
let preGameSelection = {
  presidentId: null,
  traitId: null,
  policyId: null,
  techId: 'smartGrid',
};

// --- Crisp Animated SVG Building Illustrations (Dynamic Stories by Floor & Tier) ---

function getBuildingSVG(type, uid = 'preview', tier = 1, floors = 1, maxFloors = 1) {
  const gradId = `${type}Grad_${uid}`;
  const clampedFloors = Math.max(1, Math.min(10, floors || 1));

  if (typeof SPECIAL_BUILDINGS !== 'undefined' && SPECIAL_BUILDINGS[type]) {
    const sb = SPECIAL_BUILDINGS[type];
    const palette =
      sb.advisor === 'investor'
        ? { top: '#f59e0b', bot: '#b45309', accent: '#fef3c7', base: '#78350f', ring: '#fbbf24' }
        : sb.advisor === 'citizen'
        ? { top: '#10b981', bot: '#047857', accent: '#d1fae5', base: '#064e3b', ring: '#34d399' }
        : { top: '#3b82f6', bot: '#1d4ed8', accent: '#dbeafe', base: '#1e3a8a', ring: '#60a5fa' };

    return `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${palette.top}" />
            <stop offset="100%" stop-color="${palette.bot}" />
          </linearGradient>
        </defs>
        <!-- Landmark dome & wings -->
        <path d="M22 36 Q40 16 58 36 Z" fill="${palette.top}" opacity="0.9" />
        <rect x="14" y="42" width="12" height="26" rx="2" fill="${palette.bot}" opacity="0.85" />
        <rect x="54" y="42" width="12" height="26" rx="2" fill="${palette.bot}" opacity="0.85" />
        <rect x="21" y="34" width="38" height="34" rx="3.5" fill="url(#${gradId})" />
        <!-- Emblem circle with building icon -->
        <circle cx="40" cy="49" r="12.5" fill="${palette.accent}" stroke="${palette.ring}" stroke-width="2" />
        <text x="40" y="54" text-anchor="middle" font-size="14.5">${sb.icon}</text>
        <!-- Base -->
        <rect x="10" y="68" width="60" height="4" rx="2" fill="${palette.base}" />
      </svg>
    `;
  }

  if (type === 'conventional') {
    // Height grows smoothly from 22px (1 floor) to 52px (10 floors)
    const bodyH = Math.round(18 + clampedFloors * 3.4);
    const bodyY = 68 - bodyH;
    const sideH = Math.max(14, Math.round(bodyH * 0.72));
    const sideY = 68 - sideH;
    const chimneyY = Math.max(8, bodyY - 11);
    const smokeY = Math.max(6, chimneyY - 2);

    // Draw window rows proportional to floors (up to 6 neat visual rows)
    const visualRows = Math.min(6, clampedFloors);
    const rowStep = (bodyH - 8) / visualRows;
    const winH = Math.max(3, Math.min(5.5, rowStep * 0.58));
    let windowsSvg = '';
    for (let r = 0; r < visualRows; r++) {
      const wy = (bodyY + 4 + r * rowStep).toFixed(1);
      const blinkA = r % 3 === 0 ? 'class="svg-win-blink"' : '';
      const blinkB = r % 3 === 1 ? 'class="svg-win-blink svg-win-blink-2"' : '';
      const blinkC = r % 3 === 2 ? 'class="svg-win-blink svg-win-blink-3"' : '';
      windowsSvg += `
        <rect ${blinkA} x="21" y="${wy}" width="5.5" height="${winH.toFixed(1)}" rx="0.8" fill="${r % 2 === 0 ? '#fde68a' : '#cbd5e1'}" />
        <rect ${blinkB} x="30" y="${wy}" width="5.5" height="${winH.toFixed(1)}" rx="0.8" fill="${r % 2 === 1 ? '#fde68a' : '#cbd5e1'}" />
        <rect ${blinkC} x="39" y="${wy}" width="5.5" height="${winH.toFixed(1)}" rx="0.8" fill="${r % 2 === 0 ? '#cbd5e1' : '#fde68a'}" />
      `;
    }

    // Side wing windows
    const sideRows = Math.min(4, Math.max(1, Math.ceil(clampedFloors / 2)));
    const sideStep = (sideH - 6) / sideRows;
    const sideWinH = Math.max(3, Math.min(5, sideStep * 0.55));
    let sideWinSvg = '';
    for (let r = 0; r < sideRows; r++) {
      const wy = (sideY + 3 + r * sideStep).toFixed(1);
      sideWinSvg += `<rect x="52" y="${wy}" width="5.5" height="${sideWinH.toFixed(1)}" rx="0.8" fill="${r % 2 === 0 ? '#fde68a' : '#cbd5e1'}" />`;
    }

    // Tier roof accents
    const roofAccent =
      tier >= 3
        ? `<line x1="33" y1="${Math.max(4, bodyY - 9)}" x2="33" y2="${bodyY}" stroke="#334155" stroke-width="2" />
           <circle cx="33" cy="${Math.max(4, bodyY - 9)}" r="2" fill="#ef4444" />`
        : tier === 2
        ? `<rect x="23" y="${Math.max(8, bodyY - 4)}" width="20" height="4" rx="1" fill="#475569" />`
        : '';

    return `
      <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${tier >= 3 ? '#475569' : '#64748b'}" />
            <stop offset="100%" stop-color="${tier >= 3 ? '#1e293b' : '#334155'}" />
          </linearGradient>
        </defs>
        <!-- Animated rising smoke puffs -->
        <circle class="svg-smoke" cx="57" cy="${smokeY}" r="4.2" fill="#94a3b8" />
        <circle class="svg-smoke svg-smoke-2" cx="59" cy="${smokeY - 1}" r="3.8" fill="#cbd5e1" />
        <circle class="svg-smoke svg-smoke-3" cx="56" cy="${smokeY + 1}" r="3.5" fill="#64748b" />
        <!-- Chimney -->
        <rect x="53" y="${chimneyY}" width="8" height="${sideY - chimneyY + 6}" rx="1.5" fill="#475569" />
        ${roofAccent}
        <!-- Main tower -->
        <rect x="16" y="${bodyY}" width="34" height="${bodyH}" rx="2.5" fill="url(#${gradId})" />
        <rect x="46" y="${sideY}" width="18" height="${sideH}" rx="2" fill="#475569" />
        <!-- Windows -->
        ${windowsSvg}
        ${sideWinSvg}
        <!-- Base -->
        <rect x="11" y="68" width="58" height="4" rx="2" fill="#1e293b" />
      </svg>
    `;
  }

  // Eco Building (1 to 9 floors)
  const bodyH = Math.round(18 + clampedFloors * 3.5);
  const bodyY = 68 - bodyH;
  const roofPeakY = Math.max(7, bodyY - 11);
  const turbineY = Math.max(13, bodyY - 4);

  const visualRows = Math.min(6, clampedFloors);
  const rowStep = (bodyH - 7) / visualRows;
  const winH = Math.max(3, Math.min(6.5, rowStep * 0.6));
  let ecoWinSvg = '';
  for (let r = 0; r < visualRows; r++) {
    const wy = (bodyY + 4 + r * rowStep).toFixed(1);
    ecoWinSvg += `
      <rect x="23" y="${wy}" width="9.5" height="${winH.toFixed(1)}" rx="1.2" fill="${r % 2 === 0 ? '#ecfeff' : '#d1fae5'}" />
      <rect x="37" y="${wy}" width="9.5" height="${winH.toFixed(1)}" rx="1.2" fill="${r % 2 === 0 ? '#d1fae5' : '#ecfeff'}" />
    `;
  }

  const tierEcoBadge =
    tier >= 3
      ? `<circle cx="35" cy="${roofPeakY + 2}" r="3" fill="#38bdf8" opacity="0.85" />`
      : '';

  return `
    <svg viewBox="0 0 80 80" class="tile-svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${tier >= 3 ? '#2dd4bf' : '#34d399'}" />
          <stop offset="100%" stop-color="${tier >= 3 ? '#0f766e' : '#059669'}" />
        </linearGradient>
      </defs>
      <!-- Floating eco sparkles -->
      <circle class="svg-eco-sparkle" cx="24" cy="${Math.max(8, roofPeakY - 2)}" r="2.1" fill="#34d399" />
      <circle class="svg-eco-sparkle svg-eco-sparkle-2" cx="43" cy="${Math.max(6, roofPeakY - 4)}" r="1.8" fill="#38bdf8" />
      <!-- Animated spinning wind turbine -->
      <line x1="60" y1="${turbineY}" x2="60" y2="68" stroke="#0f766e" stroke-width="2.3" />
      <g class="svg-turbine-blades" style="transform-origin: 60px ${turbineY}px;">
        <path d="M60 ${turbineY} L60 ${turbineY - 10.5}" stroke="#0ea5e9" stroke-width="2.2" stroke-linecap="round" />
        <path d="M60 ${turbineY} L69.2 ${turbineY + 5.2}" stroke="#0ea5e9" stroke-width="2.2" stroke-linecap="round" />
        <path d="M60 ${turbineY} L50.8 ${turbineY + 5.2}" stroke="#0ea5e9" stroke-width="2.2" stroke-linecap="round" />
      </g>
      <circle cx="60" cy="${turbineY}" r="2.2" fill="#0f766e" />
      <!-- Green roof & solar panel -->
      <path d="M18 ${bodyY} Q35 ${roofPeakY} 52 ${bodyY} Z" fill="#10b981" />
      <rect x="25" y="${bodyY - 6}" width="20" height="4.5" rx="1.4" fill="#0284c7" />
      <rect class="svg-solar-glint" x="31" y="${bodyY - 5.5}" width="6" height="3.5" rx="1" fill="#bae6fd" />
      ${tierEcoBadge}
      <!-- Eco building body -->
      <rect x="18" y="${bodyY}" width="34" height="${bodyH}" rx="3.5" fill="url(#${gradId})" />
      <!-- Glass windows -->
      ${ecoWinSvg}
      <!-- Swaying trees -->
      <g class="svg-tree">
        <rect x="13" y="62" width="2" height="6" fill="#78350f" />
        <circle cx="14" cy="58" r="5.5" fill="#16a34a" />
      </g>
      <g class="svg-tree svg-tree-2">
        <rect x="61" y="63" width="2" height="5" fill="#78350f" />
        <circle cx="62" cy="59" r="5" fill="#22c55e" />
      </g>
      <!-- Base -->
      <rect x="10" y="68" width="60" height="4" rx="2" fill="#065f46" />
    </svg>
  `;
}

// --- Modal Helpers ---

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

function isMandatoryBuildPhase(s = engine.state) {
  if (!s || s.gameOver) return false;
  return s.phase === 'SETUP' || s.phase === 'HOUSING' || s.phase === 'SPECIAL_BUILD';
}

function shouldShowBuildModal(s = engine.state) {
  if (!s || s.gameOver || s.demolishMode || s.selectedBuilding) return false;
  return (
    s.phase === 'SETUP' ||
    s.phase === 'HOUSING' ||
    s.phase === 'SPECIAL_BUILD' ||
    (s.phase === 'ADVISOR' && s.optionalBuildMode)
  );
}

function tryCloseBuildModal() {
  const s = engine.state;
  if (!s || isMandatoryBuildPhase(s)) {
    const modalCard = document.getElementById('build-modal-card');
    if (modalCard) {
      modalCard.classList.remove('modal-locked-shake');
      void modalCard.offsetWidth;
      modalCard.classList.add('modal-locked-shake');
    }
    return false;
  }
  if (s.phase === 'ADVISOR' && s.optionalBuildMode) {
    highlightPickerAttention = false;
    engine.toggleOptionalBuildMode(false);
    renderAll();
    return true;
  }
  closeModal('build-modal');
  return true;
}

function formatSpecialBuildingStatsText(bStats) {
  const parts = [];
  if (bStats.capacity) {
    parts.push(`ความจุ ${engine.fmtSigned(bStats.capacity)} คน`);
  }
  parts.push(`อัตราเกิดถาวร ${engine.fmtSigned(bStats.growth || 0)}`);
  parts.push(`รายได้ ${engine.fmtSigned(bStats.income || 0, '$')}/รอบ`);
  parts.push(`CO2 ${engine.fmtSigned(bStats.co2 || 0)}/รอบ`);
  return parts.join(' | ');
}

// --- Main Render ---

function renderAll() {
  const s = engine.state;
  if (!s) return;
  updateBestRecordFromEngine();
  if (isOnStartScreen) return;
  const weather = engine.getWeatherInfo();

  // 1. Update dynamic weather theme on <body>
  document.body.setAttribute('data-weather', weather.key);

  // 2. Topbar
  const roundDisplay = document.getElementById('round-display');
  const cal = engine.getCalendarInfo();
  document.body.setAttribute('data-season', cal.season ? cal.season.id : 'spring');

  roundDisplay.textContent =
    s.phase === 'PRE_GAME'
      ? 'เตรียมตั้งรัฐบาล'
      : s.phase === 'SETUP'
      ? 'ก่อตั้งเมือง'
      : s.targetRounds
      ? `${cal.fullLabel} (${s.round}/${s.targetRounds})`
      : cal.fullLabel;

  const seasonPill = document.getElementById('season-pill');
  if (seasonPill && cal.season) {
    seasonPill.className = `season-pill season-${cal.season.id}`;
    document.getElementById('season-icon').textContent = cal.season.icon;
    document.getElementById('season-label').textContent =
      cal.monthInSeason > 0
        ? `${cal.season.name} (${cal.monthInSeason}/3)`
        : cal.season.name;
    seasonPill.title = `${cal.season.icon} ${cal.season.name} (${cal.season.monthLabel}) — 4 ฤดูๆ ละ 3 เดือน • เปลี่ยนฤดูได้รับ +1 🪙 Eco Token`;
  }

  // Leader & Trait pill on Topbar
  const leaderPill = document.getElementById('leader-pill');
  const pres = engine.getPresident();
  const trait = engine.getTrait();
  if (leaderPill) {
    if (pres && trait) {
      leaderPill.style.display = 'inline-flex';
      document.getElementById('leader-icon').textContent = pres.icon;
      document.getElementById('leader-label').textContent = `${pres.name} • ${trait.icon} ${trait.name}`;
      leaderPill.title = `${pres.icon} ${pres.name} (${pres.factionLabel})\nจุดเด่น: ${pres.strengthDesc}\n\nคุณสมบัติเริ่มต้น: ${trait.icon} ${trait.name} — ${trait.summary}`;
    } else {
      leaderPill.style.display = 'none';
    }
  }

  document.getElementById('weather-icon').textContent = weather.icon;
  document.getElementById('weather-label').textContent = weather.label;
  document.getElementById('weather-pill').title = weather.detail;

  const cityLevel = engine.getCityLevel();
  const cityLevelPill = document.getElementById('city-level-pill');
  if (cityLevelPill) {
    document.getElementById('city-level-icon').textContent = cityLevel.icon;
    document.getElementById('city-level-label').textContent = `${cityLevel.name} • Tier ${cityLevel.tier}`;
    cityLevelPill.title = cityLevel.nextLevel
      ? `ระดับเมืองปัจจุบัน: ${cityLevel.name} (ปลดล็อกตึก Tier ${cityLevel.tier}) • ถัดไป: ${cityLevel.nextLevel.name} (> ${cityLevel.nextLevel.minPopExclusive.toLocaleString()} คน)`
      : `ระดับเมืองสูงสุด: ${cityLevel.name} (ปลดล็อกตึก Tier ${cityLevel.tier})`;
  }

  const ecoCountEl = document.getElementById('eco-token-count');
  const ecoPillEl = document.getElementById('eco-token-pill');
  if (ecoCountEl && ecoPillEl) {
    const ecoTokens = s.ecoTokens || 0;
    ecoCountEl.textContent = String(ecoTokens);
    ecoPillEl.classList.toggle('has-tokens', ecoTokens > 0);
  }

  const hintCountEl = document.getElementById('hint-token-count');
  const hintProgEl = document.getElementById('hint-token-progress');
  const hintPillEl = document.getElementById('hint-token-pill');
  if (hintCountEl && hintProgEl && hintPillEl) {
    const tokens = s.hintTokens || 0;
    const prog = s.hintTokenProgress || 0;
    const threshold = engine.getHintTokenThreshold();
    hintCountEl.textContent = String(tokens);
    hintProgEl.textContent = s.usedHintTokenThisRound ? '(ใช้แล้วรอบนี้)' : `(${prog}/${threshold})`;
    hintPillEl.title = `Hint Token: ได้รับ 1 ชิ้นทุกๆ การเลือกที่ปรึกษา ${threshold} รอบ • ใช้ดูแนวโน้มเพิ่ม/ลดของแต่ละตัวเลือกบนการ์ดที่ปรึกษา (รอบที่ใช้ Token จะไม่นับสะสม)`;
    hintPillEl.classList.toggle('has-tokens', tokens > 0);
  }

  document.getElementById('preset-badge').textContent = s.targetRounds
    ? `${s.presetName} (${s.targetRounds} รอบ)`
    : `${s.presetName} (ไม่จำกัดรอบ)`;

  // 4. Core 3 Stats
  renderStats();

  // 5. City Grid
  renderCityGrid();

  // 6. Phase Stepper & Action Stage
  renderPhaseStepper();
  renderActionStage();

  // 7. Activity Log
  renderLogs();

  // 8. Pre-Game Modal
  renderPreGameModal();

  // 9. Building Selection Modal (Mandatory & Optional)
  renderBuildModal();

  // 10. Emergency Loan Offer Modal (Bankruptcy Lifeline)
  renderEmergencyLoanModal();

  // 11. If Game Over, show Report Modal
  if (s.gameOver && !document.getElementById('report-modal').dataset.shownForGame) {
    document.getElementById('report-modal').dataset.shownForGame = '1';
    renderReportModal();
    openModal('report-modal');
  }
}

function renderStats() {
  const s = engine.state;
  const cap = engine.getTotalCapacity();
  const growth = engine.getGrowthBreakdown();
  const projected = engine.getProjectedYield();

  // Population
  document.getElementById('stat-pop').textContent = s.population.toLocaleString();
  const growthBadge = document.getElementById('growth-badge');
  growthBadge.textContent = `เกิดสุทธิ ${growth.effective >= 0 ? '+' : ''}${growth.effective} คน/รอบ`;
  growthBadge.className = `badge ${growth.effective > 0 ? 'badge-green' : growth.effective < 0 ? 'badge-red' : 'badge-amber'}`;

  const ratioBadge = document.getElementById('housing-ratio-badge');
  ratioBadge.textContent = `ความจุ ${s.population.toLocaleString()} / ${cap.toLocaleString()}`;
  ratioBadge.className = `badge ${s.population > cap ? 'badge-red' : 'badge-slate'}`;

  const housingPct = cap > 0 ? Math.min(100, (s.population / cap) * 100) : 100;
  const housingMeter = document.getElementById('housing-meter');
  housingMeter.style.width = `${housingPct}%`;
  housingMeter.style.background = s.population > cap ? '#dc2626' : housingPct > 85 ? '#f59e0b' : '#10b981';

  const penalties = [];
  if (growth.policyGrowth) {
    penalties.push(`นโยบาย ${growth.policyGrowth > 0 ? '+' : ''}${growth.policyGrowth}`);
  }
  if (growth.scarPenalty > 0) penalties.push(`วิกฤต 27k -${growth.scarPenalty}`);
  if (growth.co2Modifier !== 0) {
    penalties.push(`CO2 ${growth.co2Modifier > 0 ? '+' : ''}${growth.co2Modifier}`);
  }
  const cityLevel = engine.getCityLevel();
  const nextLvlText = cityLevel.nextLevel
    ? `ถัดไป: ${cityLevel.nextLevel.name} (&gt; ${cityLevel.nextLevel.minPopExclusive.toLocaleString()})`
    : `ระดับสูงสุดแล้ว`;
  document.getElementById('growth-breakdown').innerHTML = `
    <span>ฐาน ${growth.base >= 0 ? '+' : ''}${growth.base} คน/รอบ${penalties.length ? ' • ' + penalties.join(' • ') : ''}</span>
    <span>${cityLevel.icon} ${cityLevel.name} (${nextLvlText})</span>
  `;

  // Funds
  const fundsEl = document.getElementById('stat-funds');
  fundsEl.textContent = s.funds < 0 ? `-$${Math.abs(s.funds).toLocaleString()}` : `$${s.funds.toLocaleString()}`;
  fundsEl.style.color = s.funds < 150 ? '#dc2626' : '';

  const incomeBadge = document.getElementById('income-badge');
  incomeBadge.textContent = `รายได้ ${engine.fmtSigned(projected.income, '$')}/รอบ`;
  incomeBadge.className = `badge ${projected.income < 0 ? 'badge-red' : 'badge-amber'}`;

  const fundsPct = Math.max(0, Math.min(100, (s.funds / 2000) * 100));
  const fundsMeter = document.getElementById('funds-meter');
  fundsMeter.style.width = `${fundsPct}%`;
  fundsMeter.style.background = s.funds < 200 ? '#dc2626' : '#f59e0b';

  const loan = s.emergencyLoan;
  const loanBar = document.getElementById('emergency-loan-bar');
  const fundsHintEl = document.getElementById('funds-hint');
  const bankruptHintEl = document.getElementById('funds-bankrupt-hint');
  const remainingLoans = engine.getEmergencyLoanRemainingQuota();
  const maxLoans = EMERGENCY_LOAN_CONFIG.maxLoansPerGame;
  if (loan && loan.active) {
    const canRepay = engine.canRepayEmergencyLoan();
    if (fundsHintEl) {
      fundsHintEl.textContent = `หักดอกเบี้ยเงินกู้คงที่ -$${loan.interestPerMonth}/เดือน (กู้ไปแล้ว ${loan.loansTakenCount}/${maxLoans} ครั้ง)`;
    }
    if (bankruptHintEl) {
      bankruptHintEl.textContent = 'มีหนี้ค้าง: ล้มละลายทันทีเมื่อ < $0';
    }
    if (loanBar) {
      loanBar.style.display = 'flex';
      loanBar.innerHTML = `
        <div class="loan-status-info">
          <span class="loan-status-title">🏦 หนี้ฉุกเฉิน (${loan.loansTakenCount}/${maxLoans}): <strong>$${loan.principal.toLocaleString()}</strong></span>
          <span class="loan-status-rate">ดอกเบี้ยคงที่ -$${loan.interestPerMonth}/เดือน</span>
        </div>
        <button
          class="btn ${canRepay ? 'btn-primary' : 'btn-ghost'} btn-repay-loan"
          id="btn-repay-emergency-loan"
          type="button"
          ${canRepay ? '' : 'disabled'}
          title="${canRepay ? `ชำระคืนเงินต้น $${loan.principal.toLocaleString()} ทันที` : `ต้องมีเงินทุนอย่างน้อย $${loan.principal.toLocaleString()}`}"
        >
          💸 จ่ายหนี้ $${loan.principal.toLocaleString()}
        </button>
      `;
      const repayBtn = document.getElementById('btn-repay-emergency-loan');
      if (repayBtn) {
        repayBtn.addEventListener('click', () => {
          const r = engine.repayEmergencyLoan();
          if (r && r.ok) renderAll();
        });
      }
    }
  } else {
    if (fundsHintEl) {
      fundsHintEl.textContent = 'ใช้สร้างตึก Eco และอนุมัตินโยบาย';
    }
    if (bankruptHintEl) {
      bankruptHintEl.textContent =
        remainingLoans > 0
          ? `ล้มละลายเมื่อ < $0 (กู้ฉุกเฉินเหลือ ${remainingLoans}/${maxLoans} ครั้ง)`
          : `ใช้สิทธิ์กู้ฉุกเฉินครบ ${maxLoans}/${maxLoans} แล้ว: ล้มละลายทันทีเมื่อ < $0`;
    }
    if (loanBar) {
      loanBar.style.display = 'none';
      loanBar.innerHTML = '';
    }
  }

  // CO2
  document.getElementById('stat-co2').textContent = s.co2.toLocaleString();
  const co2RateBadge = document.getElementById('co2-rate-badge');
  co2RateBadge.textContent = `${projected.co2 >= 0 ? '+' : ''}${projected.co2.toLocaleString()} /รอบ`;
  co2RateBadge.className = `badge ${projected.co2 > 1500 ? 'badge-red' : projected.co2 > 500 ? 'badge-amber' : 'badge-green'}`;

  const co2StatusBadge = document.getElementById('co2-status-badge');
  const weather = engine.getWeatherInfo();
  co2StatusBadge.textContent = weather.badge;
  co2StatusBadge.className = `badge ${
    weather.key === 'clean'
      ? 'badge-green'
      : weather.key === 'warning' || weather.key === 'scarred-recovered'
      ? 'badge-amber'
      : 'badge-red'
  }`;

  const co2Pct = Math.min(100, (s.co2 / 35000) * 100);
  const co2Meter = document.getElementById('co2-meter');
  co2Meter.style.width = `${co2Pct}%`;
  co2Meter.style.background =
    s.co2 >= 27000 ? '#dc2626' : s.co2 >= 25000 ? '#ea580c' : s.co2 >= 15000 ? '#f59e0b' : '#10b981';
}

function renderCityGrid() {
  const s = engine.state;
  const grid = document.getElementById('city-grid');
  const inBuildMode = engine.isInBuildMode();
  const canBuild = engine.canSelectTileToBuild();
  const selectedType = s.selectedBuilding;
  const selectedStats = selectedType ? engine.getBuildingStats(selectedType) : null;
  const counts = engine.getBuildingCounts();
  const stdFloors = counts.standardFloors ?? counts.totalFloors;
  const ecoPct = stdFloors > 0 ? Math.round((counts.ecoFloors / stdFloors) * 100) : 0;
  const currentTier = engine.getCurrentBuildingTier();
  const upgradedTileIds = new Set((s.lastAutoFloorAdditions || []).map((a) => a.tileId));

  // Header counts
  document.getElementById('building-count-pills').innerHTML = `
    <span class="badge badge-slate">🏭 อุตสาหกรรม: ${counts.conventional} หลัง (${counts.conventionalFloors} ชั้น)</span>
    <span class="badge badge-green">🌿 Eco: ${counts.eco} หลัง (${counts.ecoFloors} ชั้น • ${ecoPct}%)</span>
    ${counts.special > 0 ? `<span class="badge badge-amber">🏛️ พิเศษ: ${counts.special} แห่ง</span>` : ''}
    <span class="badge badge-blue">🏗️ สร้างได้: Tier ${currentTier}</span>
  `;

  const isForcedSpecialPhase = s.phase === 'SPECIAL_BUILD';
  const isOptionalSpecialPhase = s.phase === 'ADVISOR' && s.optionalBuildMode;
  const availSpecialCount = isOptionalSpecialPhase ? engine.getAvailableSpecialBuildings().length : 0;
  const isBoardFull = counts.total >= s.tiles.length;

  // Banner
  const banner = document.getElementById('board-banner');
  banner.className = 'board-banner';
  banner.style.display = '';
  if (s.demolishMode) {
    banner.classList.add('banner-demolish');
    banner.innerHTML = `
      <span id="board-banner-text">🧨 <strong>โหมดรื้อถอนตึก:</strong> คลิกตึกที่ต้องการรื้อถอน (Tier 1: <strong>$1,000</strong> • Tier 2: <strong>$2,000</strong> • Tier 3: <strong>$3,000</strong> — <em>ตึกพิเศษรื้อถอนไม่ได้</em>)</span>
      <button class="btn btn-ghost btn-banner-sm" id="btn-banner-exit-demolish" type="button">✕ ยกเลิกรื้อถอน</button>
    `;
  } else if (s.phase === 'SETUP') {
    if (canBuild && selectedStats) {
      banner.classList.add('banner-placing');
      banner.innerHTML = `
        <span id="board-banner-text">📍 <strong>กำลังวาง ${selectedStats.icon} ${selectedStats.name}:</strong> คลิกช่องว่างที่เรืองแสงบนกระดานเพื่อวางตึกหลังแรก</span>
        <button class="btn btn-ghost btn-banner-sm" id="btn-banner-clear-build" type="button">🔄 เปลี่ยนตึก</button>
      `;
    } else {
      banner.classList.add('banner-action');
      banner.innerHTML = `
        <span id="board-banner-text">✨ <strong>เฟสก่อตั้งเมือง:</strong> กรุณาเลือกประเภทตึกในหน้าต่างตัวเลือกก่อนวางบนกระดาน</span>
      `;
    }
  } else if (s.phase === 'HOUSING') {
    const deficit = s.population - engine.getTotalCapacity();
    if (isBoardFull) {
      banner.classList.add('banner-urgent');
      banner.innerHTML = `
        <span id="board-banner-text">🚨 <strong>พื้นที่กระดาน 6×6 เต็มแล้ว!</strong> (ขาดความจุอีก <strong>${deficit.toLocaleString()}</strong> คน) — ต้องรื้อถอนตึกเดิมก่อนสร้างตึกใหม่</span>
        <button class="btn btn-demolish-outline btn-banner-sm" id="btn-banner-enter-demolish" type="button">🧨 รื้อถอนตึก</button>
      `;
    } else if (canBuild && selectedStats) {
      banner.classList.add('banner-placing');
      banner.innerHTML = `
        <span id="board-banner-text">📍 <strong>กำลังวาง ${selectedStats.icon} ${selectedStats.name}:</strong> คลิกช่องว่างที่เรืองแสงเพื่อวาง (ขาดความจุอีก <strong>${deficit.toLocaleString()}</strong> คน)</span>
        <button class="btn btn-ghost btn-banner-sm" id="btn-banner-clear-build" type="button">🔄 เปลี่ยนตึก</button>
      `;
    } else {
      banner.classList.add('banner-urgent');
      banner.innerHTML = `
        <span id="board-banner-text">🚨 <strong>ที่อยู่อาศัยไม่พอ!</strong> ขาดอีก <strong>${deficit.toLocaleString()}</strong> คน — กรุณาเลือกตึก Tier ${currentTier} เพื่อนำไปวางบนกระดาน</span>
      `;
    }
  } else if (isForcedSpecialPhase) {
    const forcedSb = engine.getBuildingStats(s.pendingForcedBuilding);
    banner.classList.add(canBuild && selectedStats ? 'banner-placing' : 'banner-urgent');
    if (isBoardFull) {
      banner.innerHTML = `
        <span id="board-banner-text">🏛️ <strong>บังคับสร้างทันที — ${forcedSb ? `${forcedSb.icon} ${forcedSb.name}` : ''}:</strong> พื้นที่กระดาน 6×6 เต็มแล้ว รื้อถอนตึกเดิมเพื่อวาง หรือเก็บสิทธิ์ไว้สร้างทีหลัง</span>
        <div style="display:flex; gap:6px; flex-shrink:0;">
          <button class="btn btn-demolish-outline btn-banner-sm" id="btn-banner-enter-demolish" type="button">🧨 รื้อถอนตึก</button>
          <button class="btn btn-ghost btn-banner-sm" id="btn-banner-defer-special" type="button">📦 เก็บไว้สร้างทีหลัง</button>
        </div>
      `;
    } else if (canBuild && selectedStats) {
      banner.innerHTML = `
        <span id="board-banner-text">🏛️ <strong>กำลังวาง ${selectedStats.icon} ${selectedStats.name}:</strong> คลิกช่องว่างที่เรืองแสงบนกระดานเมืองเพื่อวางสิ่งปลูกสร้างพิเศษ (สร้างฟรี)</span>
        <button class="btn btn-ghost btn-banner-sm" id="btn-banner-clear-build" type="button">🔍 ดูข้อมูลตึก</button>
      `;
    } else {
      banner.innerHTML = `
        <span id="board-banner-text">🏛️ <strong>บังคับสร้างสิ่งปลูกสร้างพิเศษทันที:</strong> กดเลือกตึกในหน้าต่างเพื่อนำไปวางบนกระดานเมือง</span>
      `;
    }
  } else if (isOptionalSpecialPhase) {
    if (canBuild && selectedStats) {
      banner.classList.add('banner-placing');
      banner.innerHTML = `
        <span id="board-banner-text">📍 <strong>กำลังวาง ${selectedStats.icon} ${selectedStats.name}:</strong> คลิกช่องว่างที่เรืองแสงบนกระดานเพื่อก่อสร้าง</span>
        <div style="display:flex; gap:6px; flex-shrink:0;">
          <button class="btn btn-ghost btn-banner-sm" id="btn-banner-clear-build" type="button">🔄 เปลี่ยนตึก</button>
          <button class="btn btn-ghost btn-banner-sm" id="btn-banner-exit-opt" type="button">✕ ยกเลิก</button>
        </div>
      `;
    } else {
      banner.classList.add('banner-action');
      banner.innerHTML = `
        <span id="board-banner-text">🏗️ <strong>โหมดสร้างสิ่งปลูกสร้างพิเศษ (ทางเลือก):</strong> เลือกสิ่งปลูกสร้างพิเศษ (${availSpecialCount} แห่ง) ในหน้าต่างตัวเลือกแล้วคลิกช่องว่างเพื่อวาง</span>
        <button class="btn btn-ghost btn-banner-sm" id="btn-banner-exit-opt" type="button">✕ ปิดโหมดสร้างตึก</button>
      `;
    }
  } else {
    banner.style.display = 'none';
    banner.innerHTML = '';
  }

  const enterDemolishBtn = document.getElementById('btn-banner-enter-demolish');
  if (enterDemolishBtn) {
    enterDemolishBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.toggleDemolishMode(true);
      renderAll();
    });
  }
  const exitDemolishBtn = document.getElementById('btn-banner-exit-demolish');
  if (exitDemolishBtn) {
    exitDemolishBtn.addEventListener('click', () => {
      engine.toggleDemolishMode(false);
      renderAll();
    });
  }
  const clearBuildBtn = document.getElementById('btn-banner-clear-build');
  if (clearBuildBtn) {
    clearBuildBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.clearSelectedBuilding();
      renderAll();
    });
  }
  const exitOptBtn = document.getElementById('btn-banner-exit-opt');
  if (exitOptBtn) {
    exitOptBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.toggleOptionalBuildMode(false);
      renderAll();
    });
  }
  const deferSpecialBtn = document.getElementById('btn-banner-defer-special');
  if (deferSpecialBtn) {
    deferSpecialBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.deferSpecialBuild();
      renderAll();
    });
  }

  // Tiles
  grid.innerHTML = '';
  for (const tile of s.tiles) {
    const el = document.createElement('div');
    el.className = 'city-tile';

    if (tile.building) {
      const isSpecial = engine.isSpecialBuilding(tile.building);
      const bStats = engine.getBuildingStats(tile.building, tile.tier);
      if (isSpecial) {
        el.classList.add('tile-special', `tile-special-${bStats.advisor}`);
      } else {
        el.classList.add(tile.building === 'eco' ? 'tile-eco' : 'tile-conventional');
      }
      if (tile.id === lastBuiltTileId) {
        el.classList.add('tile-just-built');
      } else if (upgradedTileIds.has(tile.id)) {
        el.classList.add('tile-floor-upgraded');
      }
      const floors = tile.floors || 1;
      const maxFloors = tile.maxFloors || bStats.maxFloors;
      const isMax = floors >= maxFloors;
      const demolishCost = isSpecial ? null : engine.getDemolishCost(tile.tier || 1);
      const canAffordDemolish = demolishCost !== null && s.funds >= demolishCost;

      if (isSpecial) {
        if (s.demolishMode) {
          el.classList.add('tile-demolish-locked');
          el.title = `${tile.id} • ${bStats.name} — สิ่งปลูกสร้างพิเศษไม่สามารถรื้อถอนได้`;
        } else {
          el.title = `${tile.id} • ${bStats.name} (สิ่งปลูกสร้างพิเศษ • 1 ชั้น • รื้อถอนไม่ได้)\n${formatSpecialBuildingStatsText(bStats)}`;
        }
        el.innerHTML = `
          <span class="tile-coord">${tile.id}</span>
          <span class="tile-tier tile-tier-special">พิเศษ</span>
          ${getBuildingSVG(tile.building, tile.id, 1, 1, 1)}
          <span class="tile-tag tile-tag-special" title="${bStats.name}">${bStats.icon} ${bStats.shortName || bStats.name}</span>
          ${s.demolishMode ? '<span class="tile-demolish-badge badge-special-locked">🔒 ห้ามรื้อ</span>' : ''}
        `;
      } else {
        const totalTileCap = engine.getBuildingTotalCapacity(tile.building, floors, tile.tier);
        const nextFloorNote =
          floors < maxFloors
            ? ` (ชั้นถัดไป +${engine.getFloorCapacity(tile.building, floors + 1, tile.tier)} คน)`
            : '';

        if (s.demolishMode) {
          if (canAffordDemolish) {
            el.classList.add('tile-demolishable');
            el.title = `คลิกเพื่อรื้อถอน ${bStats.name} (Tier ${tile.tier || 1} • ${floors} ชั้น) ที่พิกัด ${tile.id} — ค่าใช้จ่าย $${demolishCost.toLocaleString()}`;
            el.setAttribute('role', 'button');
            el.setAttribute('tabindex', '0');
            el.addEventListener('click', () => handleDemolishTile(tile.id));
            el.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleDemolishTile(tile.id);
              }
            });
          } else {
            el.classList.add('tile-demolish-unaffordable');
            el.title = `เงินทุนไม่พอรื้อถอน ${bStats.name} (Tier ${tile.tier || 1}) — ต้องใช้ $${demolishCost.toLocaleString()}`;
          }
        } else {
          el.title = `${tile.id} • ${bStats.name} (Tier ${tile.tier} • รื้อถอน $${demolishCost.toLocaleString()})\nชั้น: ${floors}/${maxFloors} ชั้น${nextFloorNote}\nรวมทั้งตึก → ความจุ: +${totalTileCap.toLocaleString()} | รายได้: +$${bStats.income.toLocaleString()}/รอบ | CO2: ${bStats.co2 >= 0 ? '+' : ''}${bStats.co2.toLocaleString()}/รอบ`;
        }

        el.innerHTML = `
          <span class="tile-coord">${tile.id}</span>
          <span class="tile-tier tile-tier-${tile.tier || 1}">T${tile.tier || 1}</span>
          ${getBuildingSVG(tile.building, tile.id, tile.tier || 1, floors, maxFloors)}
          <span class="tile-tag ${isMax ? 'tile-tag-max' : ''}">${tile.building === 'eco' ? '🌿' : '🏭'} ชั้น ${floors}/${maxFloors}</span>
          ${
            s.demolishMode
              ? `<span class="tile-demolish-badge ${canAffordDemolish ? '' : 'badge-locked'}">${
                  canAffordDemolish ? '🧨' : '🔒'
                } -$${demolishCost.toLocaleString()}</span>`
              : ''
          }
        `;
      }
    } else {
      if (!s.demolishMode && canBuild && selectedStats) {
        const variantClass = selectedStats.isSpecial
          ? 'tile-buildable-special'
          : selectedType === 'eco'
          ? 'tile-buildable-eco'
          : 'tile-buildable-conv';
        el.classList.add('tile-buildable', variantClass);
        el.title = `คลิกเพื่อวาง ${selectedStats.name} ที่พิกัด ${tile.id}`;
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.addEventListener('click', () => placeSelectedBuildingOnTile(tile.id));
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            placeSelectedBuildingOnTile(tile.id);
          }
        });
        el.innerHTML = `
          <span class="tile-coord">${tile.id}</span>
          <span class="tile-empty-plus">+</span>
          <div class="tile-ghost-preview" aria-hidden="true">
            ${getBuildingSVG(selectedType, 'ghost_' + tile.id, selectedStats.tier || 1, 1, selectedStats.maxFloors || 1)}
          </div>
        `;
      } else if (!s.demolishMode && inBuildMode && (!isOptionalSpecialPhase || availSpecialCount > 0)) {
        el.classList.add('tile-awaiting-choice');
        el.title = `กรุณาเลือก${isOptionalSpecialPhase ? 'ตึกพิเศษ' : 'ประเภทตึก'}ทางด้านขวาก่อนวางที่พิกัด ${tile.id}`;
        el.addEventListener('click', () => nudgeBuildingPicker());
        el.innerHTML = `
          <span class="tile-coord">${tile.id}</span>
          <span class="tile-empty-plus">·</span>
        `;
      } else {
        if (s.demolishMode) {
          el.classList.add('tile-demolish-empty');
        }
        el.innerHTML = `
          <span class="tile-coord">${tile.id}</span>
          <span class="tile-empty-plus">·</span>
        `;
      }
    }

    grid.appendChild(el);
  }

  // Footer Summary & Tech Chips
  const convStats = engine.getBuildingStats('conventional');
  const ecoStats = engine.getBuildingStats('eco');
  document.getElementById('city-summary-row').innerHTML = `
    <span>🏭 อุตสาหกรรม (T${convStats.tier} สูงสุด ${convStats.maxFloors} ชั้น): +$${convStats.income} | ${convStats.co2 >= 0 ? '+' : ''}${convStats.co2} CO2 /หลัง</span>
    <span>🌿 Eco (T${ecoStats.tier} สูงสุด ${ecoStats.maxFloors} ชั้น • ราคา $${ecoStats.cost.toLocaleString()}): +$${ecoStats.income} | ${ecoStats.co2 >= 0 ? '+' : ''}${ecoStats.co2} CO2 /หลัง</span>
  `;

  const techBar = document.getElementById('tech-bar');
  const techHtml =
    s.unlockedTechs.length === 0
      ? `<span style="font-size:0.78rem; color:var(--text-light);">🔬 เทคโนโลยีเมืองถาวร: ยังไม่ปลดล็อก (ปรึกษานักวิทยาศาสตร์)</span>`
      : `<span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">🔬 เทคโนโลยีที่ใช้งาน:</span>` +
        s.unlockedTechs
          .map((id) => {
            const t = TECH_UPGRADES[id];
            return `<span class="tech-chip" title="${t.description}">${t.icon} ${t.shortName}</span>`;
          })
          .join('');

  const canQuickPickSpecial = s.phase === 'ADVISOR' && !s.gameOver;
  const specialBarHtml =
    s.unlockedSpecialBuildings && s.unlockedSpecialBuildings.length > 0
      ? `<div style="width:100%; display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:4px;">
           <span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">🏛️ สิ่งปลูกสร้างพิเศษ:</span>
           ${s.unlockedSpecialBuildings
             .map((id) => {
               const sb = SPECIAL_BUILDINGS[id];
               if (!sb) return '';
               const isBuilt = s.builtSpecialBuildings.includes(id);
               const isPendingForced = s.phase === 'SPECIAL_BUILD' && s.pendingForcedBuilding === id;
               const isSelectedChip = s.selectedBuilding === id;
               const costLabel = sb.cost > 0 ? `$${sb.cost.toLocaleString()}` : 'ฟรี';
               const interactiveAttrs =
                 !isBuilt && canQuickPickSpecial
                   ? `data-quick-special="${id}" role="button" tabindex="0"`
                   : '';
               return `<span class="tech-chip ${
                 isBuilt
                   ? 'special-chip-built'
                   : `special-chip-ready${canQuickPickSpecial ? ' special-chip-clickable' : ''}${
                       isSelectedChip || isPendingForced ? ' special-chip-selected' : ''
                     }`
               }" ${interactiveAttrs} title="${sb.name} — ${
                 isBuilt
                   ? `สร้างบนกระดานแล้ว (${formatSpecialBuildingStatsText(sb)})`
                   : isPendingForced
                   ? 'กำลังบังคับวางบนกระดานเมืองทันที'
                   : canQuickPickSpecial
                   ? `คลิกเพื่อเลือกสร้าง (${costLabel})`
                   : `พร้อมสร้างในเฟส 3 (${costLabel})`
               }">${sb.icon} ${sb.shortName || sb.name} ${
                 isBuilt ? '✓' : isPendingForced ? '• กำลังวาง' : `(${costLabel})`
               }</span>`;
             })
             .join('')}
         </div>`
      : '';

  const activePolicies = engine.getActivePolicies();
  const handPolicies = engine.getHandPolicies();
  const maxPolicySlots = engine.getPolicySlotCount();
  const policyBarHtml = `
    <div style="width:100%; display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:4px;">
      <span style="font-size:0.78rem; color:var(--text-muted); font-weight:600;">📜 นโยบาย (${activePolicies.length}/${maxPolicySlots} ช่อง):</span>
      ${
        activePolicies.length === 0
          ? `<span style="font-size:0.76rem; color:var(--text-light);">ยังไม่มีนโยบายที่เปิดใช้งาน</span>`
          : activePolicies
              .map(
                (p) =>
                  `<span class="tech-chip policy-chip policy-chip-${p.faction}" title="${p.name} — ${p.effectSummary}">${p.icon} ${p.name}</span>`
              )
              .join('')
      }
      ${
        handPolicies.length > 0
          ? `<span class="tech-chip policy-chip-hand" title="การ์ดนโยบายบนมือ: ${handPolicies.map((p) => p.name).join(', ')}">✋ บนมือ ${handPolicies.length} ใบ</span>`
          : ''
      }
    </div>`;

  techBar.innerHTML = techHtml + policyBarHtml + specialBarHtml;

  if (canQuickPickSpecial) {
    techBar.querySelectorAll('[data-quick-special]').forEach((chip) => {
      const triggerQuickPick = () => {
        const sbId = chip.dataset.quickSpecial;
        highlightPickerAttention = false;
        if (!s.optionalBuildMode) {
          engine.toggleOptionalBuildMode(true);
        }
        engine.selectBuildingToBuild(sbId);
        renderAll();
      };
      chip.addEventListener('click', triggerQuickPick);
      chip.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerQuickPick();
        }
      });
    });
  }
}

function buildForecasterBannerHtml(labelPrefix = '🔮 พยากรณ์การ์ดเหตุการณ์รอบถัดไป') {
  const s = engine.state;
  if (!s || s.traitId !== 'forecaster') return '';
  const nextEv = engine.getNextEventPreview();
  if (!nextEv) return '';
  const badgeClass =
    nextEv.category === 'positive'
      ? 'badge-green'
      : nextEv.category === 'crisis'
      ? 'badge-red'
      : nextEv.category === 'mixed'
      ? 'badge-amber'
      : 'badge-slate';
  return `
    <div class="forecaster-banner">
      <div class="forecaster-top">
        <span>${labelPrefix}</span>
        <span class="badge ${badgeClass}">${nextEv.categoryLabel}</span>
      </div>
      <div class="forecaster-body">
        <strong>${nextEv.icon} ${nextEv.title}</strong>
        <span>— ${nextEv.effectSummary}</span>
      </div>
    </div>
  `;
}

function renderPhaseStepper() {
  const phase = engine.state.phase;
  const stepMap = {
    PRE_GAME: 0,
    SETUP: 0,
    EVENT: 1,
    EVENT_RESOLVED: 1,
    HOUSING: 2,
    ADVISOR: 3,
    ADVISOR_DECISION: 3,
    ADVISOR_RESULT: 3,
    INVESTMENT_RESULT: 3,
    SPECIAL_BUILD: 3,
    POLICY: 4,
    GAME_OVER: 4,
  };
  const effectivePhase =
    phase === 'EMERGENCY_LOAN' && engine.state.pendingEmergencyLoanOffer
      ? engine.state.pendingEmergencyLoanOffer.previousPhase
      : phase;
  const activeStep = stepMap[effectivePhase] ?? 0;

  document.querySelectorAll('#phase-stepper .phase-step').forEach((el) => {
    const num = Number(el.dataset.step);
    el.classList.remove('active', 'done');
    if (activeStep > 0 && num < activeStep) el.classList.add('done');
    else if (num === activeStep) el.classList.add('active');
  });
}

function setPhaseNavButton(config) {
  const bar = document.getElementById('phase-nav-bar');
  if (!bar) return;
  if (!config) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }
  bar.style.display = 'block';
  bar.innerHTML = `
    <button
      class="btn ${config.btnClass || 'btn-primary'} btn-phase-nav"
      id="${config.id || 'btn-phase-nav-action'}"
      type="button"
    >
      ${config.label}
    </button>
  `;
  const btn = bar.querySelector('button');
  if (btn && typeof config.onClick === 'function') {
    btn.addEventListener('click', config.onClick);
  }
}

function renderActionStage() {
  const s = engine.state;
  const stage = document.getElementById('action-stage');
  setPhaseNavButton(null);

  if (s.phase === 'PRE_GAME') {
    stage.innerHTML = `
      <div class="stage-hero">
        <div class="stage-hero-icon">🏛️</div>
        <h3>เตรียมตั้งรัฐบาลก่อนก่อตั้งเมือง</h3>
        <p>เลือกประธานาธิบดี คุณสมบัติเริ่มต้น และนโยบายเริ่มต้น 1 ใบเพื่อกำหนดแนวทางการบริหารเมืองของคุณ</p>
        <button class="btn btn-primary btn-lg" id="btn-reopen-pregame" type="button">
          🏛️ เปิดหน้าต่างตั้งรัฐบาล
        </button>
      </div>
    `;
    document.getElementById('btn-reopen-pregame').addEventListener('click', () => {
      renderPreGameModal();
      openModal('pregame-modal');
    });
    return;
  }

  if (s.phase === 'SETUP') {
    renderPlacementStage(stage);
    return;
  }

  if (s.phase === 'EVENT') {
    const cal = engine.getCalendarInfo();
    const forecastHtml = buildForecasterBannerHtml('🔮 พยากรณ์การ์ดเหตุการณ์เดือนนี้');
    const seasonChangeHtml = s.lastSeasonChange
      ? `<div class="season-change-banner season-${s.lastSeasonChange.to.id}">
           <span class="season-change-icon">${s.lastSeasonChange.to.icon}</span>
           <div>
             <strong>เปลี่ยนฤดูกาลเป็น "${s.lastSeasonChange.to.name}"</strong>
             <span class="badge badge-amber" style="margin-left:6px;">+${s.lastSeasonChange.ecoTokensAwarded} 🪙 Eco Token</span>
             <div class="season-change-sub">${s.lastSeasonChange.from.icon} ${s.lastSeasonChange.from.name} → ${s.lastSeasonChange.to.icon} ${s.lastSeasonChange.to.name} (${s.lastSeasonChange.to.monthLabel})</div>
           </div>
         </div>`
      : '';
    setPhaseNavButton({
      id: 'btn-draw-event',
      btnClass: 'btn-primary',
      label: `🃏 เปิดการ์ดเหตุการณ์เดือน${cal.monthName}`,
      onClick: () => {
        engine.resolveEventPhase();
        renderAll();
      },
    });
    stage.innerHTML = `
      <div class="stage-hero">
        ${seasonChangeHtml}
        <div class="stage-hero-icon">${cal.season ? cal.season.icon : '🃏'}</div>
        <h3>${cal.fullLabel} (${cal.season ? `${cal.season.name} ${cal.monthInSeason}/3` : ''}) — เฟส 1: การ์ดเหตุการณ์</h3>
        <p>
          เปิดการ์ดเหตุการณ์ประจำเดือน${cal.monthName} เพื่อรับรายได้, คำนวณ CO2 และเพิ่มประชากรตามอัตราเกิดสุทธิ
          ${s.round === 1 ? '<br/><small>(เดือนแรกจะสุ่มจากการ์ดเปิดเกมที่เป็นธรรม)</small>' : ''}
        </p>
        ${forecastHtml}
      </div>
    `;
    return;
  }

  if (s.phase === 'EVENT_RESOLVED' && s.lastEventResult) {
    const res = s.lastEventResult;
    const c = res.card;
    const cap = engine.getTotalCapacity();
    const deficit = Math.max(0, s.population - cap);
    const needsHousing = deficit > 0;
    const availFloor = engine.getAvailableFloorCapacity();
    const autoCanCover = needsHousing && availFloor.extraCap >= deficit;
    const autoPartial = needsHousing && !autoCanCover && availFloor.expandableFloors > 0;
    const canDisasterFund = engine.canUseDisasterFund();

    const levelUpBanner = res.cityLevelUp
      ? `<div class="level-up-banner">
           <span>${res.cityLevelUp.to.icon}</span>
           <div>
             <strong>เมืองเติบโตเป็นระดับ "${res.cityLevelUp.to.name}"!</strong>
             ${
               res.cityLevelUp.tierUnlocked
                 ? `<span class="badge badge-blue" style="margin-left:6px;">ปลดล็อกตึก Tier ${res.cityLevelUp.tierUnlocked}</span>`
                 : ''
             }
             ${
               res.cityLevelUp.ecoTokensAwarded > 0
                 ? `<span class="badge badge-amber" style="margin-left:6px;">+${res.cityLevelUp.ecoTokensAwarded} 🪙 Eco Token</span>`
                 : ''
             }
           </div>
         </div>`
      : '';

    const babaraMilestoneBanner = res.babaraMilestoneBonus
      ? `<div class="president-skill-banner" style="margin-bottom:10px;">
           👩‍⚖️ <strong>สกิล Babara:</strong> ประชากรถึงระดับ ${res.babaraMilestoneBonus.threshold.toLocaleString()} คน! ได้รับเงินโบนัส <strong>+$${res.babaraMilestoneBonus.bonus.toLocaleString()}</strong> ทันที
         </div>`
      : '';

    const disasterFundHtml = res.disasterFundApplied
      ? `<div class="auto-floor-notice" style="margin-bottom:10px;">
           🛡️ ใช้เงินสำรองภัยพิบัติชดเชยผลลบในรอบนี้เรียบร้อยแล้ว
         </div>`
      : canDisasterFund
      ? `<button class="btn btn-outline" id="btn-use-disaster-fund" type="button" style="width:100%; margin-bottom:10px; border-color:#f59e0b; color:#b45309;">
           🛡️ ใช้เงินสำรองภัยพิบัติ — ยกเลิกผลลบรอบนี้ (ใช้ได้ 1 ครั้ง/เกม)
         </button>`
      : '';

    const nextBtnClass = autoCanCover ? 'btn-blue' : needsHousing ? 'btn-danger' : 'btn-primary';
    const nextBtnText = autoCanCover
      ? '⬆️ ต่อเติมชั้นตึกอัตโนมัติ (ฟรี) → เฟส 3: ที่ปรึกษา'
      : autoPartial
      ? '⬆️ ต่อเติมชั้นตึกอัตโนมัติ & สร้างตึกเพิ่ม'
      : needsHousing
      ? '🚨 ไปเฟส 2: สร้างตึกเพิ่มที่อยู่อาศัย'
      : 'ดำเนินการต่อ → เฟส 3: ปรึกษาที่ปรึกษา';

    setPhaseNavButton({
      id: 'btn-next-from-event',
      btnClass: nextBtnClass,
      label: nextBtnText,
      onClick: () => {
        engine.proceedFromEvent();
        renderAll();
      },
    });

    stage.innerHTML = `
      <div class="event-card cat-${c.category}">
        <div class="event-top">
          <span class="badge ${
            c.category === 'positive'
              ? 'badge-green'
              : c.category === 'crisis'
              ? 'badge-red'
              : c.category === 'mixed'
              ? 'badge-amber'
              : 'badge-slate'
          }">${c.categoryLabel}</span>
          <span style="font-size:1.7rem;">${c.icon}</span>
        </div>
        <h3 class="event-title">${c.title}</h3>
        <p class="event-desc">${c.description}</p>
        ${
          c.effectSummary
            ? `<div class="event-effect-summary">📌 <strong>ผลของการ์ด:</strong> ${c.effectSummary}${
                res.wildfireBoosted
                  ? ' <span class="badge badge-red" style="margin-left:4px;">☢️ ทวีความรุนแรง (ผ่าน 27k แล้ว)</span>'
                  : res.seaLevelBoosted
                  ? ' <span class="badge badge-red" style="margin-left:4px;">🌊 ทวีความรุนแรง (CO2 ≥ 15k)</span>'
                  : ''
              }</div>`
            : ''
        }
        ${levelUpBanner}
        ${babaraMilestoneBanner}
        <div class="yield-breakdown">
          <div class="yield-item">
            <div class="yield-item-label">เงินทุนสุทธิ</div>
            <div class="yield-item-val ${res.totalFundsDelta >= 0 ? 'val-pos' : 'val-neg'}">
              ${engine.fmtSigned(res.totalFundsDelta, '$')}
            </div>
            ${
              res.eventFunds !== 0 || (res.loanInterest && res.loanInterest < 0)
                ? `<div class="yield-item-sub">เมือง ${engine.fmtSigned(res.buildingIncome - (res.loanInterest || 0), '$')}${
                    res.loanInterest && res.loanInterest < 0
                      ? ` • ดอกเบี้ย ${engine.fmtSigned(res.loanInterest, '$')}`
                      : ''
                  }${
                    res.eventFunds !== 0 ? ` • การ์ด ${engine.fmtSigned(res.eventFunds, '$')}` : ''
                  }</div>`
                : ''
            }
          </div>
          <div class="yield-item">
            <div class="yield-item-label">CO2 สุทธิ</div>
            <div class="yield-item-val ${res.totalCo2Delta <= 0 ? 'val-pos' : 'val-neg'}">
              ${engine.fmtSigned(res.totalCo2Delta)}
            </div>
            ${
              res.eventCo2 !== 0
                ? `<div class="yield-item-sub">เมือง ${engine.fmtSigned(res.buildingCo2)} • การ์ด ${engine.fmtSigned(res.eventCo2)}</div>`
                : ''
            }
          </div>
          <div class="yield-item">
            <div class="yield-item-label">ประชากร (คน/รอบ)</div>
            <div class="yield-item-val ${res.popDelta >= 0 ? 'val-pos' : 'val-neg'}">
              ${engine.fmtSigned(res.popDelta)} คน
            </div>
            ${
              res.tempGrowth !== 0
                ? `<div class="yield-item-sub">ฐาน ${engine.fmtSigned(res.appliedGrowthRate - res.tempGrowth)} • การ์ด ${engine.fmtSigned(res.tempGrowth)}</div>`
                : ''
            }
          </div>
        </div>
        ${disasterFundHtml}
      </div>
    `;
    const dfBtn = document.getElementById('btn-use-disaster-fund');
    if (dfBtn) {
      dfBtn.addEventListener('click', () => {
        engine.useDisasterFund();
        renderAll();
      });
    }
    return;
  }

  if (s.phase === 'HOUSING') {
    renderPlacementStage(stage);
    return;
  }

  if (s.phase === 'ADVISOR') {
    const availSpecial = engine.getAvailableSpecialBuildings();
    const specialBtnBadge =
      availSpecial.length > 0 ? ` • 🏛️ พิเศษ ${availSpecial.length}` : '';
    const selectedOptStats =
      s.optionalBuildMode && s.selectedBuilding ? engine.getBuildingStats(s.selectedBuilding) : null;
    const optPlacementBannerHtml = selectedOptStats
      ? `<div class="placement-ready-bar" style="margin-top:0; margin-bottom:10px;">
           <span>📍 กำลังวาง <strong>${selectedOptStats.icon} ${selectedOptStats.name}</strong> — คลิกช่องว่างบนกระดาน</span>
           <div style="display:flex; gap:6px; flex-shrink:0;">
             <button class="btn btn-ghost btn-banner-sm" id="btn-adv-change-opt" type="button">🔄 เปลี่ยนตึก</button>
             <button class="btn btn-ghost btn-banner-sm" id="btn-adv-cancel-opt" type="button">✕ ยกเลิก</button>
           </div>
         </div>`
      : '';
    const autoNotice =
      s.lastAutoFloorAdditions && s.lastAutoFloorAdditions.length > 0
        ? `<div class="auto-floor-notice" style="margin-bottom:10px;">
             ⬆️ ต่อเติมชั้นตึกอัตโนมัติ (ฟรี) รองรับประชากรครบแล้ว:
             <strong>${s.lastAutoFloorAdditions.map((a) => `${a.tileId} (ชั้น ${a.fromFloors}→${a.toFloors})`).join(', ')}</strong>
           </div>`
        : '';
    stage.innerHTML = `
      <div>
        ${optPlacementBannerHtml}
        ${autoNotice}
        <h3 style="margin:0 0 6px; font-size:1.05rem;">เฟส 3: เลือกปรึกษาที่ปรึกษา 1 ฝ่าย</h3>
        <p style="margin:0 0 10px; font-size:0.84rem; color:var(--text-muted);">
          ระบบจะสุ่มเปิดการ์ดข้อเสนอ 1 ใบ — ผลกระทบที่แท้จริงจะแสดงให้เห็นหลังจากคุณตัดสินใจแล้วเท่านั้น
        </p>
        <div class="advisor-list">
          ${Object.values(ADVISORS)
            .map((adv) => {
              const isLocked = s.lastAdvisorId === adv.id;
              return `
            <button class="advisor-btn" data-advisor="${adv.id}" type="button" ${
              isLocked ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''
            }>
              <div class="advisor-avatar">${adv.icon}</div>
              <div class="advisor-info">
                <h4>
                  ${adv.name} (${adv.enName})
                  ${isLocked ? '<span class="badge badge-slate" style="margin-left:6px; font-size:0.7rem;">เลือกไปแล้วรอบก่อน</span>' : ''}
                </h4>
                <p>${adv.tagline}</p>
              </div>
            </button>
          `;
            })
            .join('')}
        </div>
        <div style="margin-top:12px; display:flex; flex-direction:column; gap:8px;">
          <div style="display:flex; gap:8px; align-items:stretch;">
            <button
              class="btn btn-outline"
              id="btn-toggle-opt-build"
              type="button"
              style="flex:1;"
              ${availSpecial.length === 0 ? 'disabled' : ''}
              title="${
                availSpecial.length === 0
                  ? 'ยังไม่มีสิ่งปลูกสร้างพิเศษที่ปลดล็อกรอสร้าง'
                  : 'สร้างสิ่งปลูกสร้างพิเศษที่ปลดล็อกแล้ว'
              }"
            >
              🏗️ สร้างตึกเพิ่ม (ทางเลือก)${specialBtnBadge}
            </button>
            <button
              class="btn ${s.demolishMode ? 'btn-danger' : 'btn-demolish-outline'}"
              id="btn-stage-demolish"
              type="button"
              style="white-space:nowrap;"
              ${!engine.hasDemolishableBuildings() && !s.demolishMode ? 'disabled' : ''}
              title="${
                !engine.hasDemolishableBuildings() && !s.demolishMode
                  ? 'ยังไม่มีตึกที่สามารถรื้อถอนได้'
                  : 'รื้อถอนตึกทั่วไปหรือตึก Eco (Tier 1: $1,000 • Tier 2: $2,000 • Tier 3: $3,000 | ตึกพิเศษรื้อถอนไม่ได้)'
              }"
            >
              ${s.demolishMode ? '✕ ปิดโหมดรื้อถอน' : '🧨 รื้อถอนตึก'}
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-toggle-opt-build').addEventListener('click', () => {
      engine.toggleOptionalBuildMode(true);
      renderAll();
    });

    const advChangeOptBtn = document.getElementById('btn-adv-change-opt');
    if (advChangeOptBtn) {
      advChangeOptBtn.addEventListener('click', () => {
        highlightPickerAttention = false;
        engine.clearSelectedBuilding();
        renderAll();
      });
    }
    const advCancelOptBtn = document.getElementById('btn-adv-cancel-opt');
    if (advCancelOptBtn) {
      advCancelOptBtn.addEventListener('click', () => {
        highlightPickerAttention = false;
        engine.toggleOptionalBuildMode(false);
        renderAll();
      });
    }

    document.getElementById('btn-stage-demolish').addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.toggleDemolishMode();
      renderAll();
    });

    stage.querySelectorAll('.advisor-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        engine.selectAdvisor(btn.dataset.advisor);
        renderAll();
      });
    });
    return;
  }

  if (s.phase === 'ADVISOR_DECISION' && s.currentProposal) {
    const card = s.currentProposal;
    const adv = ADVISORS[card.advisor];
    const info = engine.getAdvisorApprovalInfo(card);
    const approveBtnText = card.approveLabel || '✅ อนุมัติ / ทำ';
    const rejectBtnText = card.rejectLabel || '❌ ปฏิเสธ / ไม่ทำ';

    const investmentInfoHtml = card.isInvestment
      ? `
        <table class="preview-table">
          <tbody>
            <tr>
              <td>💰 เงินต้นที่ต้องใช้</td>
              <td class="mono">$${card.investment.cost.toLocaleString()}</td>
            </tr>
            <tr>
              <td>🎯 โอกาสสำเร็จ</td>
              <td class="mono val-pos">${card.investment.successRate}%</td>
            </tr>
          </tbody>
        </table>
      `
      : '';

    const extraConditionHtml = (() => {
      const reqAmount = info.requiresFunds || info.rejectRequiresFunds;
      if (reqAmount > 0 && !card.isInvestment) {
        const prefix = info.rejectRequiresFunds > 0 ? '🪙 ค่าใช้จ่ายแผน B' : '🪙 ค่าใช้จ่าย';
        const isUnmet = !info.canAfford || !info.canAffordReject;
        return `
          <div class="extra-condition-box ${isUnmet ? 'extra-unmet' : 'extra-met'}">
            <span>${prefix} $${reqAmount.toLocaleString()}</span>
            ${isUnmet ? `<span class="extra-condition-unmet-note">(เงินไม่พอ)</span>` : ''}
          </div>
        `;
      }
      if (card.id === 'csv_quick_fishery') {
        return `
          <div class="extra-condition-box extra-met">
            <span>📺 แผน B: Ad (เปิดฟรีในเวอร์ชันเว็บ)</span>
          </div>
        `;
      }
      return '';
    })();

    const pres = engine.getPresident();
    const presidentSkillBannerHtml = (() => {
      if (!pres || !card.unlockBuildingId) return '';
      if (pres.id === 'alice') {
        return `<div class="president-skill-banner">👩‍💼 <strong>สกิล Alice:</strong> หากสร้างสิ่งปลูกสร้างพิเศษนี้ จะได้เงินเพิ่ม +$200 ทันที</div>`;
      }
      if (pres.id === 'babara') {
        return `<div class="president-skill-banner">👩‍⚖️ <strong>สกิล Babara:</strong> หากสร้างสิ่งปลูกสร้างพิเศษนี้ จะได้อัตราเกิดถาวรเพิ่ม +10 คน/รอบ</div>`;
      }
      if (pres.id === 'clome') {
        return `<div class="president-skill-banner">🧑‍🔬 <strong>สกิล Clome:</strong> หากสร้างสิ่งปลูกสร้างพิเศษนี้ จะดูดซับ CO2 ทันที -200</div>`;
      }
      return '';
    })();

    const darenRerollHtml =
      s.presidentId === 'daren'
        ? `
          <div style="margin-top:8px;">
            <button
              class="btn btn-outline"
              id="btn-daren-reroll"
              type="button"
              style="width:100%;"
              ${!engine.canRerollAdvisorCard() ? 'disabled' : ''}
            >
              ${
                s.rerolledAdvisorThisRound
                  ? '🎲 จั่วการ์ดข้อเสนอใหม่ไปแล้วในรอบนี้ (1 ครั้ง/รอบ)'
                  : '🎲 สกิล Daren: จั่วการ์ดข้อเสนอใหม่ฟรี (1 ครั้ง/รอบ)'
              }
            </button>
          </div>
        `
        : '';

    const tokens = s.hintTokens || 0;
    const prog = s.hintTokenProgress || 0;
    const needMore = Math.max(1, engine.getHintTokenThreshold() - prog);
    const hintBtnTitle = s.hintRevealedForProposal
      ? 'เปิดคำใบ้ของการ์ดนี้แล้ว'
      : tokens > 0
      ? `ใช้ Hint Token ดูแนวโน้มผลลัพธ์ (มี ${tokens} ชิ้น • รอบนี้จะไม่นับสะสม)`
      : `Hint Token หมด (ปรึกษาอีก ${needMore} รอบเพื่อรับ 1 ชิ้น)`;

    const hintTopBtnHtml = `
      <button
        class="btn btn-hint-token btn-hint-compact"
        id="btn-use-hint-token"
        type="button"
        title="${hintBtnTitle}"
        ${!engine.canUseHintToken() ? 'disabled' : ''}
      >🔍 Hint</button>
    `;

    const hintRevealHtml = s.hintRevealedForProposal
      ? (() => {
          const hint = engine.getProposalHint(card);
          const renderHintChips = (items) => {
            if (!items || items.length === 0) {
              return '<span class="hint-chip hint-neutral">— ไม่มีการเปลี่ยนแปลง</span>';
            }
            return items
              .map(
                (it) =>
                  `<span class="hint-chip hint-${it.tone}">${it.icon} ${it.label} <strong>${it.dir}</strong></span>`
              )
              .join('');
          };
          return `
            <div class="hint-reveal-box">
              <div class="hint-reveal-header">
                <span>🔍 <strong>คำใบ้จาก Hint Token</strong> (แสดงเฉพาะแนวโน้มเพิ่ม/ลด)</span>
                <span class="hint-reveal-note">รอบนี้ไม่นับสะสม Token</span>
              </div>
              <div class="hint-choice-row">
                <div class="hint-choice-label">${hint.approveLabel}</div>
                <div class="hint-chips">${renderHintChips(hint.approve)}</div>
              </div>
              <div class="hint-choice-row">
                <div class="hint-choice-label">${hint.rejectLabel}</div>
                <div class="hint-chips">${renderHintChips(hint.reject)}</div>
              </div>
            </div>
          `;
        })()
      : '';

    const ecoTokens = s.ecoTokens || 0;
    const choices = Array.isArray(s.advisorProposalChoices) && s.advisorProposalChoices.length > 0
      ? s.advisorProposalChoices
      : [card];
    const activeChoiceIdx = s.activeProposalIndex || 0;

    const advisorChoiceTabsHtml =
      choices.length > 1
        ? `
          <div class="advisor-choice-tabs" role="tablist" aria-label="เลือกการ์ดข้อเสนอ 1 จาก 2 ใบ">
            <div class="advisor-choice-tabs-header">
              <span>🪙 <strong>เลือกการ์ดข้อเสนอ 1 จาก 2 ใบ</strong> (อีกใบจะถูกเก็บกลับเข้ากอง)</span>
            </div>
            <div class="advisor-choice-tab-row">
              ${choices
                .map(
                  (ch, idx) => `
                <button
                  class="advisor-choice-tab ${idx === activeChoiceIdx ? 'active' : ''}"
                  data-select-proposal="${idx}"
                  type="button"
                  role="tab"
                  aria-selected="${idx === activeChoiceIdx ? 'true' : 'false'}"
                >
                  <span class="advisor-choice-num">ใบที่ ${idx + 1}</span>
                  <span class="advisor-choice-name">${ch.title}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    const ecoExpandBtnHtml =
      choices.length < 2
        ? `
          <div style="margin-top:8px;">
            <button
              class="btn btn-eco-token"
              id="btn-eco-extra-card"
              type="button"
              style="width:100%;"
              ${!engine.canUseEcoTokenExtraAdvisorCard() ? 'disabled' : ''}
            >
              ${
                ecoTokens >= 1
                  ? `🪙 ใช้ 1 Eco Token: เปิดการ์ด${adv.name}เพิ่มอีก 1 ใบ (เลือก 1 จาก 2 ใบ) • มี ${ecoTokens} 🪙`
                  : '🔒 ใช้ 1 Eco Token เปิดการ์ดเพิ่มอีก 1 ใบ (ยังไม่มี Eco Token)'
              }
            </button>
          </div>
        `
        : '';

    stage.innerHTML = `
      <div class="event-card">
        ${advisorChoiceTabsHtml}
        <div class="event-top event-top-with-hint">
          <div class="event-top-badges">
            <span class="badge badge-blue">${adv.icon} ข้อเสนอจาก${adv.name}</span>
            ${card.isInvestment ? '<span class="badge badge-amber">🎲 โปรเจคลงทุน</span>' : ''}
            ${card.techId ? '<span class="badge badge-green">⚡ อัปเกรดถาวร</span>' : ''}
            ${info.isPlanChoice ? '<span class="badge badge-slate">🔀 เลือกแผนดำเนินการ</span>' : ''}
          </div>
          ${hintTopBtnHtml}
        </div>
        <h3 class="event-title">${card.title}</h3>
        <p class="event-desc">${card.description}</p>
        ${presidentSkillBannerHtml}
        ${extraConditionHtml}
        ${investmentInfoHtml}
        ${hintRevealHtml}
        <div class="decision-actions">
          <button class="btn btn-primary" id="btn-approve-prop" type="button" ${
            !info.canAfford ? 'disabled title="ไม่ตรงเงื่อนไขการใช้งาน"' : ''
          }>
            ${!info.canAfford ? `🔒 ${approveBtnText}` : approveBtnText}
          </button>
          <button class="btn ${info.isPlanChoice ? 'btn-blue' : 'btn-ghost'}" id="btn-reject-prop" type="button" ${
            !info.canAffordReject ? 'disabled title="ไม่ตรงเงื่อนไขการใช้งาน"' : ''
          }>
            ${!info.canAffordReject ? `🔒 ${rejectBtnText}` : rejectBtnText}
          </button>
        </div>
        ${ecoExpandBtnHtml}
        ${darenRerollHtml}
      </div>
    `;

    stage.querySelectorAll('[data-select-proposal]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const idx = Number(tabBtn.dataset.selectProposal);
        if (engine.selectAdvisorProposalChoice(idx)) {
          renderAll();
        }
      });
    });

    const ecoExtraBtn = document.getElementById('btn-eco-extra-card');
    if (ecoExtraBtn) {
      ecoExtraBtn.addEventListener('click', () => {
        if (!engine.canUseEcoTokenExtraAdvisorCard()) return;
        engine.useEcoTokenExtraAdvisorCard();
        renderAll();
      });
    }

    const hintBtn = document.getElementById('btn-use-hint-token');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => {
        if (!engine.canUseHintToken()) return;
        engine.useHintToken();
        renderAll();
      });
    }

    const rerollBtn = document.getElementById('btn-daren-reroll');
    if (rerollBtn) {
      rerollBtn.addEventListener('click', () => {
        if (!engine.canRerollAdvisorCard()) return;
        engine.rerollAdvisorCard();
        renderAll();
      });
    }
    document.getElementById('btn-approve-prop').addEventListener('click', () => {
      if (!info.canAfford) return;
      engine.resolveAdvisorDecision(true);
      renderAll();
    });
    document.getElementById('btn-reject-prop').addEventListener('click', () => {
      if (!info.canAffordReject) return;
      engine.resolveAdvisorDecision(false);
      renderAll();
    });
    return;
  }

  if (s.phase === 'SPECIAL_BUILD' && s.pendingForcedBuilding) {
    renderPlacementStage(stage);
    return;
  }

  if (s.phase === 'ADVISOR_RESULT' && s.lastAdvisorResult) {
    const res = s.lastAdvisorResult;
    const chosenLabel = res.approved
      ? res.card.approveLabel
        ? `ผลจาก ${res.card.approveLabel}`
        : '✅ ผลจากการอนุมัติ'
      : res.card.rejectLabel
      ? `ผลจาก ${res.card.rejectLabel}`
      : '❌ ผลจากการปฏิเสธ';
    const hasAnyEffect =
      res.fundsDelta !== 0 ||
      res.co2Delta !== 0 ||
      res.baseGrowthDelta !== 0 ||
      Boolean(res.popDelta) ||
      res.before.effGrowth !== res.after.effGrowth ||
      Boolean(res.tech) ||
      Boolean(res.unlockedBuilding);

    const presidentNoticeHtml =
      res.presidentEffect && res.presidentEffect.applied
        ? `<div class="president-skill-banner" style="margin-bottom:10px;">${res.presidentEffect.label}</div>`
        : '';

    const rowsHtml = hasAnyEffect
      ? `
        <table class="preview-table">
          <thead>
            <tr><th>ตัวแปร</th><th>ผลลัพธ์</th></tr>
          </thead>
          <tbody>
            ${
              res.fundsDelta !== 0
                ? `<tr>
                    <td>💰 เงินทุน</td>
                    <td class="mono ${res.fundsDelta >= 0 ? 'val-pos' : 'val-neg'}">${engine.fmtSigned(res.fundsDelta, '$')} (คงเหลือ $${res.after.funds.toLocaleString()})</td>
                  </tr>`
                : ''
            }
            ${
              res.co2Delta !== 0
                ? `<tr>
                    <td>🌫️ CO2</td>
                    <td class="mono ${res.co2Delta <= 0 ? 'val-pos' : 'val-neg'}">${engine.fmtSigned(res.co2Delta)} (รวม ${res.after.co2.toLocaleString()})</td>
                  </tr>`
                : ''
            }
            ${
              res.baseGrowthDelta !== 0 || res.before.effGrowth !== res.after.effGrowth
                ? `<tr>
                    <td>📈 คนเกิด/รอบ</td>
                    <td class="mono ${res.after.effGrowth >= res.before.effGrowth ? 'val-pos' : 'val-neg'}">${res.baseGrowthDelta !== 0 ? `${engine.fmtSigned(res.baseGrowthDelta)} คน ` : ''}(สุทธิ ${res.after.effGrowth >= 0 ? '+' : ''}${res.after.effGrowth} คน/รอบ)</td>
                  </tr>`
                : ''
            }
            ${
              res.popDelta
                ? `<tr>
                    <td>👥 ประชากร</td>
                    <td class="mono ${res.popDelta >= 0 ? 'val-pos' : 'val-neg'}">${engine.fmtSigned(res.popDelta)} คน (รวม ${s.population.toLocaleString()} คน)</td>
                  </tr>`
                : ''
            }
            ${
              res.tech
                ? `<tr>
                    <td>🔬 เทคโนโลยีถาวร</td>
                    <td style="color:#1d4ed8; font-weight:600;">${res.tech.icon} ${res.tech.name}: ${res.tech.description}</td>
                  </tr>`
                : ''
            }
            ${
              res.unlockedBuilding
                ? `<tr>
                    <td>🏛️ สิ่งปลูกสร้างพิเศษ</td>
                    <td style="color:#b45309; font-weight:600;">ปลดล็อก ${res.unlockedBuilding.icon} ${res.unlockedBuilding.name}</td>
                  </tr>`
                : ''
            }
          </tbody>
        </table>
      `
      : `<div style="margin:10px 0 14px; padding:10px 12px; border-radius:10px; background:rgba(15,23,42,0.04); font-size:0.85rem; color:var(--text-muted);">ไม่มีการเปลี่ยนแปลงค่าสถานะในรอบนี้</div>`;

    setPhaseNavButton({
      id: 'btn-finish-advisor',
      btnClass: 'btn-primary',
      label: 'ดำเนินการต่อ → เฟส 4: เลือกนโยบาย',
      onClick: () => {
        engine.proceedFromAdvisorResult();
        renderAll();
      },
    });

    stage.innerHTML = `
      <div class="event-card">
        <div class="event-top">
          <span class="badge ${res.approved ? 'badge-green' : 'badge-amber'}">
            ${chosenLabel}
          </span>
          <span class="badge badge-blue">${res.advisor.icon} ${res.advisor.name}</span>
        </div>
        <h3 class="event-title">${res.card.title}</h3>
        ${res.note ? `<p class="event-desc">${res.note}</p>` : ''}
        ${presidentNoticeHtml}
        ${rowsHtml}
      </div>
    `;
    return;
  }

  if (s.phase === 'INVESTMENT_RESULT' && s.lastInvestmentResult) {
    const res = s.lastInvestmentResult;
    const unlockHtml = res.unlockedBuilding
      ? `<div style="margin:0 0 14px;"><span class="badge badge-amber">🏛️ ปลดล็อกสิ่งปลูกสร้างพิเศษ: ${res.unlockedBuilding.icon} ${res.unlockedBuilding.name}</span></div>`
      : '';
    const presHtml =
      res.presidentEffect && res.presidentEffect.applied
        ? `<div class="president-skill-banner" style="margin:0 0 12px;">${res.presidentEffect.label}</div>`
        : '';
    setPhaseNavButton({
      id: 'btn-finish-inv',
      btnClass: 'btn-primary',
      label: 'ดำเนินการต่อ → เฟส 4: เลือกนโยบาย',
      onClick: () => {
        engine.proceedFromInvestmentResult();
        renderAll();
      },
    });
    stage.innerHTML = `
      <div class="stage-hero">
        <div class="stage-hero-icon">${res.success ? '🎉' : '💸'}</div>
        <h3>${res.success ? 'โปรเจคลงทุนประสบความสำเร็จ!' : 'โปรเจคลงทุนล้มเหลว!'}</h3>
        <p>
          <strong>${res.card.title}</strong> (โอกาสสำเร็จ ${res.successRate}%)<br/>
          ผลลัพธ์ทางการเงินสุทธิ:
          <strong class="${res.fundsDelta >= 0 ? 'val-pos' : 'val-neg'}">
            ${engine.fmtSigned(res.fundsDelta, '$')}
          </strong>
        </p>
        ${presHtml}
        ${unlockHtml}
      </div>
    `;
    return;
  }

  if (s.phase === 'POLICY') {
    const choices = (s.currentPolicyChoices || []).map((id) => engine.getPolicyCard(id)).filter(Boolean);
    const forecastHtml = buildForecasterBannerHtml('🔮 พยากรณ์เหตุการณ์รอบถัดไป (ใช้วางแผนนโยบาย)');
    const cal = engine.getCalendarInfo();
    const buyPrice = engine.getPolicyBuyPrice();
    const highestTier = engine.getHighestBuildingTier();
    const slotCount = engine.getPolicySlotCount();
    const nextUnlock = engine.getNextPolicySlotUnlock();
    const active = engine.getActivePolicies();
    const hand = engine.getHandPolicies();

    const policyCardInner = (p) => `
      <div class="policy-card-top">
        <span class="policy-card-title">${p.icon} ${p.name}</span>
        <span class="badge ${p.cost > 0 ? 'badge-amber' : 'badge-green'}" title="ค่าเปิดใช้งาน (จ่ายทุกครั้งที่นำลงช่อง)">
          เปิดใช้ ${p.cost > 0 ? `$${p.cost.toLocaleString()}` : 'ฟรี'}
        </span>
      </div>
      <div class="policy-card-meta">
        <span class="badge badge-slate">${p.factionLabel}</span>
        <span class="badge badge-blue">ผลต่อเนื่องทุกรอบ</span>
      </div>
      <div class="policy-card-effect">${p.effectSummary}</div>
    `;

    // A. Market
    let marketHtml;
    if (s.policyPurchasedThisRound) {
      marketHtml = `<div class="policy-empty-note">✓ จัดการตลาดนโยบายรอบนี้แล้ว — การ์ดที่ไม่ได้ซื้อถูกสับกลับเข้ากอง</div>`;
    } else if (choices.length === 0) {
      marketHtml = `<div class="policy-empty-note">ไม่มีการ์ดนโยบายเหลือในกองแล้ว (คุณครอบครองครบทุกใบ)</div>`;
    } else {
      marketHtml = `
        <div class="policy-choice-list">
          ${choices
            .map((p) => {
              const chk = engine.canBuyPolicy(p.id);
              return `
                <div class="policy-choice-card faction-${p.faction}">
                  ${policyCardInner(p)}
                  <div class="policy-card-actions">
                    <button class="btn btn-primary btn-sm" data-buy-policy="${p.id}" type="button" ${!chk.ok ? 'disabled' : ''}>
                      🛒 ซื้อเก็บขึ้นมือ ($${buyPrice.toLocaleString()})
                    </button>
                    ${!chk.ok ? `<span class="policy-card-locked">🔒 ${chk.reason}</span>` : ''}
                  </div>
                </div>`;
            })
            .join('')}
        </div>
        <button class="btn btn-ghost btn-sm" id="btn-skip-policy-buy" type="button" style="width:100%; margin-top:6px;">
          ⏭️ ไม่ซื้อการ์ดรอบนี้ (สับกลับเข้ากอง)
        </button>`;
    }

    // B. Slots
    const slotItems = [];
    for (let i = 0; i < POLICY_SLOT_RULES.maxSlots; i++) {
      if (i < active.length) {
        const p = active[i];
        const chk = engine.canDeactivatePolicy(p.id);
        slotItems.push(`
          <div class="policy-slot policy-slot-filled faction-${p.faction}">
            <div class="policy-slot-label">ช่อง ${i + 1}</div>
            ${policyCardInner(p)}
            <div class="policy-card-actions">
              <button class="btn btn-ghost btn-sm" data-deactivate-policy="${p.id}" type="button" ${!chk.ok ? 'disabled' : ''}>
                📤 ยกเลิก (กลับขึ้นมือ)
              </button>
            </div>
          </div>`);
      } else if (i < slotCount) {
        slotItems.push(`
          <div class="policy-slot policy-slot-empty">
            <div class="policy-slot-label">ช่อง ${i + 1}</div>
            <div class="policy-slot-hint">ว่าง — เลือกการ์ดจากมือเพื่อเปิดใช้</div>
          </div>`);
      } else {
        const rule = POLICY_SLOT_RULES.unlocks.find((r) => r.slots === i + 1);
        const lvl = rule ? CITY_LEVELS.find((l) => l.id === rule.cityLevelId) : null;
        slotItems.push(`
          <div class="policy-slot policy-slot-locked">
            <div class="policy-slot-label">ช่อง ${i + 1}</div>
            <div class="policy-slot-hint">🔒 ปลดล็อกเมื่อเมืองถึง ${lvl ? `${lvl.icon} ${lvl.name} (&gt; ${lvl.minPopExclusive.toLocaleString()} คน)` : 'ระดับถัดไป'}</div>
          </div>`);
      }
    }

    // C. Hand
    const handHtml =
      hand.length === 0
        ? `<div class="policy-empty-note">ยังไม่มีการ์ดนโยบายบนมือ</div>`
        : `<div class="policy-choice-list">
            ${hand
              .map((p) => {
                const chk = engine.canActivatePolicy(p.id);
                return `
                  <div class="policy-choice-card faction-${p.faction}">
                    ${policyCardInner(p)}
                    <div class="policy-card-actions">
                      <button class="btn btn-primary btn-sm" data-activate-policy="${p.id}" type="button" ${!chk.ok ? 'disabled' : ''}>
                        📥 เปิดใช้งาน${p.cost > 0 ? ` ($${p.cost.toLocaleString()})` : ' (ฟรี)'}
                      </button>
                      ${!chk.ok ? `<span class="policy-card-locked">🔒 ${chk.reason}</span>` : ''}
                    </div>
                  </div>`;
              })
              .join('')}
          </div>`;

    stage.innerHTML = `
      <div class="policy-stage">
        <div class="build-stage-header" style="margin-bottom:8px;">
          <div>
            <h3 class="build-stage-title">🏛️ เฟส 4: นโยบาย</h3>
            <p class="build-stage-sub">ซื้อการ์ดนโยบายได้ 1 ใบ แล้วจัดการนโยบายในช่อง — นโยบายในช่องมีผลทุกรอบจนกว่าจะยกเลิก</p>
          </div>
          <span class="badge badge-slate">กอง ${s.policyDeck.length} ใบ</span>
        </div>
        ${forecastHtml}

        <div class="policy-section">
          <div class="policy-section-title">
            <span>🛒 ตลาดนโยบาย (ซื้อได้ 1 ใบ)</span>
            <span class="badge badge-amber" title="ราคาตาม Tier สูงสุดของตึกที่มี: T1 $500 • T2 $1,000 • T3 $1,500">
              ราคา $${buyPrice.toLocaleString()} (ตึก Tier ${highestTier})
            </span>
          </div>
          ${marketHtml}
        </div>

        <div class="policy-section">
          <div class="policy-section-title">
            <span>📌 ช่องนโยบายที่ใช้งาน</span>
            <span class="badge ${active.length >= slotCount ? 'badge-amber' : 'badge-green'}">
              ${active.length}/${slotCount} ช่อง${nextUnlock ? ` • ช่องที่ ${nextUnlock.slots} ที่ ${nextUnlock.level.name}` : ''}
            </span>
          </div>
          <div class="policy-slot-grid">${slotItems.join('')}</div>
        </div>

        <div class="policy-section">
          <div class="policy-section-title">
            <span>✋ การ์ดนโยบายบนมือ</span>
            <span class="badge badge-slate">${hand.length} ใบ</span>
          </div>
          ${handHtml}
        </div>
      </div>
    `;

    setPhaseNavButton({
      id: 'btn-finish-policy',
      btnClass: 'btn-primary',
      label: `✅ ยืนยันนโยบายและจบเดือน${cal.monthName} (ปีที่ ${cal.year})`,
      onClick: () => {
        engine.finishPolicyPhase();
        renderAll();
      },
    });

    stage.querySelectorAll('[data-buy-policy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        engine.buyPolicy(btn.dataset.buyPolicy);
        renderAll();
      });
    });
    stage.querySelectorAll('[data-activate-policy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        engine.activatePolicy(btn.dataset.activatePolicy);
        renderAll();
      });
    });
    stage.querySelectorAll('[data-deactivate-policy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        engine.deactivatePolicy(btn.dataset.deactivatePolicy);
        renderAll();
      });
    });
    const skipBuyBtn = document.getElementById('btn-skip-policy-buy');
    if (skipBuyBtn) {
      skipBuyBtn.addEventListener('click', () => {
        engine.skipPolicyPurchase();
        renderAll();
      });
    }
    return;
  }

  if (s.phase === 'EMERGENCY_LOAN') {
    stage.innerHTML = `
      <div class="stage-hero">
        <div class="stage-hero-icon">🏦</div>
        <h3>วิกฤตล้มละลาย — ข้อเสนอเงินกู้ฉุกเฉิน</h3>
        <p>เงินทุนในคลังติดลบ กรุณาตัดสินใจรับหรือปฏิเสธข้อเสนอเงินกู้ฉุกเฉินในหน้าต่างที่แสดง</p>
        <button class="btn btn-primary" id="btn-reopen-loan-modal" type="button">🏦 เปิดหน้าต่างข้อเสนอเงินกู้ฉุกเฉิน</button>
      </div>
    `;
    document.getElementById('btn-reopen-loan-modal').addEventListener('click', () => {
      renderEmergencyLoanModal();
    });
    return;
  }

  if (s.phase === 'GAME_OVER') {
    const peakPop = engine.getPeakPopulation();
    const peakLevel = engine.getPeakCityLevel();
    const durationText = s.round === 0 ? 'ก่อตั้งเมือง' : engine.formatDuration(s.round);
    const reasonText = s.defeatReason
      ? s.defeatReason.text
      : 'สิ้นสุดการบริหารเมืองอย่างสมบูรณ์';

    stage.innerHTML = `
      <div class="stage-hero">
        <div class="stage-hero-icon">${s.victory ? '🏆' : '💀'}</div>
        <h3>${s.victory ? 'จบเกม — อยู่รอดสำเร็จ' : 'จบเกม'}</h3>
        <p>${reasonText}</p>
        <div class="yield-breakdown" style="margin:12px 0 16px;">
          <div class="yield-item">
            <div class="yield-item-label">⏱️ เวลาที่ทำได้</div>
            <div class="yield-item-val">${durationText}</div>
          </div>
          <div class="yield-item">
            <div class="yield-item-label">👥 ประชากรสูงสุด</div>
            <div class="yield-item-val">${peakPop.toLocaleString()} คน</div>
          </div>
          <div class="yield-item">
            <div class="yield-item-label">🏙️ ระดับเมืองสูงสุด</div>
            <div class="yield-item-val">${peakLevel.icon} ${peakLevel.name}</div>
          </div>
        </div>
        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button class="btn btn-blue" id="btn-reopen-report" type="button">📊 ดูรายงานและกราฟ</button>
          <button class="btn btn-primary" id="btn-quick-restart" type="button">🔄 เล่นใหม่อีกครั้ง</button>
        </div>
      </div>
    `;
    document.getElementById('btn-reopen-report').addEventListener('click', () => {
      renderReportModal();
      openModal('report-modal');
    });
    document.getElementById('btn-quick-restart').addEventListener('click', () => {
      startNewGame('standard');
    });
  }
}

function renderLogs() {
  const list = document.getElementById('log-list');
  list.innerHTML = engine.state.logs
    .map(
      (item) =>
        `<div class="log-item log-${item.type}">${item.text}</div>`
    )
    .join('');
}

// --- Building Selection Modal & Grid Placement Helpers ---

function handleSelectBuildingOption(buildingType) {
  highlightPickerAttention = false;
  const res = engine.selectBuildingToBuild(buildingType);
  if (!res.ok) return;
  closeModal('build-modal');
  renderAll();
  if (window.innerWidth <= 960) {
    const banner = document.getElementById('board-banner');
    if (banner) banner.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function placeSelectedBuildingOnTile(tileId) {
  highlightPickerAttention = false;
  const res = engine.buildAt(tileId);
  if (res.ok) {
    lastBuiltTileId = tileId;
    renderAll();
    lastBuiltTileId = null;
  }
}

function handleDemolishTile(tileId) {
  highlightPickerAttention = false;
  const res = engine.demolishAt(tileId);
  if (res.ok) {
    renderAll();
  }
}

function nudgeBuildingPicker() {
  highlightPickerAttention = true;
  renderAll();
}

function buildSpecialApprovalSummaryHtml(s, sb) {
  if (s.lastAdvisorResult) {
    const res = s.lastAdvisorResult;
    const chosenLabel = res.card.approveLabel ? `ผลจาก ${res.card.approveLabel}` : '✅ ผลจากการอนุมัติ';
    return `
      <div class="modal-approval-summary">
        <div class="event-top">
          <span class="badge badge-green">${chosenLabel}</span>
          <span class="badge badge-blue">${res.advisor.icon} ${res.advisor.name}</span>
        </div>
        <h3 class="event-title" style="margin-bottom:8px;">${res.card.title}</h3>
        <table class="preview-table" style="margin:6px 0 0;">
          <thead>
            <tr><th>ตัวแปร</th><th>ผลลัพธ์</th></tr>
          </thead>
          <tbody>
            ${
              res.fundsDelta !== 0
                ? `<tr>
                    <td>💰 เงินทุน</td>
                    <td class="mono ${res.fundsDelta >= 0 ? 'val-pos' : 'val-neg'}">${engine.fmtSigned(res.fundsDelta, '$')} (คงเหลือ $${res.after.funds.toLocaleString()})</td>
                  </tr>`
                : ''
            }
            ${
              res.co2Delta !== 0
                ? `<tr>
                    <td>🌫️ CO2 (${res.co2Percent > 0 ? '+' : ''}${res.co2Percent}%)</td>
                    <td class="mono ${res.co2Delta <= 0 ? 'val-pos' : 'val-neg'}">${engine.fmtSigned(res.co2Delta)} (รวม ${res.after.co2.toLocaleString()})</td>
                  </tr>`
                : ''
            }
            ${
              res.baseGrowthDelta !== 0 || res.before.effGrowth !== res.after.effGrowth
                ? `<tr>
                    <td>📈 คนเกิด/รอบ</td>
                    <td class="mono ${res.after.effGrowth >= res.before.effGrowth ? 'val-pos' : 'val-neg'}">${res.baseGrowthDelta !== 0 ? `${engine.fmtSigned(res.baseGrowthDelta)} คน ` : ''}(สุทธิ ${res.after.effGrowth >= 0 ? '+' : ''}${res.after.effGrowth} คน/รอบ)</td>
                  </tr>`
                : ''
            }
            ${
              res.tech
                ? `<tr>
                    <td>🔬 เทคโนโลยีถาวร</td>
                    <td style="color:#1d4ed8; font-weight:600;">${res.tech.icon} ${res.tech.name}: ${res.tech.description}</td>
                  </tr>`
                : ''
            }
            <tr>
              <td>🏛️ สิ่งปลูกสร้างพิเศษ</td>
              <td style="color:#d97706; font-weight:700;">บังคับสร้าง ${sb.icon} ${sb.name} ทันที</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }
  if (s.lastInvestmentResult) {
    const res = s.lastInvestmentResult;
    return `
      <div class="modal-approval-summary">
        <div class="event-top">
          <span class="badge badge-green">🎉 โปรเจคลงทุนสำเร็จ! (${res.successRate}%)</span>
          <span class="badge badge-amber">${engine.fmtSigned(res.fundsDelta, '$')}</span>
        </div>
        <h3 class="event-title" style="margin-bottom:4px;">${res.card.title}</h3>
        <p class="event-desc" style="margin:0;">
          ได้รับกำไร <strong class="val-pos">${engine.fmtSigned(res.fundsDelta, '$')}</strong> และบังคับก่อสร้างสิ่งปลูกสร้างพิเศษของโครงการทันที
        </p>
      </div>
    `;
  }
  return '';
}

function buildSpecialBuildingCardHtml(sb, uidPrefix, isSelected, canAfford, isBoardFull, ctaOverride = null) {
  const adv = ADVISORS[sb.advisor];
  const sbCostLabel = sb.cost > 0 ? `$${sb.cost.toLocaleString()}` : 'ฟรี ($0)';
  const isDisabled = !canAfford || isBoardFull;
  const ctaText = isBoardFull
    ? '🚨 พื้นที่กระดานเต็ม — ต้องรื้อถอนตึกเดิมก่อน'
    : !canAfford
    ? `🔒 เงินไม่พอ (${sbCostLabel})`
    : ctaOverride || `✅ เลือก ${sb.shortName || sb.name} เพื่อนำไปวางบนกระดาน`;

  return `
    <div
      class="building-option build-pick-card opt-special ${isSelected ? 'is-selected' : ''} ${isDisabled ? 'locked' : ''}"
      data-pick-building="${sb.id}"
      role="button"
      tabindex="${isDisabled ? '-1' : '0'}"
      aria-pressed="${isSelected ? 'true' : 'false'}"
    >
      ${isSelected ? '<span class="pick-selected-ribbon">✓ เลือกแล้ว</span>' : ''}
      <div class="building-preview-svg">${getBuildingSVG(sb.id, uidPrefix + '_' + sb.id, 1, 1, 1)}</div>
      <h3>${sb.icon} ${sb.name}</h3>
      <div style="display:flex; justify-content:center; gap:5px; flex-wrap:wrap;">
        <span class="badge badge-amber">พิเศษ • 1 ชั้น</span>
        ${adv ? `<span class="badge badge-slate">${adv.icon} ${adv.name}</span>` : ''}
      </div>
      <ul class="building-stats-list">
        <li><span>ต้นทุน</span><strong class="${canAfford ? (sb.cost === 0 ? 'val-pos' : 'val-neu') : 'val-neg'}">${sbCostLabel}</strong></li>
        ${sb.capacity ? `<li><span>ความจุ</span><strong class="${sb.capacity > 0 ? 'val-pos' : 'val-neg'}">${engine.fmtSigned(sb.capacity)} คน</strong></li>` : ''}
        <li><span>อัตราเกิดถาวร</span><strong class="${(sb.growth || 0) > 0 ? 'val-pos' : (sb.growth || 0) < 0 ? 'val-neg' : 'val-neu'}">${engine.fmtSigned(sb.growth || 0)}</strong></li>
        <li><span>รายได้/รอบ</span><strong class="${(sb.income || 0) > 0 ? 'val-pos' : (sb.income || 0) < 0 ? 'val-neg' : 'val-neu'}">${engine.fmtSigned(sb.income || 0, '$')}/รอบ</strong></li>
        <li><span>CO2/รอบ</span><strong class="${(sb.co2 || 0) < 0 ? 'val-pos' : (sb.co2 || 0) > 0 ? 'val-neg' : 'val-neu'}">${engine.fmtSigned(sb.co2 || 0)}/รอบ</strong></li>
      </ul>
      <div class="pick-card-cta ${isDisabled ? 'cta-locked' : 'cta-ready-special'}">
        ${ctaText}
      </div>
    </div>
  `;
}

function renderPlacementStage(stage) {
  const s = engine.state;
  const selectedType = s.selectedBuilding;
  const selectedStats = selectedType ? engine.getBuildingStats(selectedType) : null;
  const cal = engine.getCalendarInfo();
  const canDemolish = engine.hasDemolishableBuildings();

  if (s.phase === 'SETUP') {
    const activeBonus = engine.getActiveBonusBuild();
    stage.innerHTML = `
      <div class="placement-stage-box">
        <div class="build-stage-header">
          <div>
            <h3 class="build-stage-title">${activeBonus ? `🎁 วางตึกโบนัส: ${activeBonus.label}` : '🏗️ เฟสเริ่มต้น: ก่อตั้งเมือง'}</h3>
            <p class="build-stage-sub">${
              activeBonus
                ? 'คลิกช่องว่างที่เรืองแสงบนกระดานเมืองเพื่อวางตึกโบนัสฟรีจากคุณสมบัติเริ่มต้นของคุณ'
                : 'วางตึกหลังแรกบนกระดาน 6×6 (<code>A1</code>–<code>F6</code>) เพื่อเริ่มรอบที่ 1'
            }</p>
          </div>
          <span class="badge badge-blue">${activeBonus ? 'ตึกโบนัสฟรี' : 'ข้ามเหตุการณ์เฟสเริ่ม'}</span>
        </div>
        ${
          selectedStats
            ? `
              <div class="active-placing-card">
                <div class="active-placing-svg">${getBuildingSVG(selectedType, 'placing_setup', selectedStats.tier || 1, selectedStats.maxFloors || 1, selectedStats.maxFloors || 1)}</div>
                <div class="active-placing-info">
                  <span class="badge badge-green" style="margin-bottom:4px;">${activeBonus ? '🎁 ตึกโบนัสฟรี' : '✓ เลือกตึกแล้ว'}</span>
                  <h4>${selectedStats.icon} ${selectedStats.name} (Tier ${selectedStats.tier})</h4>
                  <p>📍 คลิกช่องว่างที่เรืองแสงบน <strong>กระดานเมือง</strong> ทางซ้ายเพื่อวางตึก</p>
                </div>
              </div>
              ${
                activeBonus
                  ? ''
                  : `<button class="btn btn-outline" id="btn-stage-reopen-modal" type="button" style="width:100%; margin-top:10px;">
                       🔄 เปลี่ยนตึกที่จะสร้าง
                     </button>`
              }
            `
            : `
              <p style="margin:8px 0 12px; font-size:0.86rem; color:var(--text-muted);">กรุณาเลือกประเภทตึกที่ต้องการสร้างในหน้าต่างตัวเลือก</p>
              <button class="btn btn-primary" id="btn-stage-reopen-modal" type="button" style="width:100%;">
                🏗️ เปิดหน้าต่างเลือกตึก
              </button>
            `
        }
      </div>
    `;
  } else if (s.phase === 'HOUSING') {
    const cap = engine.getTotalCapacity();
    const deficit = Math.max(0, s.population - cap);
    const autoInfo =
      s.lastAutoFloorAdditions && s.lastAutoFloorAdditions.length > 0
        ? `<div class="auto-floor-notice" style="margin-bottom:10px;">
             ⬆️ ต่อเติมชั้นตึกเดิมให้อัตโนมัติแล้ว (ฟรี):
             <strong>${s.lastAutoFloorAdditions.map((a) => `${a.tileId} (${a.fromFloors}→${a.toFloors})`).join(', ')}</strong>
             แต่ความจุยังไม่พอ
           </div>`
        : '';

    stage.innerHTML = `
      <div class="placement-stage-box">
        ${autoInfo}
        <div class="build-stage-header">
          <div>
            <h3 class="build-stage-title">🏘️ เฟส 2: บังคับสร้างที่อยู่อาศัยเพิ่ม</h3>
            <p class="build-stage-sub">
              ประชากร <strong>${s.population.toLocaleString()}</strong> / ความจุ <strong>${cap.toLocaleString()}</strong> คน —
              ขาดอีก <strong class="val-neg">${deficit.toLocaleString()}</strong> คน
            </p>
          </div>
          <span class="badge badge-red">ขาด ${deficit.toLocaleString()} ที่นั่ง</span>
        </div>
        ${
          s.demolishMode
            ? `
              <div class="demolish-stage-notice">
                🧨 <strong>โหมดรื้อถอนตึก:</strong> คลิกตึกทั่วไปหรือตึก Eco บนกระดานเพื่อรื้อถอนและเปิดพื้นที่ว่าง
              </div>
              <button class="btn btn-ghost" id="btn-stage-exit-demolish" type="button" style="width:100%; margin-top:10px;">
                ✕ ยกเลิกรื้อถอน (กลับไปเลือกตึก)
              </button>
            `
            : selectedStats
            ? `
              <div class="active-placing-card">
                <div class="active-placing-svg">${getBuildingSVG(selectedType, 'placing_housing', selectedStats.tier || 1, selectedStats.maxFloors || 1, selectedStats.maxFloors || 1)}</div>
                <div class="active-placing-info">
                  <span class="badge badge-green" style="margin-bottom:4px;">✓ เลือกตึกแล้ว</span>
                  <h4>${selectedStats.icon} ${selectedStats.name} (Tier ${selectedStats.tier})</h4>
                  <p>📍 คลิกช่องว่างที่เรืองแสงบน <strong>กระดานเมือง</strong> เพื่อวางตึก</p>
                </div>
              </div>
              <div style="display:flex; gap:8px; margin-top:10px;">
                <button class="btn btn-outline" id="btn-stage-reopen-modal" type="button" style="flex:1;">
                  🔄 เปลี่ยนตึกที่จะสร้าง
                </button>
                ${
                  canDemolish
                    ? `<button class="btn btn-demolish-outline" id="btn-stage-enter-demolish" type="button">🧨 รื้อถอนตึก</button>`
                    : ''
                }
              </div>
            `
            : `
              <p style="margin:8px 0 12px; font-size:0.86rem; color:var(--text-muted);">กรุณาเลือกประเภทตึกในหน้าต่างตัวเลือกเพื่อนำไปวางเพิ่มความจุ</p>
              <button class="btn btn-primary" id="btn-stage-reopen-modal" type="button" style="width:100%;">
                🏘️ เปิดหน้าต่างเลือกตึก
              </button>
            `
        }
      </div>
    `;
  } else if (s.phase === 'SPECIAL_BUILD' && s.pendingForcedBuilding) {
    const sb = engine.getBuildingStats(s.pendingForcedBuilding);
    const approvalSummaryHtml = buildSpecialApprovalSummaryHtml(s, sb);

    stage.innerHTML = `
      <div class="event-card">
        ${approvalSummaryHtml}
        ${
          s.demolishMode
            ? `
              <div class="demolish-stage-notice" style="margin-top:12px;">
                🧨 <strong>โหมดรื้อถอนตึก:</strong> คลิกตึกบนกระดานเพื่อเปิดช่องว่างสำหรับวาง ${sb.icon} ${sb.name}
              </div>
              <button class="btn btn-ghost" id="btn-stage-exit-demolish" type="button" style="width:100%; margin-top:10px;">
                ✕ ยกเลิกรื้อถอน
              </button>
            `
            : selectedStats
            ? `
              <div class="forced-special-box" id="forced-special-card" style="margin-top:12px;">
                <div class="forced-special-top">
                  <span class="badge badge-amber">🏛️ กำลังเลือกจุดวางบนกระดาน</span>
                  <span class="badge badge-green">สร้างฟรี ($0) • 1 ชั้น</span>
                </div>
                <div class="forced-special-body">
                  <div class="forced-special-svg">${getBuildingSVG(sb.id, 'forced_stage_' + sb.id, 1, 1, 1)}</div>
                  <div class="forced-special-info">
                    <h4>${sb.icon} ${sb.name}</h4>
                    <p>${formatSpecialBuildingStatsText(sb)}</p>
                  </div>
                </div>
                <div class="forced-special-cta">
                  📍 คลิกช่องว่างที่เรืองแสงบน <strong>กระดานเมือง</strong> เพื่อวางตึกและจบเดือน${cal.monthName}
                </div>
              </div>
              <div style="display:flex; gap:8px; margin-top:10px;">
                <button class="btn btn-outline" id="btn-stage-reopen-modal" type="button" style="flex:1;">
                  🔍 เปิดหน้าต่างข้อมูลตึก
                </button>
                ${
                  canDemolish
                    ? `<button class="btn btn-demolish-outline" id="btn-stage-enter-demolish" type="button">🧨 รื้อถอนตึก</button>`
                    : ''
                }
              </div>
            `
            : `
              <p style="margin:12px 0 0; font-size:0.86rem; color:var(--text-muted);">กรุณากดเลือกสิ่งปลูกสร้างพิเศษในหน้าต่างเพื่อนำไปวางบนกระดานเมือง</p>
            `
        }
      </div>
    `;
  }

  const reopenBtn = document.getElementById('btn-stage-reopen-modal');
  if (reopenBtn) {
    reopenBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.clearSelectedBuilding();
      renderAll();
    });
  }
  const enterDemBtn = document.getElementById('btn-stage-enter-demolish');
  if (enterDemBtn) {
    enterDemBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.toggleDemolishMode(true);
      renderAll();
    });
  }
  const exitDemBtn = document.getElementById('btn-stage-exit-demolish');
  if (exitDemBtn) {
    exitDemBtn.addEventListener('click', () => {
      engine.toggleDemolishMode(false);
      renderAll();
    });
  }
}

function renderBuildModal() {
  const s = engine.state;
  const modalEl = document.getElementById('build-modal');
  const contentEl = document.getElementById('build-modal-content');
  if (!modalEl || !contentEl) return;

  if (!shouldShowBuildModal(s)) {
    closeModal('build-modal');
    return;
  }

  const mandatory = isMandatoryBuildPhase(s);
  const cap = engine.getTotalCapacity();
  const counts = engine.getBuildingCounts();
  const emptyCount = Math.max(0, s.tiles.length - counts.total);
  const isBoardFull = emptyCount === 0;

  const conv = engine.getBuildingStats('conventional');
  const eco = engine.getBuildingStats('eco');
  const nextEcoCost = eco.cost + eco.costIncrement;
  const canAffordEco = s.funds >= eco.cost;
  const convFloor1Cap = engine.getFloorCapacity('conventional', 1, conv.tier);
  const convMaxCap = engine.getBuildingTotalCapacity('conventional', conv.maxFloors, conv.tier);
  const ecoFloor1Cap = engine.getFloorCapacity('eco', 1, eco.tier);
  const ecoMaxCap = engine.getBuildingTotalCapacity('eco', eco.maxFloors, eco.tier);

  const statsBarHtml = `
    <div class="build-modal-stats-bar">
      <span class="badge badge-amber">💰 เงินทุน: ${s.funds < 0 ? `-$${Math.abs(s.funds).toLocaleString()}` : `$${s.funds.toLocaleString()}`}</span>
      <span class="badge ${(s.ecoTokens || 0) > 0 ? 'badge-teal' : 'badge-slate'}">🪙 Eco Token: ${s.ecoTokens || 0}</span>
      <span class="badge ${s.population > cap ? 'badge-red' : 'badge-slate'}">👥 ประชากร: ${s.population.toLocaleString()} / ความจุ ${cap.toLocaleString()}</span>
      <span class="badge badge-green">🌫️ CO2: ${s.co2.toLocaleString()}</span>
      <span class="badge ${isBoardFull ? 'badge-red' : 'badge-slate'}">🗺️ ช่องว่าง: ${emptyCount}/${s.tiles.length}</span>
    </div>
  `;

  const boardFullAlertHtml = isBoardFull
    ? `
      <div class="build-modal-full-alert">
        <div>
          <strong>🚨 พื้นที่กระดาน 6×6 เต็มทุกช่องแล้ว!</strong>
          <p>ต้องรื้อถอนตึกทั่วไปหรือตึก Eco เดิมอย่างน้อย 1 หลังก่อน จึงจะวางตึกใหม่ได้</p>
        </div>
        <button class="btn btn-danger" id="btn-modal-enter-demolish" type="button" ${
          !engine.hasDemolishableBuildings() ? 'disabled' : ''
        }>
          🧨 ไปรื้อถอนตึกบนกระดาน
        </button>
      </div>
    `
    : '';

  const standardPairCardsHtml = `
    <div class="building-compare build-pick-grid">
      <div
        class="building-option build-pick-card opt-conv ${isBoardFull ? 'locked' : ''}"
        data-pick-building="conventional"
        role="button"
        tabindex="${isBoardFull ? '-1' : '0'}"
      >
        <div class="building-preview-svg">${getBuildingSVG('conventional', 'modal_conv', conv.tier, conv.maxFloors, conv.maxFloors)}</div>
        <h3>${conv.icon} ${conv.name}</h3>
        <div style="text-align:center;">
          <span class="badge badge-slate">Tier ${conv.tier} • สูงสุด ${conv.maxFloors} ชั้น</span>
        </div>
        <ul class="building-stats-list">
          <li><span>ต้นทุน</span><strong class="val-pos">ฟรี ($0)</strong></li>
          <li><span>ความจุ</span><strong>+${convFloor1Cap}${conv.maxFloors > 1 ? ` (สูงสุด ${convMaxCap})` : ''} คน</strong></li>
          <li><span>รายได้/หลัง</span><strong class="val-pos">+$${conv.income}/รอบ</strong></li>
          <li><span>CO2/หลัง</span><strong class="${conv.co2 <= 0 ? 'val-pos' : 'val-neg'}">${conv.co2 >= 0 ? '+' : ''}${conv.co2}/รอบ</strong></li>
        </ul>
        <div class="pick-card-cta ${isBoardFull ? 'cta-locked' : 'cta-ready'}">
          ${isBoardFull ? '🚨 พื้นที่กระดานเต็ม' : 'เลือกตึกอุตสาหกรรม (ฟรี) → ไปเลือกจุดวาง'}
        </div>
      </div>

      <div
        class="building-option build-pick-card opt-eco ${!canAffordEco || isBoardFull ? 'locked' : ''}"
        data-pick-building="eco"
        role="button"
        tabindex="${canAffordEco && !isBoardFull ? '0' : '-1'}"
      >
        <div class="building-preview-svg">${getBuildingSVG('eco', 'modal_eco', eco.tier, eco.maxFloors, eco.maxFloors)}</div>
        <h3>${eco.icon} ${eco.name}</h3>
        <div style="text-align:center;">
          <span class="badge badge-green">Tier ${eco.tier} • สูงสุด ${eco.maxFloors} ชั้น</span>
        </div>
        <ul class="building-stats-list">
          <li><span>ต้นทุน</span><strong class="${canAffordEco ? 'val-neu' : 'val-neg'}">$${eco.cost.toLocaleString()} <small style="font-weight:500; opacity:0.78;">(ถัดไป $${nextEcoCost.toLocaleString()})</small></strong></li>
          <li><span>ความจุ</span><strong>+${ecoFloor1Cap}${eco.maxFloors > 1 ? ` (สูงสุด ${ecoMaxCap})` : ''} คน</strong></li>
          <li><span>รายได้/หลัง</span><strong class="val-pos">+$${eco.income}/รอบ</strong></li>
          <li><span>CO2/หลัง</span><strong class="val-pos">${eco.co2 >= 0 ? '+' : ''}${eco.co2}/รอบ</strong></li>
        </ul>
        <div class="pick-card-cta ${!canAffordEco || isBoardFull ? 'cta-locked' : 'cta-ready-eco'}">
          ${
            isBoardFull
              ? '🚨 พื้นที่กระดานเต็ม'
              : !canAffordEco
              ? `🔒 เงินไม่พอ ($${eco.cost.toLocaleString()})`
              : `เลือกตึก Eco ($${eco.cost.toLocaleString()}) → ไปเลือกจุดวาง`
          }
        </div>
      </div>
    </div>
  `;

  let modalInner = '';

  if (s.phase === 'SETUP') {
    modalInner = `
      <div class="modal-header">
        <div>
          <h2 id="build-modal-title">🏗️ เฟสเริ่มต้น: เลือกตึกก่อตั้งเมือง</h2>
          <p class="build-modal-sub">กดเลือกตึก Tier 1 ที่ต้องการสร้าง — หน้าต่างจะปิดเพื่อให้คุณคลิกเลือกช่องวางบนกระดานเมือง</p>
        </div>
        <span class="badge badge-amber">🔒 บังคับสร้างตึกแรก</span>
      </div>
      ${statsBarHtml}
      ${standardPairCardsHtml}
    `;
  } else if (s.phase === 'HOUSING') {
    const deficit = Math.max(0, s.population - cap);
    const autoInfo =
      s.lastAutoFloorAdditions && s.lastAutoFloorAdditions.length > 0
        ? `<div class="auto-floor-notice" style="margin-bottom:12px;">
             ⬆️ ต่อเติมชั้นตึกเดิมให้อัตโนมัติแล้ว (ฟรี):
             <strong>${s.lastAutoFloorAdditions.map((a) => `${a.tileId} (${a.fromFloors}→${a.toFloors})`).join(', ')}</strong>
             แต่ความจุยังไม่พอ
           </div>`
        : '';
    modalInner = `
      <div class="modal-header">
        <div>
          <h2 id="build-modal-title">🏘️ บังคับสร้างที่อยู่อาศัยเพิ่ม (ขาดอีก ${deficit.toLocaleString()} คน)</h2>
          <p class="build-modal-sub">ประชากรเกินความจุเมือง กดเลือกตึก Tier ${conv.tier} เพื่อนำไปวางบนกระดานเมืองทันที</p>
        </div>
        <span class="badge badge-red">🔒 บังคับสร้าง</span>
      </div>
      ${statsBarHtml}
      ${autoInfo}
      ${boardFullAlertHtml}
      ${standardPairCardsHtml}
    `;
  } else if (s.phase === 'SPECIAL_BUILD' && s.pendingForcedBuilding) {
    const sb = engine.getBuildingStats(s.pendingForcedBuilding);
    const approvalSummaryHtml = buildSpecialApprovalSummaryHtml(s, sb);
    modalInner = `
      <div class="modal-header">
        <div>
          <h2 id="build-modal-title">🏛️ บังคับสร้างสิ่งปลูกสร้างพิเศษทันที</h2>
          <p class="build-modal-sub">จากการอนุมัติข้อเสนอที่ปรึกษา กรุณากดเลือกสิ่งปลูกสร้างด้านล่างเพื่อไปเลือกช่องวางบนกระดาน</p>
        </div>
        <span class="badge badge-amber">🔒 บังคับสร้างทันที</span>
      </div>
      ${statsBarHtml}
      ${approvalSummaryHtml}
      ${boardFullAlertHtml}
      <div class="special-build-grid single-col" style="margin-top:12px;">
        ${buildSpecialBuildingCardHtml(
          sb,
          'modal_forced',
          false,
          true,
          isBoardFull,
          `✅ เลือก ${sb.icon} ${sb.name} (ฟรี) → ไปเลือกจุดวางบนกระดาน`
        )}
      </div>
    `;
  } else if (s.phase === 'ADVISOR' && s.optionalBuildMode) {
    const availSpecial = engine.getAvailableSpecialBuildings();
    modalInner = `
      <div class="modal-header">
        <div>
          <h2 id="build-modal-title">🏗️ สร้างสิ่งปลูกสร้างพิเศษ (ทางเลือก)</h2>
          <p class="build-modal-sub">เลือกสิ่งปลูกสร้างพิเศษที่ปลดล็อกแล้วเพื่อนำไปวางบนกระดานเมือง</p>
        </div>
        <button class="modal-close" id="btn-close-build-modal" type="button" aria-label="ปิด">✕</button>
      </div>
      ${statsBarHtml}
      ${boardFullAlertHtml}
      ${
        availSpecial.length > 0
          ? `<div class="build-section-title">🏛️ สิ่งปลูกสร้างพิเศษจากที่ปรึกษา (${availSpecial.length} แห่ง)</div>
             <div class="special-build-grid ${availSpecial.length === 1 ? 'single-col' : ''}">
               ${availSpecial
                 .map((sb) =>
                   buildSpecialBuildingCardHtml(
                     sb,
                     'modal_opt',
                     false,
                     s.funds >= sb.cost,
                     isBoardFull,
                     `เลือก ${sb.shortName || sb.name} (${sb.cost > 0 ? `$${sb.cost.toLocaleString()}` : 'ฟรี'}) → ไปเลือกจุดวาง`
                   )
                 )
                 .join('')}
             </div>`
          : '<p style="text-align:center; color:var(--text-muted); padding:16px 0;">ยังไม่มีสิ่งปลูกสร้างพิเศษที่ปลดล็อกรอสร้าง</p>'
      }
      <div style="display:flex; justify-content:flex-end; margin-top:14px;">
        <button class="btn btn-ghost" id="btn-cancel-build-modal" type="button">ปิดหน้าต่าง</button>
      </div>
    `;
  }

  contentEl.innerHTML = modalInner;
  modalEl.classList.toggle('modal-mandatory', mandatory);
  openModal('build-modal');

  contentEl.querySelectorAll('[data-pick-building]').forEach((cardEl) => {
    const pickType = cardEl.dataset.pickBuilding;
    const isLocked = cardEl.classList.contains('locked');
    cardEl.addEventListener('click', () => {
      if (isLocked) return;
      handleSelectBuildingOption(pickType);
    });
    cardEl.addEventListener('keydown', (e) => {
      if (isLocked) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSelectBuildingOption(pickType);
      }
    });
  });

  const modalDemolishBtn = document.getElementById('btn-modal-enter-demolish');
  if (modalDemolishBtn) {
    modalDemolishBtn.addEventListener('click', () => {
      highlightPickerAttention = false;
      engine.toggleDemolishMode(true);
      renderAll();
    });
  }

  const closeBuildBtn = document.getElementById('btn-close-build-modal');
  if (closeBuildBtn) {
    closeBuildBtn.addEventListener('click', () => tryCloseBuildModal());
  }
  const cancelBuildBtn = document.getElementById('btn-cancel-build-modal');
  if (cancelBuildBtn) {
    cancelBuildBtn.addEventListener('click', () => tryCloseBuildModal());
  }
}

// --- End-of-Game Summary Report + SVG History Chart ---

function buildHistoryChartSVG(history) {
  const W = 680;
  const H = 230;
  const padL = 52;
  const padR = 24;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const n = Math.max(2, history.length);
  const xOf = (i) => padL + (i / (n - 1)) * plotW;

  // CO2 uses fixed scale up to max(35000, maxCo2) so 25k/30k lines are crystal clear
  const maxCo2 = Math.max(35000, ...history.map((h) => h.co2));
  const maxFunds = Math.max(1000, ...history.map((h) => Math.max(0, h.funds)));
  const maxPop = Math.max(50, ...history.map((h) => h.population));

  const yCo2 = (v) => padT + plotH - (Math.max(0, v) / maxCo2) * plotH;
  const yFunds = (v) => padT + plotH - (Math.max(0, v) / maxFunds) * plotH;
  const yPop = (v) => padT + plotH - (Math.max(0, v) / maxPop) * plotH;

  const poly = (fn) => history.map((h, i) => `${xOf(i).toFixed(1)},${fn(h).toFixed(1)}`).join(' ');

  const y15k = yCo2(15000);
  const y25k = yCo2(25000);
  const y27k = yCo2(27000);

  const xLabels = history
    .map(
      (h, i) => `
      <text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#64748b" font-family="JetBrains Mono, monospace">
        ${h.label}
      </text>
    `
    )
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="กราฟประวัติศาสตร์โลก">
      <!-- Horizontal grid lines -->
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-opacity="0.5" />
      <line x1="${padL}" y1="${padT + plotH / 2}" x2="${W - padR}" y2="${padT + plotH / 2}" stroke="#cbd5e1" stroke-dasharray="3 3" stroke-opacity="0.5" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#94a3b8" />

      <!-- 15k, 25k & 27k CO2 Threshold Lines -->
      <line x1="${padL}" y1="${y15k.toFixed(1)}" x2="${W - padR}" y2="${y15k.toFixed(1)}" stroke="#f59e0b" stroke-width="1.2" stroke-dasharray="4 4" />
      <text x="${padL - 6}" y="${(y15k + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#d97706" font-weight="700">15k</text>

      <line x1="${padL}" y1="${y25k.toFixed(1)}" x2="${W - padR}" y2="${y25k.toFixed(1)}" stroke="#ea580c" stroke-width="1.4" stroke-dasharray="5 4" />
      <text x="${padL - 6}" y="${(y25k + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#ea580c" font-weight="700">25k</text>

      <line x1="${padL}" y1="${y27k.toFixed(1)}" x2="${W - padR}" y2="${y27k.toFixed(1)}" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="5 4" />
      <text x="${padL - 6}" y="${(y27k + 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#dc2626" font-weight="700">27k</text>

      <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" font-size="9.5" fill="#64748b">0</text>

      <!-- Data Lines -->
      <polyline fill="none" stroke="#ef4444" stroke-width="2.8" stroke-linejoin="round" points="${poly((h) => yCo2(h.co2))}" />
      <polyline fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-linejoin="round" points="${poly((h) => yFunds(h.funds))}" />
      <polyline fill="none" stroke="#10b981" stroke-width="2.4" stroke-linejoin="round" points="${poly((h) => yPop(h.population))}" />

      <!-- Data Points -->
      ${history
        .map(
          (h, i) => `
          <circle cx="${xOf(i).toFixed(1)}" cy="${yCo2(h.co2).toFixed(1)}" r="3.2" fill="#ef4444" />
          <circle cx="${xOf(i).toFixed(1)}" cy="${yFunds(h.funds).toFixed(1)}" r="2.8" fill="#f59e0b" />
          <circle cx="${xOf(i).toFixed(1)}" cy="${yPop(h.population).toFixed(1)}" r="2.8" fill="#10b981" />
        `
        )
        .join('')}

      ${xLabels}
    </svg>
  `;
}

function renderReportModal() {
  const s = engine.state;
  const isFinished = s.gameOver;
  const counts = engine.getBuildingCounts();
  const stdFloors = counts.standardFloors ?? counts.totalFloors;
  const ecoPct = stdFloors > 0 ? Math.round((counts.ecoFloors / stdFloors) * 100) : 0;
  const peakPop = engine.getPeakPopulation();
  const peakCityLevel = engine.getPeakCityLevel();
  const currentCityLevel = engine.getCityLevel();
  const displayLevel = isFinished ? peakCityLevel : currentCityLevel;
  const durationText = s.round === 0 ? 'เฟสก่อตั้งเมือง' : engine.formatDuration(s.round);

  const chartHistory = s.history.slice();
  if (!isFinished) {
    const lastHist = chartHistory[chartHistory.length - 1];
    if (!lastHist || lastHist.round !== s.round) {
      chartHistory.push({
        round: s.round,
        label: engine.getCalendarInfo().shortLabel,
        population: s.population,
        funds: s.funds,
        co2: s.co2,
        effectiveGrowth: engine.getEffectiveGrowthRate(),
      });
    } else if (s.round === 0) {
      chartHistory[chartHistory.length - 1] = {
        ...lastHist,
        population: s.population,
        funds: s.funds,
        co2: s.co2,
        effectiveGrowth: engine.getEffectiveGrowthRate(),
      };
    }
  }

  const titleEl = document.getElementById('report-modal-title');
  if (titleEl) {
    titleEl.textContent = isFinished ? '📊 รายงานสรุปผลการบริหารเมือง' : '📊 สรุปผลสถานการณ์เมืองปัจจุบัน';
  }

  const inspectBtn = document.getElementById('btn-inspect-board');
  const playAgainBtn = document.getElementById('btn-play-again');
  if (inspectBtn) {
    inspectBtn.textContent = isFinished ? 'ดูผังเมือง' : 'กลับไปเล่นต่อ';
    inspectBtn.classList.toggle('btn-primary', !isFinished);
    inspectBtn.classList.toggle('btn-ghost', isFinished);
  }
  if (playAgainBtn) {
    playAgainBtn.style.display = isFinished ? '' : 'none';
  }

  const statusBadgeClass = !isFinished ? 'badge-blue' : s.victory ? 'badge-green' : 'badge-red';
  const statusBadgeText = !isFinished
    ? s.round === 0
      ? '📍 กำลังดำเนินการ • เฟสก่อตั้งเมือง'
      : `📍 กำลังดำเนินการ • ${engine.getCalendarInfo().fullLabel}`
    : s.victory
      ? `🏆 อยู่รอดได้ ${durationText}`
      : `💀 จบเกมใน ${engine.getCalendarInfo().fullLabel}`;

  const emblemBg = !isFinished
    ? 'linear-gradient(135deg, #0284c7, #10b981)'
    : s.victory
      ? 'linear-gradient(135deg, #059669, #10b981)'
      : 'linear-gradient(135deg, #dc2626, #b91c1c)';

  const bannerHeadline = isFinished
    ? s.victory
      ? `บริหารเมืองสำเร็จ — ${peakCityLevel.name}`
      : `จบเกม — ระดับเมืองสูงสุด: ${peakCityLevel.name}`
    : `${currentCityLevel.name} (Tier ${currentCityLevel.tier})`;

  const bannerSubtext = isFinished
    ? s.defeatReason
      ? s.defeatReason.text
      : `พัฒนาเมืองต่อเนื่องได้นาน ${durationText} (${s.round} รอบ) และมีประชากรสูงสุด ${peakPop.toLocaleString()} คน`
    : `ผ่านไปแล้ว ${durationText}${s.round > 0 ? ` (${s.round} รอบ)` : ''} • ประชากรสูงสุดที่ทำได้ ${peakPop.toLocaleString()} คน`;

  document.getElementById('report-content').innerHTML = `
    <div class="rank-banner">
      <div class="rank-medal" style="background:${emblemBg};">${displayLevel.icon}</div>
      <div>
        <div class="badge ${statusBadgeClass}" style="margin-bottom:6px;">
          ${statusBadgeText}
        </div>
        <h3 style="margin:0 0 4px;">${bannerHeadline}</h3>
        <p style="margin:0; font-size:0.86rem; color:var(--text-muted);">${bannerSubtext}</p>
      </div>
    </div>

    <div class="report-kpi-grid">
      <div class="yield-item">
        <div class="yield-item-label">⏱️ เวลาที่ทำได้</div>
        <div class="yield-item-val">${durationText}</div>
        <div class="report-kpi-sub">${s.round > 0 ? `${s.round} รอบ` : 'ยังไม่เริ่มรอบที่ 1'}</div>
      </div>
      <div class="yield-item">
        <div class="yield-item-label">👥 ประชากรสูงสุด</div>
        <div class="yield-item-val">${peakPop.toLocaleString()} คน</div>
        <div class="report-kpi-sub">${isFinished ? `สุดท้าย ${s.population.toLocaleString()} คน` : `ปัจจุบัน ${s.population.toLocaleString()} คน`}</div>
      </div>
      <div class="yield-item">
        <div class="yield-item-label">🏙️ ระดับเมืองสูงสุด</div>
        <div class="yield-item-val">${peakCityLevel.icon} ${peakCityLevel.name}</div>
        <div class="report-kpi-sub">Tier ${peakCityLevel.tier}</div>
      </div>
      <div class="yield-item">
        <div class="yield-item-label">💰 เงินทุนคงเหลือ</div>
        <div class="yield-item-val ${s.funds < 0 ? 'val-neg' : ''}">${s.funds < 0 ? `-$${Math.abs(s.funds).toLocaleString()}` : `$${s.funds.toLocaleString()}`}</div>
      </div>
      <div class="yield-item">
        <div class="yield-item-label">🌫️ ${isFinished ? 'CO2 สุดท้าย' : 'CO2 ปัจจุบัน'}</div>
        <div class="yield-item-val ${s.co2 >= 27000 ? 'val-neg' : 'val-pos'}">${s.co2.toLocaleString()}</div>
      </div>
      <div class="yield-item">
        <div class="yield-item-label">🌿 สัดส่วนตึก Eco</div>
        <div class="yield-item-val">${ecoPct}%</div>
        <div class="report-kpi-sub">${counts.eco} Eco / ${counts.conventional} อุตสาหกรรม</div>
      </div>
    </div>

    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px; font-size:0.83rem;">
      <span class="badge badge-slate">🏭 ตึกอุตสาหกรรม: ${counts.conventional} หลัง (${counts.conventionalFloors} ชั้น)</span>
      <span class="badge badge-green">🌿 ตึก Eco: ${counts.eco} หลัง (${counts.ecoFloors} ชั้น • ${ecoPct}%)</span>
      ${counts.special > 0 ? `<span class="badge badge-amber">🏛️ ตึกพิเศษ: ${counts.special} แห่ง</span>` : ''}
      <span class="badge ${s.hasClimateScar ? 'badge-red' : 'badge-green'}">
        ${s.hasClimateScar ? '☢️ เคยผ่านจุดวิกฤต 27,000' : '✨ ไม่เคยแตะจุดวิกฤต 27,000'}
      </span>
      <span class="badge badge-blue">🔬 เทคโนโลยี: ${s.unlockedTechs.length}/3</span>
    </div>

    <div class="chart-box">
      <div class="chart-header">
        <span>📈 กราฟประวัติศาสตร์โลก (SVG Multi-Series)</span>
        <div class="chart-legend">
          <span><span class="legend-dot" style="background:#ef4444;"></span>CO2 (สเกลจริง)</span>
          <span><span class="legend-dot" style="background:#f59e0b;"></span>เงินทุน (สเกลสัมพัทธ์)</span>
          <span><span class="legend-dot" style="background:#10b981;"></span>ประชากร (สเกลสัมพัทธ์)</span>
        </div>
      </div>
      ${buildHistoryChartSVG(chartHistory)}
    </div>
  `;
}

function renderPreGameModal() {
  const modal = document.getElementById('pregame-modal');
  const content = document.getElementById('pregame-modal-content');
  if (!modal || !content) return;

  const s = engine.state;
  if (!s || s.phase !== 'PRE_GAME') {
    closeModal('pregame-modal');
    return;
  }

  const startingPolicies = POLICY_CARDS.filter((p) => p.startingEligible);
  const selectedPolicy = startingPolicies.find((p) => p.id === preGameSelection.policyId);
  const needsTech = Boolean(selectedPolicy && selectedPolicy.effects && selectedPolicy.effects.unlockTechChoice);
  const isReady = Boolean(
    preGameSelection.presidentId &&
      preGameSelection.traitId &&
      preGameSelection.policyId &&
      (!needsTech || preGameSelection.techId)
  );

  content.innerHTML = `
    <div class="modal-header" style="margin-bottom:12px;">
      <div>
        <h2 id="pregame-modal-title" style="margin:0;">🏛️ ตั้งรัฐบาลก่อนเริ่มเกม (Pre-Game Setup)</h2>
        <p style="margin:4px 0 0; font-size:0.84rem; color:var(--text-muted);">
          เลือกประธานาธิบดี 1 คน, คุณสมบัติเริ่มต้น 1 อย่าง และนโยบายเริ่มต้น 1 ใบ (วางลงช่องนโยบายทันที มีผลทุกรอบ) ก่อนลงมือก่อตั้งเมือง
        </p>
      </div>
      <button class="btn btn-ghost btn-banner-sm" id="btn-pregame-back-home" type="button">← หน้าแรก</button>
    </div>

    <!-- Step 1: President -->
    <div class="pregame-section">
      <div class="pregame-section-title">
        <span>1. เลือกประธานาธิบดี (President)</span>
        <span class="badge ${preGameSelection.presidentId ? 'badge-green' : 'badge-slate'}">
          ${preGameSelection.presidentId ? `เลือกแล้ว: ${PRESIDENTS[preGameSelection.presidentId].name}` : 'เลือก 1 คน'}
        </span>
      </div>
      <div class="pregame-grid pregame-grid-4">
        ${Object.values(PRESIDENTS)
          .map((p) => {
            const active = preGameSelection.presidentId === p.id;
            return `
              <button
                class="pregame-card ${active ? 'selected' : ''}"
                data-pick-president="${p.id}"
                type="button"
              >
                <div class="pregame-card-head">
                  <span class="pregame-avatar">${p.icon}</span>
                  <div>
                    <div class="pregame-name">${p.name}</div>
                    <div class="pregame-sub">${p.factionLabel}</div>
                  </div>
                </div>
                <div class="pregame-pros">✅ <strong>ความสามารถพิเศษ:</strong> ${p.strengthDesc}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    </div>

    <!-- Step 2: Starting Trait -->
    <div class="pregame-section">
      <div class="pregame-section-title">
        <span>2. เลือกคุณสมบัติเริ่มต้น (Starting Trait)</span>
        <span class="badge ${preGameSelection.traitId ? 'badge-green' : 'badge-slate'}">
          ${preGameSelection.traitId ? `เลือกแล้ว: ${STARTING_TRAITS[preGameSelection.traitId].name}` : 'เลือก 1 อย่าง'}
        </span>
      </div>
      <div class="pregame-grid pregame-grid-3">
        ${Object.values(STARTING_TRAITS)
          .map((t) => {
            const active = preGameSelection.traitId === t.id;
            return `
              <button
                class="pregame-card pregame-card-compact ${active ? 'selected' : ''}"
                data-pick-trait="${t.id}"
                type="button"
              >
                <div class="pregame-card-head">
                  <span class="pregame-icon-sm">${t.icon}</span>
                  <div class="pregame-name">${t.name}</div>
                </div>
                <div class="pregame-desc">${t.summary}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    </div>

    <!-- Step 3: Starting Policy (Free) -->
    <div class="pregame-section">
      <div class="pregame-section-title">
        <span>3. เลือกนโยบายเริ่มต้น (วางลงช่องนโยบายฟรี)</span>
        <span class="badge ${preGameSelection.policyId ? 'badge-green' : 'badge-slate'}">
          ${selectedPolicy ? `เลือกแล้ว: ${selectedPolicy.name}` : 'เลือก 1 ใบ'}
        </span>
      </div>
      <div class="pregame-grid pregame-grid-3">
        ${startingPolicies
          .map((p) => {
            const active = preGameSelection.policyId === p.id;
            return `
              <button
                class="pregame-card pregame-card-compact ${active ? 'selected' : ''}"
                data-pick-policy="${p.id}"
                type="button"
              >
                <div class="pregame-card-head">
                  <span class="pregame-icon-sm">${p.icon}</span>
                  <div>
                    <div class="pregame-name">${p.name}</div>
                    <div class="pregame-sub">${p.factionLabel} • เปิดใช้ $0 • ผลทุกรอบ</div>
                  </div>
                </div>
                <div class="pregame-desc">${p.effectSummary}</div>
              </button>
            `;
          })
          .join('')}
      </div>
      ${
        needsTech
          ? `
            <div class="pregame-tech-picker">
              <div class="pregame-tech-label">⚡ เลือกเทคโนโลยีถาวรที่จะปลดล็อกฟรีทันที:</div>
              <div class="pregame-grid pregame-grid-3">
                ${Object.values(TECH_UPGRADES)
                  .map((tech) => {
                    const active = preGameSelection.techId === tech.id;
                    return `
                      <button
                        class="pregame-card pregame-card-compact ${active ? 'selected' : ''}"
                        data-pick-tech="${tech.id}"
                        type="button"
                      >
                        <div class="pregame-name">${tech.icon} ${tech.shortName}</div>
                        <div class="pregame-desc">${tech.description}</div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
          : ''
      }
    </div>

    <div class="pregame-footer">
      <div class="pregame-summary-hint">
        ${
          isReady
            ? `พร้อมแล้ว! <strong>${PRESIDENTS[preGameSelection.presidentId].icon} ${PRESIDENTS[preGameSelection.presidentId].name}</strong> + <strong>${STARTING_TRAITS[preGameSelection.traitId].icon} ${STARTING_TRAITS[preGameSelection.traitId].name}</strong> + <strong>${selectedPolicy.icon} ${selectedPolicy.name}</strong>`
            : 'กรุณาเลือกให้ครบทั้ง 3 หัวข้อเพื่อเริ่มก่อตั้งเมือง'
        }
      </div>
      <button class="btn btn-primary btn-lg" id="btn-confirm-pregame" type="button" ${!isReady ? 'disabled' : ''}>
        🚀 ยืนยันและเริ่มก่อตั้งเมือง
      </button>
    </div>
  `;

  content.querySelectorAll('[data-pick-president]').forEach((btn) => {
    btn.addEventListener('click', () => {
      preGameSelection.presidentId = btn.dataset.pickPresident;
      renderPreGameModal();
    });
  });
  content.querySelectorAll('[data-pick-trait]').forEach((btn) => {
    btn.addEventListener('click', () => {
      preGameSelection.traitId = btn.dataset.pickTrait;
      renderPreGameModal();
    });
  });
  content.querySelectorAll('[data-pick-policy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      preGameSelection.policyId = btn.dataset.pickPolicy;
      renderPreGameModal();
    });
  });
  content.querySelectorAll('[data-pick-tech]').forEach((btn) => {
    btn.addEventListener('click', () => {
      preGameSelection.techId = btn.dataset.pickTech;
      renderPreGameModal();
    });
  });

  const backHomeBtn = document.getElementById('btn-pregame-back-home');
  if (backHomeBtn) {
    backHomeBtn.addEventListener('click', () => {
      showStartScreen();
    });
  }

  const confirmBtn = document.getElementById('btn-confirm-pregame');
  if (confirmBtn) {
    confirmBtn.addEventListener('click', () => {
      if (!isReady) return;
      const res = engine.confirmPreGameSetup(
        preGameSelection.presidentId,
        preGameSelection.traitId,
        preGameSelection.policyId,
        preGameSelection.techId
      );
      if (res.ok) {
        closeModal('pregame-modal');
        renderAll();
      }
    });
  }

  openModal('pregame-modal');
}

function renderEmergencyLoanModal() {
  const s = engine.state;
  const modal = document.getElementById('emergency-loan-modal');
  const content = document.getElementById('emergency-loan-content');
  if (!modal || !content) return;

  if (!s || s.gameOver || s.phase !== 'EMERGENCY_LOAN' || !s.pendingEmergencyLoanOffer) {
    closeModal('emergency-loan-modal');
    return;
  }

  const offer = s.pendingEmergencyLoanOffer;
  const deficitText = `-$${Math.abs(offer.deficitFunds).toLocaleString()}`;
  const afterText = `$${offer.fundsAfterLoan.toLocaleString()}`;
  const loanNum = offer.loanNumber || 1;
  const maxLoans = offer.maxLoans || EMERGENCY_LOAN_CONFIG.maxLoansPerGame;
  const isLastChance = loanNum >= maxLoans;

  content.innerHTML = `
    <div class="loan-offer-alert">
      <div class="loan-offer-icon">🏦</div>
      <div>
        <div class="loan-offer-heading">คลังหลวงขาดสภาพคล่อง! ข้อเสนอเงินกู้ฉุกเฉิน (ครั้งที่ ${loanNum}/${maxLoans}${isLastChance ? ' • ครั้งสุดท้าย!' : ''})</div>
        <div class="loan-offer-sub">
          เงินทุนของคุณลดลงต่ำกว่า $0 หากปฏิเสธข้อเสนอนี้ องค์กรบริหารโลกจะเข้าสู่ภาวะล้มละลายทันที
        </div>
      </div>
    </div>

    <div class="loan-offer-grid">
      <div class="loan-offer-metric">
        <div class="loan-metric-label">เงินทุนปัจจุบัน</div>
        <div class="loan-metric-val val-neg">${deficitText}</div>
      </div>
      <div class="loan-offer-metric metric-highlight">
        <div class="loan-metric-label">วงเงินกู้ฉุกเฉิน</div>
        <div class="loan-metric-val val-pos">+$${offer.principal.toLocaleString()}</div>
      </div>
      <div class="loan-offer-metric">
        <div class="loan-metric-label">เงินทุนหลังรับกู้</div>
        <div class="loan-metric-val val-pos">${afterText}</div>
      </div>
      <div class="loan-offer-metric">
        <div class="loan-metric-label">ดอกเบี้ยคงที่</div>
        <div class="loan-metric-val val-neg">-$${offer.interestPerMonth.toLocaleString()} / เดือน</div>
      </div>
    </div>

    <ul class="loan-offer-terms">
      <li>ได้รับเงินทุนฉุกเฉินทันที <strong>+$${offer.principal.toLocaleString()}</strong> เพื่อพยุงคลังและดำเนินเกมต่อได้ทันที (จำกัดสูงสุด <strong>${maxLoans} ครั้งต่อเกม</strong>)</li>
      <li>ระบบจะหักดอกเบี้ยคงที่ <strong>-$${offer.interestPerMonth.toLocaleString()} ทุกเดือน</strong> ในเฟสเหตุการณ์จนกว่าจะชำระเงินต้นคืนครบ</li>
      <li>เมื่อมีเงินทุนอย่างน้อย <strong>$${offer.principal.toLocaleString()}</strong> สามารถกดปุ่ม <strong>“💸 จ่ายหนี้ $${offer.principal.toLocaleString()}”</strong> ที่การ์ดเงินทุนได้ทันทีเพื่อปิดหนี้</li>
      <li><strong>คำเตือน:</strong> ระหว่างที่ยังมีหนี้ฉุกเฉินค้างชำระ หรือเมื่อใช้สิทธิ์ครบ ${maxLoans} ครั้งแล้ว หากเงินทุนติดลบ (&lt; $0) จะถือว่า<strong>ล้มละลายทันที</strong></li>
    </ul>

    <div class="loan-offer-actions">
      <button class="btn btn-danger" id="btn-decline-emergency-loan" type="button">
        💀 ปฏิเสธ (ยอมล้มละลาย)
      </button>
      <button class="btn btn-primary btn-lg" id="btn-accept-emergency-loan" type="button">
        🏦 ยอมรับเงินกู้ฉุกเฉิน (+$${offer.principal.toLocaleString()})
      </button>
    </div>
  `;

  document.getElementById('btn-accept-emergency-loan').addEventListener('click', () => {
    const res = engine.acceptEmergencyLoan();
    if (res && res.ok) {
      closeModal('emergency-loan-modal');
      renderAll();
    }
  });

  document.getElementById('btn-decline-emergency-loan').addEventListener('click', () => {
    const res = engine.declineEmergencyLoan();
    if (res && res.ok) {
      closeModal('emergency-loan-modal');
      renderAll();
    }
  });

  openModal('emergency-loan-modal');
}

// --- Start / Title Screen & Best Record ---

function loadBestRecord() {
  try {
    const raw = window.localStorage.getItem(BEST_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    return null;
  }
}

function updateBestRecordFromEngine() {
  const s = engine.state;
  if (!s || s.round <= 0) return;
  try {
    const prev = loadBestRecord() || {
      bestRounds: 0,
      bestPop: 0,
      bestCityName: '',
      bestCityIcon: '',
    };
    const peakPop = engine.getPeakPopulation();
    const peakCity = engine.getPeakCityLevel();
    const next = {
      bestRounds: Math.max(prev.bestRounds || 0, s.round || 0),
      bestPop: Math.max(prev.bestPop || 0, peakPop || 0),
      bestCityName: peakPop >= (prev.bestPop || 0) ? peakCity.name : prev.bestCityName,
      bestCityIcon: peakPop >= (prev.bestPop || 0) ? peakCity.icon : prev.bestCityIcon,
    };
    if (
      next.bestRounds !== prev.bestRounds ||
      next.bestPop !== prev.bestPop ||
      next.bestCityName !== prev.bestCityName
    ) {
      window.localStorage.setItem(BEST_RECORD_KEY, JSON.stringify(next));
    }
  } catch (err) {
    // Ignore storage errors (private browsing / disabled storage)
  }
}

function renderStartDiorama() {
  const grid = document.getElementById('start-diorama-grid');
  if (!grid) return;

  const previewTiles = [
    { coord: 'A1', type: 'eco', tier: 2, floors: 4, maxFloors: 6, tag: '🌿 Eco T2', cls: 'tile-eco', title: 'ตึก Eco Tier 2 (4 ชั้น)' },
    { coord: 'B1', type: 'sb_city_park', tier: 1, floors: 1, maxFloors: 1, tag: '🌳 สวนกลางเมือง', cls: 'tile-special-citizen', title: 'สวนสาธารณะกลางเมือง (สิ่งปลูกสร้างพิเศษ)' },
    { coord: 'C1', type: 'conventional', tier: 2, floors: 5, maxFloors: 7, tag: '🏭 อุตฯ T2', cls: 'tile-conventional', title: 'ตึกอุตสาหกรรม Tier 2 (5 ชั้น)' },
    { coord: 'A2', type: 'sb_wind_farm', tier: 1, floors: 1, maxFloors: 1, tag: '🌀 กังหันลม', cls: 'tile-special-scientist', title: 'ฟาร์มกังหันลมผลิตไฟฟ้า (สิ่งปลูกสร้างพิเศษ)' },
    { coord: 'B2', type: 'eco', tier: 3, floors: 7, maxFloors: 9, tag: '🌿 Eco T3', cls: 'tile-eco', title: 'ตึก Eco Tier 3 (7 ชั้น)' },
    { coord: 'C2', type: 'sb_special_econ_zone', tier: 1, floors: 1, maxFloors: 1, tag: '🏢 เขตเศรษฐกิจ', cls: 'tile-special-investor', title: 'เขตเศรษฐกิจพิเศษ (สิ่งปลูกสร้างพิเศษ)' },
    { coord: 'A3', type: 'conventional', tier: 1, floors: 2, maxFloors: 2, tag: '🏭 อุตฯ T1', cls: 'tile-conventional', title: 'ตึกอุตสาหกรรม Tier 1 (2 ชั้น)' },
    { coord: 'B3', type: null, tag: 'พร้อมสร้าง', cls: 'tile-empty-preview', title: 'พื้นที่ว่างสำหรับขยายเมือง' },
    { coord: 'C3', type: 'sb_dac_plant', tier: 1, floors: 1, maxFloors: 1, tag: '🌬️ ดักจับ CO2', cls: 'tile-special-scientist', title: 'โรงงานดักจับคาร์บอน DAC (สิ่งปลูกสร้างพิเศษ)' },
  ];

  grid.innerHTML = previewTiles
    .map((tile, idx) => {
      if (!tile.type) {
        return `
          <div class="start-diorama-tile ${tile.cls}" title="${tile.title}">
            <span class="tile-coord">${tile.coord}</span>
            <span class="tile-empty-plus" style="opacity:0.75; color:#059669; font-weight:700;">+</span>
            <span class="start-diorama-tag" style="color:var(--text-muted);">${tile.tag}</span>
          </div>
        `;
      }
      return `
        <div class="start-diorama-tile ${tile.cls}" title="${tile.title}">
          <span class="tile-coord">${tile.coord}</span>
          ${getBuildingSVG(tile.type, `start_${idx}`, tile.tier, tile.floors, tile.maxFloors)}
          <span class="start-diorama-tag">${tile.tag}</span>
        </div>
      `;
    })
    .join('');
}

function setStartPreviewSeason(seasonId) {
  const validSeason = (typeof SEASONS !== 'undefined' ? SEASONS : []).find((item) => item.id === seasonId);
  startPreviewSeason = validSeason ? validSeason.id : 'spring';

  if (isOnStartScreen) {
    document.body.setAttribute('data-weather', 'clean');
    document.body.setAttribute('data-season', startPreviewSeason);
  }

  document.querySelectorAll('[data-preview-season]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.previewSeason === startPreviewSeason);
  });

  const tagEl = document.getElementById('start-diorama-season-tag');
  if (tagEl && validSeason) {
    tagEl.textContent = `${validSeason.icon} ${validSeason.name} • ท้องฟ้าแจ่มใส`;
  }
}

function updateStartScreenUI() {
  const s = engine.state;
  const hasActiveGame = Boolean(s && !s.gameOver && s.phase !== 'PRE_GAME');

  const resumeBanner = document.getElementById('start-resume-banner');
  const resumeText = document.getElementById('start-resume-text');
  const resumeBtn = document.getElementById('btn-resume-game');
  const startBtn = document.getElementById('btn-start-game');

  if (hasActiveGame) {
    const cal = engine.getCalendarInfo();
    const cityLevel = engine.getCityLevel();
    if (resumeBanner && resumeText) {
      resumeBanner.style.display = 'inline-flex';
      resumeText.textContent = `กำลังเล่นอยู่: ${cal.fullLabel} • ${cityLevel.icon} ${cityLevel.name} (ประชากร ${s.population.toLocaleString()} คน)`;
    }
    if (resumeBtn) {
      resumeBtn.style.display = 'inline-flex';
    }
    if (startBtn) {
      startBtn.className = 'btn btn-outline btn-lg';
      startBtn.textContent = '🔄 เริ่มเกมใหม่';
    }
  } else {
    if (resumeBanner) resumeBanner.style.display = 'none';
    if (resumeBtn) resumeBtn.style.display = 'none';
    if (startBtn) {
      startBtn.className = 'btn btn-primary btn-start-hero';
      startBtn.textContent = '🚀 เริ่มเกม';
    }
  }

  const recordEl = document.getElementById('start-best-record');
  if (recordEl) {
    const best = loadBestRecord();
    if (best && best.bestRounds > 0) {
      recordEl.style.display = 'inline-flex';
      recordEl.innerHTML = `
        <span>🏆 สถิติสูงสุดของคุณ:</span>
        <strong>อยู่รอด ${engine.formatDuration(best.bestRounds)}</strong>
        <span>•</span>
        <strong>ประชากรสูงสุด ${(best.bestPop || 0).toLocaleString()} คน</strong>
        ${best.bestCityName ? `<span>(${best.bestCityIcon || '🏙️'} ${best.bestCityName})</span>` : ''}
      `;
    } else {
      recordEl.style.display = 'none';
    }
  }
}

function showStartScreen() {
  isOnStartScreen = true;
  closeModal('pregame-modal');
  closeModal('build-modal');
  closeModal('report-modal');
  closeModal('emergency-loan-modal');
  document.body.classList.add('on-start-screen');
  setStartPreviewSeason(startPreviewSeason);
  updateStartScreenUI();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function hideStartScreen() {
  isOnStartScreen = false;
  document.body.classList.remove('on-start-screen');
}

function resumeExistingGame() {
  if (!engine.state || engine.state.gameOver || engine.state.phase === 'PRE_GAME') {
    startNewGame('standard');
    return;
  }
  hideStartScreen();
  renderAll();
}

// --- Bootstrap & Event Listeners ---

function startNewGame(presetId = 'standard') {
  hideStartScreen();
  highlightPickerAttention = false;
  preGameSelection = {
    presidentId: null,
    traitId: null,
    policyId: null,
    techId: 'smartGrid',
  };
  delete document.getElementById('report-modal').dataset.shownForGame;
  engine.initGame(presetId);
  closeModal('report-modal');
  closeModal('emergency-loan-modal');
  renderAll();
}

document.addEventListener('DOMContentLoaded', () => {
  // Start Screen controls
  const startGameBtn = document.getElementById('btn-start-game');
  if (startGameBtn) {
    startGameBtn.addEventListener('click', () => startNewGame('standard'));
  }
  const resumeGameBtn = document.getElementById('btn-resume-game');
  if (resumeGameBtn) {
    resumeGameBtn.addEventListener('click', () => resumeExistingGame());
  }
  const startGuideBtn = document.getElementById('btn-start-guide');
  if (startGuideBtn) {
    startGuideBtn.addEventListener('click', () => openModal('guide-modal'));
  }
  const backHomeBtn = document.getElementById('btn-back-home');
  if (backHomeBtn) {
    backHomeBtn.addEventListener('click', () => showStartScreen());
  }
  document.querySelectorAll('[data-preview-season]').forEach((btn) => {
    btn.addEventListener('click', () => setStartPreviewSeason(btn.dataset.previewSeason));
  });

  // Restart & Summary buttons
  document.getElementById('btn-open-preset').addEventListener('click', () => startNewGame('standard'));
  document.getElementById('btn-finish-game').addEventListener('click', () => {
    renderReportModal();
    openModal('report-modal');
  });

  // Guide modal buttons
  document.getElementById('btn-open-guide').addEventListener('click', () => openModal('guide-modal'));
  document.getElementById('btn-close-guide').addEventListener('click', () => closeModal('guide-modal'));
  document.getElementById('btn-ok-guide').addEventListener('click', () => closeModal('guide-modal'));

  // Report modal buttons
  document.getElementById('btn-close-report').addEventListener('click', () => closeModal('report-modal'));
  document.getElementById('btn-inspect-board').addEventListener('click', () => closeModal('report-modal'));
  document.getElementById('btn-play-again').addEventListener('click', () => {
    startNewGame('standard');
  });

  // Backdrop click to close modals (build-modal blocks close when mandatory)
  ['guide-modal', 'report-modal'].forEach((id) => {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target.id === id) closeModal(id);
    });
  });
  document.getElementById('build-modal').addEventListener('click', (e) => {
    if (e.target.id === 'build-modal') {
      tryCloseBuildModal();
    }
  });

  // Escape key to cancel building selection / optional build mode / open modals
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.getElementById('guide-modal').classList.contains('open')) {
      closeModal('guide-modal');
      return;
    }
    if (document.getElementById('report-modal').classList.contains('open')) {
      closeModal('report-modal');
      return;
    }
    if (document.getElementById('build-modal').classList.contains('open')) {
      tryCloseBuildModal();
      return;
    }
    if (engine.state && engine.state.demolishMode) {
      engine.toggleDemolishMode(false);
      renderAll();
    } else if (engine.state && engine.state.selectedBuilding) {
      highlightPickerAttention = false;
      engine.clearSelectedBuilding();
      renderAll();
    } else if (engine.state && engine.state.phase === 'ADVISOR' && engine.state.optionalBuildMode) {
      highlightPickerAttention = false;
      engine.toggleOptionalBuildMode(false);
      renderAll();
    }
  });

  // Render Start / Title Screen before starting a game
  renderStartDiorama();
  showStartScreen();
});
