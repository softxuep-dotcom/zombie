# 项目状态

## 当前阶段

T8 已完成，项目已有官方 Poki Phaser 插件、可替换平台适配层、幂等 SDK 生命周期，以及不会阻断普通玩法的插屏与激励广告流程。

## T8 执行记录（2026-07-15）

状态：完成

实现内容：

- 接入官方 `@poki/phaser-3`，生产环境注册 `PokiPlugin`；开发环境使用可配置的 `LocalAdapter`，业务层不直接依赖全局 SDK。
- 建立 `PlatformAdapter`、`PokiAdapter` 与 `LocalAdapter`；显式维护 loading、gameplay start/stop 和广告状态，连续相同生命周期事件自动去重。
- 首次 `gameplayStart` 由玩家跳过故事或完成部署触发，而不是页面加载触发；故事、暂停、设置、图鉴、局末和场景退出都会在对应边界停止或恢复 gameplay。
- 在局末重试的自然停顿点接入插屏；首次失败提供一次激励复活，最终结算提供一次额外废料激励奖励。
- 广告期间统一冻结模拟与 Tween、清空并禁用输入、静音 Phaser 音频，Promise 成功、未展示或异常都通过同一恢复路径回到有效状态。
- 普通重试、工坊和主菜单始终与广告选项并存；正常结算和全部永久成长不依赖广告。
- 额外废料按 run id 做会话级幂等保护，重复回调不会重复发奖；复活状态由战斗模拟持有并限制为单局一次。
- 开发环境支持 `pokiCommercial`、`pokiReward`、`pokiDelay` 和 `pokiTest=defeat` 查询参数，用于稳定复现成功、未展示、异常和快速失败流程；生产构建不会启用测试战斗覆盖。

主要变更文件：

- 平台层：`src/platform/PlatformAdapter.ts`、`PokiAdapter.ts`、`LocalAdapter.ts`
- SDK 与流程接入：`src/app/bootstrap.ts`、`GameShell.ts`、`src/game/scenes/LoadingScene.ts`、`PlayScene.ts`
- 复活与奖励：`src/game/simulation/CombatSimulation.ts`、`CombatTypes.ts`、`src/save/SaveService.ts`
- UI 与文案：`src/styles.css`、`src/localization/locales/en.ts`、`zh-CN.ts`
- 测试与依赖：`src/platform/PlatformAdapter.test.ts`、`src/game/simulation/CombatSimulation.test.ts`、`src/save/SaveService.test.ts`、`package.json`

检查结果：

- `npm test -- --run`：通过，12 个测试文件、53 个测试；覆盖生命周期去重、首次加载不启动 gameplay、广告成功/未展示/异常恢复、复活单次限制和额外废料幂等。
- `npm run typecheck`：通过。
- `npm run build`：通过；主 JS 约 1.34 MB（gzip 约 359 kB），仅保留已有的 Phaser 单入口 chunk 体积提示。
- Game Studio 浏览器验收：成功路径完整跑通“首次失败 → 激励复活 → 最终失败 → 额外废料 → 插屏后重开”；异常路径确认复活广告和插屏 Promise 失败时仍可普通重试并恢复战斗。

已知限制：

- 本地流程和适配器状态机已验证；Poki Inspector 的真实广告填充、事件面板与上传包验证需要可用的 Poki 开发项目，纳入 T10 发布前平台验收。
- 当前仍使用程序化占位美术与音频；原创资源替换属于 T9。

## T7 执行记录（2026-07-14）

状态：完成

实现内容：

- 建立火力、防线、回收三条工坊路线，每条 4 个顺序解锁节点，共 12 个永久升级；节点影响瞄准、重抽、核心池、基础伤害、耐久、波次修复、致命保护、护盾、废料倍率、开局通用技能、联动提示和首抽核心固定。
- 实现局末废料结算、同局幂等保护、节点购买和实时余额更新；所有关键成长均可通过游戏结算解锁，不依赖广告。
- 建立 `SaveService` 和 `schemaVersion: 2` 存档；支持空存档、损坏 JSON、v0/v1 旧存档迁移、未知节点剪枝与数值清洗。
- 将语言偏好并入统一存档，保留旧语言键迁移；存档只包含可序列化的局外状态、设置和统计。
- `localStorage` 读或写异常时自动退化为会话存档；工坊明确显示当前持久化状态，战斗、结算与购买仍可继续。
- 在主菜单和结算页加入可访问的 DOM 工坊；支持三路线状态、价格、前置、购买状态和蓝图核心选择，并加入英语原文与简体中文主界面文案。
- 局外状态由 `SaveService` 持有，`PlayScene` 仅在开局时获取纯数据战斗选项；Phaser 对象和当前局内快照不进入存档。

