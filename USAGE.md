# Marathon 工作流使用指南

## 目录

1. [这是什么](#这是什么)
2. [安装到你的项目](#安装到你的项目)
3. [快速上手：3 分钟启动](#快速上手3-分钟启动)
4. [完整工作流程详解](#完整工作流程详解)
5. [你可以说的指令](#你可以说的指令)
6. [自动检测与自动恢复](#自动检测与自动恢复)
7. [自动测试与反馈循环](#自动测试与反馈循环)
8. [代理角色说明](#代理角色说明)
9. [生成的文件说明](#生成的文件说明)
10. [常见场景](#常见场景)
11. [故障排查](#故障排查)

---

## 这是什么

Marathon 是一套让 AI 代理（Agent）高效完成**超长、超复杂任务**的工作流系统。

核心思路来自 [Anthropic 的工程实践](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)：AI 代理的 context window 有限，每次新 session 会失忆。Marathon 通过**结构化的 JSON 文件 + git checkpoint + 自动恢复协议**，让代理能像人类工程师换班一样无缝衔接。

**适合的任务：**
- 从零搭建完整应用（全栈 Web App、移动端等）
- 大规模重构（跨 10+ 文件）
- 多模块系统开发
- 任何预估工作量超过 1 小时的任务

**不适合的任务：**
- 修一个 bug
- 加一个小功能
- 改几行代码
- 问问题

---

## 安装到你的项目

### 步骤 1：复制文件

```bash
# 在 marathon-skill 项目根目录执行
# 假设你的目标项目在 /path/to/your/project

mkdir -p /path/to/your/project/.opencode/skills
cp .opencode/skills/marathon-*.md /path/to/your/project/.opencode/skills/
cp -r marathon-templates/ /path/to/your/project/marathon-templates/
```

### 步骤 2：配置自动检测

将以下内容添加到你项目的 `AGENTS.md`（如果没有这个文件就创建一个）：

```markdown
## Marathon Auto-Detection (SESSION START HOOK)

**EVERY new session MUST execute this check BEFORE any other work:**

IF file exists: MARATHON-FEATURES.json
  → This is an active marathon project
  → Run marathon-status.sh (or read MARATHON-PROGRESS.json manually)
  → Enter marathon bootstrap flow automatically
  → DO NOT ask user "what should I work on?" — the feature list tells you

IF file exists: MARATHON-FEATURES.json AND all features pass
  → Marathon is complete
  → Report final status to user

IF no MARATHON-FEATURES.json
  → Normal session, no marathon active
```

### 步骤 3：完成

安装完毕。现在你的项目具备了完整的 marathon 能力。

---

## 快速上手：3 分钟启动

### 启动一个 marathon

打开你的 AI 代理（OpenCode / Claude Code），说：

```
用 marathon mode，帮我从零搭建一个 [你的需求描述]
```

例如：

```
用 marathon mode，帮我从零搭建一个全栈 Todo App，
要有用户注册登录、Todo CRUD、实时同步、移动端适配、暗色模式
```

### 之后会自动发生什么

1. 代理分析你的需求，拆解成 20-50 个独立 feature
2. 生成 `MARATHON-FEATURES.json`（feature 清单，全部 `passes: false`）
3. 生成 `MARATHON-PROGRESS.json`（进度追踪文件）
4. 生成 `marathon-init.sh`（环境启动脚本）
5. 开始实现第一个 feature

### 继续工作

下次打开 session，直接说：

```
继续
```

或者什么都不说——如果 `AGENTS.md` 配置了自动检测，代理会自动读取 marathon 文件并恢复。

---

## 完整工作流程详解

### Phase 0：初始化（仅执行一次）

```
你的需求
  │
  ▼
┌─── Metis（需求分析代理）───────────────────────┐
│ 分析显式需求、隐式需求、模糊点、AI 易犯错的地方 │
└────────────────────────────────────────────────┘
  │
  ▼
┌─── Prometheus（计划代理）──────────────────┐
│ 把需求拆解成独立的 feature 列表            │
│ 每个 feature 有验收标准、依赖关系、优先级  │
│ 输出：MARATHON-FEATURES.json              │
└───────────────────────────────────────────┘
  │
  ▼
┌─── Momus（审查代理）──────────────────┐
│ 审查 feature 列表：                   │
│ - 是否覆盖了所有需求？                │
│ - 每个 feature 粒度合适吗？           │
│ - 依赖顺序正确吗？                    │
│ - 有遗漏吗？                         │
└──────────────────────────────────────┘
  │
  ▼
生成 MARATHON-FEATURES.json（所有 feature, passes: false）
生成 MARATHON-PROGRESS.json（进度追踪）
生成 marathon-init.sh（环境脚本）
git commit → "marathon: initialization complete"
```

### Phase 1-3：工作循环（每个 session 重复）

```
Session 开始
  │
  ├── Phase -1: 自动检测
  │   └── 检测到 MARATHON-FEATURES.json → 自动进入 marathon 模式
  │
  ├── Phase 1: 恢复上下文（~30 秒）
  │   ├── 读 MARATHON-PROGRESS.json   → 知道上次做到哪
  │   ├── 读 MARATHON-FEATURES.json   → 知道还剩什么
  │   ├── 读 git log                  → 看最近代码变更
  │   ├── 跑 marathon-init.sh         → 启动开发环境
  │   └── 健康检查                     → 确认项目没坏
  │
  ├── Phase 2: 实现 1 个 feature
  │   ├── 选最高优先级、依赖已满足的 feature
  │   ├── 搜索代码库现有模式（Explore 代理）
  │   ├── 查外部文档（Librarian 代理，如有需要）
  │   ├── 实现代码（委派给对应类型的 Worker）
  │   ├── 4 级验证（静态分析→单测→集成→验收标准）
  │   └── 通过 → 标记 passes: true + git commit
  │
  ├── Phase 3: 干净退出
  │   ├── 确认没有未提交的代码
  │   ├── 确认没有半成品 feature
  │   ├── 更新 MARATHON-PROGRESS.json（交接笔记）
  │   └── git commit → "marathon: session checkpoint"
  │
  └── 循环判断
      ├── context 还够 + 还有 feature → 继续 Phase 2
      ├── context 快满了 → 干净退出，下次 session 自动恢复
      └── 所有 feature 都通过 → Marathon 完成！
```

---

## 你可以说的指令

### 启动和控制

| 你说 | 效果 |
|------|------|
| `用 marathon mode 搭建 X` | 完整初始化 → 开始实现 |
| `继续` / `continue` | 自动恢复，继续上次的工作 |
| `停下` / `stop` | 在当前 checkpoint 干净退出 |

### 查看进度

| 你说 | 效果 |
|------|------|
| `marathon 进度` / `status` | 显示完成/剩余/阻塞数量 |
| `marathon 完成了吗` | 检查所有 feature，给出最终报告 |
| `看看 FEATURES 文件` | 显示完整 feature 清单和状态 |

### 修改计划

| 你说 | 效果 |
|------|------|
| `跳过这个 feature` | 标记当前 feature 为 blocked，跳到下一个 |
| `F012 需求改一下: ...` | 更新特定 feature 的描述或验收标准 |
| `加一个新 feature: ...` | 在 MARATHON-FEATURES.json 中追加 |
| `这个 feature 的优先级提高` | 调整优先级，影响后续工作顺序 |

### 故障恢复

| 你说 | 效果 |
|------|------|
| `回滚到上一个 checkpoint` | git reset 到最近的 marathon commit |
| `项目跑不起来了` | 触发健康检查 → 自动修复或回滚 |
| `这个 feature 搞不定，跳过` | 标记 blocked，记录原因，选下一个 |

### 全自动模式

| 你说 | 效果 |
|------|------|
| `用 marathon mode 搭建 X，跑到完成` | 初始化后进入 `/ralph-loop`，全自动循环直到完成 |

---

## 自动检测与自动恢复

### 工作原理

```
新 session 启动
      │
      ▼
 OpenCode 读取项目根目录的 AGENTS.md
      │
      ▼
 AGENTS.md 里写了: "检查 MARATHON-FEATURES.json 是否存在"
      │
      ├── 不存在 → 正常 session，什么都不发生
      │
      └── 存在 →
            │
            ▼
      运行 marathon-status.sh
            │
            ├── 已完成（所有 feature pass）
            │     → 报告: "Marathon 完成，25/25 features done"
            │
            └── 进行中
                  │
                  ▼
            并行读取:
            ├── MARATHON-PROGRESS.json（上次做了什么）
            ├── MARATHON-FEATURES.json（还剩什么）
            └── git log（最近的代码变更）
                  │
                  ▼
            运行 marathon-init.sh + 健康检查
                  │
                  ├── 健康 → 自动选下一个 feature，直接开工
                  │         不需要你说"继续"
                  │
                  └── 有问题 → 先修复，再开工
```

### 关键点

- **你不需要手动告诉代理"上次做到哪了"** — JSON 文件就是代理的"外部记忆"
- **你不需要手动选 feature** — 自动按优先级和依赖关系选取
- **你不需要担心代码被搞坏** — 每个 feature 完成后都有 git checkpoint，随时回滚

---

## 自动测试与反馈循环

### 4 级验证门

每个 feature 实现后，必须通过 4 级验证才能标记为 `passes: true`：

```
Level 1: 静态分析
  └── lsp_diagnostics → 类型错误、语法错误
  └── 标准：零新增错误（已有的不管）

Level 2: 单元测试
  └── 运行项目测试命令（npm test / pytest / etc.）
  └── 标准：新增测试全过 + 已有测试不挂

Level 3: 集成验证
  └── API feature → 实际发 HTTP 请求验证
  └── UI feature  → Playwright 打开浏览器截图验证
  └── 数据流      → 从输入追踪到输出

Level 4: 验收标准
  └── 逐条对照 MARATHON-FEATURES.json 里的 acceptance_criteria
  └── 每条都过了才算完成
```

### 失败反馈循环

```
Worker 实现 feature
      │
      ▼
  运行 4 级验证 ─── 全通过 ──► passes: true → git commit ✓
      │
    失败
      │
      ▼
  Worker 自己修（第 1 次）
      │
      ▼
  再次验证 ─── 全通过 ──► passes: true → git commit ✓
      │
    还是失败
      │
      ▼
  Worker 自己修（第 2 次）
      │
      ▼
  再次验证 ─── 全通过 ──► passes: true → git commit ✓
      │
    还是失败
      │
      ▼
  上报 Sisyphus（主编排器）
      │
      ▼
  调用 Oracle（高级推理代理）分析根因
      │
      ▼
  用 Oracle 的方案再试一次（第 3 次）
      │
      ▼
  再次验证 ─── 全通过 ──► passes: true → git commit ✓
      │
    还是失败
      │
      ▼
  STOP → git revert → 标记 feature 为 blocked → 跳到下一个
```

**核心原则：永远不在失败状态下继续前进。修好或回滚，绝不在烂代码上叠新功能。**

---

## 代理角色说明

你只和 **Sisyphus（主编排器）** 对话。以下是它在幕后调度的所有代理：

| 代理 | 角色 | 什么时候出场 |
|------|------|-------------|
| **Metis** | 需求分析师 | Phase 0：分析需求、找出隐含要求和模糊点 |
| **Prometheus** | 计划师 | Phase 0：将需求拆解成结构化的 feature 列表 |
| **Momus** | 审查员 | Phase 0：审查 feature 列表的完整性和质量 |
| **Explore** | 代码搜索 | Phase 2：在代码库中搜索现有模式和惯例 |
| **Librarian** | 文档搜索 | Phase 2：搜索外部库文档和最佳实践 |
| **Oracle** | 高级顾问 | 架构决策、调试失败、复杂问题咨询 |
| **Worker** | 实现者 | Phase 2：实际编写代码（按任务类型分为不同类别） |
| **Playwright** | 测试员 | Phase 2：浏览器自动化进行 E2E 验证 |

### Worker 类别

| feature 类型 | Worker 类别 | 擅长 |
|-------------|------------|------|
| UI/前端 | `visual-engineering` | 样式、动画、响应式布局 |
| API/后端 | `deep` | 复杂业务逻辑、数据处理 |
| 复杂算法 | `ultrabrain` | 高难度逻辑推理 |
| 简单配置 | `quick` | 改个配置、加个字段 |

---

## 生成的文件说明

marathon 初始化后，你的项目里会多出这些文件：

### `MARATHON-FEATURES.json`

feature 清单。每个 feature 长这样：

```json
{
  "id": "F001",
  "category": "foundation",
  "priority": "P0",
  "title": "项目脚手架和基础配置",
  "description": "搭建项目结构，安装依赖，配置构建工具",
  "acceptance_criteria": [
    "项目构建成功，零错误",
    "Dev server 启动并能访问",
    "所有配置文件就位"
  ],
  "dependencies": [],
  "passes": false,
  "blocked": false
}
```

**规则：**
- `passes` 只有通过 4 级验证后才会变成 `true`
- `blocked` 表示尝试 3 次后仍失败，暂时跳过
- 你可以随时修改 `description` 和 `acceptance_criteria`
- **不要手动改 `passes`** — 这是代理的职责

### `MARATHON-PROGRESS.json`

session 记录。每次 session 结束会追加一条：

```json
{
  "session_number": 3,
  "timestamp_start": "2026-02-15T10:00:00Z",
  "timestamp_end": "2026-02-15T10:45:00Z",
  "features_completed": ["F005", "F006"],
  "health_check_start": "passed",
  "health_check_end": "passed",
  "issues_discovered": ["F007 的依赖 API 有 race condition"],
  "git_commits": ["abc1234 - feat: add user auth flow"],
  "next_recommended": {
    "feature": "F007",
    "reason": "Core feature, dependencies met"
  }
}
```

**规则：**
- 仅追加，不删除历史记录
- 这就是代理的"外部记忆"——跨 session 的连续性全靠它

### `marathon-init.sh`

环境启动脚本。每次 session 开始时运行，负责：
- 检查运行环境（Node.js/Python/Docker 等）
- 安装依赖（如有更新）
- 启动开发服务器
- 运行基本健康检查

### `marathon-status.sh`

只读的状态报告脚本。输出样例：

```
=== MARATHON STATUS ===
Features: 12/25 complete | 1 blocked | 12 remaining
State: IN_PROGRESS
Health: healthy
Active feature: none
Last session: Session 5: F011, F012
Next feature: F013: Implement dark mode toggle [P2]
=======================
```

---

## 常见场景

### 场景 1：从零搭建全栈应用

```
你: 用 marathon mode，搭建一个博客平台，
    要有 Markdown 编辑器、标签分类、搜索、评论、RSS、SEO 优化

代理: 开始分析需求...
      拆解出 32 个 feature
      审查通过，开始实现 F001（项目脚手架）
      ...
      F001 完成 ✓（1/32）
      开始 F002（数据库 schema 设计）
      ...

（context 耗尽，session 结束）

你: （新 session）继续

代理: Marathon active: 5/32 features complete. Resuming with F006: Markdown editor.
      健康检查通过。
      开始实现 F006...
```

### 场景 2：需求变更

```
你: F015 的需求改一下，评论功能要支持嵌套回复

代理: 更新 F015 的 description 和 acceptance_criteria。
      注意：这可能影响 F016（评论通知），需要重新评估。
      继续当前工作。
```

### 场景 3：feature 搞不定

```
代理: F021（WebSocket 实时同步）实现失败，已尝试 3 次：
      - 第 1 次：连接不稳定
      - 第 2 次：消息丢失
      - 第 3 次：Oracle 建议的方案仍有 race condition
      已标记为 blocked，回滚代码。跳到 F022。

你: 好的，我们先跳过实时同步，后面再想办法
```

### 场景 4：全自动模式

```
你: 用 marathon mode 搭建一个 Dashboard 应用，跑到完成

代理: 初始化完成（28 个 feature）。
      进入自动循环模式...

      （代理自动循环 Phase 1-3，context 耗尽时自动重启）
      （每个 session 自动恢复，自动选 feature，自动实现）

      ... 6 个 session 后 ...

代理: Marathon complete: 28/28 features implemented (2 blocked).
      总计 14 个 git commits。
      Blocked features:
      - F019: Browser notification API not available in headless mode
      - F025: OAuth provider rate limiting in dev environment
```

---

## 故障排查

### "代理没有自动恢复 marathon"

**原因：** `AGENTS.md` 里没有 marathon 自动检测的配置。

**解决：** 按照 [安装步骤 2](#步骤-2配置自动检测) 添加。

### "代理重复实现已完成的 feature"

**原因：** `MARATHON-FEATURES.json` 里对应 feature 的 `passes` 没有被更新。

**解决：** 检查文件，手动将已完成的 feature 设为 `"passes": true`。

### "项目跑不起来了"

**解决：** 说 "回滚到上一个 checkpoint"。代理会用 git 回到最近的干净状态。

### "feature 列表不合理 / 遗漏了功能"

**解决：** 直接告诉代理：
```
feature 列表需要调整：
- 加一个 F033: [描述]
- F012 要拆成两个
- F008 的优先级改成 P0
```

### "context 老是不够用"

**这是正常现象。** Marathon 的核心设计就是为了应对这个问题。每次 session 结束时会干净退出，下次自动恢复。如果 feature 太大，告诉代理把它拆小。
