import * as Phaser from 'phaser';
import { STAGE_IDS, currentStreak } from '../../shared/progress';
import type { StageId, VictoryOutcome, WeaponId } from '../../shared/progress';
import {
  ARENAS,
  groundYAt,
  isInBrazier,
  isKnockedDownhill,
  pillarHit,
  windAt,
} from './arenas';
import {
  ARROW_UNLOCK_STAGE,
  arrowPhaseAt,
  arrowsEndAt,
  doArrowsLand,
  resolveArrows,
} from './arrows';
import type { ArrowPhase } from './arrows';
import { ArrowShower } from './ArrowShower';
import { PLAYER_TEXTURES } from './assets';
import { createBout, shareText, survivorShareText } from './bouts';
import type { Bout, SceneMode } from './bouts';
import { resolveStrike } from './combat';
import type { StrikeResult } from './combat';
import { DroppedWeapon } from './DroppedWeapon';
import { EnemyBrain } from './EnemyBrain';
import { Fighter, separateFighters } from './Fighter';
import type { GameUi } from './GameUi';
import { loadPoses, releasePoses } from './loadPoses';
import type { InputController } from './InputController';
import type { MusicPlayer } from './MusicPlayer';
import { Projectile } from './Projectile';
import type { ProgressStore } from './ProgressStore';
import { copyResult } from './share';
import { ROUND_HEAL, isTired, tirednessDamage } from './survivor';
import type { SurvivorRun } from './survivor';
import type { ScoreReport, SurvivorStore } from './SurvivorStore';
import { TrainingCoach } from './TrainingCoach';
import {
  BODY_HALF,
  MAX_SEPARATION,
  STEP_MS,
  WORLD,
  emptyIntent,
} from './types';
import type { ArenaDef, AttackKind, Facing, Wind } from './types';

const INTRO_TICKS = 75;
const KO_TICKS = 110;
const PLAYER_HEALTH = 100;
const PILLAR_GRIP = 34;
const DOWNHILL_GRIP = 10;
const SCORCH_TICKS = 150;
const FLOAT_TEXT_OFFSET = 265;

type Phase = 'rack' | 'intro' | 'fight' | 'ko' | 'result';
type SceneData = {
  mode?: SceneMode;
  stageId?: StageId;
  weaponId?: WeaponId;
  /** Set when continuing a survivor run. */
  run?: SurvivorRun;
};

export type GameServices = {
  store: ProgressStore;
  survivors: SurvivorStore;
  input: InputController;
  music: MusicPlayer;
  ui: GameUi;
};

export class CombatScene extends Phaser.Scene {
  private arena: ArenaDef = ARENAS[1];
  private bout: Bout;
  /** The weapon chosen for duels, remembered while other modes are open. */
  private weaponId: WeaponId = 'unarmed';
  private survivorWeapon: WeaponId = 'unarmed';
  private run: SurvivorRun | null = null;
  private scoreReport: Promise<ScoreReport> | null = null;
  private isNewBest = false;
  private coach: TrainingCoach | null = null;
  private phase: Phase = 'rack';
  private phaseTicks = 0;
  private fightTicks = 0;
  private accumulator = 0;
  private hitstop = 0;
  private matchId = '';
  private outcome: VictoryOutcome | null = null;
  private resultTitle = '';
  private wind: Wind = { active: 0, warning: 0 };
  private arrowPhase: ArrowPhase = 'calm';
  private shower: ArrowShower;
  private drops: DroppedWeapon[] = [];
  private projectiles: Projectile[] = [];
  private player: Fighter;
  private enemy: Fighter;
  private brain: EnemyBrain;
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private gusts: Record<
    Facing,
    Phaser.GameObjects.Particles.ParticleEmitter
  > | null = null;
  private readonly reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  constructor(private readonly services: GameServices) {
    super('CombatScene');
  }

  /** Phaser reuses the scene object, so every bout resets its state here. */
  init({ mode, stageId, weaponId, run }: SceneData) {
    const { progress, today } = this.services.store;
    this.weaponId =
      weaponId && progress.weapons[weaponId] ? weaponId : 'unarmed';
    this.run = run ?? null;
    this.scoreReport = null;
    this.isNewBest = false;
    this.bout = createBout({
      mode: mode ?? 'duel',
      stageId: stageId ?? null,
      weaponId: mode === 'survivor' ? this.survivorWeapon : this.weaponId,
      round: (run?.cleared ?? 0) + 1,
      today,
      progress,
      arrows: this.services.store.arrows,
    });
    this.arena = ARENAS[this.bout.stageId];
    this.coach = null;
    this.phase = 'rack';
    this.phaseTicks = 0;
    this.fightTicks = 0;
    this.accumulator = 0;
    this.hitstop = 0;
    this.outcome = null;
    this.resultTitle = '';
    this.wind = { active: 0, warning: 0 };
    this.arrowPhase = 'calm';
    this.drops = [];
    this.projectiles = [];
    this.gusts = null;
  }