主要变更文件：

- 存档与工坊：`src/save/SaveService.ts`、`SaveTypes.ts`、`migrations.ts`、`workshopDefinitions.ts`
- 战斗接入：`src/game/simulation/CombatTypes.ts`、`CombatSimulation.ts`、`skills/SkillSystem.ts`、`src/game/scenes/PlayScene.ts`
- UI 与本地化：`src/app/bootstrap.ts`、`GameShell.ts`、`src/styles.css`、`src/localization/locales/*`
- 测试：`src/save/SaveService.test.ts`、`SkillSystem.test.ts`、`CombatSimulation.test.ts`、`src/localization/I18nService.test.ts`

检查结果：

- `npm test -- --run`：通过，11 个测试文件、47 个测试；覆盖存档迁移、损坏恢复、存储读写异常、幂等结算、顺序购买、12 节点选项映射和局内效果。
- `npm run build`：通过；主 JS 约 1.33 MB（gzip 约 355 kB），仅保留 Phaser 单入口 chunk 体积提示。
- Game Studio 浏览器验收：`1280×720` 与 `360×800` 下主菜单、工坊和实战 HUD 可用；窄屏工坊可滚动且有固定关闭入口，WebGL 约 60 FPS，控制台无 error/warning。

已知限制：

- 工坊节点正式图标、安装动画和音效属于 T9；T7 使用完整文字信息层级和程序化路线表现。
- 平台云存档与广告额外废料属于 T8；当前不存在广告或 SDK 依赖。

## T6 执行记录（2026-07-14）

状态：完成

实现内容：

- 完成 3 卡开场与胜利后的 2 卡结尾；故事可逐卡继续或随时跳过，故事/弹层统一暂停战斗模拟与输入。
- 加入首战拖动准星教学：教学期间冻结模拟但保留瞄准手势，完成有效拖动后自动开始战斗，并提供跳过和 15 秒自动结束路径。
- 建立 `I18nService`、语言解析器、可配置语言清单、英语完整消息包、简体中文部分语言包、长文本与 RTL 伪语言包。
- 实现 `navigator.languages` / `navigator.language` 首次匹配、保存选择优先、存储异常会话级退化、逐键英语回退、具名变量、复数和 `Intl.NumberFormat`。
- 将技能、联动、敌人和波次展示文本从模拟数据迁移为稳定 `titleKey` / `descriptionKey`；卡池和战斗快照不再携带玩家文案。
- 将菜单、HUD、升级卡、图鉴、暂停、设置、结算、故事、教学和无障碍标签迁移至消息 key；运行时切换只重绘表现，不重置战斗。
- 加入设置、暂停、结算、波次短对话和图标配合短文本的操作提示；`lang` / `dir` 与当前语言同步。
- 加入响应式故事/设置/暂停弹层和逻辑方向 CSS，修复长文本弹层横向滚动及 RTL 居中问题。
- 引入随 Vite 构建打包的 Space Grotesk 可变字体，保留本地 CJK 系统字体回退；无运行时第三方字体请求。

主要变更文件：

- 本地化：`src/localization/I18nService.ts`、`localeResolver.ts`、`config.ts`、`messageTypes.ts`、`locales/*`
- UI 与流程：`src/app/GameShell.ts`、`src/app/bootstrap.ts`、`src/styles.css`、`index.html`
- 模拟展示边界：`src/game/simulation/CombatTypes.ts`、`CombatSimulation.ts`、`skills/SkillTypes.ts`、`SkillSystem.ts`
- 内容数据：`src/game/data/skills/*`、`src/game/data/enemies/enemyDefinitions.ts`、`src/game/data/waves/mvpWaves.ts`
- 战斗输入门控：`src/game/scenes/PlayScene.ts`
- 测试与依赖：`src/localization/I18nService.test.ts`、`package.json`、`package-lock.json`

