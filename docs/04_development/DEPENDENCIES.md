# 依赖候选与官方核查

核查日期2026-12-26。下表保留Step4.0候选记录，**检索/Agent等后续栈尚未解算或验证**；Step4.1最小Web栈的实际安装情况如下。

Step4.1已验证：Python3.11.18、FastAPI0.168.5、Pydantic2.14.4、pydantic-settings2.16.4、Uvicorn0.58.0、pytest9.2.0、httpx2 2.18.2。当前Starlette测试适配推荐httpx2，初次旧httpx警告已通过切换依赖消除。
前端实际Vue3.5.48/ElementPlus2.14.10/Router4.6.5/Axios1.23.0/Vite8.4.6/plugin-vue6.1.2/TS5.9.3/vue-tsc3.4.4；版本来自npm官方元数据，类型与构建检查通过。
精确Conda构建见根environment-win64.lock.txt，Python运行16包/开发25包闭包见backend/requirements*.lock.txt，前端完整树见frontend/package-lock.json。
PyPI安装/解算报告、npm元数据/审计与测试结果保存在evidence/step4_1/；这不证明未来安装LangGraph/Chroma后的完整组合兼容。
官方 PyPI JSON 元数据已保存 `evidence/pypi_metadata.json`，含 Requires-Python 与 Requires-Dist；版本可能继续变化，4.1安装前再次读取并锁定。

| 组件 | 推荐候选 | 当前核查与处理 |
|---|---|---|
| Python | 3.11最新可用补丁版 | 保持既定路线；Conda解算后记录精确构建，不复用dl3.10/base3.13/python3.14 |
| FastAPI | 0.168.5 | 官方元数据要求Python>=3.11、Pydantic>=2.9；先最小安装，不使用all extras |
| Pydantic | 2.14.4 | 要求Python>=3.10；pydantic-core==2.50.5；使用V2 model_validate/model_dump/field_validator，避免混用V1 |
| Uvicorn | 0.58.0 | Python>=3.11；先基础包，Windows无需uvloop |
| LangGraph | 1.3.6 | Python>=3.11；langchain-core>=1.4.7,<2；Pydantic>=2.7.4；StateGraph/条件边实现五角色 |
| langchain-core | 1.9.6 | Python>=3.11,<4；Pydantic>=2.7.4,<3；不强制安装langchain/community全家桶 |
| ChromaDB | 1.5.9 | Python>=3.9、Pydantic>=2；本地PersistentClient、显式传embedding，不触发默认模型自动下载 |
| NetworkX | 3.4.2 | 官方该版本Python>=3.10，现有dl中已可只读验证；当前最新3.7要求>=3.12，不适配项目3.11 |
| pytest | 9.2.0 | Python>=3.10；4.1解算后与httpx/TestClient组合冒烟 |
| sqlite3 | Python3.11标准库 | SQL现有触发器、视图、部分索引均保留；SQLAlchemy暂不作为强制依赖 |
| Vue / Element Plus / Router | Vue3、ElementPlus2、Router4 | 4.1从npm官方元数据选精确patch、package-lock.json固定；本轮未查询完整前端传递依赖 |
| Vite / TS | Vite8候选、TypeScript兼容稳定版 | 官方Vite要求Node20.19+或22.12+，当前24.18.1满足版本门槛；仍需实际npm构建 |
| Axios / ECharts / Markdown / KaTeX | 后续按页面实际需要锁版 | 未将未经验证的patch写入正式package.json；Markdown禁原始HTML并限制链接协议 |
| Embedding | BAAI/bge-small-zh-v1.5 | 官方模型卡MIT；轻量中文模型，CPU优先、GPU可选；4.3锁定模型revision与分词/归一化规则 |
| BM25 / 中文分词 | rank-bm25 + 一种冻结的分词规则候选 | RRF各取10、k=60、合并取5；参数来自设计，不凭评测集调参 |
| DeepSeek客户端 | HTTPX直接调用兼容API候选 | 无需强行引入模型适配框架；JSON输出后再Pydantic校验；空响应/截断/格式错误归类处理 |

