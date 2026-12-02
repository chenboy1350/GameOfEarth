/**
 * Game of Earth (Board Game Edition)
 * Core Engine & State Machine: Setup + 4 Phases, City Grid, Climate Hysteresis, Summary Metrics
 */

const COLS = ['A', 'B', 'C', 'D', 'E', 'F'];
const DEMOLISH_COSTS = {
  1: 1000,
  2: 2000,
  3: 3000,
};
const EMERGENCY_LOAN_CONFIG = {
  principal: 2000,
  interestPerMonth: 200,
  maxLoansPerGame: 2,
};
const MIN_INDUSTRIAL_CO2 = 20;

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

class GameEngine {
  constructor() {
    this.state = null;
  }

  shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  initGame(presetId = 'standard') {
    const preset = GAME_PRESETS[presetId] || GAME_PRESETS.standard;

    const tiles = [];
    const initialRows = 6;
    for (let r = 1; r <= initialRows; r++) {
      for (let c = 0; c < COLS.length; c++) {
        tiles.push({
          id: `${COLS[c]}${r}`,
          row: r,
          col: COLS[c],
          building: null, // null | 'conventional' | 'eco'
          tier: null, // null | 1 | 2 | 3
          floors: 0, // 0 when empty, 1..maxFloors when built
          maxFloors: 0,
          builtRound: null,
        });
      }
    }

    this.state = {
      presetId: preset.id,
      presetName: preset.name,
      targetRounds: preset.targetRounds,
      round: 0, // 0 during Pre-game & Setup, 1..targetRounds during play
      phase: 'PRE_GAME', // PRE_GAME | SETUP | EVENT | EVENT_RESOLVED | HOUSING | ADVISOR | ADVISOR_DECISION | ADVISOR_RESULT | INVESTMENT_RESULT | SPECIAL_BUILD | POLICY | GAME_OVER

      // Pre-game Government Setup (President, Starting Trait, Starting Policy)
      presidentId: null,
      traitId: null,
      startingPolicyId: null,
      disasterFundUsed: false,
      rerolledAdvisorThisRound: false,
      babaraPopMilestoneReached: 0,
      ecoTokens: 0,
      ecoTokensEarnedTotal: 0,
      highestCityLevelRewardedIndex: 0,
      lastSeasonChange: null,
      ecoTokenExtraCardUsedThisRound: false,
      advisorProposalChoices: [],
      activeProposalIndex: 0,
      hintTokens: 0,
      hintTokenProgress: 0,
      usedHintTokenThisRound: false,
      hintRevealedForProposal: false,
      hintRevealedCardIds: [],
      pendingBonusBuilds: [],
      pendingFreeFloorType: null,

      // Core 3 Stats + Base Growth
      population: preset.population,
      maxPopulation: preset.population,
      baseGrowthRate: preset.baseGrowthRate,
      funds: preset.funds,
      co2: preset.co2,

      // Emergency Loan (offered on bankruptcy when not already in debt)
      emergencyLoan: {
        active: false,
        principal: 0,
        interestPerMonth: EMERGENCY_LOAN_CONFIG.interestPerMonth,
        takenRound: null,
        totalInterestPaid: 0,
        loansTakenCount: 0,
      },
      pendingEmergencyLoanOffer: null,

      // Climate Hysteresis flags
      hasClimateScar: false, // Triggered at End of Round when CO2 >= 27,000
      everReached25k: preset.co2 >= 25000,
      scarJustTriggered: false,
      co2GrowthModifier: this.getCo2StepDelta(0, preset.co2, false),

      // City Grid & Building Economy
      rows: initialRows,
      tiles,
      ecoPurchasedCount: 0,
      ecoCurrentCost: BUILDING_TIERS[1].ecoPrice.base,
      ecoPriceDiscount: 0,
      lastCityLevelId: this.getCityLevelForPop(preset.population).id,

      // Permanent Tech Upgrades & Special Buildings
      unlockedTechs: [],
      unlockedSpecialBuildings: [],
      builtSpecialBuildings: [],
      removedAdvisorCards: [],

      // Decks
      eventDeck: this.shuffle(EVENT_CARDS.map((c) => c.id)),
      nextEventCardId: null,
      advisorDecks: {
        investor: this.shuffle(ADVISORS.investor.cards.map((c) => c.id)),
        citizen: this.shuffle(ADVISORS.citizen.cards.map((c) => c.id)),
        scientist: this.shuffle(ADVISORS.scientist.cards.map((c) => c.id)),
      },
      // Policy system: deck → market (4 ใบ) → hand → slots (active)
      policyDeck: this.shuffle(POLICY_CARDS.map((c) => c.id)),
      policyHand: [],
      policySlots: [],
      currentPolicyChoices: [],
      policyPurchasedThisRound: false,

      // Active turn transient states
      lastEventResult: null,
      lastAutoFloorAdditions: [],
      lastAdvisorId: null,
      currentProposal: null,
      lastAdvisorResult: null,
      lastInvestmentResult: null,
      optionalBuildMode: false,
      demolishMode: false,
      pendingForcedBuilding: null,
      selectedBuilding: null,

      // Outcome
      gameOver: false,
      victory: false,
      defeatReason: null,

      // History for SVG Chart & Log
      history: [
        {
          round: 0,
          label: 'เริ่ม',
          population: preset.population,
          funds: preset.funds,
          co2: preset.co2,
          effectiveGrowth: preset.baseGrowthRate,
        },
      ],
      logs: [
        {
          round: 0,
          type: 'system',
          text: 'เตรียมตั้งรัฐบาล — เลือกประธานาธิบดี คุณสมบัติเริ่มต้น และนโยบายเริ่มต้นก่อนก่อตั้งเมือง',
        },
      ],
    };

    return this.state;
  }

  // --- Pre-Game Setup (President, Trait, Starting Policy) ---

  getPresident() {
    if (!this.state || !this.state.presidentId) return null;
    return PRESIDENTS[this.state.presidentId] || null;
  }

  getTrait() {
    if (!this.state || !this.state.traitId) return null;
    return STARTING_TRAITS[this.state.traitId] || null;
  }

  getStartingPolicy() {
    if (!this.state || !this.state.startingPolicyId) return null;
    return POLICY_CARDS.find((p) => p.id === this.state.startingPolicyId) || null;
  }

  confirmPreGameSetup(presidentId, traitId, startingPolicyId, chosenTechId = null) {
    if (!this.state || this.state.phase !== 'PRE_GAME') {
      return { ok: false, error: 'ไม่อยู่ในช่วงเตรียมตั้งรัฐบาล' };
    }
    const president = PRESIDENTS[presidentId];
    const trait = STARTING_TRAITS[traitId];
    const startPolicy = POLICY_CARDS.find((p) => p.id === startingPolicyId && p.startingEligible);
    if (!president || !trait || !startPolicy) {
      return { ok: false, error: 'กรุณาเลือกประธานาธิบดี คุณสมบัติเริ่มต้น และนโยบายเริ่มต้นให้ครบถ้วน' };
    }

    this.state.presidentId = presidentId;
    this.state.traitId = traitId;
    this.state.startingPolicyId = startingPolicyId;

    // Remove starting policy from the deck — it starts active in a policy slot
    this.state.policyDeck = this.state.policyDeck.filter((id) => id !== startingPolicyId);

    this.addLog(
      `🏛️ ตั้งรัฐบาลสำเร็จ! ประธานาธิบดี: ${president.icon} ${president.name} (${president.factionLabel}) | คุณสมบัติ: ${trait.icon} ${trait.name}`,
      'system'
    );

    // 0. Apply President Starting Passive Bonuses
    if (presidentId === 'clome') {
      this.state.ecoPriceDiscount = (this.state.ecoPriceDiscount || 0) + 100;
      this.addLog('🧑‍🔬 สกิล Clome: ส่วนลดราคาตึก Eco พื้นฐาน -$100 ตลอดเกม', 'positive');
    } else if (presidentId === 'daren') {
      this.state.hintTokens = (this.state.hintTokens || 0) + 2;
      this.state.ecoTokens = (this.state.ecoTokens || 0) + 3;
      this.state.ecoTokensEarnedTotal = (this.state.ecoTokensEarnedTotal || 0) + 3;
      this.addLog(
        '🧑‍💼 สกิล Daren: เริ่มเกมพร้อม 🪙 Eco Token +3 ชิ้น, 🔍 Hint Token +2 ชิ้น และสะสม Hint Token ครบทุก 1 รอบการปรึกษา',
        'positive'
      );
    }

    // 1. Apply Starting Trait
    if (traitId === 'reserve_funds') {
      this.state.funds += 500;
      this.addLog(`💰 คุณสมบัติเริ่มต้น "${trait.name}": เงินทุนเริ่มต้น +$500`, 'positive');
    } else if (traitId === 'young_pop') {
      this.state.baseGrowthRate += 15;
      this.addLog(`👶 คุณสมบัติเริ่มต้น "${trait.name}": อัตราเกิดเริ่มต้น +15 คน/รอบ`, 'positive');
    } else if (traitId === 'first_park') {
      this.state.pendingBonusBuilds.push({
        type: 'eco',
        free: true,
        skipEcoIncrement: true,
        label: '🌱 สวนสาธารณะแรก (ตึก Eco ฟรี)',
      });
      this.addLog(`🌱 คุณสมบัติเริ่มต้น "${trait.name}": ได้สิทธิ์วางตึก Eco ฟรี 1 หลังหลังวางตึกแรก`, 'positive');
    } else if (traitId === 'old_factory') {
      this.state.pendingBonusBuilds.push({
        type: 'conventional',
        free: true,
        skipEcoIncrement: false,
        label: '🏗️ โรงงานเก่า (ตึกอุตสาหกรรมฟรี)',
      });
      this.addLog(`🏗️ คุณสมบัติเริ่มต้น "${trait.name}": ได้สิทธิ์วางตึกอุตสาหกรรมฟรีเพิ่มอีก 1 หลังหลังวางตึกแรก`, 'positive');
    } else if (traitId === 'disaster_fund') {
      this.addLog(`🛡️ คุณสมบัติเริ่มต้น "${trait.name}": พร้อมใช้งานยกเลิกผลลบการ์ดเหตุการณ์ 1 ครั้งต่อเกม`, 'positive');
    } else if (traitId === 'forecaster') {
      this.addLog(`🔮 คุณสมบัติเริ่มต้น "${trait.name}": เปิดใช้งานระบบพยากรณ์การ์ดเหตุการณ์ล่วงหน้า`, 'positive');
    }

    // 2. Starting Policy goes straight into a policy slot (activation cost $0)
    this.state.policySlots = [startingPolicyId];
    this.addLog(
      `📜 นโยบายเริ่มต้น: ${startPolicy.icon} ${startPolicy.name} — วางในช่องนโยบายแล้ว (${startPolicy.effectSummary})`,
      'positive'
    );

    // Update initial history snapshot
    this.state.history[0] = {
      round: 0,
      label: 'เริ่ม',
      population: this.state.population,
      funds: this.state.funds,
      co2: this.state.co2,
      effectiveGrowth: this.getEffectiveGrowthRate(),
    };

    // Prepare round 1 event card so forecaster can preview it
    this.prepareNextEventCard(1);

    // Move to SETUP phase (place first building)
    this.state.phase = 'SETUP';
    this.addLog('กรุณาเลือกประเภทตึกแล้วคลิกช่องว่างบนกระดานเพื่อก่อตั้งตึกหลังแรก', 'system');
    return { ok: true };
  }

  getActiveBonusBuild() {
    if (!this.state || !this.state.pendingBonusBuilds || this.state.pendingBonusBuilds.length === 0) {
      return null;
    }
    // Bonus builds activate only after the very first city building is placed
    if (this.getBuildingCounts().total === 0) return null;
    return this.state.pendingBonusBuilds[0];
  }

  // --- Computed Metrics ---

  getCalendarInfo(roundOverride = null) {
    const r = roundOverride !== null ? roundOverride : this.state ? this.state.round : 0;
    const seasonsList = typeof SEASONS !== 'undefined' ? SEASONS : [];
    const defaultSeason = seasonsList[0] || {
      id: 'spring',
      index: 0,
      name: 'ฤดูใบไม้ผลิ',
      enName: 'Spring',
      icon: '🌸',
      monthLabel: 'ม.ค.–มี.ค.',
    };
    if (r <= 0) {
      return {
        round: 0,
        year: 1,
        monthIndex: -1,
        monthName: 'ก่อตั้งเมือง',
        monthShort: 'เริ่ม',
        seasonIndex: 0,
        monthInSeason: 0,
        season: defaultSeason,
        fullLabel: 'ก่อตั้งเมือง',
        shortLabel: 'เริ่ม',
      };
    }
    const year = Math.floor((r - 1) / 12) + 1;
    const monthIndex = (r - 1) % 12;
    const monthName = THAI_MONTHS[monthIndex];
    const monthShort = THAI_MONTHS_SHORT[monthIndex];
    const seasonIndex = Math.floor(monthIndex / 3);
    const monthInSeason = (monthIndex % 3) + 1;
    const season = seasonsList[seasonIndex] || defaultSeason;
    return {
      round: r,
      year,
      monthIndex,
      monthName,
      monthShort,
      seasonIndex,
      monthInSeason,
      season,
      fullLabel: `ปีที่ ${year} • ${monthName}`,
      shortLabel: `${monthShort} ป.${year}`,
    };
  }

  earnEcoToken(amount = 1, reason = '') {
    if (!this.state || amount <= 0) return 0;
    this.state.ecoTokens = (this.state.ecoTokens || 0) + amount;
    this.state.ecoTokensEarnedTotal = (this.state.ecoTokensEarnedTotal || 0) + amount;
    if (reason) {
      this.addLog(
        `🪙 Milestone! ${reason} — ได้รับ +${amount} Eco Token (รวม ${this.state.ecoTokens} ชิ้น)`,
        'positive'
      );
    }
    return amount;
  }

  formatDuration(totalMonths) {
    if (totalMonths <= 0) return '0 เดือน';
    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    if (years > 0 && months > 0) return `${years} ปี ${months} เดือน`;
    if (years > 0) return `${years} ปี`;
    return `${months} เดือน`;
  }

