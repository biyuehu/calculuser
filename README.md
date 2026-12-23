# Calculuser

<div align="center">

  <img src="screenshots/calculuser_poster_1920x1080.png" height="200" />

  [【全解锁参考】](GUIDE.md) | [【游戏下载】](https://github.com/biyuehu/calculuser/releases) | [【交流群】](https://qm.qq.com/q/Z5z0OC3G8u)

</div>

一款基于渐进式类型 λ 演算（Gradual Typing Lambda Calculus）与组合子逻辑（Combinatory Logic, SKI）的逻辑构造与推演解谜类游戏。玩家在工坊中装配组合子与 λ 抽象装置，通过信号喂入与归约完成各章节来客的委托。支持 Web 端与 Windows 桌面端运行。

游戏中的所有装置均严格遵循 α-等价、β-归约与类型一致性规则，并非黑盒脚本。从基础的 I、K、S
组合子起步，经由布尔逻辑、邱奇数、不动点递归到带类型标注的零件装配与自由沙盒推演，所有高级构件均由基础零件逐层封装而成。

## 核心玩法与模式

游戏包含多章节递进式委托以及独立的自由实验台，内容覆盖从基础组合子到序对（积类型）、和类型、邱奇数、列表、二叉树及 `Y` / `Θ` 不动点递归的完整构造体系：

- **构建订单（build）**：使用基础组合子（`I`、`K`、`S`）及已解锁装置进行拼接、开槽抽象（`λ`）与喂入推导（Apply），满足全部输入输出测试用例，并可冲击精简零件数（Par）三星评价。
- **类型契约（typebuild）**：贯穿中后期章节。在构建等价计算逻辑的同时，须满足渐进类型 λ 演算（GTLC）的目标类型签名与显式参数类型标注要求。
- **试机推演（run）**：观察表达式的单步或连续 δ/β-归约过程、信号拷贝次数与纸带时间轴变化，理解惰性求值与组合子展开机制。
- **自由实验台（sandbox）**：无关卡约束的组合项装配台，支持自由拼装、自定义装置注册与归约观察。

## 主要功能

- **双模工作台**：支持可视化结构拼装（画布缩放平移、透视展开、De Bruijn 作用域信号珠、模块复制粘贴与纸带回放）以及 λ 表达式直接文本编辑与导入导出等。
- **渐进类型系统**：内置类型解析、箭头参数拆解、类型一致性与精度判定、类型标注及纯组合子校验等。
- **演算学习辅助**：结合分步操作引导、直观的装置封装与分步归约回放，辅助理解 λ 演算、SKI 组合子逻辑、代数数据类型编码及类型理论基础。
- **剧情与收集体验**：包含开场独白、多分支接待台对话、装置图鉴、章节总览、音乐与成就收集等。

## 技术栈

- 前端：TypeScript、SolidJS、Vite（支持 `vite-plugin-singlefile` 单文件构建）
- 桌面端：Tauri v2、Rust
- 工具链：Bun、Biome（格式化与静态检查）、Vitest（单元测试）、Lefthook（Git pre-commit 钩子）

### 开发与构建

前置环境：Node.js / Bun；若需构建桌面端，另需 Rust 工具链。

```bash
bun install
bun run dev
bun run build
bun run tauri:dev
bun run tauri:build
bun run tauri:build:portable
```

### 校验与测试

```bash
bun run check
bun run lint
bun run format
bun run test:levels
bun test
```

## 制作信息

- **制作人 & 策划**：[Arimura Romi](https://github.com/biyuehu)
- **程序**：[Arimura Romi](https://github.com/biyuehu)
- **文案**：[Gemini](https://gemini.google.com/)、[Arimura Romi](https://github.com/biyuehu)
- **音乐**：[JZWSBDEM](https://github.com/jzwsbdem)（[Narcisse Musique](https://republic-of-narcissus.icu/)）
- **美术**：[YCH](https://github.com/AAA-pig)
- **测试**：[Arimura Romi](https://github.com/biyuehu)、[YCH](https://github.com/AAA-pig)
- **理论参考**：
  - Alonzo Church (1936) · *An Unsolvable Problem of Elementary Number Theory*
  - Moses Schönfinkel & Haskell Curry · *Combinatory Logic*
  - Jeremy G. Siek & Walid Taha (2006) · *Gradual Typing for Functional Languages*
  - Benjamin C. Pierce · *Types and Programming Languages* (TAPL)
- **特别鸣谢**：
  - 感谢 SolidJS、Vite、Tauri、Biome 与 Vitest 等开源项目社区
  - 感谢所有参与测试、试玩并提出宝贵建议的朋友

## 开源协议

本项目采用 [GPL-3.0](LICENSE) 开源协议。