FastAPI、LangGraph、langchain-core、Chroma 对 Pydantic 的直接约束存在交集，Python3.11也满足直接门槛；这**只证明直接声明无明显冲突**，不证明NumPy/ONNX/Tokenizers等传递依赖和Windows wheel已经兼容。
4.1先最小Web依赖，4.3再处理检索与Embedding，4.4再处理编排，分层锁定和冒烟。每轮保存安装报告、pip check、精确freeze及环境导出。
PDF工具只用于本轮阅读，不加入业务requirements。

## 模型资源与成本边界

本轮未下载Embedding。按轻量模型规模估计权重约0.1GB级，含tokenizer/config与缓存建议预留0.5–1GB；这是工程估算，下载前以官方文件清单实际字节确认、避免重复格式下载，并取得用户同意。
CPU路径不依赖CUDA。GPU方案安装PyTorch时需另行说明下载量（可能GB级）并确认，不能直接改dl。
DeepSeek模型ID、单价和上下文上限在4.4按当时官方文档核对；本轮没有配置可用Key或价格假设。
实验估算：总费用=逐次input_tokens×对应输入单价+output_tokens×输出单价（按官方计价单位换算，缓存分项单列）。先1–2任务冒烟估算Token，再为60规划任务和知识评测运行单独给上限供用户确认。

## Step4.3 实际安装补充（2026-12-26）

上文后续栈未安装为4.1历史状态。用户现已批准1GB以内CPU下载，实际新增72包wheel207579268字节+固定BGE模型文件96405251字节；未安装CUDA或调用DeepSeek。
NetworkX3.4.2、Chroma1.5.9、rank-bm25 0.2.2、Transformers4.57.3、Torch2.9.1+cpu实际导入/CPU推理/Chroma持久化与新进程重开通过；pip check通过。Chroma传递依赖包括ONNX Runtime，但本项目BGE走Torch，不触发Chroma默认Embedding下载。
独立requirements-rag.lock.txt为89包闭包，requirements-rag-dev.lock.txt为95包；CPU Torch记录官方固定wheel URL及SHA-256。4.1基础运行/开发锁保持原16/25，不把RAG闭包写回旧阶段证据。模型revision/文件哈希/元数据及解析安装报告保存在evidence/step4_3。
本阶段7既有环境指纹不变，模型与缓存只在项目；LangGraph/DeepSeek客户端及完整编排尚未安装/验证。真实CPU冒烟不代表独立检索准确率或GPU验证。

## 官方来源（原核查记录）

- [LangGraph 当前 Graph API](https://docs.langchain.com/oss/python/langgraph/quickstart)：StateGraph/节点/边；不照搬旧教程的AgentExecutor。
- [LangGraph PyPI](https://pypi.org/project/langgraph/)、[langchain-core PyPI](https://pypi.org/project/langchain-core/)：本轮版本与Python门槛，以保存JSON为精确快照。
- [FastAPI PyPI](https://pypi.org/project/fastapi/)、[Pydantic迁移说明](https://docs.pydantic.dev/latest/migration/)：V2语法与直接约束。
- [Chroma Getting Started](https://docs.trychroma.com/docs/overview/getting-started)、[Chroma PyPI](https://pypi.org/project/chromadb/)：只用本地持久化路径，不引入Cloud账号。
- [NetworkX3.4.2](https://pypi.org/project/networkx/3.4.2/)：Python>=3.10。
- [Vite8发布与Node门槛](https://vite.dev/blog/announcing-vite8.html)、[Vite指南](https://vite.dev/guide/)：Node版本不能替代实际构建验证。
- [DeepSeek JSON Output](https://api-docs.deepseek.com/guides/json_mode/)：JSON模式不等于业务Schema通过，需要本地校验与空内容处理。
- [BAAI官方模型卡](https://huggingface.co/BAAI/bge-small-zh-v1.5)：许可与模型选择；尚未实际检索评测。

## Step4.4-02

已安装LangGraph1.3.6及17个新包，wheel总3618083字节；已有项目包版本被约束并复核不变，pip check通过。agents运行110/开发113包闭包单独保存，旧锁不覆盖。无云追踪或付费调用，完整真实联调尚未验证。