  getCityLevelForPop(pop) {
    let matchedIdx = 0;
    for (let i = 0; i < CITY_LEVELS.length; i++) {
      if (pop > CITY_LEVELS[i].minPopExclusive) {
        matchedIdx = i;
      }
    }
    const current = CITY_LEVELS[matchedIdx];
    const next = CITY_LEVELS[matchedIdx + 1] || null;
    return {
      ...current,
      index: matchedIdx,
      nextLevel: next,
    };
  }

  getCityLevel(popOverride = null) {
    const pop = popOverride !== null ? popOverride : this.state.population;
    return this.getCityLevelForPop(pop);
  }

  getCurrentBuildingTier() {
    return this.getCityLevel().tier;
  }

  getMaxFloors(type, tier = null) {
    const t = tier || this.getCurrentBuildingTier();
    const tierDef = BUILDING_TIERS[t] || BUILDING_TIERS[1];
    return tierDef.maxFloors[type] || 1;
  }

  getEcoPriceConfig(tier = null) {
    const t = tier || this.getCurrentBuildingTier();
    const tierDef = BUILDING_TIERS[t] || BUILDING_TIERS[1];
    return tierDef.ecoPrice || { base: BUILDINGS.eco.cost, increment: BUILDINGS.eco.costIncrement };
  }

  getEcoBaseCost(tier = null) {
    const priceCfg = this.getEcoPriceConfig(tier);
    const current = this.state.ecoCurrentCost ?? BUILDINGS.eco.cost;
    return Math.max(current, priceCfg.base);
  }

  getEcoCost(tier = null) {
    const base = this.getEcoBaseCost(tier);
    const policyDiscount = Math.abs(Math.min(0, this.getPolicyModifiers().ecoCostDelta || 0));
    return Math.max(0, base - (this.state.ecoPriceDiscount || 0) - policyDiscount);
  }

  isSpecialBuilding(type) {
    return Boolean(typeof SPECIAL_BUILDINGS !== 'undefined' && SPECIAL_BUILDINGS[type]);
  }

  getAvailableSpecialBuildings() {
    if (typeof SPECIAL_BUILDINGS === 'undefined') return [];
    return this.state.unlockedSpecialBuildings
      .filter((id) => !this.state.builtSpecialBuildings.includes(id) && SPECIAL_BUILDINGS[id])
      .map((id) => this.getBuildingStats(id));
  }

  unlockSpecialBuilding(buildingId) {
    if (!buildingId || typeof SPECIAL_BUILDINGS === 'undefined' || !SPECIAL_BUILDINGS[buildingId]) {
      return null;
    }
    if (!this.state.unlockedSpecialBuildings.includes(buildingId)) {
      this.state.unlockedSpecialBuildings.push(buildingId);
      return SPECIAL_BUILDINGS[buildingId];
    }
    return null;
  }

  getBuildingStats(type, tierOverride = null) {
    if (this.isSpecialBuilding(type)) {
      const sb = SPECIAL_BUILDINGS[type];
      return {
        ...sb,
        growth: sb.growth || 0,
        tier: 1,
        maxFloors: sb.maxFloors || 1,
        isSpecial: true,
      };
    }

    const base = BUILDINGS[type];
    if (!base) return null;
    const techs = this.state.unlockedTechs;
    const tier = tierOverride || this.getCurrentBuildingTier();
    const tierDef = BUILDING_TIERS[tier] || BUILDING_TIERS[1];
    const tierYield = (tierDef.yield && tierDef.yield[type]) || {};

    let capacity = base.capacity;
    let income = tierYield.income ?? base.income;
    let co2 = tierYield.co2 ?? base.co2;

    if (type === 'conventional') {
      if (techs.includes('smartGrid')) co2 += TECH_UPGRADES.smartGrid.convCo2Delta;
      if (techs.includes('carbonScrubbers')) co2 += TECH_UPGRADES.carbonScrubbers.convCo2Delta;
    } else if (type === 'eco') {
      if (techs.includes('bioConcrete')) {
        capacity += TECH_UPGRADES.bioConcrete.ecoCapDelta;
        co2 += TECH_UPGRADES.bioConcrete.ecoCo2Delta;
      }
    }

    // Active policy (slot) modifiers
    const pm = this.getPolicyModifiers();
    capacity += pm.capacityPerFloor;
    if (type === 'conventional') {
      income += pm.convIncome;
      co2 += pm.convCo2;
    } else if (type === 'eco') {
      capacity += pm.ecoCapacityPerFloor;
      income += pm.ecoIncome;
      co2 += pm.ecoCo2;
    }

    // President passive building modifiers
    if (this.state.presidentId === 'alice' && type === 'conventional') {
      income += 20;
      co2 += 20;
    } else if (this.state.presidentId === 'clome' && type === 'eco') {
      income += 15;
      co2 -= 20;
    }

    // Industrial buildings always emit at least MIN_INDUSTRIAL_CO2 (cannot become carbon sinks)
    if (type === 'conventional') {
      co2 = Math.max(MIN_INDUSTRIAL_CO2, co2);
    }

    const maxFloors = this.getMaxFloors(type, tier);
    const cost = type === 'eco' ? this.getEcoCost(tier) : base.cost;
    const costIncrement = type === 'eco' ? this.getEcoPriceConfig(tier).increment : base.costIncrement;

    return {
      ...base,
      cost,
      costIncrement,
      capacity,
      growth: base.growth || 0,
      income,
      co2,
      tier,
      maxFloors,
    };
  }

  getBuildingCounts() {
    let conventional = 0;
    let eco = 0;
    let special = 0;
    let conventionalFloors = 0;
    let ecoFloors = 0;
    let specialFloors = 0;
    for (const tile of this.state.tiles) {
      const floors = tile.floors || 0;
      if (tile.building === 'conventional') {
        conventional++;
        conventionalFloors += floors;
      } else if (tile.building === 'eco') {
        eco++;
        ecoFloors += floors;
      } else if (tile.building && this.isSpecialBuilding(tile.building)) {
        special++;
        specialFloors += floors;
      }
    }
    return {
      conventional,
      eco,
      special,
      total: conventional + eco + special,
      conventionalFloors,
      ecoFloors,
      specialFloors,
      standardFloors: conventionalFloors + ecoFloors,
      totalFloors: conventionalFloors + ecoFloors + specialFloors,
    };
  }

  getFloorCapacity(type, floorNumber = 1, tierOverride = null) {
    const stats = this.getBuildingStats(type, tierOverride);
    if (!stats || stats.capacity <= 0) return 0;
    if (stats.isSpecial) return stats.capacity;
    const f = Math.max(1, floorNumber);
    return Math.max(10, stats.capacity - (f - 1) * 20);
  }

  getBuildingTotalCapacity(type, floors = 1, tierOverride = null) {
    if (floors <= 0) return 0;
    const stats = this.getBuildingStats(type, tierOverride);
    if (!stats || stats.capacity <= 0) return 0;
    if (stats.isSpecial) return stats.capacity * floors;
    let total = 0;
    for (let f = 1; f <= floors; f++) {
      total += Math.max(10, stats.capacity - (f - 1) * 20);
    }
    return total;
  }

  hasEmptyTile() {
    if (!this.state || !this.state.tiles) return false;
    return this.state.tiles.some((t) => t.building === null);
  }

  canAffordAnyDemolish() {
    if (!this.state || this.state.gameOver) return false;
    return this.state.tiles.some(
      (t) =>
        t.building !== null &&
        !this.isSpecialBuilding(t.building) &&
        this.state.funds >= this.getDemolishCost(t.tier || 1)
    );
  }

  canExpandHousingCapacity() {
    if (!this.state || this.state.gameOver) return false;
    if (this.hasEmptyTile()) return true;

    const currentTier = this.getCurrentBuildingTier();
    const convMaxCap = this.getBuildingTotalCapacity(
      'conventional',
      this.getMaxFloors('conventional', currentTier),
      currentTier
    );
    const ecoCost = this.getEcoCost(currentTier);
    const ecoMaxCap = this.getBuildingTotalCapacity(
      'eco',
      this.getMaxFloors('eco', currentTier),
      currentTier
    );

    return this.state.tiles.some((t) => {
      if (!t.building || this.isSpecialBuilding(t.building)) return false;
      const demolishCost = this.getDemolishCost(t.tier || 1);
      if (this.state.funds < demolishCost) return false;
      const currentTileMaxCap = this.getBuildingTotalCapacity(t.building, t.maxFloors, t.tier || 1);
      const bestReplacementCap =
        this.state.funds - demolishCost >= ecoCost ? Math.max(convMaxCap, ecoMaxCap) : convMaxCap;
      return bestReplacementCap > currentTileMaxCap;
    });
  }

  capPopulationToHousingCeiling() {
    const cap = this.getTotalCapacity();
    if (this.state.population > cap) {
      const excess = this.state.population - cap;
      this.state.population = cap;
      this.addLog(
        `🏙️ เมืองเต็มความจุสูงสุดของกระดาน 6×6 แล้ว (${cap.toLocaleString()} คน) — ประชากรส่วนเกิน ${excess.toLocaleString()} คนไม่สามารถย้ายเข้าได้`,
        'warning'
      );
      return excess;
    }
    return 0;
  }

  getTotalCapacity() {
    let cap = 0;
    for (const tile of this.state.tiles) {
      if (!tile.building) continue;
      const floors = tile.floors || 0;
      if (floors <= 0) continue;
      cap += this.getBuildingTotalCapacity(tile.building, floors, tile.tier || 1);
    }
    return cap;
  }

  getAvailableFloorCapacity() {
    let extraCap = 0;
    let expandableFloors = 0;
    for (const tile of this.state.tiles) {
      if (tile.building && tile.floors < tile.maxFloors) {
        const remaining = tile.maxFloors - tile.floors;
        expandableFloors += remaining;
        for (let f = tile.floors + 1; f <= tile.maxFloors; f++) {
          extraCap += this.getFloorCapacity(tile.building, f, tile.tier || 1);
        }
      }
    }
    return { extraCap, expandableFloors };
  }

  getProjectedYield() {
    let convIncome = 0;
    let ecoIncome = 0;
    let specialIncome = 0;
    let convCo2 = 0;
    let ecoCo2 = 0;
    let specialCo2 = 0;
    for (const tile of this.state.tiles) {
      if (!tile.building) continue;
      const floors = tile.floors || 0;
      if (floors <= 0) continue;
      const stats = this.getBuildingStats(tile.building, tile.tier || 1);
      if (tile.building === 'conventional') {
        convIncome += stats.income;
        convCo2 += stats.co2;
      } else if (tile.building === 'eco') {
        ecoIncome += stats.income;
        ecoCo2 += stats.co2;
      } else {
        specialIncome += stats.income;
        specialCo2 += stats.co2;
      }
    }
    const buildingIncome = convIncome + ecoIncome + specialIncome;
    const buildingCo2 = convCo2 + ecoCo2 + specialCo2;
    const pm = this.getPolicyModifiers();
    const policyIncome = pm.fundsPerRound;
    const policyCo2 = pm.co2PerRound;
    const loan = this.state && this.state.emergencyLoan;
    const loanInterest =
      loan && loan.active ? -(loan.interestPerMonth || EMERGENCY_LOAN_CONFIG.interestPerMonth) : 0;
    return {
      income: buildingIncome + policyIncome + loanInterest,
      co2: buildingCo2 + policyCo2,
      buildingIncome,
      buildingCo2,
      convIncome,
      ecoIncome,
      specialIncome,
      convCo2,
      ecoCo2,
      specialCo2,
      policyIncome,
      policyCo2,
      loanInterest,
    };
  }

  getCo2StepDelta(prevCo2, nextCo2, scarred = this.state ? this.state.hasClimateScar : false) {
    const prevStep = Math.floor(Math.max(0, prevCo2) / 500);
    const nextStep = Math.floor(Math.max(0, nextCo2) / 500);
    let delta = 0;

    if (nextStep > prevStep) {
      for (let step = prevStep + 1; step <= nextStep; step++) {
        const milestone = step * 500;
        if (milestone <= 15000) continue;
        if (milestone <= 25000) delta -= 5;
        else if (milestone <= 27000) delta -= 10;
        else delta -= 15;
      }
    } else if (nextStep < prevStep) {
      for (let step = prevStep; step >= nextStep + 1; step--) {
        const milestone = step * 500;
        if (milestone <= 15000) continue;
        if (scarred) {
          delta += milestone > 27000 ? 10 : 2;
        } else if (milestone > 27000) {
          delta += 10;
        } else if (milestone > 25000) {
          delta += 6;
        } else {
          delta += 3;
        }
      }
    }

    return delta;
  }

  setCo2(nextCo2) {
    const clamped = Math.max(0, nextCo2);
    const rawDelta = this.getCo2StepDelta(this.state.co2, clamped, this.state.hasClimateScar);
    const prevMod = this.state.co2GrowthModifier || 0;
    const nextMod = Math.min(0, prevMod + rawDelta);
    const growthDelta = nextMod - prevMod;
    this.state.co2 = clamped;
    this.state.co2GrowthModifier = nextMod;
    if (clamped >= 25000) {
      this.state.everReached25k = true;
    }
    return { co2: clamped, growthDelta };
  }

  getEffectiveGrowthRate(co2Override = null, baseGrowthOverride = null, scarOverride = null) {
    const base = baseGrowthOverride !== null ? baseGrowthOverride : this.state.baseGrowthRate;
    const scarred = scarOverride !== null ? scarOverride : this.state.hasClimateScar;
    const scarPenalty = scarred ? 100 : 0;
    const baseCo2Mod = this.state.co2GrowthModifier || 0;
    const extraCo2Delta =
      co2Override !== null ? this.getCo2StepDelta(this.state.co2, co2Override, scarred) : 0;
    const effectiveCo2Mod = Math.min(0, baseCo2Mod + extraCo2Delta);
    const policyGrowth = this.getPolicyModifiers().growth;
    return base - scarPenalty + effectiveCo2Mod + policyGrowth;
  }

