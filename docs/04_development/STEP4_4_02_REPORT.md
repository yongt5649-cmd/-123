# Step4.4-02 五角色LangGraph控制流

用户已验收上阶段代码并要求继续下一子阶段。本轮在真实付费烟测仍未授权的条件下，推进可独立验证的4.4-02控制流；不将4.4-01真实API连通待办标成完成。

## 交付

- `backend/app/agents/workflow.py`使用真实StateGraph编译五节点：scheduler、diagnosis、planner、tutor、reviewer。计划分支顺序执行五角色，直接选学讲义跳过诊断/规划；证据不足结束本轮needs_input，不等待模型连接。
- 输入保存run_id/base_rev、任务类型/触发卷/目标/预算/索引版本。节点仅拿深拷贝输入，输出通过对应Pydantic模型写入专属槽，不能覆盖输入或revision；诊断不能引用输入以外的题号。实际持久化快照需在4.4-04从可信服务端装载，不能相信HTTP用户自填证据。
- 评审两条返工边共享revision。修订计划后重新生成配套内容，再评审；第二次要求修订结束revision_exhausted，讲义分支不能返工到规划。这里只实现控制流边界，不声称完整Reviewer规则已完成。
- 每个实际执行节点才产生seq/agent/status/ms/revision/code事件，未执行节点没有假日志。错误不保留异常正文。无云追踪，显式关闭LangSmith tracing；不持有数据库连接、不创建生产run/event、不采纳或发布计划。
- `role_ports.py`将现有DeepSeek客户端接到四个生成角色。Tutor/Reviewer要求受信证据加载器；缺来源不生成。调用权限显式传入，Token与错误用量按实际响应记录，不自动重试。没有固定生产答案、默认成功回调或替代模型。
- 返回draft_ready仅表示注入评审器接受了草稿；不是生产ready，更不是已通过预算/先修/引用/难度程序校验。4.4-03必须接入完整校验，4.4-04才负责run/API/持久队列/截止时刻与发布事务。当前不开放编排HTTP入口。

## 真实验证

**125 passed in 9.77s**，包含原103项回归与22项新增测试。真实LangGraph运行，生成端口使用明确隔离夹具或HTTPX MockTransport；不代表真实LLM结果或教学效果。
覆盖五节点实际轨迹、直接选学、缺证据早停、adjust/resume/basic、诊断待补充、四角色失败、共享修订计数、修订成功、非法返工方向、伪造证据、输入副本保护、付费权限门槛、缺来源与四角色JSON协议调用。
证据：`evidence/step4_4_02/pytest.log`、`pytest_results.xml`、`workflow.mmd`、`preservation.json`。拓扑由实际编译图导出，不是手绘预设事件。

LangGraph1.3.6及传递依赖17个wheel合计3618083字节（约3.62MB），解析前固定所有已安装包；安装后已有项目包版本未变，7旧Conda环境、原5文件、冻结检索代码和30题候选哈希不变。pip check通过。新增agents运行/开发锁110/113包，固定CPU Torch官方URL与SHA-256，原Web/RAG锁不覆盖。
原开发服务已退出，初次HTTP验证连接被拒绝；确认端口空闲后隐藏启动本项目前后端供验收，不停止未知进程。辅助脚本中文注释触发PowerShell5无BOM解析差异，改成ASCII注释后启动成功；HTTP最终结果见http_healthy.json。没有做浏览器UI/E2E或改前端源码。

## 原理和复现

StateGraph的节点返回状态增量，条件边控制下一步，END结束本轮。重试和返工不同：网络失败不会自动重新计费；一次有问题的草稿可以按统一revision修订，第二次不合格停止。[官方Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api)。

```powershell
& ./.conda/deeptutor/python.exe -m pip install -r backend/requirements-agents-dev.txt --index-url https://pypi.org/simple
& ./.conda/deeptutor/python.exe -m pytest -c backend/pytest.ini backend/tests -q
& ./.conda/deeptutor/python.exe scripts/workflow_topology.py
```

拓扑导出不运行角色、不触发模型。旧API/原业务不变，生产没有伪造草稿或协作事件。
下一子阶段4.4-03：确定性预算/先修/引用资格、Reviewer语义支持与难度、一轮修订的完整规则组合。真实DeepSeek烟测/完整编排联调仍待单独费用授权及本地Key配置；队列180秒/迟到结果保护、重启恢复属于4.4-04。本轮控制流代码待验收，不把全部4.4标为完成。