  create() {
    const { store, input, music, ui } = this.services;
    const { bout } = this;
    const { enemy } = bout;

    music.play(this.arena.music);
    this.buildArena();
    this.shower = new ArrowShower(this, this.arena);
    releasePoses(this.textures, ['player', enemy.texture], this.boutWeapons());
    this.loadFighterPoses();
    this.player = new Fighter(this, this.arena, {
      x: 570,
      facing: 1,
      health: PLAYER_HEALTH * bout.rule.health,
      power: 1,
      character: 'player',
      textures: PLAYER_TEXTURES,
      weaponId: bout.playerWeapon,
      tier: bout.playerTier,
    });
    this.enemy = new Fighter(this, this.arena, {
      x: 1030,
      facing: -1,
      health: enemy.health * bout.rule.health,
      power: enemy.power,
      character: enemy.texture,
      textures: {
        idle: enemy.texture,
        attack: enemy.texture,
        block: enemy.texture,
        hurt: enemy.texture,
      },
      weaponId: bout.opponentWeapon,
      tier: bout.opponentTier,
    });
    if (this.run) this.player.health = this.run.health;
    this.brain = new EnemyBrain(enemy);
    this.sparks = this.add
      .particles(0, 0, 'fx_spark', {
        speed: { min: 120, max: 480 },
        lifespan: { min: 160, max: 380 },
        scale: { start: 0.9, end: 0 },
        blendMode: Phaser.BlendModes.ADD,
        emitting: false,
      })
      .setDepth(20);

    this.updateCamera(1);
    const onResize = () => this.updateCamera(1);
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize)
    );

    input.setEnabled(false);
    ui.setTextures(this.textures);
    if (bout.mode === 'training') this.beginTraining();
    else if (this.run) this.beginBout();
    else if (store.isNewcomer) this.openWelcome();
    else this.openRack();
  }

  override update(time: number, delta: number) {
    // Capped, so coming back to a hidden tab does not fast-forward the bout.
    this.accumulator += Math.min(delta, 100);
    while (this.accumulator >= STEP_MS) {
      this.accumulator -= STEP_MS;
      this.tick();
    }
    const alpha = this.accumulator / STEP_MS;
    this.player.render(alpha, time, this.arena);
    this.enemy.render(alpha, time, this.arena);
    for (const projectile of this.projectiles) projectile.render(alpha);
    this.shower.render(alpha);
    this.updateCamera(1 - Math.exp(-delta / 140));
    if (this.phase !== 'rack' && this.phase !== 'result') {
      const { ui } = this.services;
      ui.update(this.player, this.enemy);
      if (this.run) ui.setTimer(this.survivedMs, isTired(this.fightTicks));
    }
  }

  // ------------------------------------------------------------- Bout flow

  private openWelcome() {
    const { store, ui } = this.services;
    ui.showWelcome({
      onTraining: () => this.scene.restart({ mode: 'training' }),
      onSkip: () => {
        store.markTrained();
        this.openRack();
      },
    });
  }

  private openRack() {
    const { store, survivors, ui } = this.services;
    const { bout } = this;
    const isSurvivor = bout.mode === 'survivor';
    const weaponId = isSurvivor ? this.survivorWeapon : this.weaponId;
    if (bout.mode === 'training') return;
    ui.showRack({
      mode: bout.mode,
      bout,
      progress: store.progress,
      weaponId,
      today: store.today,
      dailyClears: store.dailyClears,
      best: survivors.best,
      boards: bout.mode === 'survivor' ? survivors.loadBoards() : null,
      onMode: (mode) => this.scene.restart({ mode, weaponId: this.weaponId }),
      onTraining: () =>
        this.scene.restart({ mode: 'training', weaponId: this.weaponId }),
      onStage: (stageId) =>
        this.scene.restart({
          mode: bout.mode,
          stageId,
          weaponId: this.weaponId,
        }),
      onWeapon: (weaponId) => {
        const tier = isSurvivor ? 1 : (store.progress.weapons[weaponId] ?? 1);
        if (isSurvivor) this.survivorWeapon = weaponId;
        else this.weaponId = weaponId;
        this.bout = { ...this.bout, playerWeapon: weaponId, playerTier: tier };
        this.loadFighterPoses();
        this.player.equip(weaponId, tier);
      },
      onArrows: (enabled) => {
        store.setArrows(enabled);
        this.bout = { ...this.bout, arrows: enabled };
      },
      onFight: () => this.beginBout(),
    });
  }

  /** Either fighter can end up with either weapon, so both need both styles. */
  private boutWeapons(): WeaponId[] {
    return ['unarmed', this.bout.playerWeapon, this.bout.opponentWeapon];
  }

  private loadFighterPoses() {
    const weapons = this.boutWeapons();
    const { texture } = this.arena.enemy;
    loadPoses(this, 'player', PLAYER_TEXTURES.idle, weapons);
    loadPoses(this, texture, texture, weapons);
  }

  private beginTraining() {
    const { ui } = this.services;
    this.beginBout();
    ui.setSkip(() => this.finishTraining());
    this.coach = new TrainingCoach((text) => ui.setNotice(text));
  }

  private finishTraining() {
    const { store, input, ui } = this.services;
    store.markTrained();
    input.setEnabled(false);
    this.setPhase('result');
    ui.showTrainingDone(() =>
      this.scene.restart({ mode: 'duel', weaponId: this.weaponId })
    );
  }

  private beginBout() {
    if (this.phase !== 'rack') return;
    const { input, ui, store, survivors } = this.services;
    const { mode, daily } = this.bout;
    // The menu may have been left open past midnight (UTC).
    if (daily && daily.day !== store.today) {
      this.scene.restart({ mode, weaponId: this.weaponId });
      return;
    }
    if (mode === 'survivor')
      this.run ??= {
        session: survivors.start(),
        cleared: 0,
        ticks: 0,
        health: this.player.health,
      };
    this.matchId = crypto.randomUUID();
    this.setPhase('intro');
    ui.showFight('You', this.bout.enemy.name);
    const titles: Record<SceneMode, string> = {
      duel: `Stage ${this.arena.id}`,
      hands: 'Hand-to-hand',
      daily: `Daily #${daily?.number ?? ''}`,
      training: 'Training',
      survivor: `Round ${(this.run?.cleared ?? 0) + 1}`,
    };
    ui.announce(titles[mode], 900);
    input.setEnabled(true);
  }

  private setPhase(phase: Phase) {
    this.phase = phase;
    this.phaseTicks = 0;
  }

  private checkKnockout() {
    const playerDown = this.player.health <= 0;
    const enemyDown = this.enemy.health <= 0;
    if (!playerDown && !enemyDown) return;

    const { store, input, ui } = this.services;
    input.setEnabled(false);
    if (playerDown) this.player.knockOut();
    if (enemyDown) this.enemy.knockOut();
    this.setPhase('ko');
    ui.announce('K.O.!', 1500);
    if (this.run) {
      this.reportSurvivor(this.run, !playerDown);
      return;
    }

    if (playerDown) {
      this.resultTitle = enemyDown ? 'Double K.O.' : 'Defeated';
      return;
    }
    this.resultTitle = 'Victory';
    const { mode, opponentWeapon, daily } = this.bout;
    if (mode === 'training' || mode === 'survivor') return;
    // Saved straight away, so closing the game now does not lose the win.
    this.outcome = store.recordVictory({
      matchId: this.matchId,
      mode,
      stageId: this.arena.id,
      opponentWeapon,
      winningWeapon: this.player.weapon.id,
      day: daily?.day ?? null,
    });
  }

  private get survivedMs() {
    return Math.floor(((this.run?.ticks ?? 0) + this.fightTicks) * STEP_MS);
  }

  /** Runs after every round, so closing the game keeps the rounds already won. */
  private reportSurvivor(run: SurvivorRun, won: boolean) {
    const { survivors } = this.services;
    const ms = this.survivedMs;
    const cleared = run.cleared + (won ? 1 : 0);
    this.isNewBest = survivors.recordBest({ ms, rounds: cleared });
    this.scoreReport = run.session.then((runId) =>
      survivors.report(runId, ms, cleared)
    );
    this.run = {
      ...run,
      cleared,
      health: Math.min(PLAYER_HEALTH, this.player.health + ROUND_HEAL),
    };
  }

  private openSurvivorResult(run: SurvivorRun) {
    const { ui } = this.services;
    const ms = this.survivedMs;
    const rounds = run.cleared;
    ui.showSurvivorResult({
      ms,
      rounds,
      isBest: this.isNewBest,
      report:
        this.scoreReport ??
        Promise.resolve({ status: 'unranked', boards: null }),
      onShare: () => void copyResult(survivorShareText(ms, rounds)),
      onContinue: () =>
        this.scene.restart({ mode: 'survivor', weaponId: this.weaponId }),
    });
  }

  private openNextRound(run: SurvivorRun) {
    // Starts on the weapon just used, including one that was snatched.
    this.survivorWeapon = this.player.weapon.id;
    this.services.ui.showNextRound({
      cleared: run.cleared,
      ms: this.survivedMs,
      health: Math.round(run.health),
      weaponId: this.survivorWeapon,
      onWeapon: (weaponId) => {
        this.survivorWeapon = weaponId;
      },
      onNext: () =>
        this.scene.restart({
          mode: 'survivor',
          weaponId: this.weaponId,
          run: { ...run, ticks: run.ticks + this.fightTicks },
        }),
      onEnd: () => this.openSurvivorResult(run),
    });
  }

  private openResult() {
    this.setPhase('result');
    if (this.run) {
      if (this.player.health > 0) this.openNextRound(this.run);
      else this.openSurvivorResult(this.run);
      return;
    }
    const { outcome } = this;
    const { mode, daily } = this.bout;
    const { store, ui } = this.services;
    let stageId = this.arena.id;
    if (mode === 'duel' && outcome?.progress.stageWins[stageId] === 1)
      stageId = STAGE_IDS.find((id) => id > this.arena.id) ?? stageId;

    const streak = currentStreak(store.progress, store.today);
    const { health, maxHealth } = this.player;
    const summary =
      outcome && daily
        ? shareText(
            daily,
            Math.round((this.fightTicks * STEP_MS) / 1000),
            Math.ceil((health / maxHealth) * 100),
            streak
          )
        : null;
    ui.showResult({
      title: this.resultTitle,
      mode,
      outcome,
      arrowsUnlocked:
        mode === 'duel' &&
        this.arena.id === ARROW_UNLOCK_STAGE &&
        outcome?.progress.stageWins[ARROW_UNLOCK_STAGE] === 1,
      streak,
      onShare: summary ? () => void copyResult(summary) : null,
      onContinue: () =>
        this.scene.restart({
          mode,
          stageId,
          weaponId:
            mode === 'duel' && outcome?.tempered
              ? outcome.tempered.weaponId
              : this.weaponId,
        }),
    });
  }

  // ------------------------------------------------------------ Simulation

  private tick() {
    const { player, enemy, services } = this;
    player.snapshot();
    enemy.snapshot();
    this.shower.snapshot();
    if (this.phase === 'rack') {
      // Lets the preview settle into the selected weapon's stance.
      player.updateHand();
      enemy.updateHand();
      return;
    }
    if (this.phase === 'result') return;
    for (const drop of this.drops) drop.step();
    if (this.hitstop > 0) {
      // Button presses made during hitstop are kept for the next tick.
      this.hitstop--;
      return;
    }

    this.phaseTicks++;
    this.shower.step();
    const fighting = this.phase === 'fight';
    const playerIntent = services.input.consume();
    if (fighting) {
      this.fightTicks++;
      this.updateWind();
      if (this.bout.arrows) this.updateArrows();
      const drop = this.drops.find(({ embedded }) => embedded);
      const spares = this.projectiles
        .filter(
          ({ state, weaponId }) =>
            state === 'landed' && weaponId === enemy.weapon.id
        )
        .map(({ x }) => x);
      player.readIntent(playerIntent);
      enemy.readIntent(
        this.coach?.decide(enemy, player, this.fightTicks) ??
          this.brain.decide(
            enemy,
            player,
            drop?.x ?? null,
            this.fightTicks,
            spares
          )
      );
      this.trySnatch(player);
      this.trySnatch(enemy);
    } else {
      player.readIntent(emptyIntent());
      enemy.readIntent(emptyIntent());
    }

    this.stepFighter(player, enemy);
    this.stepFighter(enemy, player);
    this.limitDistance();
    separateFighters(player, enemy, this.arena);
    for (const fighter of [player, enemy]) this.launchProjectiles(fighter);
    for (const projectile of this.projectiles)
      projectile.step(this.wind.active);

    if (fighting) {
      this.resolveStrikes();
      this.resolveProjectiles();
      if (this.bout.arrows && doArrowsLand(this.fightTicks)) this.landArrows();
      for (const fighter of [player, enemy]) {
        this.applyHazards(fighter);
        this.checkGrip(fighter);
      }
      if (this.run) {
        const damage = tirednessDamage(this.fightTicks);
        player.health = Math.max(0, player.health - damage);
      }
      if (this.coach?.update(player, enemy)) {
        this.finishTraining();
        return;
      }
      this.checkKnockout();
    } else if (this.phase === 'intro' && this.phaseTicks >= INTRO_TICKS) {
      this.setPhase('fight');
      // In training, this would cover the instructions.
      if (!this.coach) services.ui.announce('Fight!', 700);
    } else if (this.phase === 'ko' && this.phaseTicks >= KO_TICKS) {
      this.openResult();
    }
  }

  private opponentOf(fighter: Fighter) {
    return fighter === this.player ? this.enemy : this.player;
  }

  private stepFighter(fighter: Fighter, foe: Fighter) {
    const gap = Math.abs(foe.x - fighter.x) - BODY_HALF;
    fighter.step({
      arena: this.arena,
      wind: this.wind,
      foeX: foe.x,
      allowThrow: this.drops.length === 0 || gap <= BODY_HALF + 12,
    });
    if (fighter.wallKicked) this.burst(fighter.x, fighter.y - 60, 0xfff0b0, 10);
  }

  private limitDistance() {
    const { player, enemy } = this;
    if (Math.abs(player.x - enemy.x) <= MAX_SEPARATION) return;
    for (const fighter of [player, enemy]) {
      const foe = this.opponentOf(fighter);
      const movedAway =
        Math.abs(fighter.x - foe.x) > Math.abs(fighter.prevX - foe.x);
      // Knockback is never cut short, so hazards near the edges still work.
      if (!movedAway || fighter.isKnockedBack) continue;
      fighter.x = fighter.prevX;
      fighter.vx = 0;
      fighter.settle(this.arena);
    }
  }

  private trySnatch(fighter: Fighter) {
    if (!fighter.wantsGrab) return;
    const drop = this.drops.find((item) => item.canBeSnatchedFrom(fighter.x));
    if (!drop) return;
    fighter.equip(drop.weaponId, drop.tier, drop.ammo);
    this.drops = this.drops.filter((item) => item !== drop);
    this.burst(drop.x, fighter.y - 70, 0xffd23f, 24);
    drop.destroy();
    this.services.ui.announce(
      fighter === this.player
        ? `${fighter.weapon.name} snatched!`
        : 'Your rival is armed again!'
    );
  }

  private checkGrip(fighter: Fighter) {
    if (fighter.grip > 0 || fighter.health <= 0) return;
    const isPlayer = fighter === this.player;
    if (fighter.weapon.id === 'unarmed') {
      fighter.breakPosture();
      this.floatText(fighter, 'GUARD BROKEN', '#ffd23f');
      return;
    }
    const foe = this.opponentOf(fighter);
    const { weaponId, tier, ammo } = fighter.disarm();
    const direction: Facing = foe.x < fighter.x ? -1 : 1;
    this.drops.push(
      new DroppedWeapon(
        this,
        this.arena,
        weaponId,
        tier,
        ammo,
        { x: fighter.x, y: fighter.y - 150 },
        direction
      )
    );
    this.impact(12, 0.01);
    this.services.ui.announce(
      isPlayer ? 'You lost your weapon!' : 'Disarmed! Snatch it!',
      1500
    );
  }

  private resolveStrikes() {
    const { player, enemy } = this;
    // Both are checked before either lands, so two strikes can trade.
    const playerHits = this.canHit(player, enemy);
    const enemyHits = this.canHit(enemy, player);
    const playerStrike = playerHits ? this.prepareStrike(player, enemy) : null;
    const enemyStrike = enemyHits ? this.prepareStrike(enemy, player) : null;
    playerStrike?.();
    enemyStrike?.();
  }

  private canHit(attacker: Fighter, defender: Fighter) {
    const strike = attacker.liveStrike;
    if (!strike || defender.invulnerable > 0) return false;
    if (
      strike.kind === 'throw' &&
      (!defender.grounded || defender.isKnockedBack)
    )
      return false;
    const dx = defender.x - attacker.x;
    const inFront = dx * attacker.facing >= 0;
    return (
      inFront &&
      Math.abs(dx) - BODY_HALF <= strike.reach &&
      Math.abs(defender.y - attacker.y) < 135
    );
  }

  /** Works out the result now and returns a function that applies it. */
  private prepareStrike(attacker: Fighter, defender: Fighter) {
    const strike = attacker.liveStrike;
    if (!strike) return null;
    const direction: Facing = defender.x < attacker.x ? -1 : 1;
    const facingAttacker = defender.facing !== direction;
    const result = resolveStrike({
      kind: strike.kind,
      move: strike.move,
      weapon: attacker.weapon,
      tier: attacker.tier,
      power: attacker.power,
      gap: Math.abs(defender.x - attacker.x) - BODY_HALF,
      defenderWeapon: defender.weapon,
      blocking: defender.state === 'BLOCK' && facingAttacker,
      parrying: defender.isParrying && facingAttacker,
      slipping: defender.slipping,
    });

    this.applyRule(result);

    return () => {
      attacker.markConnected();
      this.coach?.onStrike(
        attacker === this.player,
        strike.kind,
        result.outcome
      );
      const x = defender.x - direction * BODY_HALF;
      const y = defender.y - 130;
      if (result.outcome === 'parry') {
        attacker.parriedBy(defender.weapon, direction === 1 ? -1 : 1);
        this.burst(x, y, 0x7cecff, 26);
        this.impact(11, 0.005);
        this.floatText(defender, 'PARRY', '#7cecff');
        return;
      }
      this.landStrike(defender, result, direction, strike.kind, { x, y });
    };
  }

  private applyRule(result: StrikeResult) {
    const { damage, grip } = this.bout.rule;
    result.damage *= damage;
    result.grip *= grip;
  }

  /** Applies a strike that was not parried. Used for close and thrown attacks. */
  private landStrike(
    defender: Fighter,
    result: StrikeResult,
    direction: Facing,
    kind: AttackKind,
    { x, y }: { x: number; y: number }
  ) {
    defender.receive(result, direction);
    if (result.outcome === 'block') {
      this.burst(x, y, 0xbfd7ff, 8);
      this.impact(3, 0);
      return;
    }
    if (
      result.outcome === 'hit' &&
      isKnockedDownhill(this.arena, defender.x, defender.vx) &&
      defender.hazardCooldown === 0
    ) {
      defender.hazardCooldown = 50;
      defender.extendStun(16);
      defender.drainGrip(DOWNHILL_GRIP);
      this.floatText(defender, 'DOWNHILL!', '#ffb0a0');
    }
    const heavy = kind !== 'light';
    this.burst(x, y, heavy ? 0xff8a3d : 0xffe07a, heavy ? 24 : 12);
    this.impact(heavy ? 8 : 4, heavy ? 0.007 : 0.002);
    if (result.outcome === 'crush')
      this.floatText(defender, 'GUARD CRUSH', '#ff8a3d');
    else if (result.critical) this.floatText(defender, 'CRITICAL', '#ff5d6c');
  }

  private launchProjectiles(fighter: Fighter) {
    const { ranged } = fighter.weapon;
    if (!ranged) return;
    for (let index = 0; index < fighter.released; index++)
      this.projectiles.push(
        new Projectile(this, this.arena, fighter, ranged, index)
      );
  }

  private resolveProjectiles() {
    for (const projectile of this.projectiles) {
      const target = this.opponentOf(projectile.owner);
      if (target.invulnerable === 0 && projectile.touches(target))
        this.hitWithProjectile(projectile, target);
    }

    this.projectiles = this.projectiles.filter((projectile) => {
      const collector = [this.player, this.enemy].find((fighter) =>
        projectile.canBeCollectedBy(fighter)
      );
      if (!collector) return true;
      collector.ammo++;
      this.burst(projectile.x, projectile.y, 0xffd23f, 8);
      projectile.destroy();
      return false;
    });
  }

  private hitWithProjectile(projectile: Projectile, target: Fighter) {
    const { direction, weapon, tier, power, ranged } = projectile;
    const facingThrow = target.facing !== direction;
    const result = resolveStrike({
      kind: 'heavy',
      move: ranged.move,
      weapon,
      tier,
      power,
      // Dead zones only matter for weapons swung by hand.
      gap: Infinity,
      defenderWeapon: target.weapon,
      blocking: target.state === 'BLOCK' && facingThrow,
      parrying: target.isParrying && facingThrow,
      slipping: target.slipping,
    });
    this.applyRule(result);
    projectile.drop();

    const point = { x: target.x - direction * BODY_HALF, y: projectile.y };
    if (result.outcome === 'parry') {
      // The thrower is out of reach, so a parry only knocks the weapon down.
      this.burst(point.x, point.y, 0x7cecff, 18);
      this.impact(4, 0);
      this.floatText(target, 'DEFLECTED', '#7cecff');
      return;
    }
    this.landStrike(target, result, direction, 'light', point);
  }

  private applyHazards(fighter: Fighter) {
    const { arena } = this;
    const knockedBack = fighter.isKnockedBack;

    if (
      knockedBack &&
      fighter.hazardCooldown === 0 &&
      Math.abs(fighter.vx) > 2
    ) {
      const pillar = pillarHit(
        arena,
        fighter.prevX,
        fighter.prevX + fighter.vx,
        BODY_HALF
      );
      if (pillar !== undefined) {
        const direction = Math.sign(fighter.vx);
        fighter.x = pillar - direction * BODY_HALF;
        fighter.vx *= -0.35;
        fighter.settle(arena);
        fighter.hazardCooldown = 60;
        fighter.extendStun(12);
        fighter.drainGrip(PILLAR_GRIP);
        this.burst(pillar, fighter.y - 110, 0xffd59a, 26);
        this.impact(9, 0.01);
        this.floatText(fighter, 'PILLAR SLAM', '#ffd59a');
      }
    }

    if (
      knockedBack &&
      fighter.scorchTicks === 0 &&
      isInBrazier(arena, fighter.x)
    ) {
      fighter.scorchTicks = SCORCH_TICKS;
      this.floatText(fighter, 'SCORCHED', '#ff9a3c');
    }
    if (fighter.scorchTicks > 0) {
      fighter.scorchTicks--;
      fighter.drainGrip(0.16);
      if (fighter.scorchTicks % 10 === 0)
        this.burst(fighter.x, fighter.y - 100, 0xff7a2f, 4);
    }
  }

  private updateWind() {
    const previous = this.wind;
    this.wind = windAt(this.arena, this.fightTicks);
    const { active, warning } = this.wind;
    if (active === previous.active && warning === previous.warning) return;
    this.updateNotice();
    for (const direction of [-1, 1] as const) {
      const emitter = this.gusts?.[direction];
      if (active === direction) emitter?.start();
      else emitter?.stop();
    }
  }

  private updateArrows() {
    this.shower.launch(this.fightTicks);
    const phase = arrowPhaseAt(this.fightTicks);
    if (phase === this.arrowPhase) return;
    this.arrowPhase = phase;
    if (phase === 'warning')
      this.brain.noticeArrows(this.fightTicks, arrowsEndAt(this.fightTicks));
    this.updateNotice();
  }

  private landArrows() {
    for (const fighter of [this.player, this.enemy]) {
      this.shower.stopAt(fighter.x);
      if (fighter.invulnerable > 0) continue;
      const { guardTicks } = fighter;
      const result = resolveArrows(guardTicks);
      fighter.receive(result, fighter.facing);
      if (result.outcome === 'block') {
        this.burst(fighter.x, fighter.y - 210, 0xbfd7ff, 8);
        continue;
      }
      this.burst(fighter.x, fighter.y - 170, 0xff8a3d, 16);
      this.impact(4, 0.004);
      this.floatText(
        fighter,
        guardTicks > 0 ? 'BLOCKED TOO LATE' : 'CAUGHT OUT',
        '#ff5d6c'
      );
    }
  }

  /** Arrows come first, because they are more dangerous than the wind. */
  private updateNotice() {
    const { active, warning } = this.wind;
    const arrow = (active || warning) === 1 ? '→' : '←';
    let text = '';
    if (this.arrowPhase === 'warning')
      text = 'Arrows! Stop attacking and hold Block';
    else if (this.arrowPhase === 'volley') text = 'Keep blocking!';
    else if (active) text = `${arrow} Gust ${arrow}`;
    else if (warning) text = `Wind rising ${arrow}`;
    this.services.ui.setNotice(text);
  }

  // --------------------------------------------------------------- Effects

  private burst(x: number, y: number, color: number, count: number) {
    this.sparks.setParticleTint(color);
    this.sparks.explode(count, x, y);
  }

  private impact(hitstop: number, shake: number) {
    this.hitstop = Math.max(this.hitstop, hitstop);
    if (shake > 0 && !this.reducedMotion.matches)
      this.cameras.main.shake(130, shake);
  }

  private floatText(fighter: Fighter, text: string, color: string) {
    const label = this.add
      .text(fighter.x, fighter.y - FLOAT_TEXT_OFFSET, text, {
        fontFamily: 'Arial Black, Arial, sans-serif',
        fontSize: '30px',
        color,
        stroke: '#241632',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(30);
    this.tweens.add({
      targets: label,
      y: label.y - 60,
      alpha: 0,
      duration: 850,
      ease: 'Cubic.easeIn',
      onComplete: () => label.destroy(),
    });
  }

  /** Frames both fighters. `follow` is how far to move towards the target (0 to 1). */
  private updateCamera(follow: number) {
    const camera = this.cameras.main;
    const { width, height } = this.scale;
    if (width <= 0 || height <= 0) return;
    const worldHeight = WORLD.bottom - WORLD.top;
    const minZoom = Math.max(width / WORLD.width, height / worldHeight);
    const maxZoom = Math.max(minZoom, height / 640);
    const distance = Math.abs(this.player.x - this.enemy.x);
    const zoom = Phaser.Math.Clamp(width / (distance + 420), minZoom, maxZoom);
    const nextZoom = Math.max(
      minZoom,
      Phaser.Math.Linear(camera.zoom, zoom, follow)
    );

    const halfWidth = width / nextZoom / 2;
    const halfHeight = height / nextZoom / 2;
    const middle = (this.player.x + this.enemy.x) / 2;
    const x = Phaser.Math.Linear(camera.midPoint.x, middle, follow);
    camera.setZoom(nextZoom);
    camera.centerOn(
      Phaser.Math.Clamp(
        x,
        halfWidth,
        Math.max(halfWidth, WORLD.width - halfWidth)
      ),
      WORLD.bottom - halfHeight
    );
  }

  // ----------------------------------------------------------------- Arena

  private buildArena() {
    const { arena } = this;
    this.cameras.main.setBackgroundColor(arena.colors.skyTop);
    const backdrop = this.add
      .image(WORLD.width / 2, WORLD.bottom, arena.texture)
      .setOrigin(0.5, 1);
    backdrop.setScale(
      Math.max(
        WORLD.width / backdrop.width,
        (WORLD.bottom - WORLD.top) / backdrop.height
      )
    );

    this.drawGround();
    this.drawPillars();
    if (arena.braziers) this.addBraziers();
    if (arena.rain) this.addRain();
    if (arena.wind) this.gusts = { [-1]: this.addGust(-1), 1: this.addGust(1) };
  }

  /** Drawn over the backdrop, so feet always line up with the floor. */
  private drawGround() {
    const { arena } = this;
    const { ground, groundEdge } = arena.colors;
    const surface: Phaser.Math.Vector2[] = [];
    for (let x = 0; x <= WORLD.width; x += 20)
      surface.push(new Phaser.Math.Vector2(x, groundYAt(arena, x)));

    const graphics = this.add.graphics().setDepth(2);
    graphics.fillStyle(ground, 1);
    graphics.fillPoints(
      [
        ...surface,
        new Phaser.Math.Vector2(WORLD.width, WORLD.bottom),
        new Phaser.Math.Vector2(0, WORLD.bottom),
      ],
      true
    );
    graphics.lineStyle(8, groundEdge, 1);
    graphics.strokePoints(surface);
    graphics.lineStyle(3, groundEdge, 0.3);
    for (let x = 40; x < WORLD.width; x += 100) {
      const y = groundYAt(arena, x);
      graphics.lineBetween(x, y + 26, x - 26, WORLD.bottom);
    }
  }

  private drawPillars() {
    const graphics = this.add.graphics().setDepth(5);
    for (const x of this.arena.pillars) {
      const base = groundYAt(this.arena, x);
      graphics
        .fillStyle(0x6f3b1f, 1)
        .fillRoundedRect(x - 20, 190, 40, base - 186, 10);
      graphics
        .fillStyle(0xc9783f, 1)
        .fillRoundedRect(x - 15, 194, 26, base - 194, 8);
      graphics.fillStyle(0xffd166, 1);
      for (const y of [225, 390, base - 40])
        graphics.fillRect(x - 21, y, 42, 12);
      graphics.fillStyle(0x6f3b1f, 1).fillCircle(x, 184, 24);
      graphics.fillStyle(0xc9783f, 1).fillCircle(x - 2, 182, 18);
    }
  }

  private addRain() {
    this.add
      .particles(0, 0, 'fx_rain', {
        x: { min: 0, max: WORLD.width + 200 },
        y: WORLD.top - 30,
        speedX: -130,
        speedY: { min: 950, max: 1250 },
        rotate: 7,
        lifespan: 900,
        frequency: 22,
        quantity: 3,
        alpha: { min: 0.25, max: 0.6 },
      })
      .setDepth(15);
  }

  private addGust(direction: Facing) {
    return this.add
      .particles(0, 0, 'fx_wind', {
        x: { min: -200, max: WORLD.width + 200 },
        y: { min: 60, max: WORLD.groundY - 20 },
        speedX: { min: direction * 900, max: direction * 1300 },
        lifespan: 520,
        frequency: 26,
        quantity: 2,
        alpha: { start: 0.65, end: 0 },
        emitting: false,
      })
      .setDepth(15);
  }

  private addBraziers() {
    const graphics = this.add.graphics().setDepth(13);
    for (const x of [58, WORLD.width - 58]) {
      const y = groundYAt(this.arena, x);
      graphics.fillStyle(0x2a1235, 1).fillRect(x - 8, y - 60, 16, 66);
      graphics
        .fillStyle(0xffb03a, 1)
        .fillRoundedRect(x - 44, y - 84, 88, 26, 10);
      this.add
        .particles(x, y - 84, 'fx_spark', {
          x: { min: -30, max: 30 },
          speedY: { min: -190, max: -90 },
          speedX: { min: -20, max: 20 },
          lifespan: { min: 350, max: 700 },
          scale: { start: 1.9, end: 0.1 },
          tint: [0xffe066, 0xff8a1f, 0xff4020],
          alpha: { start: 0.8, end: 0 },
          frequency: 28,
          blendMode: Phaser.BlendModes.ADD,
        })
        .setDepth(12);
    }
  }
}