  getGrowthBreakdown() {
    const base = this.state.baseGrowthRate;
    const scarPenalty = this.state.hasClimateScar ? 100 : 0;
    const co2Modifier = this.state.co2GrowthModifier || 0;
    const policyGrowth = this.getPolicyModifiers().growth;
    return {
      base,
      scarPenalty,
      co2Modifier,
      policyGrowth,
      effective: base - scarPenalty + co2Modifier + policyGrowth,
    };
  }

  /**
   * 5 Weather States per GDD Section 10:
   * 'clean' | 'warning' | 'critical' | 'scarred' | 'scarred-recovered'
   */
  getWeatherState() {
    const { co2, hasClimateScar } = this.state;
    if (hasClimateScar) {
      return co2 >= 27000 ? 'scarred' : 'scarred-recovered';
    }
    if (co2 >= 25000) return 'critical';
    if (co2 >= 15000) return 'warning';
    return 'clean';
  }

  getWeatherInfo() {
    const key = this.getWeatherState();
    const map = {
      clean: {
        key,
        label: 'ท้องฟ้าแจ่มใส',
        badge: 'สภาพอากาศปกติ',
        icon: '☀️',
        detail: 'CO2 ต่ำกว่า 15,000 — ระบบนิเวศสมบูรณ์ ไม่มีผลกระทบจาก CO2',
      },
      warning: {
        key,
        label: 'ฟ้าหลัวเริ่มมีหมอกควัน',
        badge: 'เฝ้าระวัง ≥ 15,000',
        icon: '⛅',
        detail: 'CO2 อยู่ระหว่าง 15,000–24,999 — ทุกๆ +500 CO2 ลดอัตราเกิด -5 คน / ทุกๆ -500 CO2 เพิ่ม +3 คน',
      },
      critical: {
        key,
        label: 'วิกฤตมลพิษรุนแรง',
        badge: 'อันตราย ≥ 25,000',
        icon: '🌫️',
        detail: 'CO2 อยู่ระหว่าง 25,000–26,999 — ทุกๆ +500 CO2 ลดอัตราเกิด -10 คน / ทุกๆ -500 CO2 เพิ่ม +6 คน (จบรอบ ≥ 27,000 หักถาวร -100 คน)',
      },
      scarred: {
        key,
        label: 'สภาพภูมิอากาศล่มสลาย',
        badge: 'วิกฤตถาวร -100/รอบ',
        icon: '☢️',
        detail: 'ระบบนิเวศเสียหายถาวร (-100 คน/รอบ) และช่วง ≥ 27,000 ทุกๆ +500 CO2 ลดอัตราเกิด -15 คน / ทุกๆ -500 CO2 เพิ่ม +10 คน',
      },
      'scarred-recovered': {
        key,
        label: 'กำลังฟื้นฟู (เคยผ่านจุด 27k)',
        badge: 'ฟื้นตัว < 27,000',
        icon: '🌥️',
        detail: 'ลด CO2 ต่ำกว่า 27,000 ได้แล้ว — ทุกๆ -500 CO2 ในช่วง 15,000–27,000 เพิ่มอัตราเกิด +2 คน (ผลหักถาวร -100 คน/รอบ ยังคงอยู่)',
      },
    };
    return map[key];
  }

  addLog(text, type = 'info') {
    this.state.logs.unshift({
      round: this.state.round,
      type,
      text,
    });
    if (this.state.logs.length > 60) {
      this.state.logs.pop();
    }
  }

  // --- City Grid & Building ---

  isInBuildMode() {
    if (!this.state || this.state.gameOver) return false;
    return (
      this.state.phase === 'SETUP' ||
      this.state.phase === 'HOUSING' ||
      this.state.phase === 'SPECIAL_BUILD' ||
      (this.state.phase === 'ADVISOR' && this.state.optionalBuildMode)
    );
  }

  getEffectiveBuildCost(buildingType) {
    const bStats = this.getBuildingStats(buildingType);
    if (!bStats) return 0;
    if (this.state.phase === 'SPECIAL_BUILD') return 0;
    if (this.state.phase === 'SETUP') {
      const bonus = this.getActiveBonusBuild();
      if (bonus && bonus.type === buildingType && bonus.free) return 0;
    }
    return bStats.cost;
  }

  canSelectTileToBuild() {
    if (!this.isInBuildMode() || !this.state.selectedBuilding) return false;
    const bStats = this.getBuildingStats(this.state.selectedBuilding);
    if (!bStats) return false;
    const effectiveCost = this.getEffectiveBuildCost(this.state.selectedBuilding);
    if (this.state.funds < effectiveCost) return false;
    return true;
  }

  selectBuildingToBuild(buildingType) {
    if (!this.isInBuildMode()) {
      return { ok: false, error: 'ไม่สามารถเลือกตึกในเฟสนี้ได้' };
    }
    if (this.state.phase === 'SPECIAL_BUILD') {
      if (!buildingType) {
        this.state.selectedBuilding = null;
        return { ok: true, selectedBuilding: null };
      }
      if (buildingType !== this.state.pendingForcedBuilding) {
        return { ok: false, error: 'ต้องสร้างสิ่งปลูกสร้างพิเศษที่กำหนดจากการ์ดที่อนุมัติเท่านั้น' };
      }
      this.state.demolishMode = false;
      this.state.selectedBuilding = this.state.pendingForcedBuilding;
      return {
        ok: true,
        selectedBuilding: this.state.pendingForcedBuilding,
        building: this.getBuildingStats(this.state.pendingForcedBuilding),
      };
    }
    if (this.state.phase === 'SETUP') {
      const bonus = this.getActiveBonusBuild();
      if (bonus) {
        if (!buildingType) {
          this.state.selectedBuilding = null;
          return { ok: true, selectedBuilding: null };
        }
        if (buildingType !== bonus.type) {
          return { ok: false, error: `กรุณาวางตึกโบนัสจากคุณสมบัติเริ่มต้น (${bonus.label})` };
        }
        this.state.demolishMode = false;
        this.state.selectedBuilding = bonus.type;
        return { ok: true, selectedBuilding: bonus.type, building: this.getBuildingStats(bonus.type) };
      }
    }
    if (!buildingType) {
      this.state.selectedBuilding = null;
      return { ok: true, selectedBuilding: null };
    }

    const isOptionalBuild = this.state.phase === 'ADVISOR' && this.state.optionalBuildMode;
    const isSpecial = this.isSpecialBuilding(buildingType);
    if (isOptionalBuild && !isSpecial) {
      return {
        ok: false,
        error: 'การสร้างตึกแบบทางเลือกสามารถสร้างได้เฉพาะสิ่งปลูกสร้างพิเศษเท่านั้น',
      };
    }
    if (isSpecial) {
      if (!isOptionalBuild) {
        return { ok: false, error: 'สิ่งปลูกสร้างพิเศษสร้างได้เฉพาะเมื่อได้รับอนุมัติหรือในโหมดสร้างตึกเพิ่มเท่านั้น' };
      }
      if (!this.state.unlockedSpecialBuildings.includes(buildingType)) {
        return { ok: false, error: 'สิ่งปลูกสร้างนี้ยังไม่ได้ปลดล็อก' };
      }
      if (this.state.builtSpecialBuildings.includes(buildingType)) {
        return { ok: false, error: 'สิ่งปลูกสร้างนี้สร้างได้สูงสุด 1 ครั้งเท่านั้น' };
      }
    }

    const bStats = this.getBuildingStats(buildingType);
    if (!bStats) return { ok: false, error: 'ประเภทตึกไม่ถูกต้อง' };
    const effectiveCost = this.getEffectiveBuildCost(buildingType);
    if (this.state.funds < effectiveCost) return { ok: false, error: 'เงินทุนไม่เพียงพอ' };

    this.state.demolishMode = false;
    this.state.selectedBuilding = buildingType;
    return { ok: true, selectedBuilding: buildingType, building: bStats };
  }

  clearSelectedBuilding() {
    if (this.state) {
      this.state.selectedBuilding = null;
    }
  }

  getDemolishCost(tier = 1) {
    return DEMOLISH_COSTS[tier] || 1000;
  }

  hasDemolishableBuildings() {
    if (!this.state || this.state.gameOver) return false;
    return this.state.tiles.some(
      (t) => t.building !== null && !this.isSpecialBuilding(t.building)
    );
  }

  toggleDemolishMode(forceValue = null) {
    if (!this.state || this.state.gameOver) return;
    const next = typeof forceValue === 'boolean' ? forceValue : !this.state.demolishMode;
    this.state.demolishMode = next;
    if (next && this.state.phase !== 'SPECIAL_BUILD') {
      this.state.selectedBuilding = null;
    }
  }

  demolishAt(tileId) {
    if (!this.state || this.state.gameOver) {
      return { ok: false, error: 'ไม่สามารถรื้อถอนตึกในขณะนี้ได้' };
    }
    const tile = this.state.tiles.find((t) => t.id === tileId);
    if (!tile || !tile.building) {
      return { ok: false, error: 'ไม่มีตึกในช่องนี้' };
    }
    if (this.isSpecialBuilding(tile.building)) {
      return { ok: false, error: 'สิ่งปลูกสร้างพิเศษไม่สามารถรื้อถอนได้' };
    }

    const tier = tile.tier || 1;
    const cost = this.getDemolishCost(tier);
    if (this.state.funds < cost) {
      return {
        ok: false,
        error: `เงินทุนไม่เพียงพอสำหรับรื้อถอนตึก Tier ${tier} (ต้องใช้ $${cost.toLocaleString()})`,
      };
    }

    const bStats = this.getBuildingStats(tile.building, tier);
    const removedType = tile.building;
    const removedFloors = tile.floors || 1;

    this.state.funds -= cost;
    tile.building = null;
    tile.tier = null;
    tile.floors = 0;
    tile.maxFloors = 0;
    tile.builtRound = null;
    this.state.demolishMode = false;

    this.addLog(
      `🧨 รื้อถอน ${bStats ? `${bStats.icon} ${bStats.name}` : removedType} (Tier ${tier} • ${removedFloors} ชั้น) ที่พิกัด ${tile.id} (จ่าย -$${cost.toLocaleString()})`,
      'warning'
    );

    if (this.state.phase === 'ADVISOR' && this.state.population > this.getTotalCapacity()) {
      this.state.optionalBuildMode = false;
      this.state.selectedBuilding = null;
      this.state.lastAutoFloorAdditions = this.autoAddFloorsForHousing();
      if (this.state.population > this.getTotalCapacity()) {
        this.state.phase = 'HOUSING';
        this.addLog(
          `หลังรื้อถอนตึก ความจุเมือง (${this.getTotalCapacity().toLocaleString()}) น้อยกว่าประชากร (${this.state.population.toLocaleString()}) — กรุณาสร้างตึกทดแทน`,
          'warning'
        );
      }
    }

    return { ok: true, tileId, cost, tier };
  }

  /**
   * Automatically add floors (free) to existing buildings that have room to grow
   * whenever population exceeds total capacity.
   * Returns array of upgraded tile summaries.
   */
  autoAddFloorsForHousing() {
    const additionsMap = new Map();

    while (this.state.population > this.getTotalCapacity()) {
      const candidates = this.state.tiles.filter(
        (t) => t.building !== null && t.floors < t.maxFloors
      );
      if (candidates.length === 0) break;

      // Pick building with fewest floors first, then earliest builtRound
      candidates.sort((a, b) => {
        if (a.floors !== b.floors) return a.floors - b.floors;
        return (a.builtRound ?? 0) - (b.builtRound ?? 0);
      });

      const target = candidates[0];
      const prevFloors = target.floors;
      target.floors += 1;

      if (!additionsMap.has(target.id)) {
        additionsMap.set(target.id, {
          tileId: target.id,
          building: target.building,
          tier: target.tier,
          fromFloors: prevFloors,
          toFloors: target.floors,
          maxFloors: target.maxFloors,
          added: 1,
        });
      } else {
        const entry = additionsMap.get(target.id);
        entry.toFloors = target.floors;
        entry.added += 1;
      }
    }

    const additions = Array.from(additionsMap.values());
    if (additions.length > 0) {
      const summary = additions
        .map((a) => `${a.tileId} (ชั้น ${a.fromFloors}→${a.toFloors}/${a.maxFloors})`)
        .join(', ');
      const totalAdded = additions.reduce((sum, a) => sum + a.added, 0);
      this.addLog(
        `⬆️ ต่อเติมชั้นตึกอัตโนมัติ +${totalAdded} ชั้น (ฟรี): ${summary}`,
        'positive'
      );
    }
    return additions;
  }

