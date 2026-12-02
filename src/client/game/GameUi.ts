import type * as Phaser from 'phaser';
import {
  MAX_TIER,
  WEAPON_IDS,
  currentStreak,
  isStageUnlocked,
} from '../../shared/progress';
import { formatTime } from '../../shared/survivor';
import type { Board, SurvivorBoards } from '../../shared/survivor';
import type {
  Progress,
  StageId,
  VictoryOutcome,
  WeaponId,
} from '../../shared/progress';
import { ARENAS, ARENA_LIST } from './arenas';
import { ARROW_UNLOCK_STAGE, areArrowsUnlocked } from './arrows';
import type { Bout, MenuMode, SceneMode } from './bouts';
import type { Fighter } from './Fighter';
import { hasServer } from './platform';
import type { Action, InputController } from './InputController';
import type { MusicPlayer } from './MusicPlayer';
import type { ScoreReport, ScoreStatus, SurvivorBest } from './SurvivorStore';
import { MAX_GRIP } from './types';
import { WEAPONS, temperStyle } from './weapons';

const ICON_SIZE = 96;

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = ''
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

type Plate = {
  root: HTMLElement;
  name: HTMLElement;
  weapon: HTMLElement;
  health: HTMLElement;
  grip: HTMLElement;
  gripTrack: HTMLElement;
};

const createPlate = (side: 'left' | 'right'): Plate => {
  const root = element('div', `plate plate-${side}`);
  const name = element('div', 'plate-name');
  const healthTrack = element('div', 'bar bar-health');
  const health = element('div', 'bar-fill');
  const gripTrack = element('div', 'bar bar-grip');
  const grip = element('div', 'bar-fill');
  const weapon = element('div', 'plate-weapon');
  healthTrack.append(health);
  gripTrack.append(grip);
  root.append(name, healthTrack, gripTrack, weapon);
  return { root, name, weapon, health, grip, gripTrack };
};

const TOUCH_BUTTONS: readonly {
  action: Action;
  label: string;
  title: string;
}[] = [
  { action: 'left', label: '◀', title: 'Move left' },
  { action: 'jump', label: '▲', title: 'Jump or wall-kick' },
  { action: 'right', label: '▶', title: 'Move right' },
  { action: 'grab', label: 'Grab', title: 'Snatch weapon or throw' },
  { action: 'block', label: 'Block', title: 'Block or parry' },
  { action: 'light', label: 'Light', title: 'Light strike' },
  { action: 'heavy', label: 'Heavy', title: 'Heavy strike' },
];

const MODE_TABS: readonly { mode: MenuMode; label: string }[] = [
  { mode: 'daily', label: 'Daily' },
  { mode: 'duel', label: 'Weapon duel' },
  { mode: 'hands', label: 'Hand-to-hand' },
  { mode: 'survivor', label: 'Survivor' },
];

export type RackOptions = {
  mode: MenuMode;
  bout: Bout;
  progress: Progress;
  weaponId: WeaponId;
  today: string;
  dailyClears: number | null;
  /** The best survivor run on this device. */
  best: SurvivorBest | null;
  /** Only loaded for survivor mode. Resolves to null if it cannot be loaded. */
  boards: Promise<SurvivorBoards | null> | null;
  onMode: (mode: MenuMode) => void;
  onTraining: () => void;
  onStage: (stageId: StageId) => void;
  onWeapon: (weaponId: WeaponId) => void;
  onArrows: (enabled: boolean) => void;
  onFight: () => void;
};

export type ResultOptions = {
  title: string;
  mode: SceneMode;
  outcome: VictoryOutcome | null;
  /** True when this win unlocked arrow showers. */
  arrowsUnlocked: boolean;
  streak: number;
  onShare: (() => void) | null;
  onContinue: () => void;
};

export type SurvivorResultOptions = {
  ms: number;
  rounds: number;
  isBest: boolean;
  report: Promise<ScoreReport>;
  onShare: () => void;
  onContinue: () => void;
};

export type NextRoundOptions = {
  cleared: number;
  ms: number;
  health: number;
  weaponId: WeaponId;
  onWeapon: (weaponId: WeaponId) => void;
  onNext: () => void;
  onEnd: () => void;
};

type WeaponPicker = {
  weaponId: WeaponId;
  /** Returns undefined for weapons that cannot be picked. */
  tierOf: (weaponId: WeaponId) => number | undefined;
  onWeapon: (weaponId: WeaponId) => void;
};

