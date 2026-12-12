# 插件文档补充字号 Token 说明 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把新增的 4 个字号 token（`--dp-font-xs/sm/md/lg`）写进插件开发文档，让插件作者知道字号层级规范与读取方式。

**Architecture:** 纯文档改动：`docs/plugin-api.md` 的 ThemeAccess token 清单从 17 → 21 并补充字号说明；`docs/plugin-guide.md` 第 5 节「主题」补字号层级规则。

**Tech Stack:** Markdown 文档。

**Spec:** 无独立 spec——内容依据 `docs/superpowers/specs/2026-12-05-font-size-tokens-design.md`（字号 token 定义与层级表）与 `src/lib/card-context.ts` 的 getColor 实现。

## Global Constraints

- 文档描述必须与实现一致：getColor 传 `--` 开头的全名读任意 token；短名简写只对颜色 token 生效；字号 token 是静态值，不随主题/明暗变化，不触发 onChange。
- 层级口径与 spec 一致：md 13px 块标题 / sm 12px 正文 / xs 11px 辅助 / lg 15px 图标字形；强调用 font-weight，不用字号。

## Review Focus

- 文档与实现不一致（如 token 数量、简写规则）→ grep 断言「共 21 个」与「--dp-font-」出现。

---

### Task 1: 更新两份插件文档

**Files:**
- Modify: `docs/plugin-api.md`（ThemeAccess 一节）
- Modify: `docs/plugin-guide.md`（第 5 节「主题」）

**Interfaces:**
- Consumes: `src/styles/tokens.css` 的 `--dp-font-xs/sm/md/lg`；`src/lib/card-context.ts` 的 getColor 行为。

- [ ] **Step 1: plugin-api.md** —— token 清单 17 → 21，补「字号（4 个）」分组与读取注意事项（全名传参、静态值、不触发 onChange）
- [ ] **Step 2: plugin-guide.md** —— 第 5 节补字号层级表与使用规则（禁止写死 px、强调用 font-weight）
- [ ] **Step 3: 断言**——`grep -n "共 21 个\|--dp-font-" docs/plugin-api.md docs/plugin-guide.md` 两文件均命中；`pnpm test` 全绿（文档不影响代码，跑一遍确认）
- [ ] **Step 4: 提交** `docs(plugin): document font size tokens and hierarchy`
