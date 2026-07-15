# 技术架构

## 1. 技术选型

- 游戏引擎：Phaser 3
- 语言：TypeScript（严格模式）
- 构建工具：Vite
- 渲染：Phaser WebGL，失败时允许 Canvas 回退
- 游戏画面：Phaser Canvas
- HUD、菜单、技能卡、设置与故事面板：HTML/CSS DOM 覆盖层
- 平台接入：官方 `@poki/phaser-3` 插件，封装在平台适配层后使用
- 测试：Vitest 负责纯逻辑；Playwright 或 Poki Inspector 负责浏览器流程

## 2. 响应式布局

### 2.1 两种正式布局

| 布局 | 参考尺寸 | 使用场景 | 规则 |
| --- | ---: | --- | --- |
| Portrait | `540×960` | 手机、竖屏平板 | 主玩法布局，战场纵向展开 |
| Landscape | `960×540` | 桌面、横屏平板 | 扩展左右场景，核心战线保持中央可读 |

Phaser 使用 `Scale.RESIZE` 读取实际 CSS 视口，`LayoutService` 根据宽高比计算：

- 安全区与 CSS `env(safe-area-inset-*)`
- 战场可玩矩形
- HUD 锚点
- 摄像机可见区域
- 指针坐标到世界坐标的转换

不直接拉伸 `540×960` 到横屏，也不以大面积黑边填充桌面。横屏增加可见战场宽度和环境装饰，但敌人速度、路线长度和数值不随视口改变。

### 2.2 方向策略

- 竖屏是首要体验，不强制玩家旋转手机。
- 横屏仍可完整游玩，不显示“请旋转设备”的阻断页。
- 极窄或极宽视口使用安全裁切，关键 UI 永远位于安全矩形内。
- resize、地址栏收起、全屏变化和设备旋转时暂停一个模拟帧并重新布局。

## 3. 核心边界

游戏规则不能写进 Phaser Scene 的 `update()` 中。模拟层是唯一事实来源，Phaser 只读取快照并表现它。

```text
触控 / 鼠标
    ↓
InputMapper → GameAction
    ↓
Simulation（战斗、敌人、技能、波次、掉落）
    ↓ StateSnapshot / DomainEvent
Phaser View（精灵、动画、相机、粒子、音效）
    ↘
     DOM UI（HUD、技能卡、菜单、故事）
```

## 4. 场景划分

| Scene | 责任 |
| --- | --- |
| BootScene | 最小启动、设备能力和平台适配器初始化 |
| LoadingScene | 资源清单加载、进度显示、通知平台加载完成 |
| MenuScene | 主菜单背景与轻量环境动画 |
| PlayScene | 战场精灵、相机、特效、音频和输入转发 |
| DebugScene | 仅开发构建启用；帧率、对象数、波次控制 |

技能选择、暂停、设置、结算和故事使用 DOM 状态层，不额外建立重量级 Phaser Scene。

## 5. 目录建议

```text
src/
  app/
    bootstrap.ts
    GameShell.ts
  game/
    scenes/
    simulation/
      CombatSimulation.ts
      systems/
      components/
      events/
    view/
      entities/
      fx/
      camera/
    input/
      InputMapper.ts
      GameAction.ts
    layout/
      LayoutService.ts
    data/
      skills/
      enemies/
      waves/
      story/
      balance/
  ui/
    hud/
    upgrade-draft/
    menus/
    story/
  localization/
    I18nService.ts
    localeResolver.ts
    messageTypes.ts
    locales/
      en.json
      <locale>.json
  platform/
    PlatformAdapter.ts
    PokiAdapter.ts
    LocalAdapter.ts
  save/
    SaveService.ts
    migrations/
  assets/
    manifest.ts
public/assets/
  characters/
  environment/
  ui/
  fx/
  audio/
  data/
```

## 6. 模拟层

模拟使用固定时间步长。主要模块：

- `WaveSystem`：读取波次数据并生成敌人。
- `EnemySystem`：移动、状态效果、目标选择与死亡。
- `WeaponSystem`：开火时机、投射物和命中请求。
- `DamageSystem`：统一处理伤害类型、护甲、裂甲和联动。
- `StatusSystem`：冻结、燃烧、导电、击退等状态。
- `SkillSystem`：卡池、前置节点、终极节点和联动激活。
- `FortressSystem`：净化塔耐久、维修、失败判断。
- `RewardSystem`：经验、局内升级和局外废料。

对象数量必须有上限，并通过对象池复用敌人、弹丸、伤害数字和粒子。视觉投射物数量超过预算时允许合并表现，但模拟伤害必须保持确定。

## 7. 数据驱动

技能、敌人和波次均使用可校验的数据定义。示例字段：