  buildAt(tileId, buildingType = null) {
    if (!this.isInBuildMode()) return { ok: false, error: 'ไม่สามารถสร้างตึกในเฟสนี้ได้' };
    const isForcedSpecial = this.state.phase === 'SPECIAL_BUILD';
    const activeBonus = this.state.phase === 'SETUP' ? this.getActiveBonusBuild() : null;
    const chosenType = buildingType || this.state.selectedBuilding;
    if (!chosenType) return { ok: false, error: 'กรุณาเลือกตึกที่จะสร้างก่อนเลือกตำแหน่งวาง' };
    if (isForcedSpecial && chosenType !== this.state.pendingForcedBuilding) {
      return { ok: false, error: 'ต้องสร้างสิ่งปลูกสร้างพิเศษที่กำหนดจากการ์ดที่อนุมัติเท่านั้น' };
    }
    if (activeBonus && chosenType !== activeBonus.type) {
      return { ok: false, error: `กรุณาวางตึกโบนัส (${activeBonus.label})` };
    }

    const tile = this.state.tiles.find((t) => t.id === tileId);
    if (!tile || tile.building !== null) return { ok: false, error: 'ช่องนี้ไม่ว่าง' };

    const isOptionalBuild = this.state.phase === 'ADVISOR' && this.state.optionalBuildMode;
    const isSpecial = this.isSpecialBuilding(chosenType);
    if (isForcedSpecial && !isSpecial) {
      return {
        ok: false,
        error: 'สามารถสร้างได้เฉพาะสิ่งปลูกสร้างพิเศษเท่านั้น',
      };
    }
    if (isOptionalBuild && !isSpecial) {
      return {
        ok: false,
        error: 'สามารถสร้างได้เฉพาะสิ่งปลูกสร้างพิเศษเท่านั้น',
      };
    }
    if (isSpecial) {
      if (!isOptionalBuild && !isForcedSpecial) {
        return { ok: false, error: 'สิ่งปลูกสร้างพิเศษสร้างได้เฉพาะเมื่อได้รับอนุมัติหรือในโหมดสร้างตึกเพิ่มเท่านั้น' };
      }
      if (!this.state.unlockedSpecialBuildings.includes(chosenType)) {
        return { ok: false, error: 'สิ่งปลูกสร้างนี้ยังไม่ได้ปลดล็อก' };
      }
      if (this.state.builtSpecialBuildings.includes(chosenType)) {
        return { ok: false, error: 'สิ่งปลูกสร้างนี้สร้างได้สูงสุด 1 ครั้งเท่านั้น' };
      }
    }

    const bStats = this.getBuildingStats(chosenType);
    if (!bStats) return { ok: false, error: 'ประเภทตึกไม่ถูกต้อง' };
    const effectiveCost = this.getEffectiveBuildCost(chosenType);
    if (this.state.funds < effectiveCost) return { ok: false, error: 'เงินทุนไม่เพียงพอ' };

    this.state.funds -= effectiveCost;
    tile.building = chosenType;
    tile.tier = bStats.tier;
    tile.floors = 1;
    tile.maxFloors = bStats.maxFloors;
    tile.builtRound = this.state.round;

    if (chosenType === 'eco') {
      const skipInc = Boolean(activeBonus && activeBonus.skipEcoIncrement);
      if (!skipInc) {
        const preDiscountBase = this.getEcoBaseCost(bStats.tier);
        this.state.ecoPurchasedCount += 1;
        this.state.ecoCurrentCost = preDiscountBase + bStats.costIncrement;
      }
    } else if (isSpecial) {
      this.state.builtSpecialBuildings.push(chosenType);
      if (bStats.growth) {
        this.state.baseGrowthRate += bStats.growth;
      }
      // President instant bonus when building a Special Building
      if (this.state.presidentId === 'alice') {
        this.state.funds += 200;
        this.addLog('👩‍💼 สกิล Alice: สร้างสิ่งปลูกสร้างพิเศษ ได้รับเงินทุนเพิ่ม +$200 ทันที', 'positive');
      } else if (this.state.presidentId === 'babara') {
        this.state.baseGrowthRate += 10;
        this.addLog('👩‍⚖️ สกิล Babara: สร้างสิ่งปลูกสร้างพิเศษ อัตราเกิดถาวรเพิ่ม +10 คน/รอบ ทันที', 'positive');
      } else if (this.state.presidentId === 'clome') {
        this.setCo2(this.state.co2 - 200);
        this.addLog('🧑‍🔬 สกิล Clome: สร้างสิ่งปลูกสร้างพิเศษ ดูดซับ CO2 ทันที -200', 'positive');
      }
    }

    this.state.selectedBuilding = null;

    const sbYieldParts = [];
    if (isSpecial) {
      if (bStats.growth) sbYieldParts.push(`อัตราเกิดถาวร ${this.fmtSigned(bStats.growth)}`);
      if (bStats.income) sbYieldParts.push(`รายได้ ${this.fmtSigned(bStats.income, '$')}/รอบ`);
      if (bStats.co2) sbYieldParts.push(`CO2 ${this.fmtSigned(bStats.co2)}/รอบ`);
    }
    const sbYieldSuffix = sbYieldParts.length > 0 ? ` • ${sbYieldParts.join(' | ')}` : '';

    this.addLog(
      isSpecial
        ? `ก่อสร้างสิ่งปลูกสร้างพิเศษ ${bStats.icon} ${bStats.name} (1 ชั้น) ที่พิกัด ${tile.id} (${
            effectiveCost > 0 ? `จ่าย -$${effectiveCost.toLocaleString()}` : 'สร้างฟรี'
          }${sbYieldSuffix})`
        : activeBonus
        ? `วางตึกโบนัส ${activeBonus.label} ที่พิกัด ${tile.id} (ฟรี)`
        : `ก่อสร้าง ${bStats.icon} ${bStats.name} (Tier ${bStats.tier} • สูงสุด ${bStats.maxFloors} ชั้น) ที่พิกัด ${tile.id} ${
            effectiveCost > 0
              ? `(จ่าย -$${effectiveCost.toLocaleString()})`
              : '(ฟรี)'
          }`,
      chosenType === 'eco' || isSpecial || activeBonus ? 'positive' : 'info'
    );

    // State transition
    if (this.state.phase === 'SETUP') {
      if (activeBonus) {
        this.state.pendingBonusBuilds.shift();
      }
      const nextBonus = this.getActiveBonusBuild();
      if (nextBonus) {
        this.state.selectedBuilding = nextBonus.type;
        this.addLog(`กรุณาคลิกช่องว่างบนกระดานเพื่อวาง ${nextBonus.label}`, 'system');
      } else {
        // Apply deferred starting policy free floor if any
        if (this.state.pendingFreeFloorType) {
          const added = this.addFreeFloorToLowest(this.state.pendingFreeFloorType);
          if (added) {
            this.addLog(
              `⬆️ นโยบายเริ่มต้น: ต่อเติมชั้นฟรีที่พิกัด ${added.tileId} (ชั้น ${added.fromFloors}→${added.toFloors}/${added.maxFloors})`,
              'positive'
            );
          }
          this.state.pendingFreeFloorType = null;
        }
        this.state.round = 1;
        this.state.phase = 'EVENT';
        this.state.history[0].funds = this.state.funds;
        this.addLog(`ก่อตั้งเมืองสำเร็จ! เข้าสู่ ${this.getCalendarInfo(1).fullLabel} — เฟส 1: เปิดการ์ดเหตุการณ์`, 'system');
      }
    } else if (this.state.phase === 'HOUSING') {
      // If still short on capacity, auto-add floors to newly built / upgradable buildings first
      if (this.state.population > this.getTotalCapacity()) {
        this.state.lastAutoFloorAdditions = this.autoAddFloorsForHousing();
      }
      if (this.getTotalCapacity() >= this.state.population) {
        this.state.phase = 'ADVISOR';
        this.addLog('ที่อยู่อาศัยเพียงพอแล้ว เข้าสู่เฟส 3: ปรึกษาที่ปรึกษา', 'system');
      } else if (!this.canExpandHousingCapacity()) {
        this.capPopulationToHousingCeiling();
        this.state.phase = 'ADVISOR';
        this.addLog('เข้าสู่เฟส 3: ปรึกษาที่ปรึกษา', 'system');
      }
    } else if (this.state.phase === 'SPECIAL_BUILD') {
      this.state.pendingForcedBuilding = null;
      this.state.lastAdvisorResult = null;
      this.state.lastInvestmentResult = null;
      this.enterPolicyPhase();
    } else if (this.state.phase === 'ADVISOR' && this.state.optionalBuildMode) {
      this.state.optionalBuildMode = false;
    }

    return { ok: true, tile, building: bStats };
  }

  toggleOptionalBuildMode(forceValue = null) {
    if (this.state.phase !== 'ADVISOR' || this.state.gameOver) return;
    this.state.optionalBuildMode =
      typeof forceValue === 'boolean' ? forceValue : !this.state.optionalBuildMode;
    this.state.demolishMode = false;
    this.state.selectedBuilding = null;
  }

  // --- Phase 1: Event Phase ---

  prepareNextEventCard(forRound = null) {
    const r = forRound !== null ? forRound : (this.state.round || 1);
    if (r === 1) {
      const safeCards = EVENT_CARDS.filter((c) => c.safeOpener);
      const chosen = safeCards[Math.floor(Math.random() * safeCards.length)];
      this.state.eventDeck = this.state.eventDeck.filter((id) => id !== chosen.id);
      this.state.nextEventCardId = chosen.id;
      return chosen;
    }

    if (this.state.eventDeck.length === 0) {
      this.state.eventDeck = this.shuffle(EVENT_CARDS.map((c) => c.id));
    }
    const cardId = this.state.eventDeck.pop();
    this.state.nextEventCardId = cardId;
    return EVENT_CARDS.find((c) => c.id === cardId);
  }

  getNextEventPreview() {
    if (!this.state || !this.state.nextEventCardId) return null;
    return EVENT_CARDS.find((c) => c.id === this.state.nextEventCardId) || null;
  }

  drawEventCard() {
    let card = null;
    if (this.state.nextEventCardId) {
      card = EVENT_CARDS.find((c) => c.id === this.state.nextEventCardId) || null;
      this.state.nextEventCardId = null;
    }
    if (!card) {
      if (this.state.round === 1) {
        const safeCards = EVENT_CARDS.filter((c) => c.safeOpener);
        card = safeCards[Math.floor(Math.random() * safeCards.length)];
        this.state.eventDeck = this.state.eventDeck.filter((id) => id !== card.id);
      } else {
        if (this.state.eventDeck.length === 0) {
          this.state.eventDeck = this.shuffle(EVENT_CARDS.map((c) => c.id));
        }
        const cardId = this.state.eventDeck.pop();
        card = EVENT_CARDS.find((c) => c.id === cardId);
      }
    }
    // Prepare next round's event card immediately for forecaster trait
    this.prepareNextEventCard(this.state.round + 1);
    return card;
  }

  canUseDisasterFund() {
    if (!this.state || this.state.gameOver) return false;
    if (this.state.traitId !== 'disaster_fund' || this.state.disasterFundUsed) return false;
    if (this.state.phase !== 'EVENT_RESOLVED' || !this.state.lastEventResult) return false;
    const res = this.state.lastEventResult;
    return res.totalFundsDelta < 0 || res.totalCo2Delta > 0 || res.popDelta < 0;
  }

  useDisasterFund() {
    if (!this.canUseDisasterFund()) {
      return { ok: false, error: 'ไม่สามารถใช้เงินสำรองภัยพิบัติได้ในขณะนี้' };
    }
    const res = this.state.lastEventResult;
    const refunds = [];
    if (res.totalFundsDelta < 0) {
      const amt = Math.abs(res.totalFundsDelta);
      this.state.funds += amt;
      res.totalFundsDelta = 0;
      refunds.push(`คืนเงิน +$${amt.toLocaleString()}`);
    }
    if (res.totalCo2Delta > 0) {
      const amt = res.totalCo2Delta;
      this.setCo2(this.state.co2 - amt);
      res.totalCo2Delta = 0;
      refunds.push(`ลด CO2 คืน -${amt.toLocaleString()}`);
    }
    if (res.popDelta < 0) {
      const amt = Math.abs(res.popDelta);
      this.state.population += amt;
      res.popDelta = 0;
      refunds.push(`คืนประชากร +${amt.toLocaleString()} คน`);
    }
    this.state.disasterFundUsed = true;
    res.disasterFundApplied = true;
    this.addLog(`🛡️ ใช้คุณสมบัติ "เงินสำรองภัยพิบัติ": ยกเลิกผลลบในเฟสเหตุการณ์ (${refunds.join(' | ')})`, 'positive');
    return { ok: true, refunds };
  }

