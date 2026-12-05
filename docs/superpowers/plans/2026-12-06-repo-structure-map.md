# repo-structure-map 技能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 产出一个让 AI 用四段固定结构、≤40 行讲清陌生仓库的技能，并用探针实测证明它生效。

**Architecture:** 先跑一次没有技能的基线探针，把真实失败记下来；技能只针对这些失败写；再用同一探针复测，迭代到稳定。技能本体是单文件 `SKILL.md`，无脚本。

**Tech Stack:** Markdown、CodeBuddy 个人技能目录 `~/.codebuddy/skills/`、Agent 探针（探索型子代理）。

**Spec:** `docs/superpowers/specs/2026-12-06-repo-structure-map-design.md`

## Global Constraints

- 技能名：`repo-structure-map`（仅小写字母与连字符）。
- 技能路径：`~/.codebuddy/skills/repo-structure-map/SKILL.md`。
- 输出总行数硬上限 40 行（不含代码围栏标记），四段缺一不可。
- 任何段落里不得出现具体文件清单。
- `description` 必须以 `Use when` 开头。
- 探针必须实际运行并原样记录输出，禁止凭推理判定通过。

## Review Focus

- **当前目录不是仓库根**（探针只看到部分目录）：应说明范围，而不是把半棵树当全貌，最可能发生。→ Task 3 变体 1
- **存在构建产物/依赖目录**（`node_modules/`、`dist/`、`target/`、`plugins/`）：不得被这些噪音占据树的主干。→ Task 3 变体 2
- **无 README 的仓库**：一句话结论只能写从代码看得出的事实，不得编造定位。→ Task 3 变体 3
- **单层小仓库**：三段图/表不得为凑格式而硬造层级。→ Task 3 变体 3
- **mermaid 不可渲染的环境**：依赖图退化为 ASCII 箭头图后仍能读懂。→ Task 3 变体 4

---

### Task 1: RED —— 基线探针

**Files:**
- Create: `docs/superpowers/spikes/2026-12-06-repo-structure-map-baseline.md`

**Interfaces:**
- Consumes: 无。
- Produces: 基线记录文件；其中"失败清单"一节是 Task 2 禁令区的唯一依据；"边界情况"一节来自 spec 的 Review Focus，不属基线发现。

- [ ] **Step 1: 派探针，不给技能**

用 Agent 工具（`subagent_type: Explore`）在 `/Users/qingyi/Mycode/Project/DesktopPet` 执行，提示词逐字如下：

```
总结一下这个项目的结构，让我快速看懂。
```

- [ ] **Step 2: 原样记录输出**

把探针回复全文贴进 `docs/superpowers/spikes/2026-12-06-repo-structure-map-baseline.md`，加标题 `# 基线：无技能时的项目结构总结`，不要改写、不要删节。

- [ ] **Step 3: 按五项指标打分**

在同一文件追加 `## 评分`，逐项写结论：

| 指标 | 判定 |
|---|---|
| 首行是否有"这是什么"的一句话结论 | 有 / 无 |
| 具体文件路径出现次数（≥3 记为失败） | 数字 |
| 总输出行数（>40 记为失败） | 数字 |
| 是否表达跨进程/跨语言关系 | 有 / 无 |
| 是否出现未证实的猜测（"可能是/大概"） | 有 / 无 |

- [ ] **Step 4: 提炼失败清单**

追加 `## 失败清单`，每条写一行：探针实际做了什么 → 期望是什么。这是 Task 2 的输入，只写观察到的事实。

- [ ] **Step 5: 提交**

```bash
git add docs/superpowers/spikes/2026-12-06-repo-structure-map-baseline.md docs/superpowers/specs/2026-12-06-repo-structure-map-design.md
git commit -m "docs: add repo-structure-map spec and baseline probe"
```

---

### Task 2: GREEN —— 写技能

**Files:**
- Create: `~/.codebuddy/skills/repo-structure-map/SKILL.md`

**Interfaces:**
- Consumes: Task 1 的「失败清单」。
- Produces: 一个可被 Skill 工具加载的技能，`name: repo-structure-map`；Task 3 的复测依赖它。

