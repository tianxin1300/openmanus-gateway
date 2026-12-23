# Acceptance Task: task-sha-live-trial-5

**Task ID:** `task-2d0a4017-0a54-463b-93a0-366039b3ec66`

## 目的
对本次工作流的端到端验收进行记录与追踪，确保所有验证步骤完成后由人工批准方可合并。

## 验收步骤
1. **运行验证脚本**  
   执行项目根目录下的 `npm run test`（或相应的工作流任务），确保所有测试通过。

2. **Diff 核对**  
   - 生成代码差异：`git diff origin/main...HEAD`  
   - 确认仅包含本次任务相关的改动。

3. **创建 Pull Request**  
   - 基于新建的任务分支（请使用唯一分支名，避免复用旧分支）。  
   - PR 标题示例：`[Task Acceptance] task-2d0a4017-0a54-463b-93a0-366039b3ec66 – task-sha-live-trial-5`  
   - PR 描述中引用本文件路径 `docs/acceptance/task-sha-live-trial-5.md`。

4. **设置 PR 状态**  
   - 将 PR 标记为 **awaiting_approval**（等待批准）。  
   - 禁止自动合并，需人工在批准后手动合并。

5. **批准后合并**  
   - 在获得批准前，任何合并操作均应被阻止。  
   - 合并后请在本文件中记录合并时间与批准人。

## 注意事项
- 请勿复用旧的分支或文件名。  
- 所有文档、提交信息中务必使用上述 **Task ID**，禁止使用其他历史 ID。  
- 合并前务必确认 CI 全部通过，且 Diff 已经人工审阅。

---  
*此文件由自动化流程生成，用于工作流验收追踪。*  