检查结果：

- `npm test`：通过，10 个测试文件、40 个测试；覆盖语言解析、保存优先、存储失败、逐键回退、变量、复数、运行时切换和英语内容完整度，既有战斗/技能回归全部通过。
- `npm run build`：通过；构建产物约 1.38 MB，主 JS gzip 约 351 kB，本地字体约 48 kB；仅保留 Phaser 单入口 chunk 体积提示。
- 浏览器 `360×640`：开场故事可跳过，拖动教学完成后自动开火；教学、暂停、设置和主要按钮均可见且无横向溢出。
- 暂停验证：等待 500 ms 前后能量数值保持不变，确认模拟被冻结。
- 长文本伪语言：`360×640` 菜单 `scrollWidth === clientWidth`，主要按钮完整显示；修复弹层遮罩造成的错误滚动范围。
- RTL 伪语言：`document.documentElement` 同步为 `lang="ar-XB" dir="rtl"`；`360×640` 与 `960×540` 设置弹层均居中、无横向或纵向溢出。
- 最终字体回归：`360×640` 与 `960×540` 菜单均无溢出；浏览器控制台无 error/warning。

已知限制：

- 简体中文当前是用于验证逐键回退与语言检测的部分语言包，缺失内容按设计显示英语；正式首发语言翻译与人工校对仍需在 T10 前锁定。
- 长文本和 RTL 伪语言目前显示在语言选择器中以便持续验收；发布构建是否隐藏测试语言在 T10 处理。
- 正式故事插画、角色动画和音频仍属于 T9；T6 使用程序化无文字占位画面。

## T5 执行记录（2026-07-14）

状态：完成

实现内容：

- 补齐电弧、热熔、工程三系的完整七级数据定义；每系具有两条互斥专精和两个独立终极，五系均可独立成为主系。
- 将电弧连锁/过载、热熔燃烧/熔渣池、工程无人机/堡垒护盾接入固定步长战斗模拟，并加入对应状态快照和程序化特效。
- 实现热震、等离子余烬、无人机电网、自动装填四个新增双系联动；与既有冰裂弹组成五联动闭环。
- 完成加权卡池、三核心硬上限、已安装技能卡保底、专精互斥、耗尽卡池安全退出和真实重掷。
- 加入五系路线 HUD、卡牌联动提示和全技能/全联动图鉴；图鉴打开时暂停模拟和输入。
- 保持场景只负责输入与表现，技能伤害、状态、抽卡和联动规则继续集中在纯模拟层。

检查结果：

- `npm test`：通过，9 个测试文件、35 个测试。
- `npm run build`：通过；主 JS gzip 约 347 kB，仅保留 Phaser 单入口 chunk 体积提示。
- 规则回归：非法等级、校准超过 II、专精冲突、三核心上限、已装路线保底和卡池耗尽均通过。
- 构筑回归：五系两条路线均可独立到 R7；电弧、热熔和工程终极产生不同战术状态与可辨识表现。
- 联动回归：五种联动均在真实战斗模拟中触发，新增四联动具有独立计数与视觉效果。
- 浏览器试玩：`360×640` 和 `1280×720` 下完成首轮升级、电弧安装、已装卡保底、工程联动提示和图鉴滚动；图鉴暂停验证通过。
- 浏览器控制台：无 error。

已知限制：

- 当前技能、无人机和状态特效主要为程序化图形，正式图标、动画与音频属于 T9。
- Phaser 仍为单入口 chunk，Vite 有超过 500 kB 的提示；当前 gzip 体积仍远低于 8 MB 目标。

## T4 执行记录（2026-07-13）

状态：完成

实现内容：

- 补齐疾行者以外的六种普通敌人机制、共鸣/孢子两个精英词缀和独立轮廓、预警、反制状态。
- 配置 12 波约 7 分钟 MVP 关卡，并加入需要切换优先目标的波次提示。
- 实现三阶段 Boss“雾核搬运者”、双腿弱点、阶段召唤/泄雾与末阶段冲锋。
- 建立敌人/弹丸/特效对象池、敌人/弹丸/特效/区域硬上限与丢弃/复用统计。