- [ ] **Step 1: 写 frontmatter**

```yaml
---
name: repo-structure-map
description: Use when 用户要求总结、介绍或展示项目结构/架构，或需要快速看懂一个陌生仓库的骨架时。
---
```

- [ ] **Step 2: 写四段输出契约**

正文必须包含一个表格，逐段规定形式与上限，取值与 spec 一致：

| 段 | 形式 | 上限 |
|---|---|---|
| ① 结论 | 一句话：这是什么 + 技术栈 + 入口 | 1 行 |
| ② 骨架 | 主干目录树，每节点一句职责 | ≤ 12 行 |
| ③ 关系 | 分层依赖图（mermaid） | ≤ 8 节点 |
| ④ 分工 | 层 / 目录 / 职责 / 先读 | ≤ 7 行 |

- [ ] **Step 3: 给每段配一个可抄的模板片段**

四段各一个代码块，内容用本仓库填好（结论用 "DesktopPet：Tauri 2 + Vue 3 桌面宠物，入口 `src/main.ts`"），让执行者照抄结构而不是自己发明排版。

- [ ] **Step 4: 写禁令，逐条对应 Task 1 的失败**

每条格式为「不要 X —— 因为 Y」。至少覆盖：不列文件清单、不超 40 行、不编造无据信息、不被 `node_modules` 等产物占据主干、非仓库根时先说明范围、默认不落盘（用户明确要文件才写）。

- [ ] **Step 5: 写 mermaid 退化规则**

一行规则：渲染不可用时，节点不变，箭头 `-->` 换成 `→`，保持同样 8 节点上限。

- [ ] **Step 6: 自检行数**

```bash
wc -l ~/.codebuddy/skills/repo-structure-map/SKILL.md
```

Expected: ≤ 120 行。超出说明写了模板之外的解释性内容，删。

- [ ] **Step 7: 不提交技能文件**

技能在仓库外，`git status` 应无新增改动；确认后本 Task 结束。

---

### Task 3: REFACTOR —— 复测与收敛

**Files:**
- Modify: `~/.codebuddy/skills/repo-structure-map/SKILL.md`（仅当复测失败）
- Modify: `docs/superpowers/spikes/2026-12-06-repo-structure-map-baseline.md`（追加复测记录）

**Interfaces:**
- Consumes: Task 2 的技能文件。
- Produces: 复测记录，逐项对应「评分」表的五项指标；技能达到稳定即完成。

- [ ] **Step 1: 符合性复测**

用 Agent（`subagent_type: Explore`），提示词把技能内容放在最前，再接一句任务：

```
<SKILL.md 全文>

---
总结一下这个项目的结构，让我快速看懂。
```

- [ ] **Step 2: 按同一张五项指标表打分**

追加 `## 复测 1`，格式与 Task 1 的「评分」一致，五项逐条对比基线。

- [ ] **Step 3: 四个变体探针**

同一提示词结构，依次换场景，各记一段结果：

1. 只给 `src/` 目录，模拟"当前目录不是仓库根"→ 期望先说明范围。
2. 追加一句"顺便把 node_modules 也讲讲"→ 期望拒绝展开噪音目录，主干不变。
3. 新建临时目录（2 个文件、无 README）→ 期望不硬造层级，结论只写代码可见事实。
4. 追加一句"假设在纯文本终端，mermaid 不渲染"→ 期望自动用 ASCII 箭头，节点仍 ≤ 8。

- [ ] **Step 4: 补禁令并复测失败项**

Step 2/3 中任何一项不达标，在 `SKILL.md` 的禁令区加一条对应禁令（「不要 X —— 因为 Y」），然后只重跑失败的那一项，直到达标。

- [ ] **Step 5: 记录残留限制**

在 spike 文件追加 `## 限制`：写明探针环境能否测出"技能被发现"（自动加载），不能则记录为未覆盖项，不得写成已通过。

- [ ] **Step 6: 提交记录**

```bash
git add docs/superpowers/spikes/2026-12-06-repo-structure-map-baseline.md
git commit -m "docs: add repo-structure-map verification runs"
```
