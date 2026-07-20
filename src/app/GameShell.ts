import * as Phaser from 'phaser'
import { SKILL_DEFINITIONS, SYNERGY_DEFINITIONS } from '../game/data/skills/skillDefinitions'
import type { LayoutSnapshot } from '../game/layout/LayoutService'
import type { CombatPhase, CombatSnapshot } from '../game/simulation/CombatTypes'
import type { SkillFamily, SkillStage, SkillSystemSnapshot } from '../game/simulation/skills/SkillTypes'
import type { I18nService } from '../localization/I18nService'
import type { SaveService } from '../save/SaveService'
import type { WorkshopBranch, WorkshopNodeId } from '../save/SaveTypes'
import { CORE_SKILL_IDS, WORKSHOP_NODES } from '../save/workshopDefinitions'
import type { PlatformAdapter, RewardedBreakResult } from '../platform/PlatformAdapter'

type UiMode = 'boot' | 'loading' | 'menu' | 'play'
type PointerReport = { x: number; y: number }
type CombatReport = {
  runId: string
  phase: CombatPhase
  reviveAvailable: boolean
  health: number
  maxHealth: number
  experience: number
  kills: number
  remaining: number
  wave: number
  totalWaves: number
  waveTitleKey: string
  priorityShift: boolean
  limits: CombatSnapshot['limits']
  nextExperience: number
  iceShatters: number
  skills: SkillSystemSnapshot
}

type StoryKind = 'intro' | 'outro'
type StoryCard = { eyebrow: string; title: string; body: string }

const roman = (value: number): string => ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][value] ?? `${value}`

export class GameShell {
  readonly canvasHostId = 'game-canvas'

  private readonly shell: HTMLDivElement
  private readonly loadingFill: HTMLDivElement
  private readonly loadingValue: HTMLOutputElement
  private readonly viewportValue: HTMLOutputElement
  private readonly fortressValue: HTMLOutputElement
  private readonly fortressFill: HTMLDivElement
  private readonly experienceValue: HTMLOutputElement
  private readonly remainingValue: HTMLOutputElement
  private readonly waveValue: HTMLOutputElement
  private readonly skillStrip: HTMLDivElement
  private readonly upgradeCards: HTMLDivElement
  private readonly rerollButton: HTMLButtonElement
  private readonly codexPanel: HTMLElement
  private readonly codexContent: HTMLDivElement
  private readonly resultKicker: HTMLParagraphElement
  private readonly resultTitle: HTMLHeadingElement
  private readonly resultCopy: HTMLParagraphElement
  private readonly resultStats: HTMLParagraphElement
  private readonly resultScrap: HTMLParagraphElement
  private readonly reviveButton: HTMLButtonElement
  private readonly bonusScrapButton: HTMLButtonElement
  private readonly adStatus: HTMLParagraphElement
  private readonly adOverlay: HTMLElement
  private readonly menuScrap: HTMLOutputElement
  private readonly workshopPanel: HTMLElement
  private readonly workshopContent: HTMLDivElement
  private readonly workshopBalance: HTMLOutputElement
  private readonly workshopStorage: HTMLSpanElement
  private readonly storyPanel: HTMLElement
  private readonly storyEyebrow: HTMLParagraphElement
  private readonly storyTitle: HTMLHeadingElement
  private readonly storyBody: HTMLParagraphElement
  private readonly storyProgress: HTMLParagraphElement
  private readonly storyNext: HTMLButtonElement
  private readonly tutorialPanel: HTMLElement
  private readonly pauseButton: HTMLButtonElement
  private readonly pausePanel: HTMLElement
  private readonly settingsPanel: HTMLElement
  private readonly localeSelect: HTMLSelectElement
  private readonly quickLocaleButton: HTMLButtonElement
  private readonly quickLocaleLabel: HTMLSpanElement
  private readonly battleLine: HTMLDivElement
  private readonly tutorialToast: HTMLDivElement
  private readonly debugPanel: HTMLDivElement
  private game?: Phaser.Game
  private lastLayout?: LayoutSnapshot
  private lastPointer?: PointerReport
  private lastCombat?: CombatReport
  private uiMode: UiMode = 'boot'
  private storyKind: StoryKind = 'intro'
  private storyIndex = 0
  private outroShown = false
  private lastDialogWave = 0
  private battleLineTimer?: number
  private tutorialTimer?: number
  private settingsReturnToPause = false
  private readonly settledRewards = new Map<string, number>()
  private readonly bonusClaimedRuns = new Set<string>()
  private adBusy = false
  private adStatusKey?: string
  private adStatusParams: Record<string, string | number> = {}
  private soundMuteBeforeAd = false

