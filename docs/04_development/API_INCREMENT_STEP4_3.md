# Step4.3 图谱、原文和内部检索协议

保留原schema.sql/openapi.json/CSV。新增原契约内GET /graph和GET /chunks/{id}；共10条运行路径（含health），剩余runs、runs/{id}、lessons/{id}在4.4实现。没有新建公开搜索/索引发布API，内部Retriever供后续Agent调用，CLI供工程验收。

## 公开只读接口

| 接口（前缀/api/v1） | 响应与约束 |
|---|---|
| GET /graph | nodes含id/name/chapter/chunks，edges含src/dst/kind；全部42点可浏览。只返回正式edge；related展开两个方向，applied_to不变成先修。chunks仅关联当前活动索引，未发布时为空 |
| GET /chunks/{id} | 返回title/version/locator/body原四字段；历史已提交片段仍可回查，未知ID为404 CHUNK_NOT_FOUND。不得触发Embedding/LLM/建库 |

统一错误仍为code/message/retryable。成功响应已对照原契约检查字段/类型；不声称完整OpenAPI验证器已覆盖所有未来接口。图谱状态仍由前端后续联接/home.stats，不添加未经设计的mastery字段。

## 来源与关系审核旁文件

SourceManifest包括id/title/authors/url/version/local_path/sha256/license_note/license_url/license_path/license_sha256/concepts/review。review为真实人工reviewer/reviewed_at/note；review=null只能prepare预览，不能构建正式索引。文件与许可逐个哈希校验，路径只能在指定工作区，UTF-8读取；不存在、内容变更或未审核均拒绝。
候选材料在data/manifests/sources.pending.json；原57边候选在graph.pending.json；有出处的两条反向传播关系在graph.backprop.proposed.json。pending与approved文件分开，未审核记录不能批量启用。

GraphRelease.edges每条必须含src/dst/kind、source_id/source_sha256、locator/rationale、review。来源也需已审核；知识点存在、无重复/自环；仅requires_before构成NetworkX有向图。发现环返回422 PREREQUISITE_CYCLE及环内ID，整批失败，原图与profile.rev不变。related仅浏览双向，不能构成先修环；applied_to不参与DAG。
发布为显式全量“已核验子集”替换，不是自动与候选CSV合并；审计文件按内容摘要保存，之后同一短事务替换edge并增加profile.rev，使旧画像候选失效。相同边集合不增rev。既有active计划/成绩不删除。

## 分块与固定模型

按Markdown标题/自然段组织，目标400 Unicode字符，约60字符完整小段重叠；标题切换时不跨节重叠。代码围栏、$$和\\[\\]公式完整保留；它们可能超过目标长度。未闭合块报错；最终超过512模型token时拒绝索引，不静默截断。
原始文件只读保留，清洗仅BOM/CRLF规范化及块组织，Sphinx引用/标记保留以便回查；不执行代码、不启用HTML、不自动抓图。locator含小节及原文行号。正文/定位/版本/标题/许可/标签参与稳定ID，纯模型重建保持片段ID，重新标注创建新ID以保留旧历史。

BGE模型为BAAI/bge-small-zh-v1.5，revision `7999e1d3359715c523056ef9478215996d62a620`。CPU Torch2.9.1+cpu + Transformers4.57.3，CLS池化、L2归一化、512维/512 token；查询加官方中文检索指令，文档不加。只读取项目内safetensors及tokenizer，local_files_only=True、trust_remote_code=False。不使用pickle权重，不自动联网下载模型；本阶段未实现CUDA路径。
模型文件总96405251字节；新增wheel207579268字节，合计303984519字节（约304MB），在用户明确授权的1GB以内。模型revision、文件SHA-256、下载计划/安装报告与原7环境保护结果在evidence/step4_3。

## 索引原子发布与历史