```ts
type SkillDefinition = {
  id: string
  family: 'kinetic' | 'cryo' | 'arc' | 'thermal' | 'engineering'
  stage: 'core' | 'calibration' | 'specialization' | 'deepening' | 'overclock' | 'ultimate'
  familyRank: number
  maxCardLevel: number
  specialization?: string
  prerequisites: string[]
  tags: string[]
  effectId: string
  values: Record<string, number>
}

type EnemyDefinition = {
  id: string
  maxHealth: number
  speed: number
  armor: number
  radius: number
  abilities: string[]
  threatPriority: number
}
```

代码实现行为，数据定义数值和组合。任何数据缺少 ID、引用不存在、技能系无法达到 7 级、两条专精未互斥或形成非法前置循环时，开发构建必须启动失败并显示明确错误。

## 8. 输入模型

统一动作：

- `aim-start`
- `aim-move`
- `aim-end`
- `select-upgrade-1/2/3`
- `activate-tactical`
- `pause`
- `confirm`
- `cancel`

触控、鼠标和键盘只在 `InputMapper` 中映射。广告、暂停、故事或技能选择打开时，战斗输入上下文必须禁用。

## 9. 多语言与文本边界

- 英语 `en` 是原始文案、默认语言和逐键回退语言。
- 首次启动按 `navigator.languages`、`navigator.language`、`en` 的顺序解析；已保存的玩家选择优先。
- `I18nService` 负责语言解析、消息参数、复数、数字格式、缺失 key 回退和运行时切换。
- 所有玩家可见文本，包括 `aria-label`，必须来自消息 key；模拟层只保存内容 ID、`titleKey` 和 `descriptionKey`。
- 语言切换只更新表现层，不能改变模拟 seed、技能状态、波次或存档数据。
- 根 HTML 的 `lang` / `dir` 与当前语言同步；UI 使用 CSS 逻辑属性并通过长文本、RTL 伪语言测试。
- 字体和语言包随构建本地打包，不允许运行时从第三方服务加载。

完整规则与测试矩阵见 [LOCALIZATION.md](./LOCALIZATION.md)。

## 10. Poki 适配层

`PlatformAdapter` 暴露以下能力：

- `loadingFinished()`
- `gameplayStart()` / `gameplayStop()`
- `commercialBreak()`
- `rewardedBreak()`
- `movePill()`
- 可选测量事件

生产环境使用 `PokiAdapter`，本地开发和自动测试使用 `LocalAdapter`。游戏系统不得直接读取全局 `PokiSDK`。

官方 Phaser 插件负责生产环境 SDK 装载；加载完成与游戏生命周期由适配层显式驱动，不启用插件的自动 gameplay scene 映射。适配层维护幂等状态机，保证 `start` 和 `stop` 不会连续重复触发，并确保首次 `gameplayStart` 只来自玩家开始游戏的输入。广告期间：

- 暂停模拟时钟和所有 Tween
- 禁用触控、鼠标与键盘输入
- 静音音乐和音效
- 广告 Promise 完成后统一恢复，不假定广告一定展示

## 11. 存档

MVP 存档只包含：

- `schemaVersion`
- 工坊节点
- 废料数量
- 已解锁技能和关卡
- 设置项
- 简单统计

存档不保存 Phaser 对象、当前弹丸或粒子。`localStorage` 读写必须放入 `try/catch`；失败时退化为仅当前会话存档。保存键带项目命名空间，数据保持远低于平台云存档大小限制。

## 12. 性能预算

- 初始下载目标：小于 8 MB。
- 同屏活动敌人：MVP 软上限 80，硬上限 120。
- 同屏视觉投射物：软上限 150，超过后合并或降低表现密度。
- 粒子发射器、音源和伤害数字使用对象池。
- 屏幕外装饰降低更新频率。
- 中档移动设备目标 60 FPS；压力场景最低目标 30 FPS，且输入不能失效。

## 13. 测试边界

### 单元测试

- 技能 1～7 级阶段、校准等级上限、专精互斥、终极解锁和双系联动
- 伤害、护甲、冻结、燃烧与状态顺序
- 固定随机种子下的卡池抽取
- 波次结束、胜负和奖励结算
- 存档迁移与存储失败退化
- 浏览器语言匹配、玩家选择优先级、缺失消息英语回退和运行时切换

### 浏览器测试

- `360×640`、`390×844`、`540×960` 竖屏
- `960×540`、`1280×720`、`1920×1080` 横屏
- 触控、鼠标、设备旋转、标签页失焦和恢复
- 广告成功、未展示、拒绝和异常四条路径
- Poki Inspector 中的 SDK 事件顺序
- 断网、无痕模式和低性能模拟
- 长文本伪语言、RTL 方向伪语言和本地字体字符覆盖

## 14. 参考资料

- Poki Phaser 3 官方接入：https://sdk.poki.com/phaser
- Poki 当前发行要求：https://sdk.poki.com/new-requirements
- Poki HTML5 SDK：https://sdk.poki.com/html5
