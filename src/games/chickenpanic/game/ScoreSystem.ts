export function getComboMultiplier(combo: number): number {
  if (combo >= 20) return 8;
  if (combo >= 15) return 6;
  if (combo >= 10) return 5;
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  return 1;
}

export function getComboMilestoneLabel(combo: number): string | null {
  if (combo === 20) return 'FEATHERED LEGEND!';
  if (combo === 15) return 'ABSOLUTE POULTRY!';
  if (combo === 10) return 'BARNSTORMER!';
  if (combo === 6) return 'UNHINGED!';
  if (combo === 3) return 'NICE FLAP!';
  return null;
}

export interface ScoreBreakdown {
  distancePoints: number;
  cornPoints: number;
  enemyPoints: number;
  nearMissPoints: number;
  bossPoints: number;
  noHitBonus: number;
  total: number;
}

export class ScoreSystem {
  public score = 0;
  public distancePoints = 0;
  public cornPoints = 0;
  public enemyPoints = 0;
  public nearMissPoints = 0;
  public bossPoints = 0;
  public combo = 0;
  public comboTimer = 0;
  public comboDuration = 4.2;
  private distanceAccumulator = 0;

  public reset(): void {
    this.score = 0;
    this.distancePoints = 0;
    this.cornPoints = 0;
    this.enemyPoints = 0;
    this.nearMissPoints = 0;
    this.bossPoints = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.distanceAccumulator = 0;
  }

  public resetCombo(): void {
    this.combo = 0;
    this.comboTimer = 0;
  }

  public get multiplier(): number {
    return getComboMultiplier(this.combo);
  }

  public get timerRatio(): number {
    if (this.combo <= 0 || this.comboDuration <= 0) return 0;
    return Math.max(0, Math.min(1, this.comboTimer / this.comboDuration));
  }

  public setComboDurationBonus(bonusSeconds: number): void {
    this.comboDuration = 4.2 + Math.max(0, bonusSeconds);
  }

  public extendComboTimer(extraSeconds = 2.0): void {
    if (this.combo > 0) {
      this.comboTimer = Math.min(this.comboDuration, this.comboTimer + extraSeconds);
    }
  }

  public tick(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
  }

  public addDistance(metersDelta: number, bonusMult: number): void {
    this.distanceAccumulator += metersDelta;
    if (this.distanceAccumulator >= 1) {
      const whole = Math.floor(this.distanceAccumulator);
      this.distanceAccumulator -= whole;
      const pts = Math.round(whole * 1 * bonusMult);
      this.distancePoints += pts;
      this.score += pts;
    }
  }

  public addCorn(basePoints: number, bonusMult: number): { points: number; milestone: string | null } {
    this.combo += 1;
    this.comboTimer = this.comboDuration;
    const pts = Math.round(basePoints * this.multiplier * bonusMult);
    this.cornPoints += pts;
    this.score += pts;
    return { points: pts, milestone: getComboMilestoneLabel(this.combo) };
  }

  public addEnemyHit(bonusMult: number, comboBoost = 1): { points: number; milestone: string | null } {
    let milestone: string | null = null;
    for (let i = 0; i < comboBoost; i++) {
      this.combo += 1;
      const m = getComboMilestoneLabel(this.combo);
      if (m) milestone = m;
    }
    this.comboTimer = this.comboDuration;
    const pts = Math.round(150 * this.multiplier * bonusMult);
    this.enemyPoints += pts;
    this.score += pts;
    return { points: pts, milestone };
  }

  public addNearMiss(bonusMult: number, basePts = 75): number {
    this.extendComboTimer(2.1);
    const pts = Math.round(basePts * this.multiplier * bonusMult);
    this.nearMissPoints += pts;
    this.score += pts;
    return pts;
  }

  public addMissionBonus(points: number, bonusMult: number): number {
    const pts = Math.round(points * bonusMult);
    this.cornPoints += pts;
    this.score += pts;
    return pts;
  }

  public addBossDefeat(bonusMult: number): number {
    const pts = Math.round(2000 * bonusMult);
    this.bossPoints += pts;
    this.score += pts;
    return pts;
  }

  public getLevelBreakdown(noHit: boolean): ScoreBreakdown {
    const noHitBonus = noHit ? 500 : 0;
    const total = this.distancePoints + this.cornPoints + this.enemyPoints + this.nearMissPoints + this.bossPoints + noHitBonus;
    return {
      distancePoints: this.distancePoints,
      cornPoints: this.cornPoints,
      enemyPoints: this.enemyPoints,
      nearMissPoints: this.nearMissPoints,
      bossPoints: this.bossPoints,
      noHitBonus,
      total,
    };
  }
}