  resolveEventPhase() {
    if (this.state.phase !== 'EVENT' || this.state.gameOver) return null;

    this.state.scarJustTriggered = false;
    this.state.lastAutoFloorAdditions = [];
    const card = this.drawEventCard();
    const projected = this.getProjectedYield();
    const counts = this.getBuildingCounts();
    const currentTier = this.getCurrentBuildingTier();
    const m = card.modifiers || {};

    // 1. Standard Yield (Income & CO2 from buildings + active policies + loan interest)
    const buildingIncome = Math.round(projected.income);
    const buildingCo2 = Math.round(projected.co2);
    const loanInterest = projected.loanInterest || 0;
    if (loanInterest < 0 && this.state.emergencyLoan && this.state.emergencyLoan.active) {
      this.state.emergencyLoan.totalInterestPaid =
        (this.state.emergencyLoan.totalInterestPaid || 0) + Math.abs(loanInterest);
    }

    // 2. Apply Event Card Modifiers
    let eventFunds = 0;
    let eventCo2 = 0;
    let tempGrowth = m.tempGrowthDelta || 0;
    let wildfireBoosted = false;
    let seaLevelBoosted = false;

    const convIncDelta = m.convIncomeMult ? Math.round(projected.convIncome * (m.convIncomeMult - 1)) : 0;
    const ecoIncDelta = m.ecoIncomeMult ? Math.round(projected.ecoIncome * (m.ecoIncomeMult - 1)) : 0;
    const totalIncMultDelta = m.totalIncomeMult
      ? Math.round((projected.buildingIncome + convIncDelta + ecoIncDelta) * (m.totalIncomeMult - 1))
      : 0;

    eventFunds += convIncDelta + ecoIncDelta + totalIncMultDelta;
    eventFunds += m.flatFunds || 0;
    eventFunds += (m.fundsPerEco || 0) * counts.eco;
    eventFunds += (m.fundsPerConv || 0) * counts.conventional;
    eventFunds += (m.fundsPerBuilding || 0) * counts.total;
    eventFunds += (m.fundsPerTier || 0) * currentTier;

    if (m.fundsPercentDelta) {
      let pctFunds = Math.round(Math.max(0, this.state.funds) * (m.fundsPercentDelta / 100));
      if (m.fundsPercentDelta < 0 && m.minAbsFundsLoss) {
        pctFunds = Math.min(pctFunds, -m.minAbsFundsLoss);
      }
      eventFunds += pctFunds;
    }

    // CO2 Modifiers (use max(0, convCo2) for multipliers so tech-negative CO2 isn't inverted)
    const convCo2Delta = m.convCo2Mult
      ? Math.round(Math.max(0, projected.convCo2) * (m.convCo2Mult - 1))
      : 0;
    eventCo2 += convCo2Delta;
    eventCo2 += m.flatCo2 || 0;
    eventCo2 += (m.co2PerEco || 0) * counts.eco;
    eventCo2 += (m.co2PerConv || 0) * counts.conventional;
    eventCo2 += (m.co2PerBuilding || 0) * counts.total;
    eventCo2 += (m.co2PerTier || 0) * currentTier;

    if (m.co2PercentDelta) {
      let pctCo2 = Math.round(this.state.co2 * (m.co2PercentDelta / 100));
      if (m.co2PercentDelta > 0 && m.minCo2Increase) {
        pctCo2 = Math.max(pctCo2, m.minCo2Increase);
      }
      eventCo2 += pctCo2;
    }

    if (m.wildfire) {
      if (this.state.hasClimateScar) {
        wildfireBoosted = true;
        eventCo2 += 3500;
        eventFunds -= 250 * currentTier;
      } else {
        eventCo2 += 1500;
        eventFunds -= 100 * currentTier;
      }
    }

    if (m.seaLevelRise) {
      if (this.state.co2 >= 15000) {
        seaLevelBoosted = true;
        eventFunds -= 150 * currentTier;
        eventCo2 += 1200;
        tempGrowth -= 15;
      } else {
        eventFunds -= 60 * currentTier;
      }
    }

    const totalFundsDelta = buildingIncome + eventFunds;
    const totalCo2Delta = buildingCo2 + eventCo2;

    // 3. Population change using flat Birth Rate (คน/รอบ) + Event tempGrowth
    const baseEffective = this.getEffectiveGrowthRate();
    const appliedGrowthRate = baseEffective + tempGrowth;
    const popDelta = appliedGrowthRate;

    // Apply all deltas
    const prevFunds = this.state.funds;
    const prevCo2 = this.state.co2;
    const prevPop = this.state.population;

    this.state.funds = prevFunds + totalFundsDelta;
    this.setCo2(prevCo2 + totalCo2Delta);
    this.state.population = Math.max(0, prevPop + popDelta);
    if (this.state.population > (this.state.maxPopulation || 0)) {
      this.state.maxPopulation = this.state.population;
    }

    // Babara passive: +$100 immediately for each new 100-population milestone reached (one-time per milestone)
    let babaraMilestoneBonus = null;
    if (this.state.presidentId === 'babara') {
      const prevMilestone = this.state.babaraPopMilestoneReached || 0;
      const newMilestone = Math.floor(this.state.population / 100) * 100;
      if (newMilestone > prevMilestone) {
        const steps = (newMilestone - prevMilestone) / 100;
        const bonus = steps * 100;
        this.state.funds += bonus;
        this.state.babaraPopMilestoneReached = newMilestone;
        babaraMilestoneBonus = { steps, threshold: newMilestone, bonus };
        this.addLog(
          `👩‍⚖️ สกิล Babara: ประชากรแตะระดับ ${newMilestone.toLocaleString()} คน! ได้รับเงินโบนัส +$${bonus.toLocaleString()} ทันที`,
          'positive'
        );
      }
    }

    const prevLevel = this.getCityLevelForPop(prevPop);
    const newLevel = this.getCityLevelForPop(this.state.population);
    let cityLevelUp = null;
    if (newLevel.id !== this.state.lastCityLevelId) {
      if (newLevel.index > prevLevel.index) {
        let ecoTokensAwarded = 0;
        const prevRewardedIdx = this.state.highestCityLevelRewardedIndex || 0;
        if (newLevel.index > prevRewardedIdx) {
          ecoTokensAwarded = newLevel.index - prevRewardedIdx;
          this.state.highestCityLevelRewardedIndex = newLevel.index;
          this.earnEcoToken(
            ecoTokensAwarded,
            `ยกระดับเมืองเป็น ${newLevel.icon} "${newLevel.name}"`
          );
        }
        cityLevelUp = {
          from: prevLevel,
          to: newLevel,
          tierUnlocked: newLevel.tier > prevLevel.tier ? newLevel.tier : null,
          ecoTokensAwarded,
        };
        const tierMsg = cityLevelUp.tierUnlocked
          ? ` (ปลดล็อกตึก Tier ${cityLevelUp.tierUnlocked}!)`
          : '';
        this.addLog(
          `${newLevel.icon} เมืองเติบโตเป็นระดับ "${newLevel.name}"${tierMsg}`,
          'positive'
        );
      }
      this.state.lastCityLevelId = newLevel.id;
    }

    this.state.lastEventResult = {
      card,
      buildingIncome,
      loanInterest,
      eventFunds,
      totalFundsDelta,
      buildingCo2,
      eventCo2,
      totalCo2Delta,
      appliedGrowthRate,
      tempGrowth,
      popDelta,
      wildfireBoosted,
      seaLevelBoosted,
      cityLevelUp,
      babaraMilestoneBonus,
    };

    const cal = this.getCalendarInfo();
    this.addLog(
      `[${cal.fullLabel}] การ์ดเหตุการณ์: ${card.icon} ${card.title} | เงิน ${this.fmtSigned(totalFundsDelta, '$')} | CO2 ${this.fmtSigned(totalCo2Delta)} | ประชากร ${this.fmtSigned(popDelta)}`,
      card.category === 'crisis' ? 'danger' : card.category === 'positive' ? 'positive' : 'info'
    );

    // Auto-trigger Disaster Fund if an event would otherwise cause immediate defeat
    if (
      this.state.traitId === 'disaster_fund' &&
      !this.state.disasterFundUsed &&
      (this.state.funds < 0 || this.state.population <= 0)
    ) {
      this.state.phase = 'EVENT_RESOLVED';
      this.useDisasterFund();
    }

    // Check immediate defeat
    if (this.checkImmediateDefeat({ type: 'EVENT_RESOLVED' })) {
      return this.state.lastEventResult;
    }

    this.state.phase = 'EVENT_RESOLVED';
    return this.state.lastEventResult;
  }

  // --- Phase 2: Housing Check ---

  proceedFromEvent() {
    if (this.state.phase !== 'EVENT_RESOLVED' || this.state.gameOver) return;

    this.state.lastAutoFloorAdditions = [];
    if (this.state.population > this.getTotalCapacity()) {
      this.state.lastAutoFloorAdditions = this.autoAddFloorsForHousing();
    }

    const capacity = this.getTotalCapacity();
    if (this.state.population > capacity) {
      if (!this.canExpandHousingCapacity()) {
        this.capPopulationToHousingCeiling();
        this.state.phase = 'ADVISOR';
        this.state.selectedBuilding = null;
      } else {
        this.state.phase = 'HOUSING';
        this.state.selectedBuilding = null;
        this.addLog(
          `ประชากร (${this.state.population.toLocaleString()}) เกินความจุเมือง (${capacity.toLocaleString()})! บังคับสร้างตึกเพิ่มทันที`,
          'warning'
        );
      }
    } else {
      this.state.phase = 'ADVISOR';
      this.state.selectedBuilding = null;
    }
  }

  // --- Phase 3: Advisor Phase ---

  removeAdvisorCardFromDeck(card) {
    if (!card || !card.id) return;
    if (!this.state.removedAdvisorCards.includes(card.id)) {
      this.state.removedAdvisorCards.push(card.id);
    }
    if (card.advisor && this.state.advisorDecks[card.advisor]) {
      this.state.advisorDecks[card.advisor] = this.state.advisorDecks[card.advisor].filter(
        (id) => id !== card.id
      );
    }
  }

  isAdvisorCardEligible(card) {
    if (!card) return false;
    if (this.state.removedAdvisorCards && this.state.removedAdvisorCards.includes(card.id)) {
      return false;
    }
    if (card.techId && this.state.unlockedTechs.includes(card.techId)) {
      return false;
    }
    if (
      card.unlockBuildingId &&
      this.state.unlockedSpecialBuildings.includes(card.unlockBuildingId)
    ) {
      return false;
    }
    return true;
  }

  selectAdvisor(advisorId) {
    if (this.state.phase !== 'ADVISOR' || this.state.gameOver) return null;
    if (this.state.lastAdvisorId && advisorId === this.state.lastAdvisorId) return null;
    const advisor = ADVISORS[advisorId];
    if (!advisor) return null;

    this.state.optionalBuildMode = false;
    this.state.selectedBuilding = null;
    this.state.lastAdvisorId = advisorId;

    // Draw a valid card (filter out already-unlocked techs and approved special-building cards)
    let deck = this.state.advisorDecks[advisorId];
    const isEligible = (cardId) => {
      const c = advisor.cards.find((x) => x.id === cardId);
      return this.isAdvisorCardEligible(c);
    };

    deck = deck.filter(isEligible);
    if (deck.length === 0) {
      deck = this.shuffle(advisor.cards.map((c) => c.id).filter(isEligible));
    }

    const cardId = deck.pop();
    this.state.advisorDecks[advisorId] = deck;
    const card = advisor.cards.find((c) => c.id === cardId);

    this.state.currentProposal = card;
    this.state.advisorProposalChoices = [card];
    this.state.activeProposalIndex = 0;
    this.state.ecoTokenExtraCardUsedThisRound = false;
    this.state.hintRevealedForProposal = false;
    this.state.hintRevealedCardIds = [];
    this.state.phase = 'ADVISOR_DECISION';
    return card;
  }

  canRerollAdvisorCard() {
    if (!this.state || this.state.gameOver) return false;
    if (this.state.phase !== 'ADVISOR_DECISION' || !this.state.currentProposal) return false;
    if (this.state.presidentId !== 'daren') return false;
    if (this.state.rerolledAdvisorThisRound) return false;
    return true;
  }

  rerollAdvisorCard() {
    if (!this.canRerollAdvisorCard()) {
      return { ok: false, error: 'ไม่สามารถจั่วการ์ดข้อเสนอใหม่ได้ (ใช้ได้ 1 ครั้ง/รอบ)' };
    }
    const oldCard = this.state.currentProposal;
    const advisorId = oldCard.advisor;
    const advisor = ADVISORS[advisorId];
    if (!advisor) return { ok: false, error: 'ไม่พบข้อมูลที่ปรึกษา' };

    this.state.rerolledAdvisorThisRound = true;

    const isEligible = (cardId) => {
      const c = advisor.cards.find((x) => x.id === cardId);
      return this.isAdvisorCardEligible(c);
    };
    const activeChoiceIds = new Set((this.state.advisorProposalChoices || []).map((c) => c.id));
    activeChoiceIds.add(oldCard.id);

    let deck = this.state.advisorDecks[advisorId].filter((id) => !activeChoiceIds.has(id) && isEligible(id));
    if (deck.length === 0) {
      deck = this.shuffle(advisor.cards.map((c) => c.id).filter((id) => !activeChoiceIds.has(id) && isEligible(id)));
    }
    if (deck.length === 0) {
      deck = [oldCard.id];
    }

    const newCardId = deck.pop();
    this.state.advisorDecks[advisorId] = deck;
    const newCard = advisor.cards.find((c) => c.id === newCardId) || oldCard;

    this.state.currentProposal = newCard;
    if (Array.isArray(this.state.advisorProposalChoices) && this.state.advisorProposalChoices.length > 0) {
      const idx = this.state.activeProposalIndex || 0;
      this.state.advisorProposalChoices[idx] = newCard;
    } else {
      this.state.advisorProposalChoices = [newCard];
      this.state.activeProposalIndex = 0;
    }
    this.state.hintRevealedForProposal = (this.state.hintRevealedCardIds || []).includes(newCard.id);
    this.addLog(
      `🧑‍💼 สกิล Daren: จั่วการ์ดข้อเสนอ${advisor.name}ใหม่ (ฟรี) → "${newCard.title}"`,
      'info'
    );
    return { ok: true, card: newCard };
  }

  // --- Eco Token: Draw 1 Extra Advisor Proposal Card (Choose 1 of 2) ---

  canUseEcoTokenExtraAdvisorCard() {
    if (!this.state || this.state.gameOver) return false;
    if (this.state.phase !== 'ADVISOR_DECISION' || !this.state.currentProposal) return false;
    if (this.state.ecoTokenExtraCardUsedThisRound) return false;
    if ((this.state.advisorProposalChoices || []).length >= 2) return false;
    return (this.state.ecoTokens || 0) >= 1;
  }

  useEcoTokenExtraAdvisorCard() {
    if (!this.canUseEcoTokenExtraAdvisorCard()) {
      return { ok: false, error: 'ไม่สามารถเปิดการ์ดที่ปรึกษาเพิ่มได้ (ต้องมีอย่างน้อย 1 Eco Token และใช้ได้ 1 ครั้ง/รอบ)' };
    }
    const baseCard = this.state.currentProposal;
    const advisorId = baseCard.advisor;
    const advisor = ADVISORS[advisorId];
    if (!advisor) return { ok: false, error: 'ไม่พบข้อมูลที่ปรึกษา' };

    const isEligible = (cardId) => {
      const c = advisor.cards.find((x) => x.id === cardId);
      return this.isAdvisorCardEligible(c);
    };

    let deck = this.state.advisorDecks[advisorId].filter((id) => id !== baseCard.id && isEligible(id));
    if (deck.length === 0) {
      deck = this.shuffle(advisor.cards.map((c) => c.id).filter((id) => id !== baseCard.id && isEligible(id)));
    }
    if (deck.length === 0) {
      return { ok: false, error: 'ไม่มีการ์ดข้อเสนออื่นเหลือในกองของที่ปรึกษาฝ่ายนี้แล้ว' };
    }

    const extraCardId = deck.pop();
    this.state.advisorDecks[advisorId] = deck;
    const extraCard = advisor.cards.find((c) => c.id === extraCardId);
    if (!extraCard) return { ok: false, error: 'ไม่พบการ์ดที่จั่วได้' };

    this.state.ecoTokens -= 1;
    this.state.ecoTokenExtraCardUsedThisRound = true;
    const choices =
      Array.isArray(this.state.advisorProposalChoices) && this.state.advisorProposalChoices.length > 0
        ? [...this.state.advisorProposalChoices, extraCard]
        : [baseCard, extraCard];
    this.state.advisorProposalChoices = choices;
    this.state.activeProposalIndex = choices.length - 1;
    this.state.currentProposal = extraCard;
    this.state.hintRevealedForProposal = (this.state.hintRevealedCardIds || []).includes(extraCard.id);

    this.addLog(
      `🪙 ใช้ 1 Eco Token (เหลือ ${this.state.ecoTokens} ชิ้น): เปิดการ์ดข้อเสนอ${advisor.name}เพิ่ม 1 ใบ → "${extraCard.title}" (เลือกดำเนินการ 1 จาก 2 ใบ)`,
      'positive'
    );
    return { ok: true, extraCard, choices };
  }

