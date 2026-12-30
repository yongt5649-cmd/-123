# Step4.3 资料、图谱与混合检索交付

日期2026-12-26，Asia/Hong_Kong。用户已验收4.2，授权下一阶段；另明确批准1GB内项目CPU资源下载，并实际人工核验一节教材与两条先修关系。**工程实现与单节真实链路完成，等待验收；没有进入4.4。内容全规模与30题金标准审核仍未完成。**

## 实际交付

- 保持Vue/FastAPI/原15表SQLite/BGE/Chroma/BM25/RRF/NetworkX技术路线，未改原件、原SQL、OpenAPI或候选CSV。
- 固定版本《动手学深度学习》中文《前向传播、反向传播和计算图》，原文/许可/版本/定位/哈希/作者/真实人工审核记录完整。19个片段已入正式库；不是整本教材或课程七章全覆盖。
- 用户明确批准K06→K30与K29→K30两条requires_before，正式图谱2边；其余55条继续pending。已发布K30先修顺序为K06、K29、K30，不虚构完整前置闭包已核验。
- 本地官方BGE固定revision、CPU Torch、Chroma持久化、BM25、10/10召回与k=60融合取5、原文/向量一致性检查、独立索引版本和失败保旧指针均实现。
- 新增原契约GET /graph、GET /chunks/{id}，加既有路径共10条。内部Retriever及来源/图谱发布CLI可运行，未开放任意索引上传或触发生成的GET。
- 30题候选参考答案与原文行号已在参数冻结后封存，未用于调参或运行评测；参考答案尚未经人工逐题复核，不当作正式金标准，也不进入80题核验题库。

## 真实测试结果

证据均在`docs/04_development/evidence/step4_3/`。

| 检查 | 实测结果 | 证据 |
|---|---|---|
| 后端全部测试 | **85 passed in 11.94s**，含原57项回归与28项新测试 | pytest.log / pytest_results.xml |
| 真实CPU模型与索引 | 19块、512维、归一化校验通过；3条开发查询均返回5条可回查证据 | real_knowledge_smoke.json |
| 独立进程重开 | 两个不同PID读取同一持久化索引，3查询排序/分数一致 | 同上build/restart |
| 隔离真实HTTP | graph、5个原文、home共7请求均200；自身子进程已停止 | 同上http / knowledge_http_server.log |
| 正式库与前端代理 | home/graph/有效chunk直连及代理200；不存在chunk404；42点/2边/19片段，数据库quick_check=ok | production_and_preservation.json |
| 正式检索 | 真实本地模型+正式19块运行成功，未调用DeepSeek | production_search.json |
| 正式引用回查 | 最终5片段逐个通过引用资格校验，HTTP原文与SQLite完整快照一致 | production_citation_validation.json |
| 发布幂等 | 显式初始化保数据，重复索引与图谱发布changed=false；测试也覆盖幂等及发布锁 | 发布命令输出 / pytest.log |
| 原基础通信 | health、Vite代理、API文档/Schema及前端模块200 | http_healthy.json |
| 前端构建 | vue-tsc / Vite通过，425ms；原JS/CSS产物名称一致 | frontend_build.log |
| 依赖与资源 | pip check通过；89运行闭包/95开发闭包；7既有环境指纹、5原件及解压附件字节均不变 | resource_install_result.json / production_and_preservation.json |

新测试包括：未审核/哈希/路径拒绝、完整公式/代码块及稳定ID、先修环节点提示与整批回滚、related双向但不参与DAG、跨章浏览、原契约响应形状、RRF确定性、考点/章节筛选、空库/模型错版、原文或向量ID破坏、同代召回引用资格、切换前失败/SQLite回滚/最后指针失败保旧版、重新标注保历史、并发发布锁。
形状检查不是全量OpenAPI验证器，引用资格检查不是语义支持判定。T03与T05的数据/服务基础已验证，完整UI和Reviewer语义检查仍待后续；没有宣称T01–T10全部验收。