  constructor(
    root: HTMLDivElement,
    private readonly debugEnabled: boolean,
    private readonly i18n: I18nService,
    private readonly saveService: SaveService,
    private readonly platformAdapter: PlatformAdapter,
  ) {
    root.innerHTML = `
      <main id="game-shell" class="game-shell" data-ui-mode="boot" data-combat-phase="running">
        <div id="game-canvas" class="game-canvas" data-i18n-aria="app.canvasLabel"></div>
        <div class="dom-layer"><div id="safe-area-probe" class="safe-area-probe" aria-hidden="true"></div><div class="safe-area">
          <button id="quick-locale-button" class="quick-locale-button" type="button" data-i18n-aria="menu.languageSwitch"><span class="quick-locale-icon" aria-hidden="true">文</span><span class="quick-locale-label">EN</span></button>
          <section class="loading-panel glass-panel" data-panel="loading" aria-live="polite">
            <img class="brand-mark" src="./assets/ui/logo-mark.svg" alt="" />
            <p class="eyebrow" data-i18n="loading.eyebrow"></p><h1 data-i18n="loading.title"></h1>
            <div class="loading-track" aria-hidden="true"><div class="loading-fill"></div></div><output class="loading-value">0%</output>
          </section>

          <section class="menu-panel glass-panel" data-panel="menu" aria-labelledby="game-title">
            <p class="eyebrow" data-i18n="menu.eyebrow"></p><h1 id="game-title" data-i18n="app.title"></h1>
            <p class="menu-copy" data-i18n="menu.copy"></p>
            <div class="menu-meta" data-i18n-aria="menu.viewportLabel"><span class="status-dot"></span><output class="viewport-value"></output></div>
            <div class="economy-chip"><span data-i18n="menu.scrap"></span><output class="menu-scrap">0</output></div>
            <button id="start-button" class="primary-button" type="button"><span data-i18n="menu.start"></span><span aria-hidden="true">→</span></button>
            <button id="menu-workshop-button" class="secondary-button workshop-entry" type="button" data-i18n="menu.workshop"></button>
            <button id="menu-settings-button" class="secondary-button" type="button" data-i18n="menu.settings"></button>
            <p class="input-note" data-i18n="menu.inputNote"></p>
          </section>

          <section class="play-hud" data-panel="play" data-i18n-aria="hud.label">
            <header class="hud-top">
              <div class="fortress-chip" data-i18n-aria="hud.fortressLabel"><span class="fortress-emblem" aria-hidden="true">⬢</span><div class="fortress-content"><div class="fortress-heading"><span><span class="status-dot"></span><span data-i18n="hud.fortress"></span></span><output class="fortress-value">100 / 100</output></div><div class="fortress-track" aria-hidden="true"><div class="fortress-fill"></div></div></div></div>
              <div class="combat-chip" data-i18n-aria="hud.statsLabel"><span class="combat-stat combat-stat--wave"><small data-i18n="hud.wave"></small><output class="wave-value">1 / 12</output></span><span class="combat-stat combat-stat--energy"><small data-i18n="hud.energy"></small><output class="experience-value">0</output></span><span class="combat-stat combat-stat--threat"><small data-i18n="hud.threats"></small><output class="remaining-value">0</output></span></div>
              <button id="pause-button" class="icon-button" type="button" data-i18n-aria="aria.pause"><span aria-hidden="true">Ⅱ</span></button>
            </header>
            <div class="aim-hint"><span class="aim-icon" aria-hidden="true"></span><span data-i18n="hud.aimHint"></span></div>
            <div class="skill-strip" data-i18n-aria="hud.routesLabel"></div>
            <button id="codex-button" class="codex-button" type="button" data-i18n="hud.codex"></button>
            <div class="battle-line" role="status" aria-live="polite"></div>

            <section class="upgrade-panel" aria-live="assertive" aria-labelledby="upgrade-title"><div class="upgrade-heading"><div><p class="eyebrow" data-i18n="upgrade.eyebrow"></p><h2 id="upgrade-title" data-i18n="upgrade.title"></h2></div><span class="pause-badge" data-i18n="upgrade.paused"></span></div><p class="upgrade-copy" data-i18n="upgrade.copy"></p><div class="upgrade-cards" role="group" data-i18n-aria="upgrade.cardsLabel"></div><footer class="upgrade-footer"><button id="reroll-button" class="reroll-button" type="button"><span data-i18n="upgrade.reroll"></span> <span class="reroll-count">1</span></button><span data-i18n="upgrade.continue"></span></footer></section>

            <section class="codex-panel" data-i18n-aria="codex.label" aria-hidden="true"><header><div><p class="eyebrow" data-i18n="codex.eyebrow"></p><h2 data-i18n="codex.title"></h2></div><button id="codex-close" class="icon-button" type="button" data-i18n-aria="codex.close">×</button></header><div class="codex-content"></div></section>

            <section class="result-panel" aria-live="assertive"><p class="result-kicker eyebrow"></p><h2 class="result-title"></h2><p class="result-copy"></p><p class="result-stats"></p><p class="result-scrap"></p><div class="result-ad-actions"><button id="revive-button" class="reward-button" type="button" hidden><span data-i18n="result.reviveAd"></span><span class="ad-badge" data-i18n="ad.badge"></span></button><button id="bonus-scrap-button" class="reward-button" type="button" hidden><span data-i18n="result.bonusAd"></span><span class="ad-badge" data-i18n="ad.badge"></span></button></div><p class="ad-status" role="status" aria-live="polite"></p><button id="restart-button" class="primary-button" type="button"><span data-i18n="result.restart"></span><span aria-hidden="true">↻</span></button><button id="result-workshop-button" class="secondary-button workshop-entry" type="button" data-i18n="result.workshop"></button><button id="result-back-button" class="secondary-button" type="button" data-i18n="result.menu"></button></section>
          </section>

          <section class="story-panel modal-panel" data-open="false" role="dialog" aria-modal="true" aria-labelledby="story-title"><div class="story-art" aria-hidden="true"><span></span><span></span><span></span></div><p class="story-eyebrow eyebrow"></p><h2 id="story-title" class="story-title"></h2><p class="story-body"></p><p class="story-progress"></p><div class="modal-actions"><button id="story-skip" class="secondary-button" type="button" data-i18n="story.skip"></button><button id="story-next" class="primary-button" type="button"></button></div></section>
          <section class="tutorial-panel" data-open="false"><div class="tutorial-gesture" aria-hidden="true"><span></span></div><div><strong data-i18n="tutorial.title"></strong><p data-i18n="tutorial.body"></p></div><button id="tutorial-skip" class="secondary-button" type="button" data-i18n="tutorial.skip"></button></section>
          <div class="tutorial-toast" role="status" aria-live="polite" data-i18n="tutorial.done"></div>
          <section class="pause-panel modal-panel compact-panel" data-open="false" role="dialog" aria-modal="true" aria-labelledby="pause-title"><p class="eyebrow" data-i18n="pause.eyebrow"></p><h2 id="pause-title" data-i18n="pause.title"></h2><p data-i18n="pause.copy"></p><button id="resume-button" class="primary-button" type="button"><span data-i18n="pause.resume"></span><span aria-hidden="true">▶</span></button><button id="pause-settings-button" class="secondary-button" type="button" data-i18n="pause.settings"></button><button id="pause-menu-button" class="secondary-button" type="button" data-i18n="pause.menu"></button></section>
          <section class="settings-panel modal-panel compact-panel" data-open="false" role="dialog" aria-modal="true" aria-labelledby="settings-title"><p class="eyebrow" data-i18n="settings.eyebrow"></p><h2 id="settings-title" data-i18n="settings.title"></h2><label for="locale-select" data-i18n="settings.language"></label><select id="locale-select"></select><p class="settings-hint" data-i18n="settings.languageHint"></p><button id="settings-close" class="primary-button" type="button"><span data-i18n="settings.close"></span><span aria-hidden="true">×</span></button></section>
          <section class="workshop-panel modal-panel" data-open="false" role="dialog" aria-modal="true" aria-labelledby="workshop-title"><header class="workshop-header"><div><p class="eyebrow" data-i18n="workshop.eyebrow"></p><h2 id="workshop-title" data-i18n="workshop.title"></h2></div><button id="workshop-close-icon" class="icon-button" type="button" data-i18n-aria="workshop.close">×</button></header><div class="workshop-ledger"><span><span data-i18n="workshop.balance"></span> <output class="workshop-balance">0</output></span><span class="workshop-storage"></span></div><p class="workshop-copy" data-i18n="workshop.copy"></p><div class="workshop-content"></div><button id="workshop-close" class="primary-button workshop-close" type="button"><span data-i18n="workshop.close"></span><span aria-hidden="true">↓</span></button></section>
          <section class="ad-overlay" data-open="false" role="alert" aria-live="assertive"><span class="ad-spinner" aria-hidden="true"></span><strong data-i18n="ad.inProgress"></strong></section>
          <aside class="debug-panel" data-i18n-aria="aria.debug"></aside>
        </div></div>
      </main>`

    this.shell = this.require(root, '#game-shell')
    this.loadingFill = this.require(root, '.loading-fill')
    this.loadingValue = this.require(root, '.loading-value')
    this.viewportValue = this.require(root, '.viewport-value')
    this.fortressValue = this.require(root, '.fortress-value')
    this.fortressFill = this.require(root, '.fortress-fill')
    this.experienceValue = this.require(root, '.experience-value')
    this.remainingValue = this.require(root, '.remaining-value')
    this.waveValue = this.require(root, '.wave-value')
    this.skillStrip = this.require(root, '.skill-strip')
    this.upgradeCards = this.require(root, '.upgrade-cards')
    this.rerollButton = this.require(root, '#reroll-button')
    this.codexPanel = this.require(root, '.codex-panel')
    this.codexContent = this.require(root, '.codex-content')
    this.resultKicker = this.require(root, '.result-kicker')
    this.resultTitle = this.require(root, '.result-title')
    this.resultCopy = this.require(root, '.result-copy')
    this.resultStats = this.require(root, '.result-stats')
    this.resultScrap = this.require(root, '.result-scrap')
    this.reviveButton = this.require(root, '#revive-button')
    this.bonusScrapButton = this.require(root, '#bonus-scrap-button')
    this.adStatus = this.require(root, '.ad-status')
    this.adOverlay = this.require(root, '.ad-overlay')
    this.menuScrap = this.require(root, '.menu-scrap')
    this.workshopPanel = this.require(root, '.workshop-panel')
    this.workshopContent = this.require(root, '.workshop-content')
    this.workshopBalance = this.require(root, '.workshop-balance')
    this.workshopStorage = this.require(root, '.workshop-storage')
    this.storyPanel = this.require(root, '.story-panel')
    this.storyEyebrow = this.require(root, '.story-eyebrow')
    this.storyTitle = this.require(root, '.story-title')
    this.storyBody = this.require(root, '.story-body')
    this.storyProgress = this.require(root, '.story-progress')
    this.storyNext = this.require(root, '#story-next')
    this.tutorialPanel = this.require(root, '.tutorial-panel')
    this.pauseButton = this.require(root, '#pause-button')
    this.pausePanel = this.require(root, '.pause-panel')
    this.settingsPanel = this.require(root, '.settings-panel')
    this.localeSelect = this.require(root, '#locale-select')
    this.quickLocaleButton = this.require(root, '#quick-locale-button')
    this.quickLocaleLabel = this.require(root, '.quick-locale-label')
    this.battleLine = this.require(root, '.battle-line')
    this.tutorialToast = this.require(root, '.tutorial-toast')
    this.debugPanel = this.require(root, '.debug-panel')

    this.require<HTMLButtonElement>(root, '#start-button').addEventListener('click', () => this.openStory('intro'))
    this.require<HTMLButtonElement>(root, '#story-next').addEventListener('click', () => this.advanceStory())
    this.require<HTMLButtonElement>(root, '#story-skip').addEventListener('click', () => this.finishStory())
    this.require<HTMLButtonElement>(root, '#tutorial-skip').addEventListener('click', () => this.finishTutorial())
    this.pauseButton.addEventListener('click', () => this.openPause())
    this.require<HTMLButtonElement>(root, '#resume-button').addEventListener('click', () => this.closePause())
    this.require<HTMLButtonElement>(root, '#pause-menu-button').addEventListener('click', () => { this.closePause(); this.game?.events.emit('action:back') })
    this.require<HTMLButtonElement>(root, '#menu-settings-button').addEventListener('click', () => this.openSettings())
    this.require<HTMLButtonElement>(root, '#pause-settings-button').addEventListener('click', () => this.openSettings())
    this.require<HTMLButtonElement>(root, '#settings-close').addEventListener('click', () => this.closeSettings())
    this.require<HTMLButtonElement>(root, '#restart-button').addEventListener('click', () => { void this.restartFromResult() })
    this.require<HTMLButtonElement>(root, '#result-back-button').addEventListener('click', () => this.finishResultAndBack())
    this.require<HTMLButtonElement>(root, '#menu-workshop-button').addEventListener('click', () => this.openWorkshop())
    this.require<HTMLButtonElement>(root, '#result-workshop-button').addEventListener('click', () => this.finishResultAndOpenWorkshop())
    this.reviveButton.addEventListener('click', () => { void this.requestRevive() })
    this.bonusScrapButton.addEventListener('click', () => { void this.requestBonusScrap() })
    this.require<HTMLButtonElement>(root, '#workshop-close').addEventListener('click', () => this.closeWorkshop())
    this.require<HTMLButtonElement>(root, '#workshop-close-icon').addEventListener('click', () => this.closeWorkshop())
    this.rerollButton.addEventListener('click', () => this.game?.events.emit('action:reroll-upgrade'))
    this.localeSelect.addEventListener('change', () => this.i18n.setLocale(this.localeSelect.value))
    this.quickLocaleButton.addEventListener('click', () => this.i18n.setLocale(this.i18n.locale === 'zh-Hans' ? 'en' : 'zh-Hans'))
    this.setupCodex(root)
    this.upgradeCards.addEventListener('click', (event) => {
      const card = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-upgrade-index]')
      if (card) this.game?.events.emit('action:select-upgrade', Number(card.dataset.upgradeIndex))
    })
    this.workshopContent.addEventListener('click', (event) => {
      const node = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-workshop-node]')
      if (node) this.saveService.purchaseNode(node.dataset.workshopNode as WorkshopNodeId)
    })
    this.saveService.subscribe(() => this.renderEconomy())
    this.platformAdapter.setAdStateListener((active) => this.setAdvertisementActive(active))
    this.i18n.subscribe(() => this.refreshTranslations(root))
    this.refreshTranslations(root)
    this.renderEconomy()
  }

  attachGame(game: Phaser.Game): void {
    this.game = game
    game.events.on('ui:mode', (mode: UiMode) => this.setMode(mode))
    game.events.on('ui:loading', (progress: number) => this.setLoading(progress))
    game.events.on('ui:layout', (layout: LayoutSnapshot) => this.setLayout(layout))
    game.events.on('ui:combat', (report: CombatReport) => this.setCombat(report))
    game.events.on('ui:pointer', (pointer: PointerReport) => { this.lastPointer = pointer })
    game.events.on('ui:tutorial-complete', () => this.finishTutorial(false))
    this.setMode('boot')
    this.startDebugPanel()
  }

  private require<T extends Element>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector)
    if (!element) throw new Error(`Game shell failed to mount: ${selector}`)
    return element
  }

  private setupCodex(root: ParentNode): void {
    const open = this.require<HTMLButtonElement>(root, '#codex-button')
    const close = this.require<HTMLButtonElement>(root, '#codex-close')
    open.addEventListener('click', () => {
      this.codexPanel.dataset.open = 'true'; this.codexPanel.setAttribute('aria-hidden', 'false')
      this.game?.events.emit('action:overlay', true); this.platformAdapter.gameplayStop()
    })
    close.addEventListener('click', () => {
      this.codexPanel.dataset.open = 'false'; this.codexPanel.setAttribute('aria-hidden', 'true')
      this.game?.events.emit('action:overlay', false); this.resumeGameplayIfActive()
    })
  }

  private refreshTranslations(root: ParentNode): void {
    root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((element) => { element.textContent = this.i18n.t(element.dataset.i18n!) })
    root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((element) => { element.setAttribute('aria-label', this.i18n.t(element.dataset.i18nAria!)) })
    this.localeSelect.replaceChildren(...this.i18n.availableLocales.map((locale) => {
      const option = document.createElement('option'); option.value = locale.tag; option.textContent = locale.name; option.selected = locale.tag === this.i18n.locale; return option
    }))
    this.quickLocaleLabel.textContent = this.i18n.locale === 'zh-Hans' ? 'EN' : '中文'
    document.title = this.i18n.t('app.title')
    if (this.lastLayout) this.setLayout(this.lastLayout)
    if (this.lastCombat) this.setCombat(this.lastCombat, false)
    if (this.storyPanel.dataset.open === 'true') this.renderStoryCard()
    this.renderAdStatus()
    this.renderEconomy()
  }

  private setMode(mode: UiMode): void {
    this.uiMode = mode
    this.shell.dataset.uiMode = mode
    this.codexPanel.dataset.open = 'false'
    this.codexPanel.setAttribute('aria-hidden', 'true')
    this.pausePanel.dataset.open = 'false'
    this.settingsPanel.dataset.open = 'false'
    this.workshopPanel.dataset.open = 'false'
    if (mode === 'menu') {
      this.outroShown = false
      this.lastDialogWave = 0
    }
    if (mode === 'play') {
      this.shell.dataset.combatPhase = 'running'
      this.shell.dataset.onboarding = 'active'
      this.startTutorial()
    }
  }

  private setLoading(progress: number): void {
    const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100)
    this.loadingFill.style.width = `${percent}%`
    this.loadingValue.value = `${percent}%`
  }

  private setLayout(layout: LayoutSnapshot): void {
    this.lastLayout = layout
    this.shell.dataset.orientation = layout.orientation
    this.viewportValue.value = this.i18n.t(layout.orientation === 'portrait' ? 'menu.viewportPortrait' : 'menu.viewportLandscape', layout.viewport)
  }

  private setCombat(report: CombatReport, allowStory = true): void {
    this.lastCombat = report
    this.shell.dataset.combatPhase = report.phase
    this.pauseButton.disabled = report.phase !== 'running'
    const health = Math.max(0, Math.round(report.health))
    this.fortressValue.value = `${this.i18n.number(health)} / ${this.i18n.number(Math.round(report.maxHealth))}`
    this.fortressFill.style.width = `${Math.max(0, Math.min(1, report.health / report.maxHealth)) * 100}%`
    this.experienceValue.value = this.i18n.number(report.experience)
    this.remainingValue.value = this.i18n.number(report.remaining)
    this.waveValue.value = `${this.i18n.number(report.wave)} / ${this.i18n.number(report.totalWaves)}`
    const waveTitle = this.i18n.t(report.waveTitleKey)
    this.waveValue.title = report.priorityShift ? this.i18n.t('hud.priorityWarning', { wave: waveTitle }) : waveTitle
    this.resultStats.textContent = this.i18n.t('result.stats', { kills: this.i18n.number(report.kills), energy: this.i18n.number(report.experience) })
    this.renderSkills(report.skills)
    this.maybeShowBattleLine(report.wave)

    const terminal = report.phase === 'victory' || report.phase === 'defeat'
    if (terminal) this.platformAdapter.gameplayStop()
    if (report.phase === 'victory' || (report.phase === 'defeat' && !report.reviveAvailable)) this.ensureSettlement(report)
    if (report.phase === 'victory' || report.phase === 'defeat') {
      this.renderResultEconomy(report)
      this.renderAdActions(report)
    } else {
      this.adStatusKey = undefined
      this.renderAdStatus()
    }

    if (report.phase === 'defeat') {
      this.resultKicker.textContent = this.i18n.t('result.defeatKicker')
      this.resultTitle.textContent = this.i18n.t('result.defeatTitle')
      this.resultCopy.textContent = this.i18n.t('result.defeatCopy')
    } else if (report.phase === 'victory') {
      this.resultKicker.textContent = this.i18n.t('result.victoryKicker')
      this.resultTitle.textContent = this.i18n.t('result.victoryTitle')
      this.resultCopy.textContent = this.i18n.t('result.victoryCopy')
      if (allowStory && !this.outroShown) {
        this.outroShown = true
        window.setTimeout(() => this.openStory('outro'), 120)
      }
    }
  }

  private renderSkills(skills: SkillSystemSnapshot): void {
    const family = (id: SkillFamily | 'utility') => this.i18n.t(`family.${id}`)
    const route = (id: string) => this.i18n.t(`route.${id}`)
    const glyphs: Record<SkillFamily | 'utility', string> = {
      kinetic: '✦', cryo: '❄', arc: 'ϟ', thermal: '▲', engineering: '⬢', utility: '◆',
    }
    const synergyLabels = Object.fromEntries(SYNERGY_DEFINITIONS.map((item) => [item.id, this.i18n.t(item.titleKey)])) as Record<string, string>
    this.skillStrip.replaceChildren()
    for (const progress of skills.families) {
      const chip = document.createElement('span')
      chip.className = `skill-chip skill-chip--${progress.family}`
      chip.dataset.rank = `${progress.rank}`
      chip.setAttribute('aria-label', `${family(progress.family)} ${progress.rank}/7`)
      const glyph = document.createElement('span'); glyph.className = 'skill-chip__glyph'; glyph.textContent = glyphs[progress.family]
      const name = document.createElement('span'); name.className = 'skill-chip__name'; name.textContent = family(progress.family)
      const rank = document.createElement('span'); rank.className = 'skill-chip__rank'; rank.textContent = `${progress.rank}/7`
      chip.append(glyph, name, rank)
      if (progress.specialization) {
        const specialization = document.createElement('span'); specialization.className = 'skill-chip__route'; specialization.textContent = route(progress.specialization); chip.append(specialization)
      }
      this.skillStrip.append(chip)
    }
    for (const id of skills.activeSynergies) {
      const chip = document.createElement('span'); chip.className = 'skill-chip skill-chip--synergy'
      const glyph = document.createElement('span'); glyph.className = 'skill-chip__glyph'; glyph.textContent = '✹'
      const text = document.createElement('span'); text.textContent = synergyLabels[id] ?? this.i18n.t('ui.missing')
      chip.append(glyph, text); this.skillStrip.append(chip)
    }

    this.upgradeCards.replaceChildren()
    skills.draft?.forEach((card, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = `upgrade-card upgrade-card--${card.family}`; button.dataset.upgradeIndex = `${index}`
      const level = card.nextLevel > 1 ? ` ${roman(card.nextLevel)}` : ''
      const icon = document.createElement('span'); icon.className = 'upgrade-card__icon'; icon.textContent = glyphs[card.family]
      const label = document.createElement('span'); label.className = 'upgrade-card__label'; label.textContent = card.stage === 'utility'
        ? this.i18n.t('upgrade.utilityLevel', { level: roman(card.nextLevel) })
        : this.i18n.t('upgrade.level', { family: family(card.family), stage: this.i18n.t(`stage.${card.stage as SkillStage}`), level })
      const title = document.createElement('strong'); title.textContent = this.i18n.t(card.titleKey)
      const description = document.createElement('span'); description.className = 'upgrade-card__description'; description.textContent = this.i18n.t(card.descriptionKey)
      button.append(icon, label, title, description)
      if (card.synergyHints.length) {
        const hint = document.createElement('span'); hint.className = 'upgrade-card__synergy'; hint.textContent = this.i18n.t('upgrade.synergyHint', { synergies: card.synergyHints.map((id) => synergyLabels[id]).join(' / ') }); button.append(hint)
      }
      const action = document.createElement('span'); action.className = 'upgrade-card__action'; action.textContent = this.i18n.t(card.stage === 'specialization' ? 'upgrade.lockRoute' : 'upgrade.install'); button.append(action)
      this.upgradeCards.append(button)
    })
    this.rerollButton.disabled = skills.rerollsRemaining === 0
    const count = this.rerollButton.querySelector<HTMLElement>('.reroll-count'); if (count) count.textContent = this.i18n.number(skills.rerollsRemaining)
    this.renderCodex(skills, synergyLabels)
  }

  private renderCodex(skills: SkillSystemSnapshot, synergyLabels: Record<string, string>): void {
    this.codexContent.replaceChildren()
    for (const progress of skills.families) {
      const section = document.createElement('section'); section.className = `codex-family codex-family--${progress.family}`
      const heading = document.createElement('h3'); heading.textContent = `${this.i18n.t(`family.${progress.family}`)} · R${progress.rank}/7${progress.specialization ? ` · ${this.i18n.t(`route.${progress.specialization}`)}` : ''}`
      const list = document.createElement('div'); list.className = 'codex-card-list'
      for (const definition of SKILL_DEFINITIONS.filter((item) => item.family === progress.family)) {
        const row = document.createElement('p'); const installed = (progress.cardLevels[definition.id] ?? 0) > 0; row.className = installed ? 'is-installed' : ''; row.textContent = `${installed ? '◆' : '◇'} R${definition.familyRank} ${this.i18n.t(definition.titleKey)} — ${this.i18n.t(definition.descriptionKey)}`; list.append(row)
      }
      section.append(heading, list); this.codexContent.append(section)
    }
    const section = document.createElement('section'); section.className = 'codex-synergies'
    const heading = document.createElement('h3'); heading.textContent = this.i18n.t('codex.synergies'); section.append(heading)
    for (const synergy of SYNERGY_DEFINITIONS) {
      const row = document.createElement('p'); const active = skills.activeSynergies.includes(synergy.id); row.className = active ? 'is-installed' : ''; row.textContent = `${active ? '◆' : '◇'} ${synergyLabels[synergy.id]} — ${this.i18n.t(synergy.descriptionKey)}`; section.append(row)
    }
    this.codexContent.append(section)
  }

  private openStory(kind: StoryKind): void {
    this.storyKind = kind; this.storyIndex = 0; this.storyPanel.dataset.open = 'true'; this.game?.events.emit('action:overlay', true); this.renderStoryCard()
  }

  private storyCards(): StoryCard[] {
    const count = this.storyKind === 'intro' ? 3 : 2
    return Array.from({ length: count }, (_, index) => ({
      eyebrow: `story.${this.storyKind}.${index + 1}.eyebrow`, title: `story.${this.storyKind}.${index + 1}.title`, body: `story.${this.storyKind}.${index + 1}.body`,
    }))
  }

  private renderStoryCard(): void {
    const cards = this.storyCards(); const card = cards[this.storyIndex]!
    this.storyEyebrow.textContent = this.i18n.t(card.eyebrow); this.storyTitle.textContent = this.i18n.t(card.title); this.storyBody.textContent = this.i18n.t(card.body)
    this.storyProgress.textContent = this.i18n.t('story.progress', { current: this.storyIndex + 1, total: cards.length })
    this.storyNext.textContent = this.i18n.t(this.storyIndex < cards.length - 1 ? 'story.next' : this.storyKind === 'intro' ? 'story.deploy' : 'story.finish')
  }

  private advanceStory(): void {
    if (this.storyIndex < this.storyCards().length - 1) { this.storyIndex += 1; this.renderStoryCard() } else this.finishStory()
  }

  private finishStory(): void {
    this.storyPanel.dataset.open = 'false'; this.game?.events.emit('action:overlay', false)
    if (this.storyKind === 'intro') {
      this.game?.events.emit('action:start')
      this.platformAdapter.gameplayStart()
    }
  }

  private startTutorial(): void {
    this.tutorialPanel.dataset.open = 'true'; this.game?.events.emit('action:tutorial', true)
    window.clearTimeout(this.tutorialTimer)
    this.tutorialTimer = window.setTimeout(() => this.finishTutorial(), 15_000)
  }

  private finishTutorial(notifyScene = true): void {
    if (this.tutorialPanel.dataset.open !== 'true') return
    this.tutorialPanel.dataset.open = 'false'; window.clearTimeout(this.tutorialTimer)
    this.shell.dataset.onboarding = 'complete'
    if (notifyScene) this.game?.events.emit('action:tutorial', false)
    this.tutorialToast.dataset.show = 'true'; window.setTimeout(() => { this.tutorialToast.dataset.show = 'false' }, 1800)
  }

  private openPause(): void {
    if (this.lastCombat?.phase !== 'running') return
    this.pausePanel.dataset.open = 'true'; this.game?.events.emit('action:overlay', true); this.platformAdapter.gameplayStop()
  }

  private closePause(): void {
    this.pausePanel.dataset.open = 'false'; this.game?.events.emit('action:overlay', false); this.resumeGameplayIfActive()
  }
  private openSettings(): void {
    this.settingsReturnToPause = this.pausePanel.dataset.open === 'true'
    if (this.settingsReturnToPause) this.pausePanel.dataset.open = 'false'
    this.settingsPanel.dataset.open = 'true'
    if (this.uiMode === 'play') {
      this.game?.events.emit('action:overlay', true)
      this.platformAdapter.gameplayStop()
    }
  }

  private closeSettings(): void {
    this.settingsPanel.dataset.open = 'false'
    if (this.settingsReturnToPause) {
      this.pausePanel.dataset.open = 'true'
      this.settingsReturnToPause = false
    } else if (this.uiMode === 'play') {
      this.game?.events.emit('action:overlay', false)
      this.resumeGameplayIfActive()
    }
  }

  private ensureSettlement(report = this.lastCombat): number {
    if (!report || (report.phase !== 'victory' && report.phase !== 'defeat')) return 0
    const existing = this.settledRewards.get(report.runId)
    if (existing !== undefined) return existing
    const earned = this.saveService.settleRun({
      runId: report.runId,
      victory: report.phase === 'victory',
      kills: report.kills,
      wave: report.wave,
    })
    this.settledRewards.set(report.runId, earned)
    return earned
  }

  private async restartFromResult(): Promise<void> {
    if (this.adBusy || !this.lastCombat) return
    this.ensureSettlement(this.lastCombat)
    this.adBusy = true
    this.renderAdActions(this.lastCombat)
    await this.platformAdapter.commercialBreak()
    this.adBusy = false
    this.adStatusKey = undefined
    this.game?.events.emit('action:restart')
    this.platformAdapter.gameplayStart()
  }

  private finishResultAndBack(): void {
    if (this.adBusy) return
    this.ensureSettlement()
    this.platformAdapter.gameplayStop()
    this.game?.events.emit('action:back')
  }

  private finishResultAndOpenWorkshop(): void {
    if (this.adBusy) return
    this.ensureSettlement()
    this.renderEconomy()
    this.openWorkshop()
  }

  private async requestRevive(): Promise<void> {
    const report = this.lastCombat
    if (this.adBusy || !report || report.phase !== 'defeat' || !report.reviveAvailable || this.settledRewards.has(report.runId)) return
    this.adBusy = true
    this.adStatusKey = 'ad.waiting'
    this.renderAdActions(report)
    this.renderAdStatus()
    const result = await this.platformAdapter.rewardedBreak('large')
    this.adBusy = false
    if (result === 'rewarded') {
      this.adStatusKey = 'ad.reviveSuccess'
      this.game?.events.emit('action:revive')
      this.platformAdapter.gameplayStart()
    } else {
      this.setRewardFailure(result)
      this.renderAdActions(report)
    }
    this.renderAdStatus()
  }

  private async requestBonusScrap(): Promise<void> {
    const report = this.lastCombat
    if (this.adBusy || !report || this.bonusClaimedRuns.has(report.runId)) return
    const earned = this.ensureSettlement(report)
    if (earned <= 0) return
    this.adBusy = true
    this.adStatusKey = 'ad.waiting'
    this.renderAdActions(report)
    this.renderAdStatus()
    const result = await this.platformAdapter.rewardedBreak('medium')
    this.adBusy = false
    if (result === 'rewarded') {
      const requested = Math.max(10, Math.ceil(earned * 0.5))
      const granted = this.saveService.grantRewardedScrap(report.runId, requested)
      if (granted > 0) {
        this.bonusClaimedRuns.add(report.runId)
        this.adStatusKey = 'ad.scrapSuccess'
        this.adStatusParams = { amount: this.i18n.number(granted) }
      }
    } else {
      this.setRewardFailure(result)
    }
    this.renderResultEconomy(report)
    this.renderAdActions(report)
    this.renderAdStatus()
  }

  private setRewardFailure(result: RewardedBreakResult): void {
    this.adStatusKey = result === 'error' ? 'ad.error' : 'ad.unavailable'
    this.adStatusParams = {}
  }

  private renderAdActions(report: CombatReport): void {
    const settled = this.settledRewards.has(report.runId)
    this.reviveButton.hidden = !(report.phase === 'defeat' && report.reviveAvailable && !settled)
    this.bonusScrapButton.hidden = !settled || this.bonusClaimedRuns.has(report.runId)
    this.reviveButton.disabled = this.adBusy
    this.bonusScrapButton.disabled = this.adBusy
  }

  private renderResultEconomy(report: CombatReport): void {
    const earned = this.settledRewards.get(report.runId)
    this.resultScrap.textContent = earned === undefined
      ? this.i18n.t('result.scrapPending')
      : this.i18n.t('result.scrap', {
          earned: this.i18n.number(earned),
          balance: this.i18n.number(this.saveService.getSnapshot().scrap),
        })
  }

  private renderAdStatus(): void {
    this.adStatus.textContent = this.adStatusKey ? this.i18n.t(this.adStatusKey, this.adStatusParams) : ''
  }

  private resumeGameplayIfActive(): void {
    if (this.uiMode === 'play' && this.lastCombat && this.lastCombat.phase !== 'victory' && this.lastCombat.phase !== 'defeat') {
      this.platformAdapter.gameplayStart()
    }
  }

  private setAdvertisementActive(active: boolean): void {
    this.shell.dataset.adActive = `${active}`
    this.adOverlay.dataset.open = `${active}`
    if (!this.game) return
    if (active) {
      this.soundMuteBeforeAd = this.game.sound.mute
      this.game.sound.mute = true
    } else {
      this.game.sound.mute = this.soundMuteBeforeAd
    }
    this.game.events.emit('action:ad', active)
  }

  private openWorkshop(): void {
    this.renderEconomy()
    this.workshopPanel.dataset.open = 'true'
    if (this.uiMode === 'play') this.game?.events.emit('action:overlay', true)
  }

  private closeWorkshop(): void {
    this.workshopPanel.dataset.open = 'false'
    if (this.uiMode === 'play') this.game?.events.emit('action:overlay', false)
  }

  private renderEconomy(): void {
    const save = this.saveService.getSnapshot()
    this.menuScrap.value = this.i18n.number(save.scrap)
    this.workshopBalance.value = this.i18n.number(save.scrap)
    this.workshopStorage.textContent = this.i18n.t(save.persistence === 'local' ? 'workshop.storageLocal' : 'workshop.storageSession')
    this.renderWorkshop()
    if (this.lastCombat && (this.lastCombat.phase === 'victory' || this.lastCombat.phase === 'defeat')) {
      this.renderResultEconomy(this.lastCombat)
    }
  }

  private renderWorkshop(): void {
    const save = this.saveService.getSnapshot()
    this.workshopContent.replaceChildren()
    const branchNames: readonly WorkshopBranch[] = ['firepower', 'defense', 'recovery']
    const routes = document.createElement('div')
    routes.className = 'workshop-routes'
    for (const branch of branchNames) {
      const section = document.createElement('section')
      section.className = `workshop-branch workshop-branch--${branch}`
      const heading = document.createElement('h3')
      heading.textContent = this.i18n.t(`workshop.branch.${branch}`)
      section.append(heading)
      for (const node of WORKSHOP_NODES.filter((candidate) => candidate.branch === branch)) {
        const owned = save.workshop.purchased.includes(node.id)
        const locked = Boolean(node.prerequisite && !save.workshop.purchased.includes(node.prerequisite))
        const affordable = save.scrap >= node.cost
        const button = document.createElement('button')
        button.type = 'button'
        button.className = `workshop-node${owned ? ' is-owned' : ''}${locked ? ' is-locked' : ''}`
        button.dataset.workshopNode = node.id
        button.disabled = owned || locked || !affordable
        const meta = document.createElement('span')
        meta.className = 'workshop-node__meta'
        meta.textContent = `${this.i18n.t('workshop.tier', { tier: node.tier })} · ${this.i18n.t('workshop.cost', { cost: this.i18n.number(node.cost) })}`
        const title = document.createElement('strong')
        title.textContent = this.i18n.t(node.titleKey)
        const description = document.createElement('span')
        description.className = 'workshop-node__description'
        description.textContent = this.i18n.t(node.descriptionKey)
        const state = document.createElement('span')
        state.className = 'workshop-node__state'
        state.textContent = this.i18n.t(owned ? 'workshop.owned' : locked ? 'workshop.locked' : affordable ? 'workshop.buy' : 'workshop.insufficient')
        button.append(meta, title, description, state)
        section.append(button)
      }
      routes.append(section)
    }
    this.workshopContent.append(routes)

    if (save.workshop.purchased.includes('recovery-blueprint-archive')) {
      const archive = document.createElement('label')
      archive.className = 'blueprint-archive'
      const label = document.createElement('span')
      label.textContent = this.i18n.t('workshop.pinnedCore')
      const select = document.createElement('select')
      const none = document.createElement('option')
      none.value = ''
      none.textContent = this.i18n.t('workshop.pinnedNone')
      select.append(none, ...CORE_SKILL_IDS.map((id) => {
        const option = document.createElement('option')
        option.value = id
        option.textContent = this.i18n.t(`skill.${id}.title`)
        return option
      }))
      select.value = save.workshop.pinnedCoreId ?? ''
      select.addEventListener('change', () => this.saveService.setPinnedCore(select.value || null))
      archive.append(label, select)
      this.workshopContent.append(archive)
    }
  }

  private maybeShowBattleLine(wave: number): void {
    if (wave === this.lastDialogWave || ![1, 6, 12].includes(wave)) return
    this.lastDialogWave = wave; this.battleLine.textContent = this.i18n.t(`dialog.wave${wave}`); this.battleLine.dataset.show = 'true'
    window.clearTimeout(this.battleLineTimer); this.battleLineTimer = window.setTimeout(() => { this.battleLine.dataset.show = 'false' }, 3600)
  }

  private startDebugPanel(): void {
    if (!this.debugEnabled) { this.debugPanel.hidden = true; return }
    window.setInterval(() => {
      if (!this.game) return
      const renderer = this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas'
      const fps = Math.round(this.game.loop.actualFps || 0)
      const scene = this.game.scene.getScenes(true).at(-1)?.scene.key ?? 'booting'
      const viewport = this.lastLayout ? `${this.lastLayout.viewport.width}×${this.lastLayout.viewport.height} ${this.lastLayout.orientation}` : 'measuring'
      const pointer = this.lastPointer ? `${Math.round(this.lastPointer.x)}, ${Math.round(this.lastPointer.y)}` : '—'
      const combat = this.lastCombat ? `${this.lastCombat.phase} · W${this.lastCombat.wave} · hp ${Math.round(this.lastCombat.health)} · left ${this.lastCombat.remaining}` : 'waiting'
      this.debugPanel.textContent = `DEV · ${renderer} · ${fps} FPS\n${scene} · ${viewport}\npointer/world · ${pointer}\ncombat · ${combat}`
    }, 250)
  }
}
