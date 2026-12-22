# 实时验收任务 – SHA Live Trial

**任务 ID**: `task-285e1a89-450a-4a86-92da-66ef223d5458`  
**分支**: `code/task-live-trial-<task-285e1a89-450a-4a86-92da-66ef223d5458>`（将在验收开始时自动创建）  

## 目标概述
执行一次 **真实 Workbench 端到端验收**，要求在整个流水线中保持统一的 `task_id`，并在以下关键环节收集完整的证据：

| 阶段 | 关键操作 | 需要的证据字段 |
|------|----------|----------------|
| **AI 修改文件** | 在代码库中提交修改 | `commit_sha`、`author`、`commit_message` |
| **Workbench Dispatch** | 正式触发 Workbench 工作流 | `dispatch_event_id`、`dispatch_timestamp` |
| **Runner 执行** | 真实 Runner 运行任务 | `runner_log_url`、`runner_exit_code`、`execution_sha` |
| **终端日志** | 终端实时输出 | `terminal_output_snapshot` |
| **Diff 生成** | 生成真实 Diff 并校验 | `diff_base_sha`、`diff_head_sha`、`diff_patch` |
| **SHA 校验** | 对比 HEAD SHA 与 Runner execution SHA | `head_sha`、`execution_sha_match`（布尔） |
| **任务详情** | 汇总所有阶段信息 | `task_summary`（JSON） |
| **审批状态** | 创建或进入待审批状态 | `approval_status`（`awaiting_approval`） |

## 证据收集示例

- **AI 修改文件**  
  ```json
  {
    "commit_sha": "<COMMIT_SHA>",
    "author": "auto-bot",
    "commit_message": "feat: real workbench acceptance changes"
  }
  ```

- **Workbench Dispatch**  
  ```json
  {
    "dispatch_event_id": "<EVENT_ID>",
    "dispatch_timestamp": "2026-12-22T14:00:00Z"
  }
  ```

- **Runner 执行日志**  
  ```
  [INFO] Runner started...
  [INFO] Executing task-285e1a89-450a-4a86-92da-66ef223d5458
  ...
  [INFO] Execution completed with exit code 0
  ```

- **Diff 信息**  
  ```json
  {
    "diff_base_sha": "<BASE_SHA>",
    "diff_head_sha": "<HEAD_SHA>",
    "diff_patch": "diff --git a/file.js b/file.js ..."
  }
  ```

- **SHA 校验**  
  ```json
  {
    "head_sha": "<HEAD_SHA>",
    "execution_sha": "<EXECUTION_SHA>",
    "execution_sha_match": true
  }
  ```

- **任务详情摘要**  
  ```json
  {
    "task_id": "task-285e1a89-450a-4a86-92da-66ef223d5458",
    "branch": "code/task-live-trial-<task-285e1a89-450a-4a86-92da-66ef223d5458>",
    "commit_sha": "<COMMIT_SHA>",
    "dispatch_event_id": "<EVENT_ID>",
    "runner_log_url": "<LOG_URL>",
    "diff_head_sha": "<HEAD_SHA>",
    "approval_status": "awaiting_approval"
  }
  ```

## 注意事项
- **禁止**：批准、合并 PR、部署、自动清理本次任务产生的证据。  
- **强制**：所有阶段的 `task_id` 必须保持完全一致；任何 SHA 不匹配应立即中止并记录错误点。  

此文档将作为本次真实验收的唯一参考，后续所有自动化脚本请读取其中的字段以确保一致性。  