const SCORE_MESSAGES: Record<ScoreStatus, string> = {
  saved: 'Score saved to the leaderboard.',
  queued:
    'You seem to be offline. Your score will be sent when you open Survivor again. Do that within 6 hours.',
  unranked: hasServer
    ? 'This run is not on the leaderboard. You need to be logged in and online when it starts.'
    : 'Leaderboards are only available when you play on Reddit.',
};

const createButton = (
  className: string,
  label: string,
  onClick: () => void
) => {
  const button = element('button', className, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
};

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** HUD, touch buttons and menus, drawn as HTML so they fit any screen shape. */
export class GameUi {
  private readonly hud = element('div', 'hud');
  private readonly controls = element('div', 'controls');
  private readonly notice = element('div', 'notice');
  private readonly timer = element('div', 'timer');
  private readonly banner = element('div', 'banner');
  private readonly overlay = element('div', 'overlay');
  private readonly skip = element('div', 'skip');
  private readonly sound = element('div', 'sound');
  private readonly soundButton: HTMLButtonElement;
  private readonly player = createPlate('left');
  private readonly enemy = createPlate('right');
  private readonly icons = new Map<WeaponId, HTMLCanvasElement>();
  private textures: Phaser.Textures.TextureManager | null = null;
  private bannerTimer = 0;

  constructor(
    private readonly root: HTMLElement,
    input: InputController,
    music: MusicPlayer
  ) {
    this.soundButton = this.createSoundButton(music);
    this.banner.setAttribute('role', 'status');
    this.hud.append(this.player.root, this.enemy.root);
    this.buildControls(input);
    root.replaceChildren(
      this.hud,
      this.timer,
      this.notice,
      this.banner,
      this.controls,
      this.skip,
      this.sound,
      this.overlay
    );
    this.setMode('menu');

    const enableTouch = () => document.body.classList.add('touch');
    if (window.matchMedia('(any-pointer: coarse)').matches) enableTouch();
    window.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') enableTouch();
    });
  }

  setTextures(textures: Phaser.Textures.TextureManager) {
    this.textures = textures;
  }

  showFight(playerName: string, enemyName: string) {
    this.player.name.textContent = playerName;
    this.enemy.name.textContent = enemyName;
    this.overlay.replaceChildren();
    this.skip.replaceChildren();
    this.timer.textContent = '';
    this.sound.replaceChildren(this.soundButton);
    this.setMode('fight');
    // Takes focus off the Fight button, so Space grabs instead of clicking it.
    this.root.focus();
  }

  update(player: Fighter, enemy: Fighter) {
    this.updatePlate(this.player, player);
    this.updatePlate(this.enemy, enemy);
  }

  setTimer(ms: number, tired: boolean) {
    const text = `${formatTime(ms)}${tired ? ' · Tired!' : ''}`;
    if (this.timer.textContent !== text) this.timer.textContent = text;
    this.timer.classList.toggle('tired', tired);
  }

  setNotice(text: string) {
    if (this.notice.textContent !== text) this.notice.textContent = text;
  }

  announce(text: string, duration = 1100) {
    window.clearTimeout(this.bannerTimer);
    this.banner.textContent = text;
    this.banner.classList.add('visible');
    this.bannerTimer = window.setTimeout(
      () => this.banner.classList.remove('visible'),
      duration
    );
  }

  /** Shows a Skip button during training. It goes away with the next screen. */
  setSkip(onSkip: () => void) {
    this.skip.replaceChildren(
      createButton('secondary', 'Skip training', onSkip)
    );
  }

  showWelcome({
    onTraining,
    onSkip,
  }: {
    onTraining: () => void;
    onSkip: () => void;
  }) {
    const panel = element('section', 'panel panel-result');
    const start = createButton('primary', 'Start quick training', onTraining);
    panel.append(
      element('h1', 'panel-title', 'Welcome to the Akhara'),
      element(
        'p',
        'hazard',
        'Empty your rival’s yellow Grip bar to knock their weapon loose. Then snatch it and win the bout.'
      ),
      start,
      createButton('secondary', 'Skip to the game', onSkip)
    );
    this.openPanel(panel, start);
  }

  showTrainingDone(onContinue: () => void) {
    const panel = element('section', 'panel panel-result');
    const button = createButton('primary', 'Choose a bout', onContinue);
    panel.append(
      element('h1', 'panel-title', 'You’re ready'),
      element(
        'p',
        'hazard',
        'Win a duel to keep your rival’s weapon. The weapon you win with gets stronger.'
      ),
      button
    );
    this.openPanel(panel, button);
  }

  showRack(options: RackOptions) {
    const { mode, bout, progress } = options;
    const arena = ARENAS[bout.stageId];
    const panel = element('section', 'panel');

    const tabs = element('div', 'modes');
    for (const tab of MODE_TABS) {
      const button = createButton('mode', tab.label, () =>
        options.onMode(tab.mode)
      );
      button.setAttribute('aria-pressed', String(tab.mode === mode));
      tabs.append(button);
    }
    panel.append(tabs);

    let scrollTarget: HTMLElement | null = null;
    if (mode === 'daily') {
      panel.append(...this.createDailyDetails(options));
    } else if (mode === 'survivor') {
      const { nodes, selected } = this.createRack({
        ...options,
        tierOf: () => 1,
      });
      panel.append(...this.createSurvivorDetails(options), ...nodes);
      scrollTarget = selected;
    } else {
      panel.append(
        this.createStages(options),
        element('h1', 'panel-title', arena.name),
        element('p', 'hazard', arena.hazard)
      );
      if (mode === 'duel') {
        const opponent = element('p', 'opponent');
        const unclaimed = progress.weapons[bout.opponentWeapon] === undefined;
        opponent.append(
          `${arena.enemy.name} carries the `,
          element('strong', '', WEAPONS[bout.opponentWeapon].name),
          unclaimed ? '. Win to claim it.' : '.'
        );
        const { nodes, selected } = this.createRack({
          ...options,
          tierOf: (id) => progress.weapons[id],
        });
        panel.append(opponent, ...nodes);
        scrollTarget = selected;
      } else {
        panel.append(...this.createHandsDetails(options));
      }
      panel.append(...this.createArrowOption(options));
    }

    const fight = createButton(
      'primary',
      mode === 'survivor' ? 'Start run' : 'Fight',
      options.onFight
    );
    panel.append(fight);
    if (options.boards) panel.append(this.createLeaderboard(options.boards));
    panel.append(
      createButton('secondary', 'Training', options.onTraining),
      element(
        'p',
        'keys',
        'A/D move (double-tap to dash) · W jump · J light · K heavy · L block · E snatch or throw'
      )
    );
    this.openPanel(panel, fight);
    scrollTarget?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  private createStages({ mode, bout, progress, onStage }: RackOptions) {
    const wins = mode === 'hands' ? progress.handsWins : progress.stageWins;
    const stages = element('div', 'stages');
    for (const { id, name } of ARENA_LIST) {
      const button = createButton('stage', String(id), () => onStage(id));
      button.title = name;
      button.disabled = !isStageUnlocked(progress, id);
      button.setAttribute('aria-label', `Stage ${id}: ${name}`);
      button.setAttribute('aria-pressed', String(id === bout.stageId));
      button.classList.toggle('cleared', wins[id] > 0);
      stages.append(button);
    }
    return stages;
  }

  private createArrowOption({ bout, progress, onArrows }: RackOptions) {
    const unlocked = areArrowsUnlocked(progress);
    let enabled = bout.arrows;
    const button = createButton('secondary option', '', () => {
      enabled = !enabled;
      refresh();
      onArrows(enabled);
    });
    const refresh = () => {
      const state = enabled ? 'on' : 'off';
      button.textContent = `Arrow showers: ${unlocked ? state : 'locked'}`;
      button.classList.toggle('on', enabled);
    };
    button.disabled = !unlocked;
    refresh();
    const hint = unlocked
      ? 'When arrows are coming, stop attacking and hold Block early. If you block too late, they hit you.'
      : `Win a weapon duel on Stage ${ARROW_UNLOCK_STAGE} to unlock them.`;
    return [button, element('p', 'hazard', hint)];
  }

  private createRack({ weaponId, tierOf, onWeapon }: WeaponPicker) {
    let current = weaponId;
    const rack = element('div', 'rack');
    const details = element('p', 'weapon-details');
    const cards = new Map<WeaponId, HTMLButtonElement>();
    const refresh = () => {
      for (const [id, card] of cards)
        card.setAttribute('aria-pressed', String(id === current));
      const { style, trait, ranged } = WEAPONS[current];
      const help = ranged
        ? ` Heavy throws it (${ranged.ammo} to throw). Walk over thrown ones to pick them up.`
        : '';
      details.textContent = `${style}. ${trait}.${help} (${cards.size} of ${WEAPON_IDS.length} weapons)`;
    };
    for (const id of WEAPON_IDS) {
      const tier = tierOf(id);
      if (tier === undefined) continue;
      const card = this.createWeaponCard(id, tier);
      card.addEventListener('click', () => {
        current = id;
        refresh();
        onWeapon(id);
      });
      cards.set(id, card);
      rack.append(card);
    }
    refresh();
    return { nodes: [rack, details], selected: cards.get(current) ?? null };
  }

  private createSurvivorDetails({ best }: RackOptions) {
    return [
      element('h1', 'panel-title', 'Survivor'),
      element(
        'p',
        'hazard',
        'Last as long as you can against tougher and tougher rivals. After each round, recover some health and choose any weapon. Your score is your fighting time. After 40 seconds in a round, you tire and lose health.'
      ),
      element(
        'p',
        'opponent',
        best
          ? `Your best on this device: ${formatTime(best.ms)} (rounds cleared: ${best.rounds})`
          : 'No runs on this device yet.'
      ),
    ];
  }

  private createLeaderboard(loading: Promise<SurvivorBoards | null>) {
    const root = element('section', 'leaderboard');
    const tabs = element('div', 'modes');
    const list = element('ol', 'scores');
    const you = element('p', 'hazard', 'Loading leaderboard…');
    root.append(
      element('h2', 'leaderboard-title', 'Leaderboard'),
      tabs,
      list,
      you
    );

    const show = (board: Board) => {
      list.replaceChildren(
        ...board.entries.map(({ rank, name, ms, isYou }) => {
          const row = element('li', isYou ? 'score score-you' : 'score');
          row.append(
            element('span', 'score-rank', String(rank)),
            element('span', 'score-name', isYou ? `${name} (you)` : name),
            element('span', 'score-time', formatTime(ms))
          );
          return row;
        })
      );
      if (board.you)
        you.textContent = `Your rank: ${board.you.rank} (${formatTime(board.you.ms)})`;
      else if (board.entries.length === 0)
        you.textContent = 'No scores yet. Be the first!';
      else you.textContent = 'You are not on this board yet.';
    };

    void loading.then((boards) => {
      if (!boards) {
        you.textContent = hasServer
          ? 'The leaderboard is not available right now.'
          : 'Leaderboards are only available when you play on Reddit.';
        return;
      }
      const views = [
        { label: 'Today', board: boards.today },
        { label: 'All time', board: boards.allTime },
      ].map(({ label, board }) => {
        const button = createButton('mode', label, () => select(button, board));
        return { button, board };
      });
      const select = (selected: HTMLButtonElement, board: Board) => {
        for (const { button } of views)
          button.setAttribute('aria-pressed', String(button === selected));
        show(board);
      };
      tabs.append(...views.map(({ button }) => button));
      const [first] = views;
      if (first) select(first.button, first.board);
    });
    return root;
  }

  showNextRound(options: NextRoundOptions) {
    const { cleared, ms, health, onNext, onEnd } = options;
    const panel = element('section', 'panel');
    const next = createButton('primary', `Start round ${cleared + 1}`, onNext);
    const { nodes, selected } = this.createRack({
      ...options,
      tierOf: () => 1,
    });
    panel.append(
      element('h1', 'panel-title', `Round ${cleared} cleared`),
      element(
        'p',
        'opponent',
        `Time: ${formatTime(ms)} · Health after resting: ${health}`
      ),
      element('p', 'hazard', 'Choose your weapon. The timer is paused.'),
      ...nodes,
      next,
      createButton('secondary', 'End run', onEnd)
    );
    this.openPanel(panel, next);
    selected?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  showSurvivorResult(options: SurvivorResultOptions) {
    const { ms, rounds, isBest, report, onShare, onContinue } = options;
    const panel = element('section', 'panel panel-result');
    const status = element('p', 'hazard', 'Saving your score…');
    const again = createButton('primary', 'Back to Survivor', onContinue);
    panel.append(
      element('h1', 'panel-title', `You survived ${formatTime(ms)}`),
      element(
        'p',
        'opponent',
        `Rounds cleared: ${rounds}${isBest ? '. New personal best!' : ''}`
      ),
      status,
      again,
      createButton('secondary', 'Copy result to share', onShare)
    );
    this.openPanel(panel, again);

    void report.then((result) => {
      status.textContent = SCORE_MESSAGES[result.status];
      if (result.boards)
        panel.append(this.createLeaderboard(Promise.resolve(result.boards)));
    });
  }

  private createHandsDetails({ bout }: RackOptions) {
    const { name } = ARENAS[bout.stageId].enemy;
    const moves = element('ul', 'moves');
    for (const [title, how] of [
      ['Jab, cross, elbow', 'Light x3, as each hit lands'],
      ['Roundhouse', 'Heavy'],
      ['Knee', 'Towards + Heavy'],
      ['Push kick', 'Away + Heavy'],
      ['Flying knee', 'Jump, then Light or Heavy'],
      ['Throw', 'Grab up close, even if they block'],
    ] as const) {
      const item = element('li', '');
      item.append(element('strong', '', `${title}:`), ` ${how}`);
      moves.append(item);
    }
    return [
      element('p', 'opponent', `No weapons: just you and ${name}.`),
      moves,
    ];
  }

  private createDailyDetails(options: RackOptions) {
    const { bout, progress, today, dailyClears } = options;
    const { daily, rule } = bout;
    if (!daily) return [];
    const arena = ARENAS[bout.stageId];
    const streak = currentStreak(progress, today);
    const cleared = progress.daily.lastDay === daily.day;

    const versus = element('div', 'rewards');
    versus.append(
      this.createReward(bout.playerWeapon, 1, 'You'),
      this.createReward(bout.opponentWeapon, 1, arena.enemy.name)
    );
    const status = [
      cleared ? 'Cleared today' : 'Not cleared yet',
      `Streak: ${days(streak)}`,
      `Best: ${days(progress.daily.bestStreak)}`,
    ];
    if (dailyClears !== null)
      status.push(
        `${dailyClears} ${dailyClears === 1 ? 'clear' : 'clears'} here today`
      );
    return [
      element('h1', 'panel-title', `Daily #${daily.number}`),
      element('p', 'hazard', `${arena.name}. ${arena.hazard}.`),
      element('p', 'opponent', `${rule.name}: ${rule.hint}.`),
      versus,
      element('p', 'weapon-details', status.join(' · ')),
      element(
        'p',
        'hazard',
        'Everyone gets the same bout. A new one starts at 00:00 UTC.'
      ),
    ];
  }

  showResult(options: ResultOptions) {
    const { title, mode, outcome, arrowsUnlocked, streak } = options;
    const { onShare, onContinue } = options;
    const panel = element('section', 'panel panel-result');
    panel.append(element('h1', 'panel-title', title));

    if (!outcome) {
      panel.append(
        element(
          'p',
          'hazard',
          mode === 'hands'
            ? 'Use push kicks to make space, and throw a rival who keeps blocking.'
            : 'Break their Grip, then snatch the weapon before they get it back.'
        )
      );
    } else if (mode === 'daily') {
      panel.append(
        element(
          'p',
          'opponent',
          outcome.dailyCleared
            ? `Daily cleared! Your streak is ${days(streak)}.`
            : `You had already cleared this one. Your streak is ${days(streak)}.`
        )
      );
    }

    if (outcome?.tempered) {
      const { weaponId, tier, raised } = outcome.tempered;
      const rewards = element('div', 'rewards');
      if (outcome.unlocked && outcome.unlocked !== weaponId) {
        rewards.append(
          this.createReward(outcome.unlocked, 1, 'Added to your rack')
        );
      }
      const label = raised
        ? `${outcome.unlocked === weaponId ? 'Claimed and tempered' : 'Tempered'} to Tier ${tier}`
        : 'Already at the highest tier';
      rewards.append(this.createReward(weaponId, tier, label));
      panel.append(rewards);
    }

    if (arrowsUnlocked)
      panel.append(
        element(
          'p',
          'opponent',
          'Arrow showers unlocked! You can turn them on before a duel or hand-to-hand bout.'
        )
      );

    const button = createButton('primary', 'Continue', onContinue);
    panel.append(button);
    if (onShare)
      panel.append(createButton('secondary', 'Copy result to share', onShare));
    this.openPanel(panel, button);
  }

  private openPanel(panel: HTMLElement, focusTarget: HTMLElement) {
    this.setNotice('');
    this.banner.classList.remove('visible');
    this.skip.replaceChildren();
    // The panel can fill the screen, so the button moves into it.
    panel.append(this.soundButton);
    this.overlay.replaceChildren(panel);
    this.setMode('menu');
    focusTarget.focus({ preventScroll: true });
  }

  private createSoundButton(music: MusicPlayer) {
    const label = () => `Music: ${music.isEnabled ? 'on' : 'off'}`;
    const button = createButton('secondary', label(), () => {
      music.setEnabled(!music.isEnabled);
      button.textContent = label();
      // Takes focus off the button, so Space grabs instead of clicking it.
      if (this.root.dataset.mode === 'fight') this.root.focus();
    });
    return button;
  }

  private setMode(mode: 'menu' | 'fight') {
    this.root.dataset.mode = mode;
  }

  private updatePlate(plate: Plate, fighter: Fighter) {
    const health = fighter.health / fighter.maxHealth;
    const grip = fighter.grip / MAX_GRIP;
    plate.health.style.transform = `scaleX(${health.toFixed(3)})`;
    plate.grip.style.transform = `scaleX(${grip.toFixed(3)})`;
    plate.gripTrack.classList.toggle('low', grip < 0.3);
    const { weapon, tier, ammo } = fighter;
    const throws = weapon.ranged ? ` · Throws: ${ammo}` : '';
    const label = `${weapon.name} · T${tier}${throws}`;
    if (plate.weapon.textContent !== label) {
      plate.weapon.textContent = label;
      plate.weapon.style.color = temperStyle(fighter.tier).css;
    }
  }

  private createWeaponCard(id: WeaponId, tier: number) {
    const style = temperStyle(tier);
    const card = element('button', 'weapon-card');
    card.type = 'button';
    card.style.setProperty('--temper', style.css);
    card.append(
      this.createIcon(id),
      element('span', 'weapon-name', WEAPONS[id].name),
      element('span', 'weapon-tier', `Tier ${tier}/${MAX_TIER} · ${style.name}`)
    );
    return card;
  }

  private createReward(id: WeaponId, tier: number, label: string) {
    const reward = element('div', 'reward');
    reward.style.setProperty('--temper', temperStyle(tier).css);
    reward.append(
      this.createIcon(id),
      element('span', 'weapon-name', WEAPONS[id].name),
      element('span', 'weapon-tier', label)
    );
    return reward;
  }

  /** Copies the loaded texture, so icons work for PNGs and for placeholders. */
  private createIcon(id: WeaponId) {
    const icon = element('canvas', 'weapon-icon');
    icon.width = icon.height = ICON_SIZE;
    const source = this.icons.get(id) ?? this.renderIcon(id);
    if (source) icon.getContext('2d')?.drawImage(source, 0, 0);
    return icon;
  }

  private renderIcon(id: WeaponId) {
    const image = this.textures?.get(id).getSourceImage();
    const isDrawable =
      image instanceof HTMLImageElement || image instanceof HTMLCanvasElement;
    if (!isDrawable) return null;

    const icon = document.createElement('canvas');
    icon.width = icon.height = ICON_SIZE;
    const ctx = icon.getContext('2d');
    if (!ctx) return null;
    // Long weapons are turned diagonally so they fill the square.
    const long = image.width > image.height * 1.5;
    const room = ICON_SIZE * (long ? 1.15 : 0.8);
    const scale = room / Math.max(image.width, image.height);
    ctx.translate(ICON_SIZE / 2, ICON_SIZE / 2);
    if (long) ctx.rotate(-Math.PI / 4);
    ctx.scale(scale, scale);
    ctx.drawImage(image, -image.width / 2, -image.height / 2);
    this.icons.set(id, icon);
    return icon;
  }

  private buildControls(input: InputController) {
    const move = element('div', 'pad pad-move');
    const attack = element('div', 'pad pad-attack');
    for (const { action, label, title } of TOUCH_BUTTONS) {
      const button = element('button', `touch-button touch-${action}`, label);
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('aria-label', title);
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        button.classList.add('down');
        input.press(action, `pointer-${event.pointerId}`);
      });
      const release = (event: PointerEvent) => {
        button.classList.remove('down');
        input.release(action, `pointer-${event.pointerId}`);
      };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
      button.addEventListener('contextmenu', (event) => event.preventDefault());
      const isMove = ['left', 'right', 'jump'].includes(action);
      (isMove ? move : attack).append(button);
    }
    this.controls.append(move, attack);
  }
}