  selectAdvisorProposalChoice(index) {
    if (!this.state || this.state.phase !== 'ADVISOR_DECISION') return false;
    const choices = this.state.advisorProposalChoices || [];
    if (index < 0 || index >= choices.length) return false;
    this.state.activeProposalIndex = index;
    this.state.currentProposal = choices[index];
    this.state.hintRevealedForProposal = (this.state.hintRevealedCardIds || []).includes(choices[index].id);
    return true;
  }

  returnUnchosenAdvisorProposals(chosenCardId, advisorId) {
    const choices = this.state.advisorProposalChoices || [];
    if (choices.length > 1 && advisorId && this.state.advisorDecks[advisorId]) {
      for (const c of choices) {
        if (c && c.id !== chosenCardId && !this.state.advisorDecks[advisorId].includes(c.id)) {
          this.state.advisorDecks[advisorId].unshift(c.id);
        }
      }
    }
    this.state.advisorProposalChoices = [];
    this.state.activeProposalIndex = 0;
    this.state.ecoTokenExtraCardUsedThisRound = false;
    this.state.hintRevealedCardIds = [];
  }

  // --- Hint Token System (1 token per 2 advisor consultations; using a token skips accumulation that round) ---

  canUseHintToken() {
    if (!this.state || this.state.gameOver) return false;
    if (this.state.phase !== 'ADVISOR_DECISION' || !this.state.currentProposal) return false;
    if (this.state.hintRevealedForProposal) return false;
    return (this.state.hintTokens || 0) > 0;
  }

  describeDirectionalEffects(eff = {}, opts = {}) {
    const items = [];
    if (opts.isInvestment) {
      items.push({ stat: 'funds', icon: '💰', label: 'เงินทุน', dir: '↑ / ↓ (เสี่ยงโชค)', tone: 'neutral' });
      if (opts.unlockBuildingId) {
        items.push({ stat: 'special', icon: '🏛️', label: 'สิ่งปลูกสร้างพิเศษ (หากสำเร็จ)', dir: 'ปลดล็อก', tone: 'pos' });
      }
      return items;
    }
    if (eff.funds > 0) items.push({ stat: 'funds', icon: '💰', label: 'เงินทุน', dir: '↑ เพิ่มขึ้น', tone: 'pos' });
    else if (eff.funds < 0) items.push({ stat: 'funds', icon: '💰', label: 'เงินทุน', dir: '↓ ลดลง', tone: 'neg' });

    if (eff.co2Percent > 0) items.push({ stat: 'co2', icon: '🌫️', label: 'CO2', dir: '↑ เพิ่มขึ้น', tone: 'neg' });
    else if (eff.co2Percent < 0) items.push({ stat: 'co2', icon: '🌫️', label: 'CO2', dir: '↓ ลดลง', tone: 'pos' });

    if (eff.baseGrowth > 0) items.push({ stat: 'growth', icon: '👶', label: 'อัตราเกิด', dir: '↑ เพิ่มขึ้น', tone: 'pos' });
    else if (eff.baseGrowth < 0) items.push({ stat: 'growth', icon: '👶', label: 'อัตราเกิด', dir: '↓ ลดลง', tone: 'neg' });

    if (opts.techId) {
      items.push({ stat: 'tech', icon: '⚡', label: 'เทคโนโลยีถาวร', dir: 'ปลดล็อก', tone: 'pos' });
    }
    if (opts.unlockBuildingId) {
      items.push({ stat: 'special', icon: '🏛️', label: 'สิ่งปลูกสร้างพิเศษ', dir: 'ปลดล็อก', tone: 'neutral' });
    }
    return items;
  }

  getProposalHint(cardOverride = null) {
    const card = cardOverride || (this.state ? this.state.currentProposal : null);
    if (!card) return null;
    return {
      approveLabel: card.approveLabel || '✅ อนุมัติ / ทำ',
      rejectLabel: card.rejectLabel || '❌ ปฏิเสธ / ไม่ทำ',
      approve: this.describeDirectionalEffects(card.effects || {}, {
        isInvestment: Boolean(card.isInvestment),
        techId: card.techId || null,
        unlockBuildingId: card.unlockBuildingId || null,
      }),
      reject: this.describeDirectionalEffects(card.rejectEffects || {}, {}),
    };
  }

  useHintToken() {
    if (!this.canUseHintToken()) {
      return { ok: false, error: 'ไม่สามารถใช้ Hint Token ได้ในขณะนี้' };
    }
    const card = this.state.currentProposal;
    this.state.hintTokens -= 1;
    this.state.usedHintTokenThisRound = true;
    this.state.hintRevealedForProposal = true;
    if (!Array.isArray(this.state.hintRevealedCardIds)) this.state.hintRevealedCardIds = [];
    if (!this.state.hintRevealedCardIds.includes(card.id)) {
      this.state.hintRevealedCardIds.push(card.id);
    }
    this.addLog(
      `🔍 ใช้ Hint Token (เหลือ ${this.state.hintTokens} ชิ้น) ดูแนวโน้มผลลัพธ์ของ "${card.title}" — รอบนี้จะไม่นับสะสม Hint Token`,
      'info'
    );
    return { ok: true, hint: this.getProposalHint(card) };
  }

  getHintTokenThreshold() {
    return this.state && this.state.presidentId === 'daren' ? 1 : 2;
  }

  recordAdvisorConsultationForHintToken() {
    if (this.state.usedHintTokenThisRound) {
      return { counted: false, earned: false };
    }
    const threshold = this.getHintTokenThreshold();
    this.state.hintTokenProgress = (this.state.hintTokenProgress || 0) + 1;
    if (this.state.hintTokenProgress >= threshold) {
      this.state.hintTokenProgress = 0;
      this.state.hintTokens = (this.state.hintTokens || 0) + 1;
      this.addLog(
        `🔍 สะสมครบ ${threshold} รอบการปรึกษาที่ปรึกษา — ได้รับ Hint Token +1 ชิ้น (รวม ${this.state.hintTokens} ชิ้น)`,
        'positive'
      );
      return { counted: true, earned: true };
    }
    return { counted: true, earned: false };
  }

  getAdvisorApprovalInfo(card) {
    const isPlanChoice = Boolean(card.approveLabel || card.rejectLabel);
    const babaraExtraCost = 0;

    const baseUpfrontCost = card.isInvestment
      ? card.investment.cost
      : card.effects && card.effects.funds < 0
      ? Math.abs(card.effects.funds)
      : 0;
    const upfrontCost = baseUpfrontCost;
    const rejectFundsDelta = (card.rejectEffects && card.rejectEffects.funds) || 0;
    const rejectUpfrontCost = isPlanChoice && rejectFundsDelta < 0 ? Math.abs(rejectFundsDelta) : 0;

    const baseRequiresFunds = card.isInvestment ? 0 : card.requiresFunds || 0;
    const requiresFunds = baseRequiresFunds;
    const rejectRequiresFunds = card.rejectRequiresFunds || 0;
    const canAfford = requiresFunds > 0 ? this.state.funds >= requiresFunds : true;
    const canAffordReject = rejectRequiresFunds > 0 ? this.state.funds >= rejectRequiresFunds : true;

    return {
      isPlanChoice,
      upfrontCost,
      requiresFunds,
      canAfford,
      rejectUpfrontCost,
      rejectRequiresFunds,
      canAffordReject,
      babaraExtraCost,
      extraText: card.extraText || null,
    };
  }

  applyPresidentAdvisorEffects(_advisorId) {
    return {
      applied: false,
      label: null,
      fundsDelta: 0,
      co2Delta: 0,
      baseGrowthDelta: 0,
      popDelta: 0,
    };
  }

  applyAdvisorEffectSet(eff, techId = null, unlockBuildingId = null) {
    const s = this.state;
    const fundsDelta = eff.funds || 0;
    const co2Percent = eff.co2Percent || 0;
    const co2Delta = co2Percent ? Math.round((s.co2 * co2Percent) / 100) : 0;
    const baseGrowthDelta = eff.baseGrowth || 0;

    const before = {
      funds: s.funds,
      co2: s.co2,
      baseGrowth: s.baseGrowthRate,
      effGrowth: this.getEffectiveGrowthRate(),
    };

    const afterFunds = s.funds + fundsDelta;
    const afterBaseGrowth = s.baseGrowthRate + baseGrowthDelta;

    s.funds = afterFunds;
    this.setCo2(s.co2 + co2Delta);
    s.baseGrowthRate = afterBaseGrowth;

    let unlockedTech = null;
    if (techId && !s.unlockedTechs.includes(techId)) {
      s.unlockedTechs.push(techId);
      unlockedTech = TECH_UPGRADES[techId];
      if (unlockedTech) {
        this.earnEcoToken(1, `ปลดล็อกเทคโนโลยีถาวร ${unlockedTech.icon} ${unlockedTech.shortName}`);
      }
    }

    const unlockedBuilding = this.unlockSpecialBuilding(unlockBuildingId);

    const after = {
      funds: s.funds,
      co2: s.co2,
      baseGrowth: s.baseGrowthRate,
      effGrowth: this.getEffectiveGrowthRate(),
    };

    return {
      fundsDelta,
      co2Delta,
      co2Percent,
      baseGrowthDelta,
      before,
      after,
      tech: unlockedTech,
      unlockedBuilding,
    };
  }

  enterMandatorySpecialBuild(building) {
    if (!building || !building.id) return false;
    if (!this.hasEmptyTile() && !this.canAffordAnyDemolish()) {
      this.addLog(
        `🏛️ กระดาน 6×6 เต็มและเงินไม่พอรื้อถอนตึก — เก็บสิทธิ์ ${building.icon} ${building.name} ไว้สร้างภายหลังในโหมดสร้างตึกเพิ่ม`,
        'warning'
      );
      return false;
    }
    this.state.demolishMode = false;
    this.state.pendingForcedBuilding = building.id;
    this.state.selectedBuilding = null;
    this.state.phase = 'SPECIAL_BUILD';
    this.addLog(
      `🏛️ บังคับสร้างสิ่งปลูกสร้างพิเศษทันที: กรุณาเลือก ${building.icon} ${building.name} เพื่อนำไปวางบนกระดานเมือง`,
      'system'
    );
    return true;
  }

  deferSpecialBuild() {
    if (!this.state || this.state.gameOver || this.state.phase !== 'SPECIAL_BUILD') {
      return { ok: false, error: 'ไม่อยู่ในเฟสสร้างสิ่งปลูกสร้างพิเศษ' };
    }
    if (this.hasEmptyTile()) {
      return { ok: false, error: 'ยังมีช่องว่างบนกระดาน กรุณาวางสิ่งปลูกสร้างพิเศษ' };
    }
    const bStats = this.getBuildingStats(this.state.pendingForcedBuilding);
    this.state.pendingForcedBuilding = null;
    this.state.selectedBuilding = null;
    this.state.demolishMode = false;
    this.state.lastAdvisorResult = null;
    this.state.lastInvestmentResult = null;
    this.addLog(
      `📦 กระดานเต็ม — เก็บสิทธิ์ ${bStats ? `${bStats.icon} ${bStats.name}` : 'สิ่งปลูกสร้างพิเศษ'} ไว้สร้างภายหลังในโหมดสร้างตึกเพิ่ม`,
      'info'
    );
    this.enterPolicyPhase();
    return { ok: true };
  }