每次先在vector_store/versions/<独立版本>/构建Chroma：禁用默认Embedding函数，明确传入向量，禁用匿名遥测，不使用Cloud；写后检查全部ID/数量/向量回读。
manifest.json保存固定来源与完整片段、模型身份、分块/分词规则、库版本；BM25从该清单相同ID与文本确定性重建，不使用不安全pickle。SQLite保存原文/tag，只插入新不可变片段，同ID不覆写旧值。chunk.index_version表示首次入库版本，**活动集合以原子active.json+版本manifest为准**，不拿单列充当多代活动标记。
构建全程用文件发布锁，模型计算期间不持有SQLite写锁。完成向量校验后短事务提交原文/tag与profile.rev，再原子替换active.json（包含manifest SHA-256）。失败保留旧指针；最后文件替换失败时可能留下未引用片段和一次rev增加，旧索引/计划仍可读，不伪称跨文件与SQLite具有单个ACID事务。保留孤立版本用于排查，不自动破坏性清理。
检索时捕获一个manifest，校验其哈希、参数、SQLite原文/标签和Chroma ID集合；损坏或模型不匹配明确503，不退化为假成功，也不将新旧代混合。旧片段留存，旧召回上下文仍可引用。

## 召回和引用资格

内部Retriever.search(text, concepts=?, chapters=?)按标签/章节交集范围筛选。分词冻结为中文单字+连续双字、英文/数字词；BM25Okapi k1=1.5、b=0.75、epsilon=0.25。词频模型统计基于整代语料，再在符合筛选且有关键词交集的片段中选前10；向量同一筛选前10。
按相同chunk ID融合，RRF=sum(1/(60+rank))，rank从1起，并列按ID，最多5条。不是将余弦和BM25原始得分相加。无来源/无可用范围明确拒绝，不用关键词假装本地向量可用。
RetrievalContext携带index_version、最终documents/scores及两路IDs。逐结论调用validate_citations：至少一个引用，必须属于**本次最终召回集合**，还要与SQLite历史原文/标签一致。存在但未召回、伪造ID、缺引用、原文被改均拒绝。此检查不证明“原文语义支持该结论”，4.4 Reviewer仍需审核，不直接把检索片段发布成答案。

主要错误：SOURCE_REVIEW_REQUIRED/SOURCE_HASH_MISMATCH/EDGE_REVIEW_REQUIRED/PREREQUISITE_CYCLE（422）；INDEX_NOT_READY/INDEX_CORRUPT/CHUNK_INTEGRITY_ERROR/EMBEDDING_VERSION_MISMATCH（503）；RETRIEVAL_EMPTY/CITATION_REQUIRED/CITATION_NOT_RETRIEVED（422）。

## 可复现命令（项目根PowerShell）

```powershell
# 项目解释器；独立RAG锁含固定Windows CPU torch URL
& ./.conda/deeptutor/python.exe -m pip install -r backend/requirements-rag-dev.txt --index-url https://pypi.org/simple
# 先核对约96.4MB模型及单节来源清单，再执行指定下载；现有哈希一致文件不重复下载
& ./.conda/deeptutor/python.exe scripts/fetch_knowledge_assets.py --sources data/manifests/sources.pending.json --model
& ./.conda/deeptutor/python.exe scripts/prepare_corpus.py data/manifests/sources.pending.json --output data/processed/backprop.preview.json
# 真实人工审核完成且另存approved文件后，才执行以下发布
& ./.conda/deeptutor/python.exe scripts/build_index.py data/manifests/sources.approved.json --acknowledge-reviewed
& ./.conda/deeptutor/python.exe scripts/publish_graph.py data/manifests/graph.approved.json --sources data/manifests/sources.approved.json --acknowledge-reviewed
& ./.conda/deeptutor/python.exe scripts/search_knowledge.py "反向传播为什么使用链式法则？" --concept K30
```

approved文件是否实际存在以PROJECT_STATUS为准，不复制示例审核字段冒充真实审核。来源与57条候选边的全量审核、80道核验题、3–5套教材与独立30题人工参考答案仍按实际资源进度记录。