检查结果：

- 完整 12 波确定性自动游玩通过，升级次数和约 7 分钟节奏符合设计区间。
- Boss 可仅用基础主炮和主动弱点瞄准击败；三个阶段均被覆盖。
- 极端刷怪测试中所有对象保持在配置上限内，敌人与弹丸对象池发生复用。
- 各特殊敌人的冲刺、远程预警、钻地、护盾、装甲和分裂行为均有自动测试覆盖。

## T3 执行记录（2026-07-13）

状态：完成

实现内容：

- 建立动能、冷凝两系的七级数据定义、两条互斥专精、通用补位卡及启动时技能图校验。
- 实现确定性三卡草案、升级暂停、一次免费重掷；首轮重掷会真实替换通用卡而非只调整顺序。
- 严格执行核心前置、2～3 级校准、4 级专精、5 级深化、6 级超频、7 级终极和校准最高 II。
- 将技能系统接入 `CombatSimulation`，实现铆钉、穿透/折返、冲击、低温爆发、冻结、深冻/冷雾分支和两个终极。
- 两系达到 R4 后自动激活冰裂弹；冻结目标被铆钉命中会获得额外伤害、向附近敌人散射并产生可见放射效果。
- 新增 DOM 升级卡牌层、路线 HUD、重掷/选择输入和冻结、冷凝、冲击、冰碎等画布表现。
- 修正基础铆钉击退误触发冲击专精碰撞伤害的问题，使磁轨与冲击路线保持独立。

主要变更文件：

- 技能数据：`src/game/data/skills/skillDefinitions.ts`
- 技能规则：`src/game/simulation/skills/SkillTypes.ts`、`SkillValidator.ts`、`SkillSystem.ts`
- 战斗接入：`src/game/simulation/CombatSimulation.ts`、`CombatTypes.ts`、`src/game/input/GameAction.ts`
- 表现：`src/game/scenes/PlayScene.ts`、`src/app/GameShell.ts`、`src/styles.css`
- 测试：`SkillValidator.test.ts`、`SkillSystem.test.ts`、`CombatSkillsIntegration.test.ts` 及既有战斗回归

检查结果：

- `npm test -- --run`：通过，6 个测试文件、19 个测试。
- `npm run build`：通过；主 JS gzip 约 336 kB，仅保留 Phaser 单入口 chunk 的体积提示。
- 确定性回归：同 seed 和相同升级选择得到完全一致快照；升级期间 tick、经验和剩余威胁保持不变。
- 规则回归：核心前置、校准 II 上限、R4 双专精同屏、专精互斥、R7 终极和冰裂弹自动激活均通过。
- 浏览器试玩：桌面与 `360×640` 竖屏完成首轮升级、真实重掷、校准 I/II、R4 专精选择及战斗恢复。
- 小屏布局：`360×640` 下升级面板底部为 574.5px、固定操作区底部为 559.5px，未遮挡或越出视口。
- 浏览器控制台：无 error/warning。

已知限制：

- T3 继续使用 T2 短测试波次；完整敌人、12 波节奏、实体池和性能硬上限属于 T4。
- 当前技能图标和音效仍使用文本与程序化表现，正式素材属于 T9。
- Phaser 仍为单入口 chunk，Vite 有超过 500 kB 的提示，但 gzip 体积远低于 8 MB 目标。

## T2 执行记录（2026-07-13）

状态：完成

实现内容：

- 建立归一化战斗坐标、固定 `60 Hz` 步长、seed 随机源和完全脱离 Phaser 的 `CombatSimulation`。
- 状态快照包含阶段、tick、瞄准点、净化塔耐久、炮台、敌人、弹丸、经验、击杀和波次进度。
- 实现自动炮台、基础弹丸、伤害、击杀经验、敌人触线伤害、清场胜利和净化塔归零失败。
- 实现漫游者与疾行者；疾行者轮廓、速度、触线威胁和显示标记均与漫游者不同。
- 建立 `GameAction` / `InputMapper`，只接受一根活动手指并把世界坐标转换为战场归一化坐标。
- PlayScene 只分发动作、推进模拟时钟并表现快照；敌人生命和伤害规则均位于模拟层。
- 修正 T1 的静态 PlayScene 占位敌人与 HUD，替换为真实快照视图、耐久条、经验、剩余威胁、胜负面板和重开按钮。
- 调整测试波次平衡：忽略危险路线会失败，主动切换准星优先疾行者可以获胜。

