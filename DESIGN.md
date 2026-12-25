---
style_id: rust-letterbox-dark
style_name: "Rust Letterbox Dark · 玄漆朱印"
family: "Signal Vermilion / Editorial Night-Watch Instrument"
source: "komako-workshop/stringers (design.md + craft-floor.md)"
mode: dark
palette:
  abyss: "#12100E"        # rgb(18, 16, 14)  - 最深玄夜底衬 / 弹窗暗幕
  ink: "#1C1A17"          # rgb(28, 26, 23)  - 主漆面板 / 顶底常设栏
  lacquer: "#25221E"      # rgb(37, 34, 30)  - 交互横牌 / 选项底座
  lacquer_hi: "#302B25"   # rgb(48, 43, 37)  - 选中态高光漆面 / 分段槽底
  sand_muted: "#9E9280"   # rgb(158, 146, 128) - 次级说明与辅助小字 (AA 对比度)
  paper_shade: "#E0D2B4"  # rgb(224, 210, 180) - 副文案与次级数值
  paper: "#EFE6D2"        # rgb(239, 230, 210) - 主标题与核心正文
  verm: "#C23B26"         # rgb(194, 59, 38) - 信号朱砂：唯一主行动按钮与焦点指示线
  verm_dark: "#8E2A1B"    # rgb(142, 42, 27) - 朱砂按压底沿与深绛侧印
  lantern: "#F0BE62"      # rgb(240, 190, 98) - 灯火鎏金：核心数值、开光合契与流派高光
typography:
  font_family: '"WenKai", "LXGW WenKai", "Noto Serif CJK SC", "Songti SC", serif'
  numeric_variant: "tabular-nums"
  scale:
    hero_display: "clamp(68px, 20vw, 100px)"
    modal_title: "21px"
    primary_cta: "18px"
    row_title: "15.5px"
    body: "13px"
    caption: "11px"
radii:
  sharp: "2px"
  card: "6px"
  sheet: "14px"
  pill: "999px"
touch_targets:
  min_primary_px: 48
  min_interactive_px: 44
motion:
  spring_enter: "200ms cubic-bezier(0.22, 1, 0.36, 1)"
  tactile_press: "110ms cubic-bezier(0.22, 1.25, 0.36, 1)"
---

# 《五更天》界面设计系统规范（Stringers · Rust Letterbox Dark）

本规范基于 `komako-workshop/stringers` 的 `DESIGN.md` 与 `craft-floor.md` 标准制定，彻底清除通用小程序/AI 模板感、卷轴香肠杆装饰与冗余教学文案，确立统一克制的**玄漆朱印（Rust Letterbox Dark）**暗色东方独立游戏设计语言。

## 1. 核心视觉秩序（Token Discipline）
- **昼夜一体暗漆层级**：游戏主题为「五更巡夜」，所有弹窗、备战台、择签横牌与结算单统一采用四阶暖玄漆（`--abyss` → `--ink` → `--lacquer` → `--lacquer-hi`），彻底废除刺眼的大面积米白弹窗与红黄塑料天地杆（`.scroll__rod`）。
- **暖色阶铁律**：全部 10 枚色板 Token 严格满足 `R >= G >= B` 暖墨色阶，严禁 CSS 渐变（`linear/radial/conic-gradient`）、毛玻璃（`backdrop-filter`）与任何 Emoji。
- **信号朱砂唯一焦点**：每屏仅允许**一个**满底朱砂主按钮（`--verm`），其余次级操作一律退为极简暗漆幽灵框或细墨行。
- **等宽对齐数字**：所有倒计时、铜钱、等级、伤害、进度、名次与价格强制启用 `font-variant-numeric: tabular-nums`。

## 2. Stringers Craft-Floor 反 AI 味硬禁令（Hard Bans）
1. **禁止套娃卡片（No Nested Cards）**：面板内部列表采用无框平铺 + `1px` 极淡暖墨分隔线（`rgba(239, 230, 210, 0.08)`），严禁“外框套内框再套小标签框”。
2. **禁止说教式副标题与重复废话（No Tutorial Slop）**：
   - 弹窗标题已表明功能时，禁止添加解释性空话（如删除“修筋骨、点星宿、佩镇物，万古常存”“完成功绩，领取兵刃与衣冠”“七日一轮，第七日有好东西”）。
   - 未解锁/未收录项只给一行短公式（如 `未录 · 配「香炉」→ 长明灯`），禁止每行重复刷屏两行获取教学。
   - 底栏与侧栏图标严禁堆叠“可签到/签到/2夜开/可升”等重叠小字，统一以朱砂圆点（`.has-dot` / `.badge-dot`）提示红点。
3. **三选一横牌化（Horizontal Boon Plaques）**：局内升级择签由拥挤的 108px 窄竖条改为全宽左图右文玄漆横牌，一眼扫清「图标 · 名称 · 阶数流派 · 核心词条 · 留/封微操」，零折行碎字。
4. **顶部轻提示不挡手（Top Dynamic Toast）**：全局 `.toast` 锚定顶部安全区（`top: calc(var(--safe-t) + 12px)`），绝不遮挡底部主行动按钮与换签区。