模型冒烟隔离库含明确SYNTHETIC_TEST_ONLY审核夹具，用来验证真实推理/存储，不是人工审批。正式库使用用户随后真实批准的approved清单，两者没有混用；没有伪造生产run或Agent事件。普通GET不调用模型，正式profile/question/attempt/run/event/plan/progress均为0，没有替用户填个人目标。
首条冷查询含模型加载/索引打开开销，热查询数字仅用于排查，不能当作性能SLA或30题准确率。未做浏览器交互/截图，不把HTTP代替UI E2E。

## 关键代码与技术原理

- `rag/chunking.py`：按标题/自然段及完整公式/代码块组织片段，保留行号；目标400字符与完整小段重叠。超512 token显式拒绝，不静默截断推导。
- `rag/embedding.py`：仅本地safetensors、固定revision、CLS+L2归一化；查询指令属于索引身份。相同维度不能代替模型版本一致性校验。
- `rag/index.py`：写独立Chroma版本，全部回读校验；短事务提交SQLite后原子替换活动指针。中途失败保旧版，最后切换失败可能留下孤立记录；没有把跨文件/SQLite描述成单个ACID事务。
- `rag/ranking.py`：冻结分词，BM25与语义召回共享chunk ID；RRF用排名`sum(1/(60+rank))`，避免混加不同尺度原始分数。
- `rag/retrieval.py`：捕获同代manifest并核对原文/tag/向量ID；引用必须属于本次最终召回且原文一致。是否支持结论仍由4.4 Reviewer核对。
- `knowledge_graph/service.py`：NetworkX只处理requires_before，来源与逐边审核门槛先于发布；同事务替换edge和增加rev，不删除有效计划/历史。

协议、版本语义、错误与命令详见API_INCREMENT_STEP4_3.md；学习解释见LEARNING_NOTES.md。本轮修复Windows换行导致的测试哈希差异；重启辅助脚本曾对JSON数组多套@()形成嵌套，在停止进程前拦截，修复后正确重启。未降低任何生产校验来消除失败。

## 环境与资源

用户批准的1GB以内实际文件体积：wheel207579268字节+模型96405251字节=303984519字节（约304MB）。CPU包与模型只在本项目；没有CUDA、远程推理服务或付费调用。解压后占用与缓存不同于压缩下载量，保留固定资源便于复现。
NetworkX3.4.2、Chroma1.5.9、rank-bm25 0.2.2、Transformers4.57.3、Torch2.9.1+cpu；新增RAG精确锁保留CPU wheel官方URL及SHA-256，4.1最小Web锁未覆盖改写。
模型revision `7999e1d3359715c523056ef9478215996d62a620`，模型文件清单/model_metadata、官方PyPI元数据/解析/安装报告、完整下载计划均保存。可用fetch_knowledge_assets.py按固定哈希复现，无默认模型自动下载。

官方参考：[BGE模型卡](https://huggingface.co/BAAI/bge-small-zh-v1.5)、[Chroma持久客户端](https://cookbook.chromadb.dev/core/clients/)、[固定教材及许可](SOURCE_REVIEW_STEP4_3.md)。本地安装源码/导入及实际冒烟同时验证API组合。

## 验收命令与剩余安排

```powershell
& ./.conda/deeptutor/python.exe -m pytest -c backend/pytest.ini backend/tests -v
& ./.conda/deeptutor/python.exe scripts/smoke_knowledge.py
& ./.conda/deeptutor/python.exe scripts/search_knowledge.py "反向传播为什么使用链式法则？" --concept K30
& ./.conda/deeptutor/python.exe scripts/verify_foundation.py --output-dir docs/04_development/evidence/step4_3
```

已有前后端服务保留，可在Swagger查看graph/chunks。完整业务UI与图谱页面仍在4.5，没有新增静态假讲义/计划。
规模缺口：仅1节/2边，不满足3–5套教材/50–100正式边/80核验题目标；核验题仍0，无法真实15题初测。整章/七章资料扩充与其余边审核继续列资源待办；30题候选仅单节且参考答案待人审，不能算正式评测完成。
下一开发阶段4.4为DeepSeek客户端、LangGraph五角色、Reviewer一次返工与持久run队列；须先核对模型ID、在本地填Key并给出小样本费用方案，未经授权不调用。内容扩充与金标准核验继续保留，不以进入4.4为理由降低验收数量。本轮等待4.3工程和当前数据链路验收。