  resolveAdvisorDecision(approved) {
    if (this.state.phase !== 'ADVISOR_DECISION' || !this.state.currentProposal || this.state.gameOver) {
      return null;
    }

    const card = this.state.currentProposal;
    const advisor = ADVISORS[card.advisor];

    if (!approved) {
      const approvalInfo = this.getAdvisorApprovalInfo(card);
      if (!approvalInfo.canAffordReject) {
        return { ok: false, error: 'เงินทุนไม่เพียงพอสำหรับตัวเลือกนี้' };
      }

      const outcome = this.applyAdvisorEffectSet(card.rejectEffects || {}, null, null);
      const parts = [];
      if (outcome.fundsDelta !== 0) parts.push(`เงิน ${this.fmtSigned(outcome.fundsDelta, '$')}`);
      if (outcome.co2Delta !== 0) parts.push(`CO2 ${this.fmtSigned(outcome.co2Delta)}`);
      if (outcome.baseGrowthDelta !== 0) parts.push(`คนเกิด/รอบ ${this.fmtSigned(outcome.baseGrowthDelta)} คน`);

      const summaryText = parts.length > 0 ? ` (${parts.join(' | ')})` : ' (ไม่มีการเปลี่ยนแปลง)';
      const isNegative = outcome.fundsDelta < 0 || outcome.co2Delta > 0 || outcome.baseGrowthDelta < 0;
      const actionVerb = card.rejectLabel ? `เลือก ${card.rejectLabel}` : 'ปฏิเสธข้อเสนอ';
      this.addLog(
        `${actionVerb} ${advisor.icon} "${card.title}"${summaryText}`,
        isNegative ? 'warning' : 'info'
      );

      this.state.lastInvestmentResult = null;
      this.state.lastAdvisorResult = {
        card,
        advisor,
        approved: false,
        note: card.rejectNote || null,
        ...outcome,
      };
      this.returnUnchosenAdvisorProposals(card.id, card.advisor);
      this.state.currentProposal = null;
      this.state.hintRevealedForProposal = false;
      this.recordAdvisorConsultationForHintToken();

      if (this.checkImmediateDefeat({ type: 'ADVISOR_REJECT' })) return this.state.lastAdvisorResult;

      this.state.phase = 'ADVISOR_RESULT';
      return this.state.lastAdvisorResult;
    }

    const approvalInfo = this.getAdvisorApprovalInfo(card);
    if (!approvalInfo.canAfford) {
      return { ok: false, error: 'เงินทุนไม่เพียงพอสำหรับอนุมัติข้อเสนอนี้' };
    }

    // Handle Investment Project
    if (card.isInvestment) {
      const inv = card.investment;
      const roll = Math.random() * 100;
      const success = roll < inv.successRate;
      const fundsDelta = success ? inv.rewardProfit : -inv.cost;
      this.state.funds += fundsDelta;
      const presidentEffect = this.applyPresidentAdvisorEffects(card.advisor);
      const unlockedBuilding = success ? this.unlockSpecialBuilding(card.unlockBuildingId || null) : null;
      if (success && card.unlockBuildingId) {
        this.removeAdvisorCardFromDeck(card);
      }

      this.state.lastAdvisorResult = null;
      this.state.lastInvestmentResult = {
        card,
        success,
        roll: Math.round(roll),
        successRate: inv.successRate,
        fundsDelta: fundsDelta + (presidentEffect.fundsDelta || 0),
        presidentEffect,
        unlockedBuilding,
      };

      const unlockMsg = unlockedBuilding
        ? ` | บังคับสร้าง ${unlockedBuilding.icon} ${unlockedBuilding.name} ทันที`
        : '';
      this.addLog(
        `อนุมัติ ${card.title}: ${success ? `สำเร็จ! ได้กำไร +$${inv.rewardProfit}` : `ล้มเหลว! ขาดทุน -$${inv.cost}`}${unlockMsg}`,
        success ? 'positive' : 'danger'
      );

      this.returnUnchosenAdvisorProposals(card.id, card.advisor);
      this.state.currentProposal = null;
      this.state.hintRevealedForProposal = false;
      this.recordAdvisorConsultationForHintToken();
      if (this.checkImmediateDefeat({ type: 'INVESTMENT_RESULT', unlockedBuilding })) {
        return this.state.lastInvestmentResult;
      }

      if (unlockedBuilding && this.enterMandatorySpecialBuild(unlockedBuilding)) {
        return this.state.lastInvestmentResult;
      }

      this.state.phase = 'INVESTMENT_RESULT';
      return this.state.lastInvestmentResult;
    }

    // Standard Advisor Proposal
    const outcome = this.applyAdvisorEffectSet(card.effects || {}, card.techId || null, card.unlockBuildingId || null);
    const presidentEffect = this.applyPresidentAdvisorEffects(card.advisor);
    if (presidentEffect.applied) {
      outcome.fundsDelta += presidentEffect.fundsDelta;
      outcome.co2Delta += presidentEffect.co2Delta;
      outcome.baseGrowthDelta += presidentEffect.baseGrowthDelta;
      outcome.popDelta = presidentEffect.popDelta;
      outcome.after = {
        funds: this.state.funds,
        co2: this.state.co2,
        baseGrowth: this.state.baseGrowthRate,
        effGrowth: this.getEffectiveGrowthRate(),
      };
    }
    if (card.unlockBuildingId) {
      this.removeAdvisorCardFromDeck(card);
    }

    const parts = [];
    if (outcome.fundsDelta !== 0) parts.push(`เงิน ${this.fmtSigned(outcome.fundsDelta, '$')}`);
    if (outcome.co2Delta !== 0) parts.push(`CO2 ${this.fmtSigned(outcome.co2Delta)}`);
    if (outcome.baseGrowthDelta !== 0) parts.push(`คนเกิด/รอบ ${this.fmtSigned(outcome.baseGrowthDelta)} คน`);
    if (outcome.popDelta) parts.push(`ประชากร ${this.fmtSigned(outcome.popDelta)} คน`);
    if (outcome.tech) parts.push(`ปลดล็อก ${outcome.tech.shortName}`);
    if (outcome.unlockedBuilding) parts.push(`บังคับสร้าง ${outcome.unlockedBuilding.icon} ${outcome.unlockedBuilding.name} ทันที`);

    this.addLog(
      `อนุมัติข้อเสนอ ${advisor.icon} "${card.title}" (${parts.join(' | ')})`,
      card.advisor === 'scientist' || card.advisor === 'citizen' ? 'positive' : 'info'
    );

    this.state.lastInvestmentResult = null;
    this.state.lastAdvisorResult = {
      card,
      advisor,
      approved: true,
      note: null,
      presidentEffect,
      ...outcome,
    };
    this.returnUnchosenAdvisorProposals(card.id, card.advisor);
    this.state.currentProposal = null;
    this.state.hintRevealedForProposal = false;
    this.recordAdvisorConsultationForHintToken();

    if (this.checkImmediateDefeat({ type: 'ADVISOR_APPROVE', unlockedBuilding: outcome.unlockedBuilding })) {
      return this.state.lastAdvisorResult;
    }

    if (outcome.unlockedBuilding && this.enterMandatorySpecialBuild(outcome.unlockedBuilding)) {
      return this.state.lastAdvisorResult;
    }

    this.state.phase = 'ADVISOR_RESULT';
    return this.state.lastAdvisorResult;
  }

  proceedFromAdvisorResult() {
    if (this.state.phase !== 'ADVISOR_RESULT' || this.state.gameOver) return;
    this.state.lastAdvisorResult = null;
    this.enterPolicyPhase();
  }

  proceedFromInvestmentResult() {
    if (this.state.phase !== 'INVESTMENT_RESULT' || this.state.gameOver) return;
    this.state.lastInvestmentResult = null;
    this.enterPolicyPhase();
  }

  // --- Phase 4: Policy Phase (เปิด 4 ใบ ซื้อได้ 1 ใบ • จัดการนโยบายบนมือ/ในช่อง) ---

