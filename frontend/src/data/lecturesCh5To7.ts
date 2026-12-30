import type { ConceptLecture } from './courseLectures'

export const LECTURES_CH5_TO_7: Record<string, ConceptLecture> = {
  K26: {
    id: 'K26',
    name: '损失函数',
    chapter: 5,
    summary: '损失函数把“模型预测得有多差”量化为一个可微标量，是驱动整个反向传播与参数优化的唯一目标指挥棒。',
    intuition: '考试评分标准：回归题看预测值偏了多少（MSE/L1），选择题看给正确答案打了多少信心分（交叉熵）。',
    formulas: [
      { title: '经验风险最小化目标', latex: '\\min_{\\theta} \\frac{1}{N}\\sum_{i=1}^{N} l\\big(f_{\\theta}(\\mathbf{x}_i), y_i\\big) + \\lambda \\Omega(\\theta)', note: '由数据拟合损失项 l 与正则化约束项 Ω 共同构成。' },
    ],
    keyPoints: [
      '选错损失函数等于定错优化目标：连续回归用 MSE/L1，二分类用 BCEWithLogitsLoss，多分类用 CrossEntropyLoss。',
      '损失函数必须对模型输出可微（几乎处处可导），才能通过反向传播计算梯度。',
      '评估指标（如准确率 Accuracy）往往不可微，因此训练用可微代理损失（交叉熵）、验证看业务指标。',
    ],
    code: {
      title: 'PyTorch 三大任务标准损失函数选型',
      snippet: `import torch.nn as nn

reg_loss = nn.MSELoss()               # 回归任务
bin_loss = nn.BCEWithLogitsLoss()     # 二分类（输入为未过 Sigmoid 的 logits）
cls_loss = nn.CrossEntropyLoss()      # 多分类（输入为未过 Softmax 的 logits）`,
    },
    pitfalls: [
      '直接拿准确率（Accuracy）当损失函数反向传播——argmax 阶跃函数导数几乎处处为 0，根本无法训练！',
      '在 `BCEWithLogitsLoss` 或 `CrossEntropyLoss` 前重复手动加 Sigmoid/Softmax。',
    ],
    referenceNote: '参考《动手学深度学习》3.1 & 3.4 损失函数设计 · PyTorch nn 损失模块',
    exercises: [
      {
        id: 'lec_k26_1', concept: 'K26', conceptName: '损失函数', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '为什么多分类任务训练时通常最小化交叉熵损失，而不直接最大化“分类准确率”？',
        options: [{ key: 'A', text: '分类准确率基于离散 argmax 计数，不可微（梯度几乎处处为 0），无法梯度下降' }, { key: 'B', text: '准确率计算太慢' }, { key: 'C', text: '交叉熵的取值永远等于 1 减准确率' }, { key: 'D', text: 'PyTorch 禁止计算准确率' }],
        answer: 'A',
        causes: { B: '准确率计算非常快，瓶颈在于不可微', C: '两者不是简单线性互补关系', D: '验证评估时经常计算准确率' },
        explanation: '损失函数必须光滑可微以提供有效梯度，交叉熵是分类准确率最理想的可微代理损失。',
      },
      {
        id: 'lec_k26_2', concept: 'K26', conceptName: '损失函数', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '做一个 10 类别图像分类任务（如 Fashion-MNIST），最标准的 PyTorch 损失函数是？',
        options: [{ key: 'A', text: 'nn.CrossEntropyLoss()' }, { key: 'B', text: 'nn.MSELoss()' }, { key: 'C', text: 'nn.L1Loss()' }, { key: 'D', text: 'nn.ReLU()' }],
        answer: 'A',
        causes: { B: 'MSE 适用于连续回归', C: 'L1 适用于回归', D: 'ReLU 是激活函数而非损失函数' },
        explanation: '`nn.CrossEntropyLoss` 内置 LogSoftmax + NLLLoss，数值稳定且专为多分类设计。',
      },
    ],
  },
  K27: {
    id: 'K27',
    name: 'Softmax',
    chapter: 5,
    summary: 'Softmax 将任意实数得分向量（Logits）压缩映射为非负且总和为 1 的合法概率分布，放大高分项差异。',
    intuition: '把裁判打出的原始任意分数 [2.0, 1.0, 0.1] 通过指数放大再归一化，变成清晰的概率分布 [66%, 24%, 10%]。',
    formulas: [
      { title: 'Softmax 概率转换公式', latex: '\\hat{y}_j = \\text{softmax}(\\mathbf{o})_j = \\frac{\\exp(o_j)}{\\sum_{k=1}^{C} \\exp(o_k)}', note: '满足 ∀j, ŷ_j ∈ (0,1) 且 Σŷ_j = 1；数值实现时先减去 max(o) 防止 exp 上溢。' },
    ],
    keyPoints: [
      '指数函数保证所有输出严格为正，并拉大最大得分与其余类别之间的概率差距。',
      '平移不变性：`softmax(o - c) = softmax(o)`，工程中令 `c = max(o)` 彻底杜绝 `exp(1000)=inf` 上溢。',
      '训练配合 `nn.CrossEntropyLoss` 时网络末尾不加 Softmax；仅在推理需要查看概率百分比时调用 `torch.softmax(logits, dim=-1)`。',
    ],
    code: {
      title: '数值稳定版 Softmax 与推理概率输出',
      snippet: `import torch

logits = torch.tensor([[2.0, 1.0, 0.1]])
probs = torch.softmax(logits, dim=1)     # 沿类别维 dim=1 归一化
print("概率分布:", probs.round(decimals=3).tolist())  # [[0.659, 0.242, 0.099]]
print("预测类别:", probs.argmax(dim=1).item())        # 0`,
    },
    pitfalls: [
      '直接手写 `torch.exp(o) / torch.exp(o).sum()` 而不减最大值，遇到大数值立即溢出成 `NaN`。',
      '弄错 `dim` 参数（对 `(N, C)` 错写了 `dim=0`，变成跨样本归一化而不是跨类别归一化！）。',
    ],
    referenceNote: '参考《动手学深度学习》3.4 Softmax 回归',
    exercises: [
      {
        id: 'lec_k27_1', concept: 'K27', conceptName: 'Softmax', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '对形状为 (batch_size, num_classes) 的 logits 计算每个样本的类别概率，应调用？',
        options: [{ key: 'A', text: 'torch.softmax(logits, dim=1)' }, { key: 'B', text: 'torch.softmax(logits, dim=0)' }, { key: 'C', text: 'torch.relu(logits)' }, { key: 'D', text: 'logits / logits.sum()' }],
        answer: 'A',
        causes: { B: 'dim=0 是在不同样本之间做归一化，完全错误', C: 'ReLU 不满足概率和为 1', D: '未取指数，负分会导致负概率或除零' },
        explanation: '类别位于第 1 维（最后一维），沿 `dim=1` 归一化才能让每个样本的各类别概率和为 1。',
      },
      {
        id: 'lec_k27_2', concept: 'K27', conceptName: 'Softmax', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '工程实现 Softmax 时为什么先让每个 logit 减去该行最大值 `max(o)`？',
        options: [{ key: 'A', text: '数学结果完全不变，但可避免 exp(大数) 发生浮点上溢变成 inf/NaN' }, { key: 'B', text: '能让最高类别概率变成 100%' }, { key: 'C', text: '为了把负数全部变成正数' }, { key: 'D', text: '为了加快矩阵乘法' }],
        answer: 'A',
        causes: { B: '平移不变性保证概率分布完全不变', C: '减最大值后所有元素 ≤ 0', D: '核心目的是数值稳定性' },
        explanation: '分子分母同除以 exp(max(o)) 结果恒等，且所有指数幂 ≤ 0，彻底消除上溢风险。',
      },
    ],
  },
  K28: {
    id: 'K28',
    name: '交叉熵',
    chapter: 5,
    summary: '交叉熵损失衡量预测概率分布与真实标签分布的差异，本质上是给真实类别分配概率的负对数（-log p_true），并与 Softmax 结合拥有极简洁的梯度 ŷ - y。',
    intuition: '如果正确答案是“猫”，模型给“猫”打了 0.99 信心分则几乎不扣分（-ln 0.99 ≈ 0.01）；若只打了 0.01 分则严厉重罚（-ln 0.01 ≈ 4.6）。',
    formulas: [
      { title: 'PyTorch nn.CrossEntropyLoss 官方公式', latex: 'l_i = -\\log \\frac{\\exp(x_{i, y_i})}{\\sum_{j=1}^{C} \\exp(x_{i, j})} = -x_{i, y_i} + \\log\\left(\\sum_{j=1}^{C} \\exp(x_{i, j})\\right)', note: '输入 x 为未归一化的 Logits，真实标签 y_i 为整数类别索引（torch.long）。' },
      { title: '交叉熵关于 Logits 的优雅梯度', latex: '\\frac{\\partial l}{\\partial \\mathbf{o}} = \\text{softmax}(\\mathbf{o}) - \\mathbf{y}_{\\text{one-hot}} = \\hat{\\mathbf{y}} - \\mathbf{y}', note: '预测概率与真实标签的直接差值，彻底避免了 Sigmoid/Softmax 导数饱和问题！' },
    ],
    keyPoints: [
      'PyTorch 的 `nn.CrossEntropyLoss()` 内部已融合 `LogSoftmax + NLLLoss`，模型最后一层直接输出线性 Logits 即可。',
      '目标标签 `y` 只需传入类别整数索引（形状 `(N,)`，dtype 为 `torch.long`），无需手动转 one-hot。',
      '预测越离谱（概率趋近 0），负对数损失与梯度越大，纠错信号极强。',
    ],
    code: {
      title: 'PyTorch nn.CrossEntropyLoss 标准用法',
      snippet: `import torch, torch.nn as nn

loss_fn = nn.CrossEntropyLoss()
logits = torch.tensor([[2.5, 0.3, -1.0], [0.1, 1.8, 0.2]])  # (2, 3) 原始分数
targets = torch.tensor([0, 1], dtype=torch.long)            # (2,) 真实类别下标

loss = loss_fn(logits, targets)
print("CrossEntropy Loss:", loss.item())`,
    },
    pitfalls: [
      '在模型末尾加了 `nn.Softmax()` 又传给 `nn.CrossEntropyLoss()`，造成“双重 Softmax”，梯度大幅衰减！',
      '把标签 `targets` 存成 `float32` 或 `(N, 1)`，触发 PyTorch 类型/维度报错。',
    ],
    referenceNote: '参考《动手学深度学习》3.4 & PyTorch nn.CrossEntropyLoss 官方文档',
    exercises: [
      {
        id: 'lec_k28_1', concept: 'K28', conceptName: '交叉熵', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '使用 PyTorch 官方的 `nn.CrossEntropyLoss()` 时，神经网络最后一层应该输出什么？',
        options: [{ key: 'A', text: '未经 Softmax 处理的原始线性得分 Logits' }, { key: 'B', text: '经过 Softmax 归一化后的概率' }, { key: 'C', text: '经过 argmax 得到的整数类别号' }, { key: 'D', text: '经过 ReLU 截断后的非负值' }],
        answer: 'A',
        causes: { B: '重复 Softmax 会破坏数值稳定性并严重减慢训练', C: 'argmax 不可微无法反向传播', D: '最后一层加 ReLU 会截断负得分信息' },
        explanation: '`nn.CrossEntropyLoss` 内部已执行 LogSoftmax，直接输入原始 Logits 最准确高效。',
      },
      {
        id: 'lec_k28_2', concept: 'K28', conceptName: '交叉熵', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '当多分类模型对真实类别给出的预测概率趋近于 1.0 时，该样本的交叉熵损失趋近于？',
        options: [{ key: 'A', text: '0' }, { key: 'B', text: '1' }, { key: 'C', text: '+∞' }, { key: 'D', text: '-1' }],
        answer: 'A',
        causes: { B: '-ln(1) 等于 0 而不是 1', C: '概率趋近 0 时才趋近 +∞', D: '交叉熵损失恒非负' },
        explanation: 'l = -log(p_true)，当 p_true → 1 时 -log(1) = 0，表示预测完全吻合无惩罚。',
      },
    ],
  },
  K29: {
    id: 'K29',
    name: '计算图',
    chapter: 5,
    summary: '计算图用有向无环图（DAG）可视化变量（正方形）与操作符（圆圈）之间的依赖关系，顺着箭头是前向传播，逆着箭头是反向传播。',
    intuition: '建筑施工蓝图：前向传播按蓝图从地基盖到楼顶，反向传播沿着同一张蓝图从楼顶把“误差责任”精准分摊回每一块砖（参数）。',
    formulas: [
      { title: '单隐藏层计算图核心节点链', latex: '(\\mathbf{x}, \\mathbf{W}^{(1)}) \\xrightarrow{\\times} \\mathbf{z} \\xrightarrow{\\phi} \\mathbf{h} \\xrightarrow{\\times \\mathbf{W}^{(2)}} \\mathbf{o} \\xrightarrow{l(\\cdot,y)} L \\xrightarrow{+s} J', note: '其中 W⁽¹⁾ 和 W⁽²⁾ 同时连向正则项 s，形成双分支汇合结构。' },
    ],
    keyPoints: [
      'PyTorch 采用“动态计算图（Define-by-Run）”，每次前向即时建图，天然支持 Python `if/for` 控制流。',
      '查看任意中间张量的 `.grad_fn` 即可追溯它在计算图中是由哪个算子生成的。',
      '计算图把复杂的链式法则转化为图上的局部节点消息传递，极大简化自动微分实现。',
    ],
    code: {
      title: '查看 PyTorch 动态计算图的 grad_fn 节点链',
      snippet: `import torch

x = torch.tensor([1.0, 2.0])
W = torch.randn(3, 2, requires_grad=True)
z = W @ x               # grad_fn=<MvBackward0>
h = torch.relu(z)       # grad_fn=<ReluBackward0>
loss = h.sum()          # grad_fn=<SumBackward0>
print(z.grad_fn, "->", h.grad_fn, "->", loss.grad_fn)`,
    },
    pitfalls: [
      '默认情况下调用一次 `loss.backward()` 后动态计算图即被释放以省显存，若需二次求导需传 `retain_graph=True`。',
      '忘记正则项分支边，在手算梯度时漏掉 `+ λW` 项。',
    ],
    referenceNote: '已关联本机 RAG 教材原文溯源库《动手学深度学习：前向传播、反向传播和计算图》',
    exercises: [
      {
        id: 'lec_k29_1', concept: 'K29', conceptName: '计算图', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '在计算图中，正方形节点与圆形节点通常分别代表什么？',
        options: [
          { key: 'A', text: '正方形表示变量（如 x、z、h、W），圆圈表示操作符（如乘法、激活 φ、损失 l）' },
          { key: 'B', text: '正方形表示学习率，圆圈表示损失值' },
          { key: 'C', text: '正方形表示 CPU，圆圈表示 GPU' },
          { key: 'D', text: '两者没有区别，可以随意互换' },
        ],
        answer: 'A',
        causes: { B: '混淆了计算图图元约定', C: '计算图是数学依赖抽象', D: '变量与算子在图中职责分明' },
        explanation: '变量节点保存数据与梯度，操作符节点执行前向运算与局部求导。',
        relatedSection: '前向传播计算图',
      },
      {
        id: 'lec_k29_2', concept: 'K29', conceptName: '计算图', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: 'PyTorch 默认在一次 `loss.backward()` 完成后会自动释放中间计算图，这样设计的原因是？',
        options: [{ key: 'A', text: '及时回收前向缓存的大量中间激活显存，防止后续迭代内存爆炸' }, { key: 'B', text: '因为网络只能训练 1 步' }, { key: 'C', text: '因为模型权重也随之删除了' }, { key: 'D', text: '为了禁止使用学习率' }],
        answer: 'A',
        causes: { B: '下一轮前向会自动重建新图', C: '权重参数永久保留，释放的只是中间激活缓存', D: '与学习率无关' },
        explanation: '动态图用完即焚极大节约显存，下一轮前向传播再动态建立新计算图。',
      },
    ],
  },
  K30: {
    id: 'K30',
    name: '反向传播',
    chapter: 5,
    summary: '反向传播依据链式法则从目标函数 J 出发逆序遍历计算图，复用前向保存的中间变量高效算出所有参数的精确梯度。',
    intuition: '“从结果倒查原因”：先算最终损失对输出层的影响，再一步步往回推给隐藏层和输入层权重，避免重复计算公共子路径。',
    formulas: [
      { title: '输出层权重 W⁽²⁾ 梯度（含 L₂ 正则）', latex: '\\frac{\\partial J}{\\partial \\mathbf{W}^{(2)}} = \\frac{\\partial J}{\\partial \\mathbf{o}}\\mathbf{h}^\\top + \\lambda\\mathbf{W}^{(2)}', note: '需要复用前向传播保存的隐藏激活向量 h。' },
      { title: '反传至隐藏层线性变量 z 与 W⁽¹⁾', latex: '\\frac{\\partial J}{\\partial \\mathbf{z}} = \\left({\\mathbf{W}^{(2)}}^\\top \\frac{\\partial J}{\\partial \\mathbf{o}}\\right) \\odot \\phi\'(\\mathbf{z}),\\qquad \\frac{\\partial J}{\\partial \\mathbf{W}^{(1)}} = \\frac{\\partial J}{\\partial \\mathbf{z}}\\mathbf{x}^\\top + \\lambda\\mathbf{W}^{(1)}', note: '其中 ⊙ 表示按元素乘积（对应激活函数的逐元素求导）。' },
    ],
    keyPoints: [
      '前向与反向相互依赖：前向依赖上轮更新后的参数，反向依赖本轮前向保存的中间变量（如 z、h）。',
      '反向传播只需一次逆序遍历就能同时算出全部参数梯度，时间复杂度与一次前向传播同量级。',
      '训练比推理更耗显存的本质原因：必须保留前向中间激活值直到反向传播结束。',
    ],
    code: {
      title: '手算反向传播公式 vs PyTorch Autograd 逐元素对齐验证',
      snippet: `import torch

x = torch.randn(4, 1)
W1 = torch.randn(3, 4, requires_grad=True)
W2 = torch.randn(2, 3, requires_grad=True)
lam = 0.1

z = W1 @ x
h = torch.relu(z)
o = W2 @ h
L = (o ** 2).sum() * 0.5
s = 0.5 * lam * ((W1 ** 2).sum() + (W2 ** 2).sum())
J = L + s
J.backward()

# 手工验证 ∂J/∂W2 = (∂J/∂o) h^T + λ W2
manual_dW2 = o.detach() @ h.detach().T + lam * W2.detach()
print("手工与自动求导最大误差:", (W2.grad - manual_dW2).abs().max().item())`,
    },
    pitfalls: [
      '把按元素乘积 `⊙ φ\'(z)` 误写成矩阵乘法。',
      '误以为训练时爆显存主要因为模型参数本身太大（其实绝大多数显存被深层大批量前向中间激活占用！）。',
    ],
    referenceNote: '已关联本机 RAG 教材原文溯源库《动手学深度学习：前向传播、反向传播和计算图》（下方附完整原文与逐行核验）',
    exercises: [
      {
        id: 'lec_k30_1', concept: 'K30', conceptName: '反向传播', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '在带 L₂ 正则化的单隐藏层 MLP 中，∂J/∂W⁽²⁾ 为什么由 (∂J/∂o)hᵀ 与 λW⁽²⁾ 两项相加构成？',
        formula: '\\frac{\\partial J}{\\partial \\mathbf{W}^{(2)}} = \\frac{\\partial J}{\\partial \\mathbf{o}}\\mathbf{h}^\\top + \\lambda\\mathbf{W}^{(2)}',
        options: [
          { key: 'A', text: '因为 W⁽²⁾ 在计算图中同时经由“数据损失 L”与“正则项 s”两条路径影响 J' },
          { key: 'B', text: '因为 λW⁽²⁾ 是激活函数的导数' },
          { key: 'C', text: '因为偏置项贡献了 λW⁽²⁾' },
          { key: 'D', text: '因为批量大小等于 2' },
        ],
        answer: 'A',
        causes: { B: '混淆了正则项导数与激活导数', C: '本模型不含偏置项', D: '两项源于两条依赖路径而非 batch_size' },
        explanation: '多路径链式法则要求将目标函数经由每条出边传回的梯度相加。',
        relatedSection: '反向传播',
      },
      {
        id: 'lec_k30_2', concept: 'K30', conceptName: '反向传播', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '计算隐藏层中间变量梯度 ∂J/∂z = (∂J/∂h) ⊙ φ\'(z) 时，为什么使用按元素乘法 ⊙？',
        options: [
          { key: 'A', text: '因为激活函数 φ 是按元素独立作用于向量 z 的每个分量的' },
          { key: 'B', text: '因为 ∂J/∂h 与 φ\'(z) 长度不同' },
          { key: 'C', text: '因为可以跳过求 φ\'(z)' },
          { key: 'D', text: '因为矩阵乘法不能用于隐藏层' },
        ],
        answer: 'A',
        causes: { B: '两者同为长度 h 的向量', C: '必须乘以激活导数 φ\'(z)', D: '前一步 W⁽²⁾ᵀ(∂J/∂o) 正是矩阵乘法' },
        explanation: '逐元素非线性映射的雅可比矩阵是对角阵，与梯度向量相乘即退化为逐元素 Hadamard 积 ⊙。',
        relatedSection: '反向传播',
      },
    ],
  },
  K31: {
    id: 'K31',
    name: '梯度清零',
    chapter: 5,
    summary: 'PyTorch 默认累加参数 `.grad`，因此每轮小批量反向传播前必须执行 `optimizer.zero_grad()` 清空上一步残留梯度。',
    intuition: '每次称重前先把电子秤“去皮归零”；不清零的话，第 2 批菜会把第 1 批菜的重量一起算进去。',
    formulas: [
      { title: '默认累加 vs 正确清零', latex: '\\text{未清零: } g_t = g_{t-1} + \\nabla L_t \\quad\\text{vs}\\quad \\text{已清零: } g_t = \\nabla L_t', note: '仅在显存不足需要“多步梯度累积模拟大批量”时，才有意每隔 K 步清零一次。' },
    ],
    keyPoints: [
      '推荐使用 `optimizer.zero_grad(set_to_none=True)`，比置 0 写内存更快且略省显存。',
      'PyTorch 之所以默认累加梯度，是为了原生支持 RNN 共享权重与梯度累积（Gradient Accumulation）。',
      '梯度清零可以放在 `loss.backward()` 之前，也可以放在 `optimizer.step()` 之后，保持一致即可。',
    ],
    code: {
      title: '常规清零 vs 4 步梯度累积模拟 4 倍大批量',
      snippet: `# 常规训练：每批清零
optimizer.zero_grad(set_to_none=True)
loss.backward()
optimizer.step()

# 进阶技巧：每 4 个小批才更新并清零一次（模拟 4x batch_size）
# (loss / 4).backward()
# if (step + 1) % 4 == 0:
#     optimizer.step(); optimizer.zero_grad(set_to_none=True)`,
    },
    pitfalls: [
      '把 `optimizer.zero_grad()` 写错位置（写在 `loss.backward()` 和 `optimizer.step()` 中间），导致刚算的梯度瞬间白费！',
      '自定义手写优化循环时只清零了 `w.grad` 却忘了清零 `b.grad`。',
    ],
    referenceNote: '参考 PyTorch torch.optim.Optimizer.zero_grad 官方文档',
    exercises: [
      {
        id: 'lec_k31_1', concept: 'K31', conceptName: '梯度清零', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '若把 `optimizer.zero_grad()` 错误地放在了 `loss.backward()` 之后、`optimizer.step()` 之前，会发生什么？',
        options: [{ key: 'A', text: '刚计算出的梯度被立刻清空，参数永远不会被有效更新' }, { key: 'B', text: '训练收敛速度翻倍' }, { key: 'C', text: '梯度会翻倍累加' }, { key: 'D', text: '模型自动切换为评估模式' }],
        answer: 'A',
        causes: { B: '无梯度则无更新，模型不会学习', C: '被清空而不是累加', D: '不影响训练/评估模式' },
        explanation: 'step() 读取的是 .grad，若在 step() 之前刚清零，则所有参数更新量都为 0。',
      },
      {
        id: 'lec_k31_2', concept: 'K31', conceptName: '梯度清零', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '什么场景下我们会“故意不每步清零梯度”，而是每隔 K 步再执行一次 `step()` 和 `zero_grad()`？',
        options: [{ key: 'A', text: '单卡显存不够跑大批量时，通过梯度累积等效模拟 K 倍 batch_size' }, { key: 'B', text: '想让模型故意过拟合' }, { key: 'C', text: '数据集中没有标签时' }, { key: 'D', text: '测试集推理加速时' }],
        answer: 'A',
        causes: { B: '梯度累积用于稳定大批量训练而非过拟合', C: '监督训练仍需标签', D: '推理阶段不计算梯度' },
        explanation: '梯度累积用时间换显存，是资源受限条件下训练大模型的标配工程技巧。',
      },
    ],
  },
  K32: {
    id: 'K32',
    name: '图像张量',
    chapter: 6,
    summary: '图像在 PyTorch 中被表示为 4D 浮点张量 (N, C, H, W)，保留像素的二维空间相邻关系与多通道颜色信息。',
    intuition: '灰度图是 1 张数字网格纸（C=1），彩色 RGB 图是红、绿、蓝 3 张叠在一起的透明网格纸（C=3），批处理就是把 N 沓纸叠在一起。',
    formulas: [
      { title: '像素归一化到 [0, 1] 与标准化', latex: 'x_{\\text{norm}} = \\frac{x / 255 - \\mu}{\\sigma}', note: '原始 8-bit 像素为 0~255 整数，ToTensor() 自动转为 float32 的 [0, 1] 并把 HWC 转为 CHW。' },
    ],
    keyPoints: [
      'PIL / OpenCV 读入图像通常是 `(H, W, C)` 且像素值 0–255；`transforms.ToTensor()` 会一步完成转 `(C, H, W)` 与除以 255。',
      '单张图片送入 CNN 前需用 `.unsqueeze(0)` 补上 batch 维变成 `(1, C, H, W)`。',
      '可视化 PyTorch 图像张量给 Matplotlib 时，需反过来 `.permute(1, 2, 0)` 变回 `(H, W, C)`。',
    ],
    code: {
      title: 'PyTorch 视觉图像张量形状检查与归一化',
      snippet: `import torch

# 模拟一批 16 张 RGB 彩色图像（32×32）
imgs = torch.randint(0, 256, (16, 3, 32, 32), dtype=torch.float32) / 255.0
mean = torch.tensor([0.5, 0.5, 0.5]).view(1, 3, 1, 1)
std  = torch.tensor([0.5, 0.5, 0.5]).view(1, 3, 1, 1)
imgs_std = (imgs - mean) / std   # 映射到 [-1, 1]，形状保持 (16, 3, 32, 32)`,
    },
    pitfalls: [
      '直接把 0~255 未归一化的像素输入网络，导致激活值瞬间落入饱和区、梯度爆炸或消失。',
      '混淆 OpenCV 默认的 BGR 通道顺序与 PyTorch 常用的 RGB 通道顺序。',
    ],
    referenceNote: '参考《动手学深度学习》6.2 图像卷积 · torchvision.transforms',
    exercises: [
      {
        id: 'lec_k32_1', concept: 'K32', conceptName: '图像张量', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '`torchvision.transforms.ToTensor()` 对一张 28×28 的 PIL 灰度图像做了哪两件事？',
        options: [{ key: 'A', text: '将形状转为 (1, 28, 28) 的 CHW 格式，并将像素值从 [0, 255] 缩放到 [0.0, 1.0]' }, { key: 'B', text: '将图像展平为 784 维向量' }, { key: 'C', text: '将灰度图自动上色为 RGB 彩图' }, { key: 'D', text: '随机翻转图像' }],
        answer: 'A',
        causes: { B: 'ToTensor 保留二维空间结构', C: '不改变通道数', D: '翻转需单独用 RandomHorizontalFlip' },
        explanation: 'ToTensor() 同时完成了通道前置（HWC→CHW）和浮点归一化 [0, 1]。',
      },
      {
        id: 'lec_k32_2', concept: 'K32', conceptName: '图像张量', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '一个张量形状为 (32, 3, 224, 224)，其中数字 3 代表什么含义？',
        options: [{ key: 'A', text: '颜色通道数（如 RGB 三通道）' }, { key: 'B', text: '批量样本数为 3' }, { key: 'C', text: '卷积核大小为 3×3' }, { key: 'D', text: '分类类别数为 3' }],
        answer: 'A',
        causes: { B: '32 才是批量样本数 N', C: '输入张量形状不包含卷积核大小', D: '输入张量不含类别数' },
        explanation: '按 NCHW 规则：N=32 张图，C=3 通道，高 224，宽 224。',
      },
    ],
  },
  K33: {
    id: 'K33',
    name: '卷积核',
    chapter: 6,
    summary: '卷积核（滤波器）是一个小型可学习权重窗口，在图像上滑动执行局部互相关乘加，通过“局部连接 + 参数共享”提取边缘、纹理与高级语义特征。',
    intuition: '像拿着一块 3×3 的特征放大镜扫过整张照片：无论“猫耳朵”出现在左上角还是右下角，同一个卷积核都能把它精准点亮。',
    formulas: [
      { title: '二维卷积（互相关）计算', latex: 'Y[i, j] = \\sum_{u=0}^{k_h-1}\\sum_{v=0}^{k_w-1} X[i+u, j+v] \\cdot K[u, v] + b', note: '多输入通道 C_in、多输出通道 C_out 时，参数量为 C_out × C_in × k_h × k_w + C_out。' },
    ],
    keyPoints: [
      '两大归纳偏置：① 平移不变性（参数共享）；② 局部性（只关注邻域像素）。',
      '卷积核参数量与输入图像分辨率 H×W 完全无关！无论图多大，同一卷积层权重数恒定。',
      '浅层卷积核自动学出边缘/方向滤波器，深层卷积核组合成眼睛、车轮等高级部件。',
    ],
    code: {
      title: 'PyTorch nn.Conv2d 卷积层定义与参数量验证',
      snippet: `import torch, torch.nn as nn

# 输入 1 通道，输出 6 通道，5×5 卷积核（LeNet 第一层）
conv1 = nn.Conv2d(in_channels=1, out_channels=6, kernel_size=5, padding=2)
x = torch.randn(4, 1, 28, 28)
y = conv1(x)
print("输出特征图:", y.shape)         # (4, 6, 28, 28)
print("权重形状  :", conv1.weight.shape) # (6, 1, 5, 5) -> 仅 156 参数(含偏置)`,
    },
    pitfalls: [
      '误以为多输入通道卷积是每个通道各算各的（实际默认每个输出通道都会把所有输入通道的卷积结果相加汇总！）。',
      '把卷积层的输入通道数 `in_channels` 错填成批量大小 `batch_size`。',
    ],
    referenceNote: '参考《动手学深度学习》6.2 & 6.4 多输入多输出通道',
    exercises: [
      {
        id: 'lec_k33_1', concept: 'K33', conceptName: '卷积核', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '卷积层 `nn.Conv2d(in_channels=6, out_channels=16, kernel_size=5)`（含偏置）共有多少个可学习参数？',
        formula: '16 \\times 6 \\times 5 \\times 5 + 16',
        options: [{ key: 'A', text: '2,416' }, { key: 'B', text: '2,400' }, { key: 'C', text: '416' }, { key: 'D', text: '160' }],
        answer: 'A',
        causes: { B: '遗漏了 16 个输出通道偏置', C: '忘记乘以输入通道数 6', D: '忘记卷积核面积 5×5' },
        explanation: '权重 16×6×5×5 = 2400，加上 16 个偏置，共计 2,416 个参数。',
      },
      {
        id: 'lec_k33_2', concept: 'K33', conceptName: '卷积核', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '将输入图像分辨率从 28×28 放大到 56×56 时，同一个 `nn.Conv2d(1, 6, 5)` 层的权重参数量会？',
        options: [{ key: 'A', text: '完全不变（卷积核参数共享，与输入高宽无关）' }, { key: 'B', text: '变为原来的 4 倍' }, { key: 'C', text: '变为原来的 2 倍' }, { key: 'D', text: '变为原来的 1/4' }],
        answer: 'A',
        causes: { B: '混淆了输出特征图大小（变 4 倍）与卷积核权重参数量（不变）', C: '同上误解', D: '参数量不会随图大变小' },
        explanation: '参数共享使卷积核大小仅由 C_in、C_out、k_h、k_w 决定，与输入分辨率无关。',
      },
    ],
  },
  K34: {
    id: 'K34',
    name: '步幅与填充',
    chapter: 6,
    summary: '填充（Padding）在图像边缘补零防止边界信息流失与尺寸过快缩水；步幅（Stride）控制卷积核每次滑动步长以实现下采样。',
    intuition: '填充像给相框加白边，保证相片角落也能被卷积核正中心照到；步幅=2 就像“隔一步迈一步”，走完后特征图长宽立刻减半。',
    formulas: [
      { title: '卷积输出尺寸万能公式', latex: 'H_{\\text{out}} = \\left\\lfloor \\frac{H_{\\text{in}} + 2p - k}{s} \\right\\rfloor + 1', note: '当 s=1 且 k 为奇数时，取 p = (k-1)/2 即可保持输出高宽不变（Same Padding）。' },
    ],
    keyPoints: [
      '3×3 卷积配 `padding=1`、5×5 卷积配 `padding=2`（步幅为 1）均可精确保持高宽不变。',
      '不加填充连续卷积多层会导致边缘像素信息迅速丢失，特征图越来越小。',
      '增大步幅（如 `stride=2`）可替代部分池化层，直接缩小特征图并扩大感受野。',
    ],
    code: {
      title: '验证不同 padding 与 stride 下的输出尺寸',
      snippet: `import torch, torch.nn as nn

x = torch.randn(1, 1, 28, 28)
# LeNet Conv1: k=5, p=2, s=1 -> (28 + 4 - 5)/1 + 1 = 28
print(nn.Conv2d(1, 6, kernel_size=5, padding=2, stride=1)(x).shape)
# Stride=2 下采样: (28 + 2 - 3)/2 + 1 = 14
print(nn.Conv2d(1, 6, kernel_size=3, padding=1, stride=2)(x).shape)`,
    },
    pitfalls: [
      '公式中忘记 `2p`（上下或左右两侧各补 p 行/列，总共加 2p）和末尾的 `+ 1`。',
      '未核对多层卷积后的最终尺寸，导致后面 `nn.Linear(in_features, ...)` 输入维度算错报错。',
    ],
    referenceNote: '参考《动手学深度学习》6.3 填充和步幅',
    exercises: [
      {
        id: 'lec_k34_1', concept: 'K34', conceptName: '步幅与填充', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '输入特征图高宽为 14×14，经过 `kernel_size=5, padding=0, stride=1` 的卷积层（LeNet 第二层卷积）后，输出高宽是？',
        formula: '\\lfloor (14 + 0 - 5) / 1 \\rfloor + 1 = 10',
        options: [{ key: 'A', text: '10 × 10' }, { key: 'B', text: '9 × 9' }, { key: 'C', text: '14 × 14' }, { key: 'D', text: '7 × 7' }],
        answer: 'A',
        causes: { B: '忘记公式末尾的 +1', C: 'padding=0 时尺寸会缩小而不是不变', D: 'stride=1 不会减半' },
        explanation: '(14 - 5)/1 + 1 = 10，这正是 LeNet 第二卷积层输出 16×10×10 的由来。',
      },
      {
        id: 'lec_k34_2', concept: 'K34', conceptName: '步幅与填充', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '在 `stride=1` 且使用 `5×5` 卷积核时，想让输出特征图高宽与输入完全一致，应设置 `padding` 为？',
        options: [{ key: 'A', text: '2' }, { key: 'B', text: '1' }, { key: 'C', text: '5' }, { key: 'D', text: '0' }],
        answer: 'A',
        causes: { B: 'padding=1 对应的是 3×3 卷积核', C: 'padding=5 会让输出比输入更大', D: '不填充会缩小 4 个像素' },
        explanation: 'p = (k - 1)/2 = (5 - 1)/2 = 2，此时 H + 2(2) - 5 + 1 = H。',
      },
    ],
  },
  K35: {
    id: 'K35',
    name: '特征图',
    chapter: 6,
    summary: '特征图（Feature Map）是卷积核扫过图像后生成的二维响应矩阵；多个输出通道叠加构成反映不同视觉模式的特征图栈。',
    intuition: '原始照片是“原料”，经过 6 个卷积核后得到的 6 张特征图，分别像是“横边缘图、竖边缘图、亮斑图、圆弧图……”。',
    formulas: [
      { title: '特征图通道与空间变化规律', latex: '\\text{浅层: } (C\\text{ 小}, H\\times W\\text{ 大}) \\xrightarrow{\\text{逐层抽象}} \\text{深层: } (C\\text{ 大}, H\\times W\\text{ 小})', note: '经典 CNN 普遍遵循“空间分辨率减半、通道数翻倍”的设计哲学。' },
    ],
    keyPoints: [
      '特征图上某位置数值越大，说明输入图对应感受野区域与该卷积核模式越匹配。',
      '随着网络加深，单个特征图元素的“感受野”越来越大，从局部像素逐渐覆盖整只物体。',
      '特征图占据了 CNN 训练时绝大部分前向激活显存。',
    ],
    code: {
      title: '追踪特征图在多层卷积中的通道与空间演变',
      snippet: `import torch, torch.nn as nn

x = torch.randn(2, 1, 28, 28)
layers = [
    nn.Conv2d(1, 6, 5, padding=2),
    nn.AvgPool2d(2, 2),
    nn.Conv2d(6, 16, 5),
    nn.AvgPool2d(2, 2),
]
for layer in layers:
    x = layer(x)
    print(layer.__class__.__name__, "->", tuple(x.shape))`,
    },
    pitfalls: [
      '把特征图的通道数误认为颜色通道（深层的 16 或 512 个通道是抽象语义特征通道，不是 RGB）。',
      '仅看单层卷积核大小 3×3，误以为深层感受野也很小（连续两层 3×3 感受野即达 5×5）。',
    ],
    referenceNote: '参考《动手学深度学习》6.2.4 特征映射和感受野',
    exercises: [
      {
        id: 'lec_k35_1', concept: 'K35', conceptName: '特征图', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '在经典 CNN（如 LeNet、VGG、ResNet）中，随着层数由浅入深，特征图形状的典型演变趋势是？',
        options: [{ key: 'A', text: '高宽空间尺寸逐步缩小，通道数逐步增多（语义越来越抽象）' }, { key: 'B', text: '高宽越来越大，通道数减到 1' }, { key: 'C', text: '高宽与通道数始终不变' }, { key: 'D', text: '通道数必须永远等于 3' }],
        answer: 'A',
        causes: { B: '与典型编码器特征提取趋势相反', C: '不缩小空间计算量极大且难以扩大感受野', D: '只有输入 RGB 图才是 3 通道' },
        explanation: '缩小高宽降低计算并扩大感受野，增加通道则用来容纳更丰富的语义类别模式。',
      },
      {
        id: 'lec_k35_2', concept: 'K35', conceptName: '特征图', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '如果一个卷积层的 `out_channels=16`，那么它对单张输入图片会输出多少张二维特征图？',
        options: [{ key: 'A', text: '16 张' }, { key: 'B', text: '1 张' }, { key: 'C', text: '等于输入通道数' }, { key: 'D', text: '16 × 输入通道数' }],
        answer: 'A',
        causes: { B: '每个输出通道对应一张特征图', C: '输出特征图数由 out_channels 决定', D: '各输入通道卷积后会求和汇入对应输出通道' },
        explanation: '输出通道数就是该层卷积核组数，每组产生 1 张二维特征图。',
      },
    ],
  },
  K36: {
    id: 'K36',
    name: '池化',
    chapter: 6,
    summary: '池化（汇聚层）对局部窗口取最大值（MaxPool）或平均值（AvgPool），无任何可学习参数，用于降低空间分辨率并增强对微小位移的鲁棒性。',
    intuition: '把高清马赛克缩成缩略图：每个 2×2 小格里只挑最醒目的亮点（最大池化）或平均亮度（平均池化），图小了四分之三但轮廓依然清晰。',
    formulas: [
      { title: '2×2 最大池化与平均池化', latex: '\\text{MaxPool}:\\ \\max_{u,v \\in \\Omega} X_{u,v},\\qquad \\text{AvgPool}:\\ \\frac{1}{|\\Omega|}\\sum_{u,v \\in \\Omega} X_{u,v}', note: '池化在每个通道上独立进行，不改变通道数 C，且参数量为 0。' },
    ],
    keyPoints: [
      '最大池化擅长保留最显著的纹理/边缘激活；平均池化更平滑（LeNet 经典版使用 `AvgPool2d`）。',
      '池化层不包含任何可训练权重，仅作确定性空间压缩。',
      '现代架构末尾常用全局平均池化（`AdaptiveAvgPool2d((1, 1))`）替代庞大全连接层，大幅减参。',
    ],
    code: {
      title: '最大池化与平均池化对比（通道数不变，高宽减半）',
      snippet: `import torch, torch.nn as nn

x = torch.tensor([[[[1., 3., 2., 0.],
                    [4., 6., 1., 2.],
                    [0., 2., 5., 1.],
                    [1., 1., 3., 4.]]]])   # (1, 1, 4, 4)

print("MaxPool2d(2,2):\n", nn.MaxPool2d(2, 2)(x))  # [[6, 2], [2, 5]]
print("AvgPool2d(2,2):\n", nn.AvgPool2d(2, 2)(x))  # [[3.5, 1.25], [1.0, 3.25]]`,
    },
    pitfalls: [
      '误以为池化层会像卷积层一样改变通道数（池化严格逐通道独立操作，通道数不变）。',
      'PyTorch `nn.MaxPool2d(2)` 默认 `stride=kernel_size=2`，与 `Conv2d` 默认 `stride=1` 不同！',
    ],
    referenceNote: '参考《动手学深度学习》6.5 汇聚层',
    exercises: [
      {
        id: 'lec_k36_1', concept: 'K36', conceptName: '池化', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '一个 `nn.MaxPool2d(kernel_size=2, stride=2)` 池化层包含多少个可学习权重参数？',
        options: [{ key: 'A', text: '0 个' }, { key: 'B', text: '4 个' }, { key: 'C', text: '与输入通道数相同' }, { key: 'D', text: '取决于输入图片大小' }],
        answer: 'A',
        causes: { B: '2×2 只是窗口尺寸，不是可学习权重', C: '池化层无权重', D: '池化层无权重' },
        explanation: '池化只做固定的取最大或求平均运算，没有任何待优化参数。',
      },
      {
        id: 'lec_k36_2', concept: 'K36', conceptName: '池化', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '形状为 (32, 6, 28, 28) 的特征图经过 `nn.AvgPool2d(kernel_size=2, stride=2)` 后输出形状是？',
        options: [{ key: 'A', text: '(32, 6, 14, 14)' }, { key: 'B', text: '(32, 3, 14, 14)' }, { key: 'C', text: '(16, 6, 14, 14)' }, { key: 'D', text: '(32, 6, 28, 28)' }],
        answer: 'A',
        causes: { B: '池化不改变通道数 6', C: '池化不改变批量大小 32', D: 'stride=2 会使高宽各减半' },
        explanation: 'N 与 C 保持不变，H 和 W 均变为 28 / 2 = 14。',
      },
    ],
  },
  K37: {
    id: 'K37',
    name: '展平',
    chapter: 6,
    summary: '展平层（Flatten）保留第 0 维批量大小不变，将后面所有空间与通道维度拉直为一维特征向量，是衔接卷积块与全连接分类头的桥梁。',
    intuition: '把一叠 16 张 5×5 的小卡片首尾相连排成一条长 400 的清单，交接给全连接层做最终综合判分。',
    formulas: [
      { title: '四维特征图展平规则', latex: '(N, C, H, W) \\xrightarrow{\\text{nn.Flatten()}} (N, C \\cdot H \\cdot W)', note: 'PyTorch `nn.Flatten()` 默认 `start_dim=1`，自动保护 batch 维不被压扁！' },
    ],
    keyPoints: [
      'LeNet 中卷积与池化末端输出 `(N, 16, 5, 5)`，经 `nn.Flatten()` 后变为 `(N, 400)`，再接入 `nn.Linear(400, 120)`。',
      '与 `torch.flatten(x)`（默认从 dim=0 全部压成 1D）不同，`nn.Flatten()` 默认从 dim=1 开始展平。',
      '展平本身是零参数、零计算的视图变形，但展平后接入的大全连接层往往贡献整网 80% 以上的参数量。',
    ],
    code: {
      title: 'nn.Flatten() 衔接卷积特征与全连接层',
      snippet: `import torch, torch.nn as nn

feat = torch.randn(32, 16, 5, 5)
flat = nn.Flatten()(feat)        # (32, 400)，保留 batch=32
logits = nn.Linear(400, 10)(flat) # (32, 10)
print(flat.shape, "->", logits.shape)`,
    },
    pitfalls: [
      '在 `forward` 里写错成 `torch.flatten(x)`（漏传 `start_dim=1`），把整个 batch 32 张图压成了一根超长向量！',
      '修改输入图像分辨率后忘记同步修改展平后 `nn.Linear` 的 `in_features`。',
    ],
    referenceNote: '参考《动手学深度学习》6.6 卷积神经网络（LeNet）',
    exercises: [
      {
        id: 'lec_k37_1', concept: 'K37', conceptName: '展平', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '在 LeNet 中，特征图 `(64, 16, 5, 5)` 经过 `nn.Flatten()` 后的输出形状是？',
        options: [{ key: 'A', text: '(64, 400)' }, { key: 'B', text: '(25600,)' }, { key: 'C', text: '(64, 16, 25)' }, { key: 'D', text: '(16, 1600)' }],
        answer: 'A',
        causes: { B: '那是把 batch 维也展平的错误结果', C: '只展平了后两维，未合并通道维 16', D: '错把 16 当成了 batch 维' },
        explanation: '保留 batch=64，合并 16×5×5 = 400，得到 (64, 400)。',
      },
      {
        id: 'lec_k37_2', concept: 'K37', conceptName: '展平', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '使用函数式 `torch.flatten(x, start_dim=1)` 时，为什么必须显式指定 `start_dim=1`？',
        options: [{ key: 'A', text: '因为 `torch.flatten` 默认从 dim=0 开始，不指定会把 batch 维度也合并掉' }, { key: 'B', text: '因为 dim=0 是颜色通道' }, { key: 'C', text: '不指定会触发内存泄漏' }, { key: 'D', text: '为了反转像素顺序' }],
        answer: 'A',
        causes: { B: 'dim=0 是 batch 维度', C: '不会泄漏但会引发维度崩溃', D: '不反转像素' },
        explanation: '注意区分 `nn.Flatten()`（默认 start_dim=1）与 `torch.flatten()`（默认 start_dim=0）。',
      },
    ],
  },
  K38: {
    id: 'K38',
    name: 'LeNet结构',
    chapter: 7,
    summary: 'LeNet-5 是现代卷积神经网络的开山鼻祖，由“两个卷积-激活-池化编码块 + 展平 + 三层全连接分类头”串联构成。',
    intuition: '前端两个卷积块负责“看图提取视觉特征”（28×28→14×14→10×10→5×5），后端三层全连接负责“综合特征判断它是哪一类”（400→120→84→10）。',
    formulas: [
      { title: 'D2L 官方 LeNet-5 逐层张量演进（输入 1×28×28）', latex: '1\\!\\times\\!28\\!\\times\\!28 \\xrightarrow{\\text{Conv5,p2}} 6\\!\\times\\!28\\!\\times\\!28 \\xrightarrow{\\text{Pool2}} 6\\!\\times\\!14\\!\\times\\!14 \\xrightarrow{\\text{Conv5}} 16\\!\\times\\!10\\!\\times\\!10 \\xrightarrow{\\text{Pool2}} 16\\!\\times\\!5\\!\\times\\!5 \\xrightarrow{\\text{Flat}} 400 \\to 120 \\to 84 \\to 10', note: '现代改良版可将原版 Sigmoid 替换为 ReLU、AvgPool 替换为 MaxPool 进一步提速提精度。' },
    ],
    keyPoints: [
      '整网总参数量仅约 6.17 万，却奠定了之后二十年 CNN “卷积编码器 + 分类头”的标准范式。',
      '第一层卷积 `padding=2` 专门补偿 28×28 输入（原版为 32×32），保住边界笔画信息。',
      '最后一层输出 10 维原始 Logits，直接送入 `nn.CrossEntropyLoss()` 训练。',
    ],
    code: {
      title: 'D2L zh-v2 官方 LeNet-5 PyTorch 实现',
      snippet: `import torch, torch.nn as nn

lenet = nn.Sequential(
    nn.Conv2d(1, 6, kernel_size=5, padding=2), nn.Sigmoid(),
    nn.AvgPool2d(kernel_size=2, stride=2),
    nn.Conv2d(6, 16, kernel_size=5), nn.Sigmoid(),
    nn.AvgPool2d(kernel_size=2, stride=2),
    nn.Flatten(),
    nn.Linear(16 * 5 * 5, 120), nn.Sigmoid(),
    nn.Linear(120, 84), nn.Sigmoid(),
    nn.Linear(84, 10)   # 10 类 logits，不加 Softmax
)
print("输出:", lenet(torch.randn(8, 1, 28, 28)).shape)  # (8, 10)`,
    },
    pitfalls: [
      '把最后一层 `nn.Linear(84, 10)` 后面多接了 `nn.Sigmoid()` 或 `nn.Softmax()`，影响交叉熵收敛。',
      '输入彩色 3 通道图片时忘了把第一层 `Conv2d(1, 6, ...)` 改成 `Conv2d(3, 6, ...)`。',
    ],
    referenceNote: '参考《动手学深度学习》第 2 版 6.6 卷积神经网络（LeNet）',
    exercises: [
      {
        id: 'lec_k38_1', concept: 'K38', conceptName: 'LeNet结构', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '在 D2L 的 LeNet 实现中，第一层 `nn.Conv2d(1, 6, kernel_size=5, padding=2)` 设置 `padding=2` 的主要目的是？',
        options: [{ key: 'A', text: '补偿 5×5 卷积核带来的尺寸缩减，使 28×28 输入经卷积后高宽保持 28×28' }, { key: 'B', text: '把输出通道数从 1 增加到 6' }, { key: 'C', text: '把输出尺寸减半' }, { key: 'D', text: '防止激活函数饱和' }],
        answer: 'A',
        causes: { B: '通道数由 out_channels=6 决定', C: '减半由池化层完成', D: 'padding 是空间几何操作' },
        explanation: '原论文输入为 32×32，Fashion-MNIST 为 28×28，两侧各补 2 像素恰好等效补足到 32×32 视角。',
      },
      {
        id: 'lec_k38_2', concept: 'K38', conceptName: 'LeNet结构', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: 'LeNet-5 整体架构可以概括为哪两大部分串联？',
        options: [{ key: 'A', text: '卷积编码器（2 个卷积+池化块） + 全连接密集分类块（3 层 Linear）' }, { key: 'B', text: '纯 5 层全连接层' }, { key: 'C', text: '单层卷积加线性回归' }, { key: 'D', text: '循环神经网络加池化' }],
        answer: 'A',
        causes: { B: '前端包含两个核心卷积池化块', C: '包含多层卷积与三层全连接', D: 'LeNet 是典型前馈 CNN' },
        explanation: '卷积块抽取空间层次特征，全连接块完成最终高维分类决策。',
      },
    ],
  },
  K39: {
    id: 'K39',
    name: '分类数据预处理',
    chapter: 7,
    summary: '图像分类预处理管道将原始图片统一尺寸、转为浮点张量、按训练集统计量标准化，并在训练期施加重采样/裁剪翻转等数据增强。',
    intuition: '做菜前先洗菜、切块、统一控水——把杂乱的原图规整成同一尺寸与数值分布，模型才能专注学习类别特征而不是被亮度和尺寸干扰。',
    formulas: [
      { title: '按通道标准化公式', latex: 'x_c\' = \\frac{x_c - \\mu_c}{\\sigma_c}', note: '切记：验证集和测试集必须使用“训练集算出的 μ 与 σ”，严禁泄露测试集统计量！' },
    ],
    keyPoints: [
      '训练集的 `transforms` 可加入 `RandomHorizontalFlip`、`RandomCrop` 等增强防过拟合；验证/测试集只能做确定性缩放与标准化。',
      '数据预处理必须在划分训练/验证集之后以训练集为准，防止“数据泄露（Data Leakage）”。',
      '用 `transforms.Compose([...])` 清晰串联全部预处理步骤。',
    ],
    code: {
      title: '训练集（含增强）与验证集标准预处理管道',
      snippet: `from torchvision import transforms

train_tf = transforms.Compose([
    transforms.RandomHorizontalFlip(p=0.5),
    transforms.ToTensor(),
    transforms.Normalize(mean=(0.5,), std=(0.5,)),
])
val_tf = transforms.Compose([
    transforms.ToTensor(),
    transforms.Normalize(mean=(0.5,), std=(0.5,)),  # 无随机增强！
])`,
    },
    pitfalls: [
      '把训练集带随机裁剪/翻转的 `train_tf` 错套在测试集上，导致每次测出来的准确率都不一样。',
      '在手写数字 MNIST 上盲目使用上下翻转/左右翻转（把 6 翻成 9、把 2 翻成反字，反而破坏语义！）。',
    ],
    referenceNote: '参考《动手学深度学习》13.1 图像增广 · torchvision.transforms',
    exercises: [
      {
        id: 'lec_k39_1', concept: 'K39', conceptName: '分类数据预处理', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '验证集与测试集做通道标准化时，应该使用哪里的均值 μ 和标准差 σ？',
        options: [{ key: 'A', text: '严格复用训练集计算出的 μ 和 σ，避免信息泄露并保持输入分布一致' }, { key: 'B', text: '用测试集自己重新统计 μ 和 σ' }, { key: 'C', text: '测试集不做标准化，直接输入 0~255' }, { key: 'D', text: '随机生成 μ 和 σ' }],
        answer: 'A',
        causes: { B: '使用测试集统计量构成数据泄露且单图推理时无法统计', C: '分布不一致会导致预测完全失准', D: '会破坏特征尺度' },
        explanation: '测试阶段必须模拟真实未知数据，严格沿用训练阶段固定的预处理参数。',
      },
      {
        id: 'lec_k39_2', concept: 'K39', conceptName: '分类数据预处理', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '以下哪种数据增强操作不适合直接用于手写数字识别（0–9）任务？',
        options: [{ key: 'A', text: '随机上下/左右翻转（会把 6 变成 9 或反转数字语义）' }, { key: 'B', text: '微小角度随机旋转（±10°）' }, { key: 'C', text: '轻微平移裁剪' }, { key: 'D', text: '归一化到 [0, 1]' }],
        answer: 'A',
        causes: { B: '小幅旋转符合真实书写习惯', C: '小幅平移不改变数字类别', D: '归一化是基础预处理' },
        explanation: '数据增强必须保持“类别标签不变性”，翻转对自然风景安全但会改变数字/文字语义。',
      },
    ],
  },
  K40: {
    id: 'K40',
    name: '模型训练',
    chapter: 7,
    summary: '完整的深度学习模型训练工程将设备调度、权重初始化、优化器/学习率调度、日志监控与最佳检查点（Checkpoint）保存整合为可复现闭环。',
    intuition: '带队跑马拉松：起跑前热身固定随机种子、中途每公里看配速（训练/验证曲线）、随时记录历史最佳成绩（保存最优权重）。',
    formulas: [
      { title: 'Xavier / Kaiming 初始化方差原则', latex: '\\text{Var}(W) = \\frac{2}{n_{\\text{in}} + n_{\\text{out}}} \\text{ (Xavier)},\\qquad \\text{Var}(W) = \\frac{2}{n_{\\text{in}}} \\text{ (Kaiming/ReLU)}', note: '合理初始化确保前向激活与反向梯度方差跨层稳定，不爆炸也不消失。' },
    ],
    keyPoints: [
      '固定随机种子（`torch.manual_seed`）确保实验可复现，方便对比消融改动。',
      '每轮保存验证集指标最优的 `model.state_dict()`，而不是盲目只留最后一轮可能已经过拟合的权重。',
      '先拿极小样本（如 1 个 batch）跑通“过拟合验证”，快速确认前向/反向/标签管线无低级 bug！',
    ],
    code: {
      title: '最佳模型 Checkpoint 保存与恢复',
      snippet: `import torch

best_acc = 0.0
# 每个 epoch 验证后：
if val_acc > best_acc:
    best_acc = val_acc
    torch.save(model.state_dict(), "best_lenet.pt")

# 加载推理：
model.load_state_dict(torch.load("best_lenet.pt", weights_only=True))
model.eval()`,
    },
    pitfalls: [
      '训练结束后只保存最后一个 epoch 的权重，错过了验证集精度最高的历史最佳检查点。',
      '直接 `torch.save(model)` 保存整对象而非 `state_dict()`，换目录/类名后无法反序列化。',
    ],
    referenceNote: '参考《动手学深度学习》6.6.2 LeNet 模型训练 · PyTorch 模型保存规范',
    exercises: [
      {
        id: 'lec_k40_1', concept: 'K40', conceptName: '模型训练', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '工程实战中，为什么刚写完新模型代码时推荐先用“单个小批量（如 32 个样本）”测试能否快速过拟合到损失趋近 0？',
        options: [{ key: 'A', text: '极速验证前向、损失、反向与参数更新链路无低级 Bug；若连 32 样本都记不住则必有代码问题' }, { key: 'B', text: '这样就能直接上线交付' }, { key: 'C', text: '可以省去收集数据集' }, { key: 'D', text: '能自动调出最优测试准确率' }],
        answer: 'A',
        causes: { B: '仅用于代码冒烟自检，不能用于上线', C: '正式训练仍需完整数据集', D: '过拟合小样本不代表泛化好' },
        explanation: '“单批过拟合自检”是深度学习调试黄金法则，几秒内即可排查标签错位、梯度未更新等致命错误。',
      },
      {
        id: 'lec_k40_2', concept: 'K40', conceptName: '模型训练', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: 'PyTorch 官方推荐保存训练好的模型参数时，应该保存什么？',
        options: [{ key: 'A', text: 'model.state_dict() 参数字典' }, { key: 'B', text: '只保存最后一个 batch 的输入张量' }, { key: 'C', text: '把权重打印成 txt 日志' }, { key: 'D', text: '只保存 loss 数值' }],
        answer: 'A',
        causes: { B: '输入不是模型权重', C: '丢失精度且难以加载', D: 'loss 不含权重参数' },
        explanation: '`state_dict()` 轻巧、与代码目录解耦且配合 `weights_only=True` 加载最安全。',
      },
    ],
  },
  K41: {
    id: 'K41',
    name: '验证与评估',
    chapter: 7,
    summary: '科学的模型评估必须在严格隔离的验证/测试集上关闭梯度与 Dropout，综合准确率、精确率、召回率、F1 与混淆矩阵全面衡量泛化能力。',
    intuition: '遇到 99% 是健康人、1% 是病人的体检数据，模型无脑全猜“健康”准确率也有 99%——所以只看 Accuracy 会被骗，必须看 Precision/Recall/F1！',
    formulas: [
      { title: '精确率、召回率与 F1 分数', latex: 'P = \\frac{TP}{TP + FP},\\qquad R = \\frac{TP}{TP + FN},\\qquad F_1 = \\frac{2PR}{P + R}', note: '类别不平衡时，宏平均 Macro-F1 比单一准确率更具说服力。' },
    ],
    keyPoints: [
      '三大铁律：① 切 `model.eval()`；② 包 `with torch.no_grad():`；③ 测试集仅在最终定稿时测一次。',
      '验证集用于选模型、调超参、早停；测试集只充当最终客观期末考，不参与任何决策。',
      '混淆矩阵（Confusion Matrix）一眼看穿“哪两类最容易互相认错”（如衬衫 vs T 恤）。',
    ],
    code: {
      title: '规范的 PyTorch 评估函数模板',
      snippet: `@torch.no_grad()
def evaluate_accuracy(model, loader, device):
    model.eval()
    correct, total = 0, 0
    for X, y in loader:
        X, y = X.to(device), y.to(device)
        preds = model(X).argmax(dim=1)
        correct += (preds == y).sum().item()
        total += y.size(0)
    return correct / max(total, 1)`,
    },
    pitfalls: [
      '类别极度不平衡时只汇报总体 Accuracy，掩盖了少数关键类别召回率为 0 的严重缺陷。',
      '评估函数末尾忘了把模型切回 `model.train()`，导致下一轮训练时 Dropout 和 BatchNorm 仍处于冻结状态！',
    ],
    referenceNote: '参考《动手学深度学习》3.6 & 6.6.2 模型评估',
    exercises: [
      {
        id: 'lec_k41_1', concept: 'K41', conceptName: '验证与评估', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '在 99% 负样本、1% 正样本的欺诈检测任务中，一个全预测为负的模型准确率达 99%，此时最能揭露其失效的指标是？',
        options: [{ key: 'A', text: '正类召回率 Recall（此时为 0）与 F1 分数' }, { key: 'B', text: '总体准确率 Accuracy' }, { key: 'C', text: '训练耗时' }, { key: 'D', text: '模型参数量' }],
        answer: 'A',
        causes: { B: 'Accuracy 在极度不平衡数据下具有极强欺骗性', C: '不反映分类质量', D: '不反映分类质量' },
        explanation: '全猜负类导致 TP=0，正类召回率与 F1 均为 0，一眼暴露模型毫无检测能力。',
      },
      {
        id: 'lec_k41_2', concept: 'K41', conceptName: '验证与评估', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '验证集（Validation Set）与测试集（Test Set）最本质的分工区别是？',
        options: [{ key: 'A', text: '验证集用于调参、选架构与早停；测试集严禁参与调参，仅用于最终无偏泛化评测' }, { key: 'B', text: '验证集用来做反向传播更新权重' }, { key: 'C', text: '两者可以完全混在一起重复调参' }, { key: 'D', text: '测试集不需要真实标签' }],
        answer: 'A',
        causes: { B: '只有训练集参与权重更新', C: '用测试集调参会导致泛化估计虚高', D: '评估测试集精度需要真实标签' },
        explanation: '保持测试集的“绝对纯净”是所有机器学习与深度学习实验可信的底线。',
      },
    ],
  },
  K42: {
    id: 'K42',
    name: '错误分析',
    chapter: 7,
    summary: '错误分析通过系统检视验证集上的错判样本与混淆矩阵，将改进方向精准定位到“数据质量、特征瓶颈、模型欠拟合或过拟合”，避免盲目炼丹。',
    intuition: '医生看病先看化验单（错题本）再开药：如果 80% 错题都是“衬衫认成外套”，就该针对性补这类样本或加深纹理特征，而不是瞎改学习率。',
    formulas: [
      { title: '误差分解视角（偏差 vs 方差）', latex: '\\text{总误差} = \\text{不可约噪声} + \\text{偏差}^2\\text{(欠拟合)} + \\text{方差}\\text{(过拟合)}', note: '高偏差先增容量/调特征；高方差先增数据/加正则。' },
    ],
    keyPoints: [
      '列出验证集上置信度最高却预测错误的 Top-K 样本（高置信错例），常能直接发现脏标签或数据分布缺口！',
      '用混淆矩阵找出最主要的类间混淆对，计算若彻底修复该类错误可带来的准确率上限提升。',
      '每次改动只变一个变量并保留对照实验记录（消融实验思维），用真实数据验证改进是否有效。',
    ],
    code: {
      title: '自动提取模型高置信度错判样本（Top-K Error Analysis）',
      snippet: `import torch

# 假设 logits 为 (N, C)，y 为 (N,)
probs = torch.softmax(logits, dim=1)
conf, preds = probs.max(dim=1)
wrong_mask = preds != y
wrong_idx = torch.where(wrong_mask)[0]
# 按错误样本的预测置信度从高到低排序，优先排查最“自信却错”的样本
order = conf[wrong_idx].argsort(descending=True)
top_wrong = wrong_idx[order[:10]]`,
    },
    pitfalls: [
      '不看具体错例和训练/验证曲线，凭感觉盲目堆叠更深网络或狂试学习率。',
      '针对“测试集”做错误分析并据此改模型（错误分析必须在“验证集”上进行！）。',
    ],
    referenceNote: '参考吴恩达《Machine Learning Yearning》& 深度学习错误分析最佳实践',
    exercises: [
      {
        id: 'lec_k42_1', concept: 'K42', conceptName: '错误分析', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '在 Fashion-MNIST 分类中做错误分析时，发现验证集错判样本中 65% 集中在“衬衫 vs T 恤/外套”混淆，此时最高效的改进策略是？',
        options: [{ key: 'A', text: '先检查该几类样本清晰度与局部纹理特征，针对性增强数据或改进特征提取层' }, { key: 'B', text: '把鞋类和包类的数据集全部删掉' }, { key: 'C', text: '直接在测试集上修改错判样本的标签' }, { key: 'D', text: '随机把 batch_size 改成 37' }],
        answer: 'A',
        causes: { B: '删掉其他类别会破坏 10 分类任务完整性', C: '严禁篡改测试集标签', D: '无依据乱改超参无法解决类间语义混淆' },
        explanation: '错误分析的价值在于把算力与数据投入集中在占比最高的误差来源上。',
      },
      {
        id: 'lec_k42_2', concept: 'K42', conceptName: '错误分析', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '排查“高置信度错判样本”（模型给出了 99% 信心却判错）时，经常能意外发现什么问题？',
        options: [{ key: 'A', text: '原始数据集中存在标注错误（脏标签）、截断图像或预处理 bug' }, { key: 'B', text: 'GPU 温度太低' }, { key: 'C', text: '说明模型已经 100% 收敛无需改进' }, { key: 'D', text: '说明激活函数选得完美' }],
        answer: 'A',
        causes: { B: '与硬件温度无关', C: '高置信错例恰恰暴露严重问题', D: '不能说明激活完美' },
        explanation: '高置信度错例往往指向数据标注错误或系统性特征盲区，是清洗数据最高效的抓手。',
      },
    ],
  },
}