主要变更文件：

- 模拟：`src/game/simulation/CombatSimulation.ts`、`CombatTypes.ts`、`SeededRandom.ts`
- 数据：`src/game/data/enemies/testEnemies.ts`、`src/game/data/waves/testWave.ts`
- 输入：`src/game/input/GameAction.ts`、`src/game/input/InputMapper.ts`
- 表现：`src/game/scenes/PlayScene.ts`、`src/app/GameShell.ts`、`src/styles.css`
- 素材：`public/assets/characters/runner.svg`、`src/game/assets/manifest.ts`
- 测试：`CombatSimulation.test.ts`、`InputMapper.test.ts`

检查结果：

- `npm run typecheck`：通过。
- `npm test`：通过，3 个测试文件、10 个测试。
- 确定性回归：相同 seed 与输入时间表得到完全一致快照。
- 胜负回归：清完波次进入胜利并获得经验；净化塔归零立即失败。
- 操作价值回归：seed `99` 下不操作会失败，主动优先疾行者会获胜并保留耐久。
- `npm run build`：通过；`dist/` 共 8 个文件、1,233,998 bytes，主 JS gzip 约 327 kB。
- 浏览器试玩：`390×844` 竖屏下，不操作进入失败；按路线拖动后以 50/100 耐久胜利；胜负面板与重新测试通过。
- resize 试玩：运行中切换到 `960×540` 后 Canvas/DOM 均覆盖完整视口，拖动终点与世界坐标回报 `(690, 170)` 一致。
- 生产预览：本地资源和战斗入口正常，无浏览器 console error/warning，开发性能面板不出现在生产 UI。
- Scene 边界审计：Scene 仅读取快照中的生命与经验用于绘制和 HUD，不保存或修改伤害规则。

已知限制：

- T2 使用固定 seed 和单个短测试波次；完整 12 波、对象池及硬上限属于 T4。
- 当前只有基础炮弹，没有升级暂停、技能卡、状态效果或联动；这些从 T3 开始实现。
- Phaser 仍为单入口 chunk，Vite 有超过 500 kB 的提示，但当前 gzip 与完整构建体积远低于 8 MB 目标。

## T1 执行记录（2026-07-13）

状态：完成

实现内容：

- 建立 Phaser 3.90、TypeScript、Vite 项目及严格类型检查。
- 建立 `BootScene`、`LoadingScene`、`MenuScene`、`PlayScene`，并用稳定资源键加载本地 SVG 占位素材。
- 使用 `Phaser.Scale.RESIZE` 和 `LayoutService` 实现 `540×960` 竖屏、`960×540` 横屏参考布局；Canvas 始终覆盖视口，横屏扩展两侧环境。
- 建立 Phaser Canvas 与 DOM 菜单/HUD 双层结构，支持安全区、触控禁滚动、响应式重排和减少动态效果偏好。
- PlayScene 提供准星拖动与世界坐标回报，用于验证 resize 和旋转后的触控映射。
- 开发环境提供 renderer、FPS、场景、视口和指针世界坐标面板；生产构建自动隐藏。

主要变更文件：

- 项目配置：`package.json`、`package-lock.json`、`tsconfig.json`、`vite.config.ts`、`index.html`
- 应用外壳：`src/main.ts`、`src/app/bootstrap.ts`、`src/app/GameShell.ts`、`src/styles.css`
- Phaser：`src/game/scenes/*.ts`、`src/game/layout/LayoutService.ts`、`src/game/assets/manifest.ts`
- 测试：`src/game/layout/LayoutService.test.ts`
- 本地占位素材：`public/assets/characters/*.svg`、`public/assets/ui/*.svg`

检查结果：