  addFreeFloorToLowest(typeFilter = 'any') {
    const candidates = this.state.tiles.filter((t) => {
      if (!t.building || this.isSpecialBuilding(t.building)) return false;
      if (typeFilter === 'conventional' && t.building !== 'conventional') return false;
      return t.floors < t.maxFloors;
    });
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (a.floors !== b.floors) return a.floors - b.floors;
      return (a.builtRound ?? 0) - (b.builtRound ?? 0);
    });
    const target = candidates[0];
    const fromFloors = target.floors;
    target.floors += 1;
    return {
      tileId: target.id,
      building: target.building,
      fromFloors,
      toFloors: target.floors,
      maxFloors: target.maxFloors,
    };
  }

  getLockedTechs() {
    return Object.values(TECH_UPGRADES).filter((t) => !this.state.unlockedTechs.includes(t.id));
  }

  // --- Policy System: Hand + Slots ---

  getPolicyCard(policyId) {
    return POLICY_CARDS.find((p) => p.id === policyId) || null;
  }

  getActivePolicies() {
    if (!this.state || !this.state.policySlots) return [];
    return this.state.policySlots.map((id) => this.getPolicyCard(id)).filter(Boolean);
  }

  getHandPolicies() {
    if (!this.state || !this.state.policyHand) return [];
    return this.state.policyHand.map((id) => this.getPolicyCard(id)).filter(Boolean);
  }

  /** Sum of ongoing effects from all policies currently in slots */
  getPolicyModifiers() {
    const mods = {
      fundsPerRound: 0,
      co2PerRound: 0,
      growth: 0,
      ecoCostDelta: 0,
      convIncome: 0,
      convCo2: 0,
      ecoIncome: 0,
      ecoCo2: 0,
      capacityPerFloor: 0,
      ecoCapacityPerFloor: 0,
    };
    for (const p of this.getActivePolicies()) {
      const o = p.ongoing || {};
      for (const key of Object.keys(mods)) {
        if (typeof o[key] === 'number') mods[key] += o[key];
      }
    }
    return mods;
  }

  /** Slots: 2 base → 3 at Large Community → 4 at Large City (based on peak city size reached) */
  getPolicySlotCount() {
    const peak = this.getPeakCityLevel();
    let slots = POLICY_SLOT_RULES.baseSlots;
    for (const rule of POLICY_SLOT_RULES.unlocks) {
      const idx = CITY_LEVELS.findIndex((lvl) => lvl.id === rule.cityLevelId);
      if (idx >= 0 && peak.index >= idx) slots = Math.max(slots, rule.slots);
    }
    return Math.min(POLICY_SLOT_RULES.maxSlots, slots);
  }

  getNextPolicySlotUnlock() {
    const current = this.getPolicySlotCount();
    const rule = POLICY_SLOT_RULES.unlocks.find((r) => r.slots > current);
    if (!rule) return null;
    const lvl = CITY_LEVELS.find((l) => l.id === rule.cityLevelId);
    return lvl ? { slots: rule.slots, level: lvl } : null;
  }

  /** Highest tier among standard buildings on the board (min 1) */
  getHighestBuildingTier() {
    let maxTier = 1;
    for (const t of this.state.tiles) {
      if (!t.building || this.isSpecialBuilding(t.building)) continue;
      maxTier = Math.max(maxTier, t.tier || 1);
    }
    return maxTier;
  }

  getPolicyBuyPrice() {
    const tier = this.getHighestBuildingTier();
    return POLICY_BUY_PRICES[tier] ?? POLICY_BUY_PRICES[3];
  }

  canBuyPolicy(policyId) {
    const s = this.state;
    if (s.phase !== 'POLICY' || s.gameOver) return { ok: false, reason: 'ไม่อยู่ในเฟสนโยบาย' };
    if (s.policyPurchasedThisRound) return { ok: false, reason: 'ซื้อการ์ดนโยบายไปแล้วในรอบนี้' };
    if (!s.currentPolicyChoices.includes(policyId)) return { ok: false, reason: 'การ์ดนี้ไม่ได้เปิดขายในรอบนี้' };
    const price = this.getPolicyBuyPrice();
    if (s.funds < price) return { ok: false, reason: `เงินไม่พอ (ต้องใช้ $${price.toLocaleString()})` };
    return { ok: true, reason: null, price };
  }

  canActivatePolicy(policyId) {
    const s = this.state;
    if (s.phase !== 'POLICY' || s.gameOver) return { ok: false, reason: 'เปิดใช้นโยบายได้เฉพาะในเฟสนโยบาย' };
    if (!s.policyHand.includes(policyId)) return { ok: false, reason: 'การ์ดนี้ไม่ได้อยู่บนมือ' };
    if (s.policySlots.length >= this.getPolicySlotCount()) return { ok: false, reason: 'ช่องนโยบายเต็ม' };
    const policy = this.getPolicyCard(policyId);
    if (!policy) return { ok: false, reason: 'ไม่พบการ์ดนโยบาย' };
    const cost = policy.cost || 0;
    if (s.funds < cost) return { ok: false, reason: `เงินไม่พอ (ค่าเปิดใช้ $${cost.toLocaleString()})` };
    return { ok: true, reason: null, cost };
  }

  canDeactivatePolicy(policyId) {
    const s = this.state;
    if (s.phase !== 'POLICY' || s.gameOver) return { ok: false, reason: 'ยกเลิกนโยบายได้เฉพาะในเฟสนโยบาย' };
    if (!s.policySlots.includes(policyId)) return { ok: false, reason: 'นโยบายนี้ไม่ได้ใช้งานอยู่' };
    return { ok: true, reason: null };
  }

  /** Return unbought market cards to the deck and reshuffle */
  returnPolicyChoicesToDeck() {
    const leftover = this.state.currentPolicyChoices || [];
    if (leftover.length > 0) {
      this.state.policyDeck = this.shuffle([...this.state.policyDeck, ...leftover]);
    }
    this.state.currentPolicyChoices = [];
  }

  enterPolicyPhase() {
    if (this.state.gameOver) return;
    const owned = new Set([...this.state.policyHand, ...this.state.policySlots]);
    const deck = this.shuffle(this.state.policyDeck.filter((id) => !owned.has(id)));
    this.state.currentPolicyChoices = deck.slice(0, POLICY_MARKET_SIZE);
    this.state.policyDeck = deck.slice(POLICY_MARKET_SIZE);
    this.state.policyPurchasedThisRound = false;
    this.state.phase = 'POLICY';
  }

  buyPolicy(policyId) {
    const check = this.canBuyPolicy(policyId);
    if (!check.ok) return { ok: false, error: check.reason };
    const policy = this.getPolicyCard(policyId);
    this.state.funds -= check.price;
    this.state.policyHand.push(policyId);
    this.state.currentPolicyChoices = this.state.currentPolicyChoices.filter((id) => id !== policyId);
    this.returnPolicyChoicesToDeck();
    this.state.policyPurchasedThisRound = true;
    this.addLog(
      `🛒 ซื้อการ์ดนโยบาย ${policy.icon} "${policy.name}" (-$${check.price.toLocaleString()}) เก็บไว้บนมือ — การ์ดที่เหลือสับกลับเข้ากอง`,
      'info'
    );
    return { ok: true };
  }

  skipPolicyPurchase() {
    if (this.state.phase !== 'POLICY' || this.state.policyPurchasedThisRound) return;
    this.returnPolicyChoicesToDeck();
    this.state.policyPurchasedThisRound = true;
    this.addLog('⏭️ ไม่ซื้อการ์ดนโยบายในรอบนี้ — สับการ์ดที่เปิดกลับเข้ากอง', 'info');
  }

  activatePolicy(policyId) {
    const check = this.canActivatePolicy(policyId);
    if (!check.ok) return { ok: false, error: check.reason };
    const policy = this.getPolicyCard(policyId);
    if (check.cost > 0) this.state.funds -= check.cost;
    this.state.policyHand = this.state.policyHand.filter((id) => id !== policyId);
    this.state.policySlots.push(policyId);
    this.addLog(
      `🏛️ ประกาศใช้นโยบาย ${policy.icon} "${policy.name}"${check.cost > 0 ? ` (จ่าย -$${check.cost.toLocaleString()})` : ''} — ${policy.effectSummary}`,
      'positive'
    );
    return { ok: true };
  }

  deactivatePolicy(policyId) {
    const check = this.canDeactivatePolicy(policyId);
    if (!check.ok) return { ok: false, error: check.reason };
    const policy = this.getPolicyCard(policyId);
    this.state.policySlots = this.state.policySlots.filter((id) => id !== policyId);
    this.state.policyHand.push(policyId);
    this.addLog(`📤 ยกเลิกนโยบาย ${policy.icon} "${policy.name}" — นำกลับขึ้นมือ`, 'info');
    return { ok: true };
  }

  finishPolicyPhase() {
    if (this.state.phase !== 'POLICY' || this.state.gameOver) return;
    this.returnPolicyChoicesToDeck();
    this.endRound();
  }

  // --- End of Round ---

  endRound() {
    if (this.state.gameOver) return;

    this.state.rerolledAdvisorThisRound = false;
    this.state.ecoTokenExtraCardUsedThisRound = false;
    this.state.advisorProposalChoices = [];
    this.state.activeProposalIndex = 0;
    this.state.usedHintTokenThisRound = false;
    this.state.hintRevealedForProposal = false;
    this.state.hintRevealedCardIds = [];

    // 1. Check Irreversible Tipping Point at 27,000 CO2
    if (this.state.co2 >= 27000 && !this.state.hasClimateScar) {
      this.state.hasClimateScar = true;
      this.state.scarJustTriggered = true;
      this.addLog(
        '⚠️ จุดเปลี่ยนวิกฤตคาร์บอน! CO2 แตะ 27,000 — ระบบนิเวศเสียหายถาวร จำนวนคนเกิดลดลง -100 คน/รอบ ตลอดเกม!',
        'danger'
      );
    }

    if (this.state.co2 >= 25000) {
      this.state.everReached25k = true;
    }

    // 2. Record Round History for SVG Chart
    const currentCal = this.getCalendarInfo();
    this.state.history.push({
      round: this.state.round,
      label: currentCal.shortLabel,
      population: this.state.population,
      funds: this.state.funds,
      co2: this.state.co2,
      effectiveGrowth: this.getEffectiveGrowthRate(),
    });

    // 3. Check Defeat
    if (this.checkImmediateDefeat({ type: 'END_ROUND' })) return;

    this.finishEndRoundTransition();
  }

  finishEndRoundTransition() {
    if (this.state.gameOver) return;
    const currentCal = this.getCalendarInfo();

    // 4. Check Victory (only if targetRounds is set)
    if (this.state.targetRounds && this.state.round >= this.state.targetRounds) {
      this.triggerVictory();
      return;
    }

    // 5. Advance to next month (and check Season Change & New Year)
    const prevYear = currentCal.year;
    const prevSeason = currentCal.season;
    this.state.round += 1;
    const nextCal = this.getCalendarInfo();
    if (nextCal.year > prevYear) {
      this.addLog(`🎉 ขึ้นปีใหม่! เข้าสู่ปีที่ ${nextCal.year} (${nextCal.monthName})`, 'system');
    }
    if (nextCal.season && prevSeason && nextCal.season.id !== prevSeason.id) {
      this.state.lastSeasonChange = {
        from: prevSeason,
        to: nextCal.season,
        ecoTokensAwarded: 1,
        year: nextCal.year,
      };
      this.earnEcoToken(
        1,
        `เปลี่ยนฤดูกาลจาก ${prevSeason.icon} ${prevSeason.name} → ${nextCal.season.icon} ${nextCal.season.name}`
      );
    } else {
      this.state.lastSeasonChange = null;
    }
    this.state.phase = 'EVENT';
    this.state.lastEventResult = null;
  }

  finishEndlessGame() {
    if (this.state.gameOver) return;
    const lastHist = this.state.history[this.state.history.length - 1];
    if (!lastHist || lastHist.round !== this.state.round) {
      this.state.history.push({
        round: this.state.round,
        label: this.getCalendarInfo().shortLabel,
        population: this.state.population,
        funds: this.state.funds,
        co2: this.state.co2,
        effectiveGrowth: this.getEffectiveGrowthRate(),
      });
    }
    this.triggerVictory();
  }

  // --- Emergency Loan System (Bankruptcy Lifeline) ---

  getEmergencyLoanRemainingQuota() {
    const taken = (this.state && this.state.emergencyLoan && this.state.emergencyLoan.loansTakenCount) || 0;
    return Math.max(0, EMERGENCY_LOAN_CONFIG.maxLoansPerGame - taken);
  }

  canOfferEmergencyLoan() {
    if (!this.state || this.state.gameOver) return false;
    const loan = this.state.emergencyLoan;
    if (loan && loan.active) return false;
    if (this.getEmergencyLoanRemainingQuota() <= 0) return false;
    return this.state.funds + EMERGENCY_LOAN_CONFIG.principal >= 0;
  }

  triggerEmergencyLoanOffer(resumeContext = null) {
    const principal = EMERGENCY_LOAN_CONFIG.principal;
    const interestPerMonth = EMERGENCY_LOAN_CONFIG.interestPerMonth;
    const maxLoans = EMERGENCY_LOAN_CONFIG.maxLoansPerGame;
    const nextLoanNumber = ((this.state.emergencyLoan && this.state.emergencyLoan.loansTakenCount) || 0) + 1;
    const deficitFunds = this.state.funds;
    this.state.pendingEmergencyLoanOffer = {
      deficitFunds,
      principal,
      interestPerMonth,
      fundsAfterLoan: deficitFunds + principal,
      loanNumber: nextLoanNumber,
      maxLoans,
      previousPhase: this.state.phase,
      resumeContext: resumeContext || { type: this.state.phase },
    };
    this.state.optionalBuildMode = false;
    this.state.demolishMode = false;
    this.state.selectedBuilding = null;
    this.state.phase = 'EMERGENCY_LOAN';
    this.addLog(
      `🚨 เงินทุนติดลบ (-$${Math.abs(deficitFunds).toLocaleString()})! ธนาคารกลางโลกยื่นข้อเสนอเงินกู้ฉุกเฉินครั้งที่ ${nextLoanNumber}/${maxLoans} +$${principal.toLocaleString()} (ดอกเบี้ยคงที่ -$${interestPerMonth}/เดือน)`,
      'warning'
    );
  }

  acceptEmergencyLoan() {
    if (
      !this.state ||
      this.state.gameOver ||
      this.state.phase !== 'EMERGENCY_LOAN' ||
      !this.state.pendingEmergencyLoanOffer
    ) {
      return { ok: false, error: 'ไม่มีข้อเสนอเงินกู้ฉุกเฉินในขณะนี้' };
    }
    const offer = this.state.pendingEmergencyLoanOffer;
    this.state.funds += offer.principal;
    const loan = this.state.emergencyLoan || {};
    loan.active = true;
    loan.principal = offer.principal;
    loan.interestPerMonth = offer.interestPerMonth;
    loan.takenRound = this.state.round;
    loan.loansTakenCount = (loan.loansTakenCount || 0) + 1;
    this.state.emergencyLoan = loan;
    this.state.pendingEmergencyLoanOffer = null;

    this.addLog(
      `🏦 ยอมรับเงินกู้ฉุกเฉินครั้งที่ ${loan.loansTakenCount}/${EMERGENCY_LOAN_CONFIG.maxLoansPerGame} +$${offer.principal.toLocaleString()} (คงเหลือ $${this.state.funds.toLocaleString()}) — ดอกเบี้ยคงที่ -$${offer.interestPerMonth}/เดือน สามารถกดชำระคืนเงินต้น $${offer.principal.toLocaleString()} ได้ทุกเมื่อเมื่อมีเงินพอ`,
      'positive'
    );

    const ctx = offer.resumeContext || {};
    if (ctx.type === 'EVENT_RESOLVED') {
      this.state.phase = 'EVENT_RESOLVED';
    } else if (ctx.type === 'ADVISOR_REJECT') {
      this.state.phase = 'ADVISOR_RESULT';
    } else if (ctx.type === 'INVESTMENT_RESULT') {
      if (!ctx.unlockedBuilding || !this.enterMandatorySpecialBuild(ctx.unlockedBuilding)) {
        this.state.phase = 'INVESTMENT_RESULT';
      }
    } else if (ctx.type === 'ADVISOR_APPROVE') {
      if (!ctx.unlockedBuilding || !this.enterMandatorySpecialBuild(ctx.unlockedBuilding)) {
        this.state.phase = 'ADVISOR_RESULT';
      }
    } else if (ctx.type === 'END_ROUND') {
      const lastHist = this.state.history[this.state.history.length - 1];
      if (lastHist && lastHist.round === this.state.round) {
        lastHist.funds = this.state.funds;
      }
      this.finishEndRoundTransition();
    } else {
      this.state.phase = offer.previousPhase || 'EVENT';
    }

    return { ok: true, funds: this.state.funds, loan: this.state.emergencyLoan };
  }

  declineEmergencyLoan() {
    if (!this.state || this.state.gameOver || this.state.phase !== 'EMERGENCY_LOAN') {
      return { ok: false, error: 'ไม่มีข้อเสนอเงินกู้ฉุกเฉินในขณะนี้' };
    }
    this.state.pendingEmergencyLoanOffer = null;
    this.triggerDefeat(
      'Bankruptcy',
      'ปฏิเสธข้อเสนอเงินกู้ฉุกเฉินขณะเงินทุนติดลบ (< $0) — องค์กรบริหารโลกล้มละลาย'
    );
    return { ok: true };
  }

  canRepayEmergencyLoan() {
    if (!this.state || this.state.gameOver) return false;
    if (this.state.phase === 'PRE_GAME' || this.state.phase === 'EMERGENCY_LOAN') return false;
    const loan = this.state.emergencyLoan;
    if (!loan || !loan.active) return false;
    return this.state.funds >= loan.principal;
  }

  repayEmergencyLoan() {
    if (!this.canRepayEmergencyLoan()) {
      return { ok: false, error: 'ยังไม่สามารถชำระหนี้เงินกู้ฉุกเฉินได้ (ต้องมีเงินทุนครบตามเงินต้น)' };
    }
    const loan = this.state.emergencyLoan;
    const paid = loan.principal;
    const rate = loan.interestPerMonth || EMERGENCY_LOAN_CONFIG.interestPerMonth;
    this.state.funds -= paid;
    loan.active = false;
    loan.principal = 0;
    loan.takenRound = null;

    this.addLog(
      `✅ ชำระคืนเงินกู้ฉุกเฉินครบ -$${paid.toLocaleString()} แล้ว! ยกเลิกภาระดอกเบี้ย -$${rate}/เดือน (คงเหลือ $${this.state.funds.toLocaleString()})`,
      'positive'
    );
    return { ok: true, paid, remainingFunds: this.state.funds };
  }

  checkImmediateDefeat(resumeContext = null) {
    if (this.state.population <= 0) {
      this.state.population = 0;
      this.triggerDefeat('Human Extinction', 'ประชากรลดลงจนเหลือ 0 — มนุษยชาติสูญพันธุ์');
      return true;
    }
    if (this.state.funds < 0) {
      if (this.canOfferEmergencyLoan()) {
        this.triggerEmergencyLoanOffer(resumeContext);
        return true;
      }
      const alreadyInDebt = Boolean(this.state.emergencyLoan && this.state.emergencyLoan.active);
      const quotaExhausted = this.getEmergencyLoanRemainingQuota() <= 0;
      this.triggerDefeat(
        'Bankruptcy',
        alreadyInDebt
          ? 'เงินทุนติดลบ (< $0) ขณะที่ยังมีหนี้เงินกู้ฉุกเฉินค้างชำระ — องค์กรบริหารโลกล้มละลาย'
          : quotaExhausted
          ? `เงินทุนติดลบ (< $0) และใช้สิทธิ์เงินกู้ฉุกเฉินครบ ${EMERGENCY_LOAN_CONFIG.maxLoansPerGame} ครั้งต่อเกมแล้ว — องค์กรบริหารโลกล้มละลาย`
          : 'เงินทุนติดลบ (< $0) เกินวงเงินกู้ฉุกเฉิน — องค์กรบริหารโลกล้มละลาย'
      );
      return true;
    }
    return false;
  }

  getPeakPopulation() {
    if (!this.state) return 0;
    const histMax = (this.state.history || []).reduce((m, h) => Math.max(m, h.population || 0), 0);
    return Math.max(this.state.maxPopulation || 0, this.state.population || 0, histMax);
  }

  getPeakCityLevel() {
    return this.getCityLevelForPop(this.getPeakPopulation());
  }

  triggerDefeat(reasonCode, reasonText) {
    this.state.gameOver = true;
    this.state.victory = false;
    this.state.phase = 'GAME_OVER';
    this.state.optionalBuildMode = false;
    this.state.demolishMode = false;
    this.state.pendingForcedBuilding = null;
    this.state.selectedBuilding = null;
    this.state.defeatReason = { code: reasonCode, text: reasonText };

    // Push final point if not already recorded for this round
    const lastHist = this.state.history[this.state.history.length - 1];
    if (!lastHist || lastHist.round !== this.state.round) {
      this.state.history.push({
        round: this.state.round,
        label: this.getCalendarInfo().shortLabel,
        population: this.state.population,
        funds: this.state.funds,
        co2: this.state.co2,
        effectiveGrowth: this.getEffectiveGrowthRate(),
      });
    }

    const peakPop = this.getPeakPopulation();
    const peakLevel = this.getPeakCityLevel();
    this.addLog(
      `💀 จบเกม (${this.formatDuration(this.state.round)} • ประชากรสูงสุด ${peakPop.toLocaleString()} คน • ${peakLevel.name}): ${reasonText}`,
      'danger'
    );
  }

  triggerVictory() {
    this.state.gameOver = true;
    this.state.victory = true;
    this.state.phase = 'GAME_OVER';
    this.state.optionalBuildMode = false;
    this.state.demolishMode = false;
    this.state.pendingForcedBuilding = null;
    this.state.selectedBuilding = null;

    const peakPop = this.getPeakPopulation();
    const peakLevel = this.getPeakCityLevel();
    this.addLog(
      `🏆 จบเกมสำเร็จ! อยู่รอดได้ ${this.formatDuration(this.state.round)} • ประชากรสูงสุด ${peakPop.toLocaleString()} คน • ระดับเมือง ${peakLevel.name}`,
      'positive'
    );
  }

  fmtSigned(num, prefix = '') {
    if (num > 0) return `+${prefix}${num.toLocaleString()}`;
    if (num < 0) return `-${prefix}${Math.abs(num).toLocaleString()}`;
    return `${prefix}0`;
  }
}
