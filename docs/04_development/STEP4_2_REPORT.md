# Step4.2 数据库与基础业务交付

日期2026-12-26，Asia/Hong_Kong。用户已验收4.1并授权下一子阶段。本阶段数据库/基础业务代码完成，等待验收；不进入4.3。

## 实际结果

正式数据库已初始化到`data/database/deeptutor.sqlite3`，沿用15表、1视图、2触发器，导入42个知识点。正式发布关系0条，核验题0道；没有将57候选边或合成测试题导入正式库。
新增原契约内7条业务路径，加health共8条运行路径。完成档案持久化、试卷快照、正式/非正式反馈隔离、幂等、画像统计、连续错误与确认/复测分流、计划候选/采纳/拒绝、版本CAS和稳定任务完成记录。
无新增依赖，无模型下载或付费调用，原7个环境包元数据及5份原始资料哈希不变。前端源代码保持不变，构建与原基础HTTP通信已回归。

## 验证证据

证据目录`docs/04_development/evidence/step4_2/`：

| 检查 | 实测结果 | 文件 |
|---|---|---|
| 全部后端测试 | **57 passed in 4.48s**，覆盖原6项基础测试及数据库/答题/计划/契约回归 | pytest.log、pytest_results.xml |
| 独立服务HTTP冒烟 | 10次请求通过；真实服务重启后档案、非正式反馈与幂等仍可恢复 | http_business_smoke.json、business_server_* |
| 前端类型/生产构建 | vue-tsc与Vite build通过，产物与4.1一致 | frontend_build.log |
| 生产服务基础通信 | health与前端代理200，home直连/代理200，42点统计、无预填个人档案 | http_healthy.json、production_snapshot.json |
| 持久化与约束 | 初始化可重复/并发，外键/唯一/回滚/漂移/未知版本保护；答题/采纳/完成并发与幂等 | pytest_results.xml |
| 来源与环境保护 | 7环境元数据不变，原件哈希一致，无依赖安装 | preservation_check.json |

隔离HTTP冒烟库位于.tools/smoke_business_*.sqlite3，只含明确标记的一道未人工核验练习与模拟档案。脚本只停止自身短时服务，不接触正式档案。核验题、计划及run的测试夹具仅写pytest临时库，没有伪造生产Agent事件。
修复记录：早期一项测试把Pydantic对象与dict直接比较，已改为model_dump比较；随后测试通过。新增严格布尔/64位数值校验、无明确错因不调整等边界回归。
浏览器工具上一阶段不可用，本阶段没有声称完成UI交互或截图；真实HTTP和TestClient不是浏览器E2E。

## 关键代码与原理

- `backend/app/db/database.py`：每请求独立连接，读mode=ro，写BEGIN IMMEDIATE；短事务将校验、流水、版本和回执整体提交。user_version/application_id只作版本管理，不添加无关表，不自动接管陌生数据库。
- `backend/app/services/papers.py`：取卷只返回题干/选项，完整标准答案存本地快照；answer先查receipt，再查本卷responses，双层防重。换请求键也不能再次计分，改答案409。
- `backend/app/services/diagnosis.py`：程序依据最近有效记录分流，先判确认/复测类型再处理普通两错。缺证据就needs_input，不把错误次数直接等同能力诊断。
- `backend/app/services/plans.py`：保存候选不会切换active；采纳时同时比对run.base_rev、profile.rev和parent，避免旧画像计划覆盖新版本。归档/激活/增rev/回执是同一个事务，失败全部回滚。
- `backend/app/services/plan_validation.py`：核对时间、已用分钟、稳定任务定义与已发布先修顺序；保留progress原计划FK，重排不删除完成记录。
- `backend/app/schemas/business.py`：Pydantic严格类型、JSON版本和单一主考点；内部JSON有结构，原公开成功响应字段不变。

实际事务骨架：

```python
db.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
yield db
db.commit()
```

异常分支rollback并关闭连接。模型生成不在此事务内，本阶段根本没有模型调用；后续生成失败不能撤销已提交成绩。

## 兼容性决定

D04：非正式反馈保存在paper.items.responses，不绕过formal触发器。D06：跳过后原卷不改答，新卷重练；正式跳过改变状态版本但不计成绩。D09：deferred不进入本轮必做预算，不新增optional公开字段。
这些是已记录兼容性实现选择，不声称用户另行逐项审批。核心技术路线、15表和原API基线未变。原契约剩余5条检索/生成接口留到对应阶段，不返回假成功。
每日预算按可配置学习时区计算；默认香港时区，UTC存储不变。API只接受真实JSON布尔true完成标记，防止1被当true。

## 资源缺口与验收范围

正式核验题库仍为0，不能演示完整真实初测/确认/复测教学流程。保存档案后初测会返回QUESTION_BANK_INSUFFICIENT并说明缺口；确认卷还要求先满足两错诊断条件。测试通过证明引擎在隔离输入下的行为，不代表题目已人工审核。
T01、T02、T06的基础业务已覆盖；T07/T08完成确定性分流与版本存储部分。T03图谱审核/环导入、T04完整评审修订、T05引用、T09返工上限、T10真实生成超时仍待4.3/4.4/4.6/4.7。不能把本阶段标为T01–T10全通过。
完整前端业务表单/答题/计划页按4.5实施；当前可用Swagger/HTTP验收新API，前端仍是已验收的基础页。

## 可执行命令

```powershell
& ./.conda/deeptutor/python.exe scripts/init_database.py
& ./.conda/deeptutor/python.exe -m pytest -c backend/pytest.ini backend/tests -v
& ./.conda/deeptutor/python.exe scripts/smoke_business.py
& ./.conda/deeptutor/python.exe scripts/verify_foundation.py --output-dir docs/04_development/evidence/step4_2
npm.cmd --prefix frontend run build
```

正式库初始化后不预填个人目标。用户可在`http://127.0.0.1:8000/api/v1/docs`手动保存自己的档案并GET/home核对；完整题库导入格式见API_INCREMENT_STEP4_2.md。已有服务保留用于验收，启动/停止命令见根README。
下一阶段4.3：先来源许可清单与一章清洗/分块，再图谱关系逐条审核和发布、Embedding/Chroma/BM25/RRF、引用回查。模型下载需按原约定先确认体积与影响；本轮不提前执行。