- `npm run typecheck`：通过。
- `npm test`：通过，1 个测试文件、3 个测试。
- `npm run build`：通过；`dist/` 共 7 个文件、1,220,488 bytes，主 JS gzip 约 324 kB。
- 浏览器试玩：`360×640`、`390×844` 竖屏与 `960×540` 横屏通过；场景切换、按钮、素材显示和旋转重排正常。
- 触控坐标：竖屏拖动终点 `(270, 285)`、横屏 resize 后拖动终点 `(700, 190)` 均与世界坐标回报一致。
- 生产预览：本地资源正常加载，无浏览器 console error/warning，且不显示开发性能面板。

已知限制：

- Phaser 当前作为单一入口包，Vite 会给出单 chunk 超过 500 kB 的提示；实际 gzip 体积远低于 8 MB 目标，后续内容增长后再按场景和素材拆包。
- T1 的静态战场与 HUD 已在 T2 中替换为快照驱动战斗视图。

## Planner 摘要

- 项目已确定为 Poki 平台的手机竖屏优先 HTML5 游戏。
- 引擎确定为 Phaser 3，配套 TypeScript + Vite。
- T6 已修正为英语优先的多语言设计：英语是原始文案、默认语言和逐键回退语言，首次启动自动匹配浏览器/系统语言。
- 多语言 UI 必须支持运行时切换、玩家选择持久化、长文本膨胀、字体覆盖和 RTL 方向测试。
- 已确定原创主题“灰雾感染体围攻净化塔”，避免直接复刻原微信小游戏内容。
- 已将局内技能重做为 5 个平权技能系：每系最高 7 级、2 条互斥专精，并保留 3 条局外成长分支。
- 已砍掉第三次前置校准，使专精提前到 4 级、终极提前到 7 级。
- 已完成五系核心、校准、10 条专精路线、终极技能、卡池保底和 5 个对称联动的设计。
- 已完成 8 种普通敌人、2 种精英词缀和 1 个三阶段 Boss 的设计。
- 已完成第一关短篇故事、单局节奏、竖屏 UI 分区和 Poki 广告机会点。
- 已按纵向切片拆分 T1～T10，并为每项任务给出验收标准。

## 本次读取或变更的文件

读取并更新：

- `docs/PROJECT.md`
- `docs/GAME_DESIGN.md`
- `docs/SKILLS.md`
- `docs/LOCALIZATION.md`
- `docs/ARCHITECTURE.md`
- `docs/TASKS.md`
- `docs/STATUS.md`

外部资料核对：

- Poki 当前发行要求
- Poki Phaser 3 官方接入文档
- Poki HTML5 SDK 文档

## 推荐下一任务

执行 `T9：原创美术与音频替换`。

沿用稳定的资源键、战斗状态和平台边界，替换程序化占位素材并建立压缩图集与正式音频清单。

## 已采用的默认决策

- 暂定名：`Fogline / 雾线守卫`，开发前仍可改名。
- 操作：炮台自动射击，玩家拖动瞄准线改变目标优先级。
- 美术：卡通低血腥废土科幻。
- MVP：12 波、约 7 分钟、5 技能系、8 敌人和 1 Boss。
- 局内升级：约 18～20 次；每系最高 7 级；同局最多安装 3 系。
- 本地化：英语为原始、默认和回退语言；首次进入自动匹配受支持的浏览器/系统语言，首发语言清单由配置决定。

## 开放问题与非阻塞风险

- 最终英文名与商标可用性尚未核验。
- 正式美术采用 2D 骨骼动画还是逐帧图集，需在 T1 后根据首包预算决定。
- Poki 文档同时强调移动端全屏方向适配与桌面 `16:9`；当前方案采用“移动竖屏 + 桌面横屏”两套正式布局，需在 T10 的 Poki Inspector 验收中验证真实嵌入环境。
- 广告机会点和 SDK 事件序列已在 T8 对照 2026-07-15 的官方要求实现；发布前仍需在 T10 再次核对并运行 Inspector。
- 技能校准的具体百分比、升级能量曲线和终极出现频率仍需在 T4 完整 12 波中继续调优。
- 首发实际语言清单和翻译交付方式尚未锁定，但不阻塞 T6 先完成英语原文与多语言架构；该清单必须在 T10 前确定。
