import type { ConceptLecture } from './courseLectures'

export const LECTURES_CH1_TO_4: Record<string, ConceptLecture> = {
  K01: {
    id: 'K01',
    name: '标量与向量',
    chapter: 1,
    summary: '标量是单一数值（0 阶张量），向量是有序数值列表（1 阶张量），是表达样本特征与模型权重的最基本语言。',
    intuition: '把一位学生的成绩单想象成向量：单科分数是标量，[数学, 英语, 物理] 组合成的有序数组就是三维特征向量。',
    formulas: [
      { title: '列向量与内积（点积）', latex: '\\mathbf{x} = [x_1, x_2, \\dots, x_d]^\\top \\in \\mathbb{R}^d,\\quad \\langle \\mathbf{x}, \\mathbf{w} \\rangle = \\mathbf{w}^\\top \\mathbf{x} = \\sum_{i=1}^{d} w_i x_i', note: '线性模型的加权打分本质上就是权重向量与特征向量的内积。' },
      { title: 'L₂ 欧氏范数（向量长度）', latex: '\\|\\mathbf{x}\\|_2 = \\sqrt{\\sum_{i=1}^{d} x_i^2}', note: '衡量向量大小，常用于 L2 正则化与距离计算。' },
    ],
    keyPoints: [
      '机器学习中默认向量为列向量，形状记作 d×1 或长度为 d 的一维数组。',
      '点积既表示加权求和，也反映两个向量的方向相似度（余弦相似度分子）。',
      'L1 范数强调绝对值之和（鼓励稀疏），L2 范数强调平方和开根（鼓励平滑小权重）。',
    ],
    code: {
      title: 'PyTorch 创建标量、向量与计算内积/范数',
      snippet: `import torch

s = torch.tensor(3.0)                      # 标量（0维）
x = torch.tensor([1.0, 2.0, 3.0])          # 特征向量
w = torch.tensor([0.5, -1.0, 2.0])         # 权重向量

dot_val = torch.dot(x, w)                  # 点积: 1*0.5 + 2*(-1) + 3*2 = 4.5
l2_norm = torch.norm(x, p=2)               # L2 范数: sqrt(14) ≈ 3.7417`,
    },
    pitfalls: [
      '混淆 `x * w`（逐元素乘积，输出仍为向量）与 `torch.dot(x, w)`（内积，输出为标量）。',
      '对整数类型向量直接调用 `torch.norm()` 会报错，必须使用浮点型 `float32`。',
    ],
    referenceNote: '参考《动手学深度学习》2.3 线性代数 · 标量、向量与范数',
    exercises: [
      {
        id: 'lec_k01_1', concept: 'K01', conceptName: '标量与向量', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '已知向量 x = [1, 2, -1]ᵀ 与 w = [3, 0, 2]ᵀ，它们的内积 wᵀx 等于多少？',
        formula: '\\mathbf{w}^\\top \\mathbf{x} = 3\\times 1 + 0\\times 2 + 2\\times (-1)',
        options: [{ key: 'A', text: '1' }, { key: 'B', text: '5' }, { key: 'C', text: '[3, 0, -2]' }, { key: 'D', text: '0' }],
        answer: 'A',
        causes: { B: '忽略了第三项的负号', C: '混淆了内积（标量）与逐元素乘法（向量）', D: '乘法累加计算有误' },
        explanation: '内积是对应元素相乘再求和：3×1 + 0×2 + 2×(-1) = 3 + 0 - 2 = 1。',
      },
      {
        id: 'lec_k01_2', concept: 'K01', conceptName: '标量与向量', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '在 PyTorch 中，若 x 和 w 为同长度一维浮点向量，以下哪种写法计算的是“逐元素相乘”而不是点积？',
        options: [{ key: 'A', text: 'x * w' }, { key: 'B', text: 'torch.dot(x, w)' }, { key: 'C', text: 'torch.sum(x * w)' }, { key: 'D', text: 'x @ w' }],
        answer: 'A',
        causes: { B: 'torch.dot 返回点积标量', C: '逐元素乘后求和正是点积', D: '一维向量的 @ 运算符等价于点积' },
        explanation: '`x * w` 执行 Hadamard 逐元素乘积，返回同形状向量；其余三项均返回内积标量。',
      },
    ],
  },
  K02: {
    id: 'K02',
    name: '矩阵乘法',
    chapter: 1,
    summary: '矩阵乘法将多个样本的线性变换打包成一次并行运算，是全连接层与批量前向传播的核心计算引擎。',
    intuition: '如果一个向量点积是在算“1 位学生的总分”，那矩阵乘法就是一次性算出“全班 64 位学生在 10 门课上的加权得分表”。',
    formulas: [
      { title: '矩阵乘法维度规则', latex: '\\mathbf{A} \\in \\mathbb{R}^{m \\times k},\\ \\mathbf{B} \\in \\mathbb{R}^{k \\times n} \\implies \\mathbf{C} = \\mathbf{A}\\mathbf{B} \\in \\mathbb{R}^{m \\times n}', note: '前矩阵的列数 k 必须等于后矩阵的行数 k，结果形状为 m × n。' },
      { title: '元素展开定义', latex: 'C_{ij} = \\sum_{t=1}^{k} A_{it} B_{tj}', note: '第 i 行与第 j 列做内积得到 C_{ij}。' },
    ],
    keyPoints: [
      '维度匹配口诀：“内同外留”——(m, k) × (k, n) → (m, n)。',
      '矩阵乘法一般不满足交换律（AB ≠ BA），转置满足 (AB)ᵀ = BᵀAᵀ。',
      'GPU 最擅长大规模矩阵乘（GEMM），批量训练正是通过矩阵乘法实现高吞吐加速。',
    ],
    code: {
      title: 'PyTorch 批量样本线性变换（X @ W + b）',
      snippet: `import torch

X = torch.randn(32, 784)   # 32 张展平后的图像样本
W = torch.randn(784, 128)  # 隐藏层权重矩阵
b = torch.zeros(128)       # 偏置向量

Z = X @ W + b              # 结果形状: (32, 128)，自动广播偏置 b
print(Z.shape)             # torch.Size([32, 128])`,
    },
    pitfalls: [
      '把 `A * B`（逐元素乘）误当作矩阵乘法，矩阵乘应使用 `A @ B` 或 `torch.matmul(A, B)`。',
      '忘记 PyTorch `nn.Linear(in_f, out_f)` 内部权重存储形状为 `(out_f, in_f)`，计算时执行的是 `X @ W.T + b`。',
    ],
    referenceNote: '参考《动手学深度学习》2.3 线性代数 · 矩阵与矩阵乘法',
    exercises: [
      {
        id: 'lec_k02_1', concept: 'K02', conceptName: '矩阵乘法', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '若批量输入矩阵 X 形状为 (64, 784)，权重矩阵 W 形状为 (784, 256)，则 X @ W 的输出形状为？',
        options: [{ key: 'A', text: '(64, 256)' }, { key: 'B', text: '(256, 64)' }, { key: 'C', text: '(784, 784)' }, { key: 'D', text: '无法相乘' }],
        answer: 'A',
        causes: { B: '颠倒了行与列的外维度顺序', C: '误保留了相消的内维度 784', D: '未识别内维度 784 已匹配' },
        explanation: '根据 (m, k) @ (k, n) = (m, n)，(64, 784) @ (784, 256) 得到 (64, 256)。',
      },
      {
        id: 'lec_k02_2', concept: 'K02', conceptName: '矩阵乘法', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '对于任意可乘矩阵 A 与 B，其乘积的转置 (AB)ᵀ 恒等于？',
        options: [{ key: 'A', text: 'Bᵀ Aᵀ' }, { key: 'B', text: 'Aᵀ Bᵀ' }, { key: 'C', text: 'AB' }, { key: 'D', text: 'Aᵀ + Bᵀ' }],
        answer: 'A',
        causes: { B: '忘记转置乘积时必须反转相乘顺序', C: '忽略了转置操作', D: '混淆了乘法与加法' },
        explanation: '穿脱原则：(AB)ᵀ = BᵀAᵀ，这在反向传播推导矩阵梯度转置时频繁使用。',
      },
    ],
  },
  K03: {
    id: 'K03',
    name: '导数',
    chapter: 1,
    summary: '导数刻画了函数输出随输入微小变化的瞬时变化率（切线斜率），是寻找损失函数下降方向的指南针。',
    intuition: '站在山坡上，导数就是脚下坡度的陡峭程度和朝向：正导数说明往右走是上坡，想下山就该往左（负导数方向）走。',
    formulas: [
      { title: '导数极限定义', latex: "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}", note: '当自变量改变微小量 h 时，因变量变化的比例。' },
      { title: '常用初等导数', latex: "\\frac{d}{dx}x^n = nx^{n-1},\\quad \\frac{d}{dx}e^x = e^x,\\quad \\frac{d}{dx}\\ln x = \\frac{1}{x}", note: '深度学习中幂函数、指数与对数求导最为高频。' },
    ],
    keyPoints: [
      '导数为正 → 函数递增；导数为负 → 函数递减；导数为 0 → 可能是极值点或鞍点。',
      '一阶泰勒近似 f(x + Δx) ≈ f(x) + f\'(x)Δx 是梯度下降保证局部下降的理论依据。',
      '激活函数在某点不可导（如 ReLU 在 x=0）时，深度学习框架会采用次梯度约定（通常取 0）。',
    ],
    code: {
      title: 'PyTorch 验证 f(x) = 3x² - 4x 在 x = 2 处的导数',
      snippet: `import torch

x = torch.tensor(2.0, requires_grad=True)
y = 3 * x ** 2 - 4 * x     # f'(x) = 6x - 4
y.backward()
print("x=2 处导数:", x.grad.item())  # 输出 8.0 (6*2 - 4)`,
    },
    pitfalls: [
      '导数为 0 不一定代表全局最小值，也可能是极大值点或高维空间中更常见的鞍点。',
      '数值差分 (f(x+h)-f(x))/h 仅用于梯度检验，实际训练采用精确的解析/自动微分。',
    ],
    referenceNote: '参考《动手学深度学习》2.4 微积分 · 导数与微分',
    exercises: [
      {
        id: 'lec_k03_1', concept: 'K03', conceptName: '导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '若当前参数 w 处损失函数的导数 dL/dw = +4.0（大于 0），为了使损失 L 减小，参数 w 应该如何调整？',
        options: [{ key: 'A', text: '减小 w（沿负导数方向移动）' }, { key: 'B', text: '增大 w（沿正导数方向移动）' }, { key: 'C', text: '保持 w 不变' }, { key: 'D', text: '将 w 直接置为 4.0' }],
        answer: 'A',
        causes: { B: '走反了方向，沿正导数会让损失继续上升', C: '导数非零说明尚未到达驻点', D: '混淆了参数值与导数值' },
        explanation: '导数为正说明 w 增大时 L 增大，因此要降低 L 必须朝反方向减小 w。',
      },
      {
        id: 'lec_k03_2', concept: 'K03', conceptName: '导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '函数 f(x) = (x - 3)² 的导函数 f\'(x) 在 x = 3 处的值是？',
        options: [{ key: 'A', text: '0' }, { key: 'B', text: '6' }, { key: 'C', text: '-6' }, { key: 'D', text: '1' }],
        answer: 'A',
        causes: { B: '展开求导时遗漏了常数项系数', C: '符号错误', D: '遗漏了平方项的幂次因子' },
        explanation: 'f\'(x) = 2(x - 3)，代入 x = 3 得 0，恰好对应抛物线最低点。',
      },
    ],
  },
  K04: {
    id: 'K04',
    name: '偏导数',
    chapter: 1,
    summary: '多变量函数中，固定其他所有变量不变、仅让某一个自变量变化时求得的导数称为偏导数。',
    intuition: '调奶茶甜度和冰度：固定冰度不变，只多加一点糖看口感变化，就是口感对甜度的偏导数。',
    formulas: [
      { title: '偏导数定义', latex: '\\frac{\\partial y}{\\partial x_i} = \\lim_{h \\to 0} \\frac{f(x_1,\\dots,x_i+h,\\dots,x_n) - f(x_1,\\dots,x_n)}{h}', note: '对 x_i 求偏导时，其余变量全部视作常数。' },
      { title: '线性损失对 w 与 b 的偏导示例', latex: 'L(w,b) = \\frac{1}{2}(wx+b-y)^2 \\implies \\frac{\\partial L}{\\partial w} = (wx+b-y)x,\\ \\frac{\\partial L}{\\partial b} = (wx+b-y)', note: '神经网络每个参数都需要独立的偏导数来决定各自更新量。' },
    ],
    keyPoints: [
      '神经网络动辄拥有数百万参数，每个参数的更新幅度都由损失对该参数的偏导决定。',
      '求偏导时把无关变量当作普通数字常数处理即可，运算法则与一元导数完全一致。',
      '所有偏导数按顺序排成向量，就构成了“梯度（K07）”。',
    ],
    code: {
      title: 'PyTorch 同时求多变量函数的各偏导数',
      snippet: `import torch

w = torch.tensor(2.0, requires_grad=True)
b = torch.tensor(1.0, requires_grad=True)
x, y = 3.0, 10.0

loss = 0.5 * (w * x + b - y) ** 2   # 预测 2*3+1=7，误差 -3
loss.backward()
print("∂L/∂w =", w.grad.item())      # (-3) * 3 = -9.0
print("∂L/∂b =", b.grad.item())      # (-3) * 1 = -3.0`,
    },
    pitfalls: [
      '误把非求导变量也一并求导，忘记在求偏导时其余变量视为常数。',
      '在多层网络中忽略某参数通过多条分支影响输出（如权重衰减项），漏加某条路径的偏导。',
    ],
    referenceNote: '参考《动手学深度学习》2.4.2 偏导数',
    exercises: [
      {
        id: 'lec_k04_1', concept: 'K04', conceptName: '偏导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '对于二元函数 f(x, y) = x²y + 3y，偏导数 ∂f/∂x 等于？',
        options: [{ key: 'A', text: '2xy' }, { key: 'B', text: '2xy + 3' }, { key: 'C', text: 'x² + 3' }, { key: 'D', text: '2x' }],
        answer: 'A',
        causes: { B: '误把常数项 3y 对 x 求出了 3', C: '求成了对 y 的偏导数 ∂f/∂y', D: '丢掉了作为常数系数的 y' },
        explanation: '对 x 求偏导时 y 看作常数：x²y 求导得 2xy，3y 作为常数求导为 0，故结果为 2xy。',
      },
      {
        id: 'lec_k04_2', concept: 'K04', conceptName: '偏导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '在损失函数 L = (wx + b - y)² 中，为什么 ∂L/∂w 与 ∂L/∂b 不同？',
        options: [{ key: 'A', text: '因为 w 乘以了输入 x，求偏导时会多出一个因子 x，而 b 的系数为 1' }, { key: 'B', text: '因为 b 是常数不可求导' }, { key: 'C', text: '因为偏导数只对权重有效' }, { key: 'D', text: '其实两者永远完全相等' }],
        answer: 'A',
        causes: { B: 'b 是可学习的模型参数，同样需要求偏导更新', C: '偏置同样参与梯度下降', D: '忽略了内部函数对 w 求导产生的系数 x' },
        explanation: '由链式法则，∂(wx+b)/∂w = x，而 ∂(wx+b)/∂b = 1，故 ∂L/∂w = 2(wx+b-y)x。',
      },
    ],
  },
  K05: {
    id: 'K05',
    name: '复合函数',
    chapter: 1,
    summary: '把一个函数的输出作为另一个函数的输入层层嵌套，就是复合函数；深度神经网络本质上就是一个超大型复合函数。',
    intuition: '工厂流水线：原料 x 先经工序 f 变成半成品 u，再经工序 g 变成成品 y = g(f(x))。深度网络就是把线性层和激活函数串成流水线。',
    formulas: [
      { title: '多层神经网络的复合函数表达', latex: '\\hat{y} = f_L\\Big(\\dots f_2\\big(f_1(\\mathbf{x}; \\mathbf{W}_1); \\mathbf{W}_2\\big) \\dots; \\mathbf{W}_L\\Big)', note: '每一层都是“线性变换 + 非线性激活”的子函数。' },
    ],
    keyPoints: [
      '若每层都是线性函数，无论复合多少层最终都等价于单层线性变换，因此必须穿插非线性激活函数。',
      '理解复合函数的内外层嵌套顺序，是正确应用链式法则（K06）和绘制计算图（K29）的前提。',
      '中间变量（如 z = Wx、h = φ(z)）的拆分让复杂复合函数变得模块化、可追踪。',
    ],
    code: {
      title: '用 nn.Sequential 直观组合多层复合函数',
      snippet: `import torch, torch.nn as nn

# y = Linear2(ReLU(Linear1(x)))
model = nn.Sequential(
    nn.Linear(4, 8),   # f1: R^4 -> R^8
    nn.ReLU(),         # f2: 非线性激活
    nn.Linear(8, 2),   # f3: R^8 -> R^2
)
out = model(torch.randn(5, 4))  # (5, 2)`,
    },
    pitfalls: [
      '在没有非线性激活的情况下盲目堆叠多个全连接层，误以为能提升表达能力（实际仍是线性函数）。',
      '求导时弄混复合函数的“外层函数”与“内层函数”。',
    ],
    referenceNote: '参考《动手学深度学习》4.1 多层感知机 · 从线性模型到复合函数',
    exercises: [
      {
        id: 'lec_k05_1', concept: 'K05', conceptName: '复合函数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '若 g(x) = W₂(W₁x) 中不插入任何非线性激活函数，这个两层复合网络等价于？',
        options: [{ key: 'A', text: '一个权重为 W = W₂W₁ 的单层线性变换' }, { key: 'B', text: '一个二次多项式曲面' }, { key: 'C', text: '卷积神经网络' }, { key: 'D', text: '无法进行前向计算' }],
        answer: 'A',
        causes: { B: '线性映射复合后次数不会升高', C: '线性全连接不会变成卷积', D: '矩阵结合律完全支持该计算' },
        explanation: '由矩阵结合律 W₂(W₁x) = (W₂W₁)x，线性函数的任意复合仍是线性函数。',
      },
      {
        id: 'lec_k05_2', concept: 'K05', conceptName: '复合函数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '对于复合函数 y = sin(3x² + 1)，若拆分为中间变量 u = 3x² + 1，则外层函数是？',
        options: [{ key: 'A', text: 'y = sin(u)' }, { key: 'B', text: 'u = 3x² + 1' }, { key: 'C', text: 'y = 3sin(x)' }, { key: 'D', text: 'y = x²' }],
        answer: 'A',
        causes: { B: '这是内层函数而非外层函数', C: '破坏了原复合结构', D: '仅取了内部多项式项' },
        explanation: '先算内层 u = 3x² + 1，再套外层正弦函数 y = sin(u)。',
      },
    ],
  },
  K06: {
    id: 'K06',
    name: '链式法则',
    chapter: 1,
    summary: '链式法则给出了复合函数的求导公式：整体变化率等于沿路径各层局部偏导的乘积（多路径时求和），是反向传播的数学基石。',
    intuition: '齿轮传动：A 转 1 圈带动 B 转 2 圈，B 转 1 圈带动 C 转 3 圈，那么 A 转 1 圈就能带动 C 转 2×3 = 6 圈。',
    formulas: [
      { title: '单路径链式法则', latex: '\\frac{dy}{dx} = \\frac{dy}{du} \\cdot \\frac{du}{dx}', note: '外层导数乘以内层导数，层层传递。' },
      { title: '多路径张量链式法则（反向传播通用式）', latex: '\\frac{\\partial Z}{\\partial X} = \\sum_k \\text{prod}\\left(\\frac{\\partial Z}{\\partial Y_k}, \\frac{\\partial Y_k}{\\partial X}\\right)', note: '当 X 通过多条路径影响 Z（如损失 L 与正则项 s）时，将各路径梯度相加。' },
    ],
    keyPoints: [
      '链式法则让我们只需会求每一简单层的局部导数，就能算出任意深网络的梯度。',
      '张量/矩阵形式下需注意维度匹配与转置（即教材中的 prod 运算符）。',
      '反向传播本质就是按从输出到输入的逆序高效复用链式法则中间结果。',
    ],
    code: {
      title: 'PyTorch 验证多路径链式法则',
      snippet: `import torch

x = torch.tensor(3.0, requires_grad=True)
y1 = x ** 2          # 路径 1: dy1/dx = 2x = 6
y2 = 4 * x           # 路径 2: dy2/dx = 4
z = y1 + y2          # 多路径汇合: dz/dx = 6 + 4 = 10
z.backward()
print("总梯度 dz/dx =", x.grad.item())  # 10.0`,
    },
    pitfalls: [
      '多路径汇合（分支结构/残差连接/正则项）时漏加其中一条路径的梯度。',
      '矩阵链式法则中直接相乘而不检查形状，忘记对权重矩阵做转置。',
    ],
    referenceNote: '已关联本机 RAG 教材原文溯源库《动手学深度学习：前向传播、反向传播和计算图》',
    exercises: [
      {
        id: 'lec_k06_1', concept: 'K06', conceptName: '链式法则', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '若标量损失 J 经由向量 o = W⁽²⁾h 依赖于 h（W⁽²⁾ ∈ ℝ^{q×h}），则 ∂J/∂h 为？',
        formula: '\\frac{\\partial J}{\\partial \\mathbf{h}} = {\\mathbf{W}^{(2)}}^\\top \\frac{\\partial J}{\\partial \\mathbf{o}}',
        options: [
          { key: 'A', text: 'W⁽²⁾ᵀ · (∂J/∂o)，维度为 h' },
          { key: 'B', text: 'W⁽²⁾ · (∂J/∂o)，维度为 q' },
          { key: 'C', text: '(∂J/∂o) · hᵀ，维度为 q×h' },
          { key: 'D', text: 'λ · h' },
        ],
        answer: 'A',
        causes: { B: '未转置导致维度 (q×h) 与 (q×1) 无法相乘', C: '这是 ∂J/∂W⁽²⁾ 而非 ∂J/∂h', D: '混淆了正则项导数' },
        explanation: 'W⁽²⁾ᵀ 形状为 h×q，乘以 q×1 的 ∂J/∂o 恰好得到与 h 同维度的梯度向量。',
        relatedSection: '反向传播',
      },
      {
        id: 'lec_k06_2', concept: 'K06', conceptName: '链式法则', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '若标量函数 f(X) 的输入 X 是 n×m 矩阵，那么梯度 ∂f/∂X 的形状必然是？',
        options: [{ key: 'A', text: 'n × m（与 X 同形）' }, { key: 'B', text: 'm × n' }, { key: 'C', text: '1 × 1' }, { key: 'D', text: 'n + m' }],
        answer: 'A',
        causes: { B: '将中间转置操作误当成最终梯度形状', C: '误以为标量输出对应标量梯度', D: '错误拼接维度' },
        explanation: '标量函数对任意张量 X 的梯度与 X 形状完全相同，便于直接执行 X ← X - η∇X。',
      },
    ],
  },
  K07: {
    id: 'K07',
    name: '梯度',
    chapter: 1,
    summary: '梯度是由多变量函数对所有自变量的偏导数组成的向量，它指向函数值增长最快的方向，其反方向即下降最快方向。',
    intuition: '在三维地形图上，梯度是指向“最陡上坡”的箭头；沿着负梯度走，每一步下降的高度最多。',
    formulas: [
      { title: '梯度向量定义', latex: '\\nabla_{\\mathbf{x}} f(\\mathbf{x}) = \\left[\\frac{\\partial f}{\\partial x_1}, \\frac{\\partial f}{\\partial x_2}, \\dots, \\frac{\\partial f}{\\partial x_d}\\right]^\\top', note: '梯度向量维度与输入参数向量 x 完全一致。' },
    ],
    keyPoints: [
      '梯度方向 = 局部函数值上升最快的方向；负梯度方向 = 局部下降最快的方向。',
      '梯度模长越大表示当前坡度越陡，若梯度过大可能引发梯度爆炸，过小则引发梯度消失。',
      '线性函数 f(x) = aᵀx 的梯度就是系数向量 a；二次型 xᵀAx（A 对称）的梯度是 2Ax。',
    ],
    code: {
      title: 'PyTorch 计算向量函数梯度 ∇f(x)',
      snippet: `import torch

x = torch.tensor([1.0, 2.0, 3.0], requires_grad=True)
y = torch.sum(x ** 2)     # f(x) = x1^2 + x2^2 + x3^2
y.backward()
print("梯度 ∇f(x) =", x.grad)  # tensor([2., 4., 6.])`,
    },
    pitfalls: [
      '误以为梯度指向函数“下降”最快的方向（实际指向“上升”最快，下降要加负号）。',
      '混淆“单个样本的梯度”与“一个小批量平均损失的梯度”。',
    ],
    referenceNote: '参考《动手学深度学习》2.4.3 梯度',
    exercises: [
      {
        id: 'lec_k07_1', concept: 'K07', conceptName: '梯度', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '函数 f(x₁, x₂) = x₁² + 2x₂² 在点 (1, 1) 处的梯度向量 ∇f(1, 1) 为？',
        options: [{ key: 'A', text: '[2, 4]ᵀ' }, { key: 'B', text: '[1, 2]ᵀ' }, { key: 'C', text: '[-2, -4]ᵀ' }, { key: 'D', text: '6' }],
        answer: 'A',
        causes: { B: '求导忘记乘以幂次 2', C: '求成了负梯度方向', D: '误将各偏导相加成了标量' },
        explanation: '∂f/∂x₁ = 2x₁ = 2，∂f/∂x₂ = 4x₂ = 4，组成梯度向量 [2, 4]ᵀ。',
      },
      {
        id: 'lec_k07_2', concept: 'K07', conceptName: '梯度', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '关于梯度的几何意义，以下说法正确的是？',
        options: [{ key: 'A', text: '梯度方向是函数值局部上升最快的方向，负梯度方向下降最快' }, { key: 'B', text: '梯度方向永远指向全局最小值' }, { key: 'C', text: '梯度是一个标量' }, { key: 'D', text: '梯度永远垂直于参数更新方向' }],
        answer: 'A',
        causes: { B: '梯度仅刻画局部变化率，不直接指向全局最优点', C: '梯度与参数同形状，不是标量', D: '梯度下降恰恰沿着负梯度方向更新' },
        explanation: '由方向导数性质，单位方向与梯度同向时上升最快，反向时下降最快。',
      },
    ],
  },
  K08: {
    id: 'K08',
    name: '张量',
    chapter: 2,
    summary: '张量（Tensor）是标量、向量和矩阵向任意维度的统一推广，是 PyTorch 中承载数据、权重和 GPU 并行计算的核心容器。',
    intuition: '0 维是数字（标量），1 维是列表（向量），2 维是表格（矩阵），3 维是彩色图片（C×H×W），4 维是一批彩色图片（N×C×H×W）——它们统称张量。',
    formulas: [
      { title: '图像批张量典型维度', latex: '\\mathcal{X} \\in \\mathbb{R}^{N \\times C \\times H \\times W}', note: 'N 批量大小、C 通道数、H 高度、W 宽度（PyTorch 默认 NCHW 格式）。' },
    ],
    keyPoints: [
      '张量核心三属性：`shape`（形状）、`dtype`（数据类型，训练常用 float32）、`device`（cpu 或 cuda）。',
      'PyTorch 张量与 NumPy ndarray 共享底层内存概念，但额外支持 GPU 加速与自动微分。',
      '不同设备上的张量不能直接运算，必须先 `.to(device)` 对齐到同一设备。',
    ],
    code: {
      title: 'PyTorch 张量创建与三大核心属性查看',
      snippet: `import torch

x = torch.randn(4, 3, 28, 28, dtype=torch.float32)
print("形状:", x.shape, "类型:", x.dtype, "设备:", x.device)
zeros = torch.zeros_like(x)   # 同形状全 0 张量`,
    },
    pitfalls: [
      '把 CPU 张量送入 GPU 上的模型，触发经典的 `Expected all tensors to be on the same device` 报错。',
      '混淆 `torch.tensor([1, 2])`（默认 int64）与浮点张量，导致后续求导失败。',
    ],
    referenceNote: '参考《动手学深度学习》2.1 数据操作 · PyTorch Tensor 文档',
    exercises: [
      {
        id: 'lec_k08_1', concept: 'K08', conceptName: '张量', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '在 PyTorch 中，一批包含 16 张 28×28 的单通道灰度图，其标准张量形状（NCHW）应为？',
        options: [{ key: 'A', text: '(16, 1, 28, 28)' }, { key: 'B', text: '(16, 28, 28, 1)' }, { key: 'C', text: '(1, 16, 28, 28)' }, { key: 'D', text: '(28, 28, 16)' }],
        answer: 'A',
        causes: { B: '这是 TensorFlow 常用的 NHWC 排布，不是 PyTorch 默认格式', C: '混淆了批量维 N 与通道维 C', D: '缺少通道维且顺序错误' },
        explanation: 'PyTorch 视觉模块统一采用 (Batch, Channels, Height, Width) 即 NCHW 排布。',
      },
      {
        id: 'lec_k08_2', concept: 'K08', conceptName: '张量', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '相比于普通 NumPy 数组，PyTorch Tensor 最关键的两个新增能力是？',
        options: [{ key: 'A', text: 'GPU 硬件加速与自动微分（Autograd）' }, { key: 'B', text: '只能存储整数与字符串' }, { key: 'C', text: '自动连接网页数据库' }, { key: 'D', text: '自动编写前端样式' }],
        answer: 'A',
        causes: { B: '张量主要针对数值浮点运算', C: '非张量功能', D: '非张量功能' },
        explanation: 'GPU 并行加速与自动构建计算图求梯度是深度学习框架张量的两大核心优势。',
      },
    ],
  },
  K09: {
    id: 'K09',
    name: '形状与索引',
    chapter: 2,
    summary: '张量的变形（reshape/view/permute）与切片索引决定了数据如何在不同网络层之间严丝合缝地对接。',
    intuition: '同一副 12 张扑克牌，既可以摆成 3×4，也可以摆成 2×6——总元素个数不变，只是换了视角（shape）。',
    formulas: [
      { title: '变形元素守恒律', latex: '\\prod_{i} d_i = \\prod_{j} d\'_j', note: '使用 reshape(-1, k) 时，-1 表示由框架自动推算该维度长度。' },
    ],
    keyPoints: [
      '`reshape` 兼容非连续内存，`view` 要求内存连续（非连续时需先 `.contiguous()`）。',
      '`unsqueeze(dim)` 插入长度为 1 的新维度（常用于给单张图片加 Batch 维）；`squeeze()` 去除长度为 1 的维度。',
      '切片如 `x[:, 0]` 会降维，而 `x[:, 0:1]` 保持维度不变，这对后续广播至关重要。',
    ],
    code: {
      title: '常用变形、增删维与切片操作',
      snippet: `import torch

x = torch.arange(12).reshape(3, 4)
flat = x.reshape(-1)          # (12,)
row0 = x[0, :]                # 第 0 行，形状 (4,)
batched = x.unsqueeze(0)      # 增加批维度 -> (1, 3, 4)
transposed = batched.permute(0, 2, 1)  # 交换后两维 -> (1, 4, 3)`,
    },
    pitfalls: [
      '用 `reshape` 代替 `transpose/permute` 交换维度：前者会打乱行列对应语义，交换轴必须用 `transpose/permute`！',
      '切片丢失维度导致后续广播出错（例如 `(N,)` 与 `(N, 1)` 相减会广播成 `(N, N)` 矩阵！）。',
    ],
    referenceNote: '参考《动手学深度学习》2.1 索引、切片与变形',
    exercises: [
      {
        id: 'lec_k09_1', concept: 'K09', conceptName: '形状与索引', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '有一张单通道图片张量 img，形状为 (1, 28, 28)，想送入要求 4D 输入的 Conv2d，最标准的做法是？',
        options: [{ key: 'A', text: 'img.unsqueeze(0) 变为 (1, 1, 28, 28)' }, { key: 'B', text: 'img.squeeze(0) 变为 (28, 28)' }, { key: 'C', text: 'img.T 变为 (28, 28, 1)' }, { key: 'D', text: 'img.reshape(-1)' }],
        answer: 'A',
        causes: { B: 'squeeze 会减少维度而不是增加 batch 维', C: '转置仍是 3D', D: '展平成 1D 无法送入卷积层' },
        explanation: '在第 0 维插入批量维 batch=1，得到 (1, 1, 28, 28) 即可匹配 NCHW 规范。',
      },
      {
        id: 'lec_k09_2', concept: 'K09', conceptName: '形状与索引', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '若要把形状为 (H, W, C) 的图像转为 (C, H, W) 且保持像素空间语义正确，应使用？',
        options: [{ key: 'A', text: 'x.permute(2, 0, 1)' }, { key: 'B', text: 'x.reshape(C, H, W)' }, { key: 'C', text: 'x.flatten()' }, { key: 'D', text: 'x.squeeze()' }],
        answer: 'A',
        causes: { B: '直接 reshape 会按内存顺序错位重排像素，彻底毁坏图像结构', C: 'flatten 会丢失三维空间结构', D: 'squeeze 不改变轴顺序' },
        explanation: '调整轴的排列顺序必须使用 `permute`（或 `transpose`），不能用 `reshape`。',
      },
    ],
  },
  K10: {
    id: 'K10',
    name: '广播',
    chapter: 2,
    summary: '广播机制允许形状不同的张量在不额外复制显存的前提下，按尾部对齐规则自动扩展维度并执行逐元素运算。',
    intuition: '给全班 32 人的 10 科成绩加上相同的“10 科加分项”，不需要把加分项手抄 32 遍，广播会自动对齐每一行。',
    formulas: [
      { title: '广播兼容判据（从右向左逐维检查）', latex: '\\text{dim}_A = \\text{dim}_B \\quad \\text{或} \\quad \\text{dim}_A = 1 \\quad \\text{或} \\quad \\text{dim}_B = 1', note: '缺失的高位维度视作 1；只要任一维度不相等且都不为 1 即报错。' },
    ],
    keyPoints: [
      '广播始终从最右侧（最后一个维度）开始对齐比较。',
      '典型应用：`Z = X @ W + b` 中 `(N, H)` 与 `(H,)` 自动广播偏置 `b`。',
      '广播属于零拷贝逻辑视图，非常省内存，但隐式广播也容易掩盖形状 bug！',
    ],
    code: {
      title: 'PyTorch 广播机制正反例演示',
      snippet: `import torch

A = torch.ones(3, 4)         # (3, 4)
b = torch.tensor([1, 2, 3, 4]) # (4,) -> 右对齐视作 (1, 4)
print((A + b).shape)         # (3, 4) 合法

# 经典踩坑: (3, 1) - (3,) 会广播成 (3, 3)！
y_hat = torch.tensor([[1.0], [2.0], [3.0]])
y = torch.tensor([1.0, 2.0, 3.0])
print((y_hat - y).shape)     # (3, 3) 意外膨胀！应先 y.reshape(y_hat.shape)`,
    },
    pitfalls: [
      '预测值 `(N, 1)` 与标签 `(N,)` 直接相减，静默广播成 `(N, N)` 矩阵，导致损失完全算错却不报错！',
      '忽略广播是从最右维对齐，误以为 `(3, 4)` 可以直接和 `(3,)` 相加（实际需先写成 `(3, 1)`）。',
    ],
    referenceNote: '参考《动手学深度学习》2.1.3 广播机制',
    exercises: [
      {
        id: 'lec_k10_1', concept: 'K10', conceptName: '广播', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '若张量 A 形状为 (32, 1)，张量 B 形状为 (32,)，在 PyTorch 中执行 A - B 会得到什么形状？',
        options: [{ key: 'A', text: '(32, 32)（发生意外二维广播）' }, { key: 'B', text: '(32, 1)' }, { key: 'C', text: '(32,)' }, { key: 'D', text: '直接抛出维度不匹配异常' }],
        answer: 'A',
        causes: { B: '忽略了 (32,) 右对齐变成 (1, 32)', C: '结果维度取两者最大值', D: '由于两个维度都有 1，不会报错反而静默出错' },
        explanation: 'A=(32,1) 与 B=(1,32) 广播后变成 (32,32)，这是深度学习中最隐蔽的高频 bug 之一！',
      },
      {
        id: 'lec_k10_2', concept: 'K10', conceptName: '广播', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '以下哪组张量形状无法直接广播相加？',
        options: [{ key: 'A', text: '(3, 4) 与 (3,)' }, { key: 'B', text: '(3, 4) 与 (4,)' }, { key: 'C', text: '(3, 4) 与 (3, 1)' }, { key: 'D', text: '(3, 4) 与 (1, 4)' }],
        answer: 'A',
        causes: { B: '右对齐 4=4 合法', C: '右维 4 与 1 合法', D: '左维 3 与 1 合法' },
        explanation: '(3, 4) 与 (3,) 从右对齐比较最后维 4 ≠ 3 且均不为 1，无法广播。',
      },
    ],
  },
  K11: {
    id: 'K11',
    name: '矩阵运算',
    chapter: 2,
    summary: '涵盖 PyTorch 中的矩阵转置、批量矩阵乘（bmm/matmul）、按轴归约求和/均值（sum/mean）与原地内存优化。',
    intuition: '在矩阵的世界里，`dim=0` 是“沿着行方向往下压扁（汇总各样本）”，`dim=1` 是“沿着列方向往右压扁（汇总各特征）”。',
    formulas: [
      { title: '按轴归约均值', latex: '\\mu_j = \\frac{1}{N}\\sum_{i=1}^{N} X_{ij} \\quad (\\text{dim}=0),\\qquad \\bar{x}_i = \\frac{1}{d}\\sum_{j=1}^{d} X_{ij} \\quad (\\text{dim}=1)', note: '指定 keepdim=True 可保留被压缩的轴为 1，方便直接广播归一化。' },
    ],
    keyPoints: [
      '`torch.mm` 仅限 2D 矩阵，`torch.bmm` 用于 3D 批量矩阵乘，`@` / `torch.matmul` 最通用。',
      '归约运算（`sum`/`mean`/`max`）加 `keepdim=True` 能极大避免广播形状陷阱。',
      '带下划线后缀的操作（如 `add_`）是原地操作，虽省内存但可能破坏自动求导所需中间值。',
    ],
    code: {
      title: '按轴归约 + keepdim 标准化与矩阵乘',
      snippet: `import torch

X = torch.randn(4, 3)
# 按列计算均值（每个特征跨 4 个样本求均值）
col_mean = X.mean(dim=0, keepdim=True)  # 形状 (1, 3)
X_centered = X - col_mean               # 安全广播，形状 (4, 3)

# 矩阵与自身转置相乘
gram = X @ X.T                          # 形状 (4, 4)`,
    },
    pitfalls: [
      '记反 `dim=0` 和 `dim=1`：记住“指定哪个 dim，哪个维度就被消掉（求和压扁）”。',
      '在需要求梯度的中间张量上误用原地操作 `x += 1` 触发 `inplace operation` 反向传播报错。',
    ],
    referenceNote: '参考《动手学深度学习》2.3.6 降维与非降维求和',
    exercises: [
      {
        id: 'lec_k11_1', concept: 'K11', conceptName: '矩阵运算', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '对于形状为 (8, 5) 的矩阵 X，执行 `X.sum(dim=1, keepdim=True)` 后输出形状是？',
        options: [{ key: 'A', text: '(8, 1)' }, { key: 'B', text: '(1, 5)' }, { key: 'C', text: '(8,)' }, { key: 'D', text: '(5,)' }],
        answer: 'A',
        causes: { B: '混淆了 dim=0 与 dim=1', C: '忽略了 keepdim=True 会保留维度 1', D: '既搞反了轴也忽略了 keepdim' },
        explanation: '对 dim=1 求和会把长度为 5 的列维压缩为 1，配合 keepdim=True 得到 (8, 1)。',
      },
      {
        id: 'lec_k11_2', concept: 'K11', conceptName: '矩阵运算', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '为什么在需要自动求导的神经网络前向计算中应尽量避免原地操作（如 `x.relu_()`）？',
        options: [{ key: 'A', text: '可能覆盖反向传播求梯度所需的原始前向中间值导致报错' }, { key: 'B', text: '原地操作不支持浮点数' }, { key: 'C', text: '原地操作速度比非原地慢 10 倍' }, { key: 'D', text: '原地操作会把张量移动到 CPU' }],
        answer: 'A',
        causes: { B: '原地操作支持浮点', C: '原地操作本身是为了省内存', D: '原地操作不改变设备' },
        explanation: 'Autograd 需要保留部分前向输入来计算导数，若被原地改写，PyTorch 会抛出版本冲突错误。',
      },
    ],
  },
  K12: {
    id: 'K12',
    name: '自动求导',
    chapter: 2,
    summary: 'PyTorch Autograd 在前向计算时动态记录计算图，调用 `.backward()` 后自动沿链式法则反推所有叶子参数的梯度。',
    intuition: '前向计算就像“边走边在地图上留下面包屑”，调用 `backward()` 就是沿着面包屑原路退回并自动结清每一段的梯度账单。',
    formulas: [
      { title: '标量目标触发反向求导', latex: 'L = f(\\theta) \\in \\mathbb{R} \\xrightarrow{\\text{L.backward()}} \\theta.\\text{grad} \\mathrel{+}= \\nabla_{\\theta} L', note: '注意是累加（+=）到 .grad 中，因此每步优化前需手动清零。' },
    ],
    keyPoints: [
      '只有设置 `requires_grad=True` 的浮点张量才会被追踪梯度（模型参数默认开启）。',
      '推理评估阶段必须包裹 `with torch.no_grad():`，既省显存又提速。',
      '`.detach()` 可将张量从计算图剥离，防止梯度继续向前传导。',
    ],
    code: {
      title: 'PyTorch Autograd 完整生命周期（追踪 → 反向 → 清零 → 无梯度推理）',
      snippet: `import torch

w = torch.tensor([2.0], requires_grad=True)
loss = (w * 3 - 10) ** 2    # (6 - 10)^2 = 16
loss.backward()
print("梯度:", w.grad)       # 2 * (-4) * 3 = -24.0

w.grad.zero_()              # 每次更新前务必清零梯度！
with torch.no_grad():       # 推理/参数更新时关闭计算图追踪
    pred = w * 3`,
    },
    pitfalls: [
      '忘记在每次迭代前调用 `optimizer.zero_grad()`，导致多轮梯度不断累加爆炸。',
      '对非标量张量直接调用 `.backward()`（必须先 `.sum()` / `.mean()` 转为标量，或传入 `gradient` 参数）。',
    ],
    referenceNote: '参考《动手学深度学习》2.5 自动微分 · PyTorch Autograd 官方文档',
    exercises: [
      {
        id: 'lec_k12_1', concept: 'K12', conceptName: '自动求导', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '在模型验证或测试阶段，为什么要使用 `with torch.no_grad():` 上下文管理器？',
        options: [{ key: 'A', text: '不构建前向计算图与缓存中间激活，大幅降低显存占用并加快推理' }, { key: 'B', text: '把模型所有权重清零' }, { key: 'C', text: '自动提升模型在测试集上的准确率' }, { key: 'D', text: '让代码只能在 CPU 运行' }],
        answer: 'A',
        causes: { B: 'no_grad 不改变任何权重值', C: '只省资源不改变前向输出数值', D: '同样适用于 GPU' },
        explanation: '推理无需反向传播，关闭梯度追踪后不再保存中间变量，显存和耗时显著下降。',
      },
      {
        id: 'lec_k12_2', concept: 'K12', conceptName: '自动求导', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '若连续执行两次 `loss.backward()` 且中间没有清零 `.grad`，参数 `w.grad` 会发生什么？',
        options: [{ key: 'A', text: '两次计算的梯度会被累加在一起' }, { key: 'B', text: '第二次会自动覆盖第一次的梯度' }, { key: 'C', text: '梯度变为 0' }, { key: 'D', text: '模型权重会被自动更新两次' }],
        answer: 'A',
        causes: { B: 'PyTorch 默认行为是累加而非覆盖', C: '不会自动清零', D: 'backward 只算梯度，不执行参数更新（step）' },
        explanation: 'PyTorch 梯度默认累加，方便做梯度累积；常规训练每步必须清零。',
      },
    ],
  },
  K13: {
    id: 'K13',
    name: '数据加载',
    chapter: 2,
    summary: 'PyTorch 通过 `Dataset`（定义单样本读取）与 `DataLoader`（批量打包、随机打乱与多进程预取）构建高效数据管道。',
    intuition: '`Dataset` 像仓库里的货架编号（按索引取 1 件货），`DataLoader` 像快递分拣车（打乱顺序、每 64 件打成一箱送到 GPU）。',
    formulas: [
      { title: '单轮 Epoch 迭代步数', latex: 'N_{\\text{steps}} = \\left\\lceil \\frac{N_{\\text{samples}}}{B} \\right\\rceil', note: '当 drop_last=True 时丢弃末尾不足批量大小 B 的尾批。' },
    ],
    keyPoints: [
      '自定义数据集只需继承 `Dataset` 并实现 `__len__` 与 `__getitem__` 两个方法。',
      '训练集 `DataLoader` 务必设置 `shuffle=True` 打破样本顺序相关性；验证/测试集设为 `shuffle=False`。',
      '合理设置 `batch_size` 与 `num_workers` 可避免 GPU 空等数据 I/O。',
    ],
    code: {
      title: 'TensorDataset 与 DataLoader 批量打乱读取',
      snippet: `import torch
from torch.utils.data import TensorDataset, DataLoader

X = torch.randn(100, 10)
y = torch.randint(0, 2, (100,))
dataset = TensorDataset(X, y)
loader = DataLoader(dataset, batch_size=32, shuffle=True)

for batch_X, batch_y in loader:
    print(batch_X.shape, batch_y.shape)  # 前3批 (32,10)，尾批 (4,10)`,
    },
    pitfalls: [
      '训练时忘记 `shuffle=True`，若数据按类别排序会导致梯度剧烈抖动、难以收敛。',
      '在 Windows 环境下开启 `num_workers > 0` 但未将主程序放在 `if __name__ == "__main__":` 中，引发多进程死循环报错。',
    ],
    referenceNote: '参考《动手学深度学习》3.3 & 3.5 图像数据集读取',
    exercises: [
      {
        id: 'lec_k13_1', concept: 'K13', conceptName: '数据加载', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '继承 PyTorch 的 `torch.utils.data.Dataset` 自定义数据集时，必须重写哪两个方法？',
        options: [{ key: 'A', text: '__len__ 和 __getitem__' }, { key: 'B', text: 'forward 和 backward' }, { key: 'C', text: 'train 和 eval' }, { key: 'D', text: 'fit 和 predict' }],
        answer: 'A',
        causes: { B: '这是 nn.Module 的方法', C: '这是模型模式切换方法', D: '这是 scikit-learn 风格接口' },
        explanation: '`__len__` 返回数据集总长度，`__getitem__(idx)` 按索引返回单条样本与标签。',
      },
      {
        id: 'lec_k13_2', concept: 'K13', conceptName: '数据加载', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '训练集 DataLoader 设置 `shuffle=True` 的核心目的是什么？',
        options: [{ key: 'A', text: '打乱样本顺序，避免小批量梯度因样本有序排列而产生偏差' }, { key: 'B', text: '把样本标签随机改成错误答案' }, { key: 'C', text: '减少数据集的总样本数量' }, { key: 'D', text: '把图像随机裁剪成不同尺寸' }],
        answer: 'A',
        causes: { B: 'shuffle 保持样本与对应标签成对移动，不会错配', C: '不改变总样本量', D: '图像裁剪属于 transforms 数据增强' },
        explanation: '随机打乱使每个小批量的梯度成为整体数据梯度的无偏估计，显著改善 SGD 收敛。',
      },
    ],
  },
  K14: {
    id: 'K14',
    name: '线性模型',
    chapter: 3,
    summary: '线性模型通过输入特征的仿射组合（加权求和加偏置）直接预测连续值，是所有神经网络全连接层的最简原型。',
    intuition: '估房价：房价 ≈ 面积×单价 + 房间数×权重 + 地段基础价（偏置），这就是一个典型的线性回归模型。',
    formulas: [
      { title: '单样本与批量矩阵形式', latex: '\\hat{y} = \\mathbf{w}^\\top \\mathbf{x} + b,\\qquad \\hat{\\mathbf{y}} = \\mathbf{X}\\mathbf{w} + b', note: '权重 w 控制各特征重要度，偏置 b 决定拟合超平面的平移截距。' },
    ],
    keyPoints: [
      '线性模型等价于“单层、无激活函数、输出维度为 1 的神经网络”。',
      '参数量极少、可解释性强（权重正负与大小直接体现特征贡献），但无法拟合非线性关系。',
      '在 PyTorch 中可直接用 `nn.Linear(in_features, 1)` 一行定义。',
    ],
    code: {
      title: 'PyTorch 定义并初始化线性回归模型',
      snippet: `import torch, torch.nn as nn

net = nn.Linear(2, 1)                # 输入 2 维特征，输出 1 维预测值
nn.init.normal_(net.weight, 0, 0.01) # 正态分布初始化权重
nn.init.zeros_(net.bias)             # 偏置初始化为 0

X = torch.randn(10, 2)
y_hat = net(X)                       # 形状 (10, 1)`,
    },
    pitfalls: [
      '忘记加偏置项 b，强迫拟合直线必须经过坐标原点，导致显著欠拟合。',
      '输入特征量纲差异巨大（如面积 100 vs 房龄 10000）未标准化，使优化等高线极度扁平难收敛。',
    ],
    referenceNote: '参考《动手学深度学习》3.1 线性回归',
    exercises: [
      {
        id: 'lec_k14_1', concept: 'K14', conceptName: '线性模型', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '使用 `nn.Linear(5, 1)` 构建线性回归模型，该层共有多少个可学习参数？',
        options: [{ key: 'A', text: '6 个（5 个权重 + 1 个偏置）' }, { key: 'B', text: '5 个' }, { key: 'C', text: '1 个' }, { key: 'D', text: '10 个' }],
        answer: 'A',
        causes: { B: '遗漏了偏置项 b', C: '忽略了 5 维输入权重', D: '参数量计算错误' },
        explanation: '默认 `bias=True`，权重矩阵 1×5 共 5 个参数，加 1 个标量偏置，共计 6 个参数。',
      },
      {
        id: 'lec_k14_2', concept: 'K14', conceptName: '线性模型', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '若去掉线性模型中的偏置项 b（即强制 b = 0），会带来什么几何约束？',
        options: [{ key: 'A', text: '拟合直线/超平面被迫必须经过原点' }, { key: 'B', text: '模型变成非线性模型' }, { key: 'C', text: '无法再使用均方误差训练' }, { key: 'D', text: '参数梯度恒为 0' }],
        answer: 'A',
        causes: { B: '去掉偏置依然是线性的', C: '依然可以用 MSE 训练', D: '权重仍有非零梯度' },
        explanation: '当 x = 0 时输出必为 0，即超平面被锁死在原点上，降低了拟合灵活性。',
      },
    ],
  },
  K15: {
    id: 'K15',
    name: '均方误差',
    chapter: 3,
    summary: '均方误差（MSE）度量回归任务中预测值与真实标签差值的平方平均，平滑可导且对大误差施加更强惩罚。',
    intuition: '预测差 1 分扣 1 分，差 10 分扣 100 分——平方会狠狠放大离谱的预测，逼迫模型优先修正大偏差。',
    formulas: [
      { title: '均方误差损失函数（MSE）', latex: 'L(\\mathbf{w}, b) = \\frac{1}{N} \\sum_{i=1}^{N} (\\hat{y}^{(i)} - y^{(i)})^2', note: '教材推导时常乘 1/2 以便求导消去系数 2，不影响最优点位置。' },
    ],
    keyPoints: [
      'MSE 是回归任务的默认损失函数；在假设噪声服从高斯分布时，最小化 MSE 等价于最大似然估计。',
      '因为有平方项，MSE 对异常离群点较敏感（含大量异常值时可考虑 L1 / Huber Loss）。',
      '分类任务一般不用 MSE，而使用交叉熵损失（K28），避免 Softmax/Sigmoid 饱和区梯度消失。',
    ],
    code: {
      title: 'PyTorch 计算均方误差（注意对齐形状！）',
      snippet: `import torch, torch.nn as nn

loss_fn = nn.MSELoss()
y_hat = torch.tensor([[2.5], [0.0], [2.0]])
y = torch.tensor([3.0, -0.5, 2.0]).reshape(y_hat.shape)  # 必须对齐形状！
print("MSE =", loss_fn(y_hat, y).item())  # ((0.25 + 0.25 + 0) / 3) = 0.1667`,
    },
    pitfalls: [
      '把 `(N, 1)` 的 `y_hat` 和 `(N,)` 的 `y` 直接传入 `nn.MSELoss()`，触发隐式广播算出错误数值！',
      '拿 MSE 直接训多分类概率，导致预测极错时梯度反而很小、收敛极慢。',
    ],
    referenceNote: '参考《动手学深度学习》3.1.1 损失函数',
    exercises: [
      {
        id: 'lec_k15_1', concept: 'K15', conceptName: '均方误差', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '若 2 个样本的预测值为 [2, 4]，真实值为 [1, 6]，则它们的均方误差 MSE 为？',
        options: [{ key: 'A', text: '2.5' }, { key: 'B', text: '5.0' }, { key: 'C', text: '1.5' }, { key: 'D', text: '0.5' }],
        answer: 'A',
        causes: { B: '忘记除以样本数 N=2', C: '计算成了平均绝对误差 MAE', D: '正负误差直接抵消了' },
        explanation: '((2-1)² + (4-6)²) / 2 = (1 + 4) / 2 = 2.5。',
      },
      {
        id: 'lec_k15_2', concept: 'K15', conceptName: '均方误差', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '为什么教材推导 MSE 梯度时经常写作 1/2 (ŷ - y)²，多乘一个 1/2 会改变最优参数吗？',
        options: [{ key: 'A', text: '不会改变最优点，仅为了求导时和幂次 2 抵消使表达式更简洁' }, { key: 'B', text: '会让最优权重缩小一半' }, { key: 'C', text: '会改变损失函数的凸性' }, { key: 'D', text: '会让训练精度下降 50%' }],
        answer: 'A',
        causes: { B: '正数倍缩放目标函数不改变极小值点位置', C: '正系数不改变凸性', D: '不影响最终收敛解' },
        explanation: '乘以正实数常数 1/2 不改变函数的单调性与极值点，只等价于学习率缩放。',
      },
    ],
  },
  K16: {
    id: 'K16',
    name: '学习率',
    chapter: 3,
    summary: '学习率 η 是控制每次沿负梯度方向迈出步幅大小的超参数，是深度学习调参中最核心的旋钮。',
    intuition: '蒙眼下山找谷底：步子迈太大（学习率过大）会一步跨到对面山坡来回震荡甚至越走越高；步子太小（学习率过小）天黑了都走不到山脚。',
    formulas: [
      { title: '学习率在参数更新中的作用', latex: '\\theta_{t+1} = \\theta_t - \\eta \\cdot \\nabla_{\\theta} L(\\theta_t)', note: '常见起点：SGD 约 0.01~0.1，Adam 约 1e-3~3e-4。' },
    ],
    keyPoints: [
      '学习率过大 → 损失剧烈震荡或直接变成 `NaN`（发散）；学习率过小 → 损失几乎不动或困在差局部解。',
      '实践常用学习率调度（Cosine Annealing / StepLR / Warmup）：前期大步探索，后期小步精调。',
      '批量大小增大时，通常需要相应调高学习率以保持有效更新幅度。',
    ],
    code: {
      title: 'PyTorch 配置优化器学习率与余弦退火调度',
      snippet: `import torch, torch.nn as nn

model = nn.Linear(10, 1)
optimizer = torch.optim.SGD(model.parameters(), lr=0.05)
scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=20)

# 每个 epoch 结束后调用 scheduler.step() 动态衰减学习率`,
    },
    pitfalls: [
      '训练出现 `loss = nan` 时第一反应怀疑代码，其实最常见原因就是学习率设得过大。',
      '不同优化器照搬同一个学习率（把 SGD 的 0.1 直接套给 Adam 往往直接爆炸）。',
    ],
    referenceNote: '参考《动手学深度学习》3.1 & 11.11 学习率调度器',
    exercises: [
      {
        id: 'lec_k16_1', concept: 'K16', conceptName: '学习率', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '若训练初期损失值迅速飙升并变成 `NaN`，最优先排查的措施是？',
        options: [{ key: 'A', text: '调小学习率（例如缩小 10 倍）并检查输入数据是否归一化' }, { key: 'B', text: '把学习率再增大 10 倍' }, { key: 'C', text: '增加训练轮数到 1000 轮' }, { key: 'D', text: '删除测试集' }],
        answer: 'A',
        causes: { B: '增大学习率会加剧发散', C: '发散后继续训练只会保持 NaN', D: '测试集不影响训练发散' },
        explanation: '步长过大导致参数越过谷底并指数级发散，降低学习率与梯度裁剪是首要排查手段。',
      },
      {
        id: 'lec_k16_2', concept: 'K16', conceptName: '学习率', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '在训练后期逐步衰减学习率（如余弦退火）的主要收益是什么？',
        options: [{ key: 'A', text: '前期快速逼近谷底区域，后期用更小步长稳定落入更优极小值' }, { key: 'B', text: '减少模型参数总量' }, { key: 'C', text: '跳过反向传播阶段' }, { key: 'D', text: '让测试集自动参与梯度下降' }],
        answer: 'A',
        causes: { B: '学习率不改变参数结构', C: '依然执行完整反向传播', D: '测试集严禁参与训练' },
        explanation: '后期小学习率可抑制小批量噪声引起的谷底震荡，提升收敛精度。',
      },
    ],
  },
  K17: {
    id: 'K17',
    name: '梯度下降',
    chapter: 3,
    summary: '梯度下降通过反复沿着当前损失函数梯度的反方向迭代微调参数，在无闭式解的复杂非凸模型中自动寻找低损失参数。',
    intuition: '在大雾笼罩的山谷里，看不见最低点在哪，但只要每走一步都顺着脚下最陡的下坡方向走，就能一步步接近谷底。',
    formulas: [
      { title: '批量梯度下降迭代式', latex: '\\theta \\leftarrow \\theta - \\eta \\cdot \\frac{1}{N}\\sum_{i=1}^{N} \\nabla_{\\theta} l_i(\\theta)', note: '每一步都沿负梯度方向更新，直到梯度趋近于 0 或验证损失不再下降。' },
    ],
    keyPoints: [
      '全量梯度下降（BGD）每次遍历全部样本，方向准但太慢；随机梯度下降（SGD）单样本太噪；小批量（Mini-batch）折中最优。',
      '动量（Momentum）与自适应优化器（Adam/AdamW）都是梯度下降的工程增强版。',
      '参数更新必须在 `torch.no_grad()` 下进行，避免把更新步骤本身也记录进计算图。',
    ],
    code: {
      title: '手写单步梯度下降 vs PyTorch SGD 优化器',
      snippet: `import torch

w = torch.tensor([5.0], requires_grad=True)
lr = 0.1
for step in range(3):
    loss = (w - 1.0) ** 2       # 极小值在 w=1
    loss.backward()
    with torch.no_grad():
        w -= lr * w.grad        # 沿负梯度更新
        w.grad.zero_()
    print(f"step {step+1}: w={w.item():.3f}")`,
    },
    pitfalls: [
      '更新参数时忘了包 `torch.no_grad()`，导致计算图无限拉长爆内存。',
      '误把 `w = w - lr * w.grad` 写成新建非叶子张量，导致下一步 `w.grad` 变成 `None`。',
    ],
    referenceNote: '参考《动手学深度学习》3.1.2 随机梯度下降',
    exercises: [
      {
        id: 'lec_k17_1', concept: 'K17', conceptName: '梯度下降', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '若当前参数 w = 3.0，梯度 ∂L/∂w = 2.0，学习率 η = 0.1，执行一步梯度下降后 w 变为？',
        formula: 'w_{\\text{new}} = 3.0 - 0.1 \\times 2.0',
        options: [{ key: 'A', text: '2.8' }, { key: 'B', text: '3.2' }, { key: 'C', text: '1.0' }, { key: 'D', text: '2.0' }],
        answer: 'A',
        causes: { B: '加反了符号，做成了梯度上升', C: '忘记乘以学习率 0.1', D: '直接把梯度当成新参数' },
        explanation: 'w_new = 3.0 - 0.1 × 2.0 = 2.8。',
      },
      {
        id: 'lec_k17_2', concept: 'K17', conceptName: '梯度下降', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '深度学习中为什么几乎从不使用解析闭式解（正规方程），而是普遍采用梯度下降？',
        options: [{ key: 'A', text: '深层非线性网络没有闭式解析解，且梯度下降能扩展到百万级参数与海量数据' }, { key: 'B', text: '因为梯度下降一定能在 1 步内求得全局最优' }, { key: 'C', text: '因为 PyTorch 不支持矩阵求逆' }, { key: 'D', text: '因为梯度下降不需要计算损失函数' }],
        answer: 'A',
        causes: { B: '梯度下降需要多步迭代', C: 'PyTorch 支持求逆但非线性模型本身无解析解', D: '梯度下降正是对损失函数求梯度' },
        explanation: '绝大多数深度学习模型是非凸、高维且无解析解的，迭代式梯度优化是最通用的解法。',
      },
    ],
  },
  K18: {
    id: 'K18',
    name: '小批量更新',
    chapter: 3,
    summary: '小批量随机梯度下降（Mini-batch SGD）每次抽取 B 个样本计算平均梯度并更新参数，兼顾 GPU 并行效率与良好泛化能力。',
    intuition: '做民意调查：问 1 个人偏差太大，问全国 14 亿人太耗时间，每次随机抽样 64~128 人既快又有代表性。',
    formulas: [
      { title: '小批量参数更新公式', latex: '\\theta \\leftarrow \\theta - \\frac{\\eta}{|\\mathcal{B}|} \\sum_{i \\in \\mathcal{B}} \\nabla_{\\theta} l_i(\\theta)', note: '除以批量大小 |B| 确保学习率不随 batch size 剧烈漂移。' },
    ],
    keyPoints: [
      '批量大小 B 常见取值 32 / 64 / 128 / 256（2 的幂次更契合 GPU 显存对齐）。',
      '适度的小批量梯度噪声反而有助于跳出尖锐局部极小值，带来更好的泛化性能。',
      '批量越大，前向保存的中间激活显存消耗近似线性增大，过大易触发 OOM。',
    ],
    code: {
      title: '小批量更新核心代码片段',
      snippet: `for X_batch, y_batch in train_loader:  # 每批 B=64 个样本
    optimizer.zero_grad()
    loss = loss_fn(model(X_batch), y_batch)  # 默认已按 batch 求平均
    loss.backward()
    optimizer.step()`,
    },
    pitfalls: [
      '自定义损失时用了 `sum` 而非 `mean`，导致换 `batch_size` 后梯度放大 B 倍、学习率瞬间失控。',
      '盲目把 `batch_size` 调太大，既爆显存又可能让模型陷入泛化更差的尖锐极小值。',
    ],
    referenceNote: '参考《动手学深度学习》3.1.2 & 11.5 小批量随机梯度下降',
    exercises: [
      {
        id: 'lec_k18_1', concept: 'K18', conceptName: '小批量更新', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '相比全量梯度下降（每次用全部 60,000 张图算一次梯度），小批量更新（如 batch_size=64）的主要优势是？',
        options: [{ key: 'A', text: '大幅降低单步显存与计算耗时，同一 epoch 内更新次数更多、收敛更快' }, { key: 'B', text: '完全消除梯度随机噪声' }, { key: 'C', text: '不需要反向传播' }, { key: 'D', text: '模型参数量减少为原来的 1/64' }],
        answer: 'A',
        causes: { B: '小批量保留了适度随机噪声', C: '每批仍需完整反向传播', D: 'batch_size 不改变模型参数量' },
        explanation: '小批量完美平衡了 GPU 矩阵并行吞吐与高频参数更新效率。',
      },
      {
        id: 'lec_k18_2', concept: 'K18', conceptName: '小批量更新', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '为什么小批量损失通常按批量大小求平均（mean）而不是直接求和（sum）？',
        options: [{ key: 'A', text: '使梯度量级独立于 batch_size，更改批量大小时学习率更稳定' }, { key: 'B', text: '因为求和不能求导' }, { key: 'C', text: '因为 PyTorch 不支持 sum' }, { key: 'D', text: '求平均会让损失变成整数' }],
        answer: 'A',
        causes: { B: '求和完全可导', C: '支持 reduction="sum"', D: '损失仍为浮点数' },
        explanation: '除以批量大小后梯度保持期望一致，不会因最后一个尾批样本数偏少而突然变小。',
      },
    ],
  },
  K19: {
    id: 'K19',
    name: '训练循环',
    chapter: 3,
    summary: 'PyTorch 标准训练循环由“清零梯度 → 前向算损失 → 反向算梯度 → 优化器更新”四步黄金节拍构成。',
    intuition: '就像学生刷题订正：清空旧草稿（zero_grad）→ 做题对答案（forward+loss）→ 找错因（backward）→ 改进方法（step）。',
    formulas: [
      { title: '标准训练迭代四步曲', latex: '\\text{zero\\_grad} \\longrightarrow \\hat{y}=f_\\theta(X),\\ L=l(\\hat{y},y) \\longrightarrow \\nabla_\\theta L \\longrightarrow \\theta \\leftarrow \\text{step}(\\theta, \\nabla_\\theta L)', note: '外层遍历 epoch（整轮数据集），内层遍历 DataLoader 提供的每个 mini-batch。' },
    ],
    keyPoints: [
      '训练前务必调用 `model.train()`，验证/测试前务必调用 `model.eval()` + `torch.no_grad()`。',
      '记录每个 epoch 的训练损失与验证指标，是诊断欠拟合与过拟合（K25）的直接依据。',
      '使用 `.item()` 提取标量损失进行累加统计，切勿直接把带计算图的 `loss` 张量存进列表导致内存泄漏！',
    ],
    code: {
      title: 'PyTorch 黄金四步标准训练循环模板',
      snippet: `for epoch in range(num_epochs):
    model.train()
    total_loss = 0.0
    for X, y in train_loader:
        X, y = X.to(device), y.to(device)
        optimizer.zero_grad()          # 1. 清零历史梯度
        y_hat = model(X)               # 2. 前向传播
        loss = loss_fn(y_hat, y)       #    计算损失
        loss.backward()                # 3. 反向传播计算梯度
        optimizer.step()               # 4. 更新模型参数
        total_loss += loss.item()      # 用 .item() 避免显存泄漏`,
    },
    pitfalls: [
      '把 `total_loss += loss` 漏写了 `.item()`，导致每个 batch 的整张计算图都被挂在内存里直至 OOM！',
      '忘记调用 `optimizer.step()`，结果损失跑了 100 轮纹丝不动。',
    ],
    referenceNote: '参考《动手学深度学习》3.3 线性回归简洁实现',
    exercises: [
      {
        id: 'lec_k19_1', concept: 'K19', conceptName: '训练循环', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '在 PyTorch 标准训练循环中，正确执行顺序是？',
        options: [
          { key: 'A', text: 'zero_grad() → 前向算 loss → loss.backward() → optimizer.step()' },
          { key: 'B', text: 'optimizer.step() → loss.backward() → zero_grad()' },
          { key: 'C', text: '前向算 loss → optimizer.step() → loss.backward()' },
          { key: 'D', text: 'loss.backward() → zero_grad() → optimizer.step()' },
        ],
        answer: 'A',
        causes: { B: '还没算梯度就更新参数是无效的', C: '顺序颠倒，更新时梯度为空或旧值', D: '刚算完梯度就被清零，step 什么也更新不了' },
        explanation: '必须先清空旧梯度，前向得损失，再反向算当前梯度，最后由优化器应用梯度更新参数。',
      },
      {
        id: 'lec_k19_2', concept: 'K19', conceptName: '训练循环', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '在累加打印训练损失时，为什么必须写 `total_loss += loss.item()` 而不是 `total_loss += loss`？',
        options: [{ key: 'A', text: '`.item()` 取出纯 Python 浮点数并断开计算图，防止历史计算图累积导致显存泄漏' }, { key: 'B', text: '`loss` 不能做加法' }, { key: 'C', text: '`.item()` 会把损失四舍五入为整数' }, { key: 'D', text: '不写 `.item()` 梯度会变 0' }],
        answer: 'A',
        causes: { B: '张量可以相加但会保留整张计算图', C: '返回标准 float，不会取整', D: '不会清零梯度，但会导致严重内存泄漏' },
        explanation: '直接累加张量会让 Python 持续引用历史所有 batch 的计算图节点，迅速耗尽显存。',
      },
    ],
  },
  K20: {
    id: 'K20',
    name: '全连接层',
    chapter: 4,
    summary: '全连接层（Dense / Linear）将输入向量的每个维度与输出向量的每个神经元两两相连，执行仿射变换 z = Wx + b。',
    intuition: '一场“全员投票会”：每个输出神经元都会听取上一层所有输入神经元的意见，再按各自权重汇总打分。',
    formulas: [
      { title: '全连接层仿射变换与参数量', latex: '\\mathbf{Z} = \\mathbf{X}\\mathbf{W}^\\top + \\mathbf{b},\\qquad \\text{Params} = d_{\\text{in}} \\times d_{\\text{out}} + d_{\\text{out}}', note: '输入维度高时全连接层参数量极易膨胀，这也是图像任务引入卷积层（K33）的原因。' },
    ],
    keyPoints: [
      'PyTorch 中 `nn.Linear(in_features, out_features)` 对输入张量的最后一个维度生效。',
      '全连接层适合特征汇总与最终分类头（如 LeNet 末尾的 400→120→84→10）。',
      '权重不能全部初始化为 0，否则同层所有神经元梯度完全相同（对称性无法打破）。',
    ],
    code: {
      title: 'PyTorch 全连接层与参数量统计',
      snippet: `import torch, torch.nn as nn

fc = nn.Linear(in_features=400, out_features=120)
print("权重形状:", fc.weight.shape)   # (120, 400)
print("偏置形状:", fc.bias.shape)     # (120,)
print("总参数量:", sum(p.numel() for p in fc.parameters()))  # 48,120`,
    },
    pitfalls: [
      '把全连接层的全部权重初始化为相同常数（如全 0），导致隐藏层退化成只有一个有效神经元。',
      '输入图像忘记先 `Flatten()` 展平，直接把 4D 张量送进 `nn.Linear` 引发维度不匹配。',
    ],
    referenceNote: '参考《动手学深度学习》4.1 多层感知机 · PyTorch nn.Linear',
    exercises: [
      {
        id: 'lec_k20_1', concept: 'K20', conceptName: '全连接层', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: 'LeNet 中第一层全连接层为 `nn.Linear(400, 120)`（含偏置），其参数总量为？',
        options: [{ key: 'A', text: '48,120' }, { key: 'B', text: '48,000' }, { key: 'C', text: '520' }, { key: 'D', text: '48,400' }],
        answer: 'A',
        causes: { B: '忘记加上 120 个偏置参数', C: '把乘法算成了加法', D: '错把输入维度 400 当成偏置数' },
        explanation: '参数量 = 400 × 120 + 120 = 48,120。',
      },
      {
        id: 'lec_k20_2', concept: 'K20', conceptName: '全连接层', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '为什么多层神经网络的全连接层权重不能全部初始化为 0？',
        options: [{ key: 'A', text: '同层所有神经元前向输出与反向梯度完全一致，对称性无法打破，退化为单个神经元' }, { key: 'B', text: '权重为 0 会导致程序语法报错' }, { key: 'C', text: '损失函数会变成负数' }, { key: 'D', text: '无法进行前向乘法' }],
        answer: 'A',
        causes: { B: '不会报错但网络学不到多样特征', C: '非负损失不会变负', D: '全 0 矩阵仍可做乘法' },
        explanation: '随机初始化（如 Xavier / Kaiming）打破对称性，让不同神经元分工学习不同特征。',
      },
    ],
  },
  K21: {
    id: 'K21',
    name: '激活函数',
    chapter: 4,
    summary: '激活函数对线性变换结果施加逐元素非线性映射，赋予神经网络拟合任意复杂非线性曲线与决策边界的能力。',
    intuition: '线性层只会画直线；加入激活函数就像给直尺装上铰链，能折出任意复杂的折线与曲面，把纠缠在一起的类别切分开。',
    formulas: [
      { title: '经典激活函数对比', latex: '\\text{ReLU}(z)=\\max(0,z),\\quad \\sigma(z)=\\frac{1}{1+e^{-z}},\\quad \\tanh(z)=\\frac{e^z-e^{-z}}{e^z+e^{-z}}', note: '深层隐藏层首选 ReLU/GELU；二分类输出概率可用 Sigmoid。' },
    ],
    keyPoints: [
      '没有非线性激活函数，再深的网络也只等价于单层线性变换。',
      'Sigmoid/Tanh 在绝对值较大处导数趋近 0（饱和区），深层堆叠极易触发梯度消失。',
      '激活函数逐元素作用，因此反向传播中采用按元素乘法 `⊙ φ\'(z)`（参见 K30）。',
    ],
    code: {
      title: '对比 ReLU、Sigmoid、Tanh 的输出与导数',
      snippet: `import torch, torch.nn.functional as F

z = torch.tensor([-3.0, 0.0, 3.0], requires_grad=True)
print("ReLU   :", F.relu(z).tolist())
print("Sigmoid:", torch.sigmoid(z).round(decimals=3).tolist())
print("Tanh   :", torch.tanh(z).round(decimals=3).tolist())`,
    },
    pitfalls: [
      '在回归任务最后一层误加 ReLU 或 Sigmoid，导致模型永远无法输出负值或超出 (0, 1) 的预测。',
      '在 `nn.CrossEntropyLoss` 之前多画蛇添足地加了一层 `nn.Softmax()`。',
    ],
    referenceNote: '参考《动手学深度学习》4.1.2 激活函数',
    exercises: [
      {
        id: 'lec_k21_1', concept: 'K21', conceptName: '激活函数', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '神经网络隐藏层必须引入非线性激活函数的根本原因是什么？',
        options: [{ key: 'A', text: '打破纯线性组合的坍缩，使深层网络具备拟合非线性复杂函数的能力' }, { key: 'B', text: '减少每层的输入维度' }, { key: 'C', text: '把浮点数转换为整数' }, { key: 'D', text: '取代损失函数计算误差' }],
        answer: 'A',
        causes: { B: '逐元素激活不改变张量维度', C: '输出仍为浮点数', D: '激活函数与损失函数职责不同' },
        explanation: '多个线性层直接复合仍是线性函数，非线性激活函数是深度学习表达能力的关键来源。',
      },
      {
        id: 'lec_k21_2', concept: 'K21', conceptName: '激活函数', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '在很深的网络中使用 Sigmoid 作为隐藏层激活函数，最突出的训练难题是？',
        options: [{ key: 'A', text: '导数最大值仅 0.25 且两端趋近于 0，多层连乘极易引发梯度消失' }, { key: 'B', text: '输出值会趋向无穷大' }, { key: 'C', text: '不可微分' }, { key: 'D', text: '只支持一维输入' }],
        answer: 'A',
        causes: { B: 'Sigmoid 输出严格有界于 (0, 1)', C: 'Sigmoid 处处光滑可导', D: '支持任意维张量逐元素计算' },
        explanation: 'σ\'(z) = σ(z)(1-σ(z)) ≤ 0.25，深层链式法则连乘后底层梯度迅速衰减为 0。',
      },
    ],
  },
  K22: {
    id: 'K22',
    name: 'ReLU',
    chapter: 4,
    summary: 'ReLU（修正线性单元）保留正数、将负数截断为 0，计算极快且在正区间导数恒为 1，极大缓解了深层网络梯度消失。',
    intuition: '像一个单向止回阀：正信号原封不动放行（梯度 100% 畅通回传），负信号直接归零关断。',
    formulas: [
      { title: 'ReLU 及其导数', latex: '\\text{ReLU}(z) = \\max(0, z),\\qquad \\text{ReLU}\'(z) = \\begin{cases} 1, & z > 0 \\\\ 0, & z < 0 \\end{cases}', note: '正半轴不饱和是 ReLU 取代 Sigmoid 成为现代网络默认激活的核心原因。' },
    ],
    keyPoints: [
      '计算仅需一次与 0 比较，无需昂贵的指数 `exp()` 运算，前向反向均极快。',
      '负半轴输出 0 带来自然稀疏激活；但如果学习率过大导致神经元恒落在负半轴，会出现“神经元死亡（Dead ReLU）”。',
      '缓解神经元死亡的常见改进：LeakyReLU、PReLU、GELU（Transformer 标配）。',
    ],
    code: {
      title: 'ReLU 激活与反向梯度验证',
      snippet: `import torch, torch.nn as nn

relu = nn.ReLU()
z = torch.tensor([-2.5, 0.5, 4.0], requires_grad=True)
h = relu(z)
h.sum().backward()
print("输出:", h.detach().tolist())   # [0.0, 0.5, 4.0]
print("梯度:", z.grad.tolist())       # [0.0, 1.0, 1.0]`,
    },
    pitfalls: [
      '学习率过大时大量神经元输出永久为 0（Dead ReLU），表现为训练损失卡死不动。',
      '初始化偏置或权重不当时配合 ReLU 导致初始激活全 0，建议使用 Kaiming（He）初始化。',
    ],
    referenceNote: '参考《动手学深度学习》4.1.2 ReLU 函数',
    exercises: [
      {
        id: 'lec_k22_1', concept: 'K22', conceptName: 'ReLU', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '输入向量 z = [-3.0, 0.0, 2.5] 经过 ReLU 后，输出与正元素处的导数分别为？',
        options: [{ key: 'A', text: '输出 [0.0, 0.0, 2.5]，正元素处导数为 1' }, { key: 'B', text: '输出 [3.0, 0.0, 2.5]，导数为 1' }, { key: 'C', text: '输出 [-3.0, 0.0, 2.5]，导数为 0.25' }, { key: 'D', text: '输出 [0.0, 0.0, 1.0]，导数为 0' }],
        answer: 'A',
        causes: { B: '混淆了 ReLU 与绝对值函数', C: '未截断负数且误用 Sigmoid 导数上界', D: '误以为正数会被截断为 1' },
        explanation: 'ReLU(z)=max(0, z)，负数归零、正数原样保留且斜率恒为 1。',
      },
      {
        id: 'lec_k22_2', concept: 'K22', conceptName: 'ReLU', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '什么是“ReLU 神经元死亡（Dead ReLU）”现象，常用什么激活函数缓解？',
        options: [{ key: 'A', text: '神经元输入恒小于 0 导致梯度恒为 0 无法更新；可用 LeakyReLU/GELU 缓解' }, { key: 'B', text: '输出值太大溢出了 float32；可用 Sigmoid 缓解' }, { key: 'C', text: '模型参数被删除了' }, { key: 'D', text: '只发生在测试集上' }],
        answer: 'A',
        causes: { B: '死亡是指恒输出 0 而非上溢', C: '参数仍在只是梯度一直为 0', D: '主要在训练期因大步长更新诱发' },
        explanation: 'LeakyReLU 在负半轴保留微小斜率（如 0.01），避免梯度彻底断流。',
      },
    ],
  },
  K23: {
    id: 'K23',
    name: '多层感知机',
    chapter: 4,
    summary: '多层感知机（MLP）在输入层与输出层之间加入一个或多个带非线性激活的隐藏层，是深度学习最经典的通用函数逼近器。',
    intuition: '隐藏层就像“自动特征工程师”：第一层把原始像素组合成边缘，第二层把边缘组合成部件，最后输出层轻松做出分类判断。',
    formulas: [
      { title: '单隐藏层 MLP 前向公式', latex: '\\mathbf{H} = \\phi(\\mathbf{X}\\mathbf{W}^{(1)} + \\mathbf{b}^{(1)}),\\qquad \\mathbf{O} = \\mathbf{H}\\mathbf{W}^{(2)} + \\mathbf{b}^{(2)}', note: '通用逼近定理表明：只要隐藏单元足够多，单隐藏层 MLP 即可逼近任意连续函数。' },
    ],
    keyPoints: [
      '深度（层数）与宽度（每层隐藏单元数）共同决定模型容量，深而窄通常比浅而宽更参数高效。',
      '相比卷积网络，MLP 对图像必须展平处理，丢失了二维空间局部结构且参数量庞大。',
      '现代架构（如 Transformer 的 FFN 块、CNN 的分类头）内部仍广泛嵌入 MLP。',
    ],
    code: {
      title: 'PyTorch 定义标准两层 MLP 分类器',
      snippet: `import torch.nn as nn

mlp = nn.Sequential(
    nn.Flatten(),             # (N, 1, 28, 28) -> (N, 784)
    nn.Linear(784, 256),
    nn.ReLU(),
    nn.Dropout(0.2),          # 防过拟合
    nn.Linear(256, 10),       # 输出 10 类别 logits
)`,
    },
    pitfalls: [
      '误以为隐藏单元越多越好，在数据量有限时盲目扩大隐藏层会迅速导致严重过拟合。',
      '忘记在输出层去掉激活函数（直接输出 logits 给 `CrossEntropyLoss`）。',
    ],
    referenceNote: '参考《动手学深度学习》4.1 & 4.3 多层感知机的简洁实现',
    exercises: [
      {
        id: 'lec_k23_1', concept: 'K23', conceptName: '多层感知机', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '在 `784 → 256 → 10` 的单隐藏层 MLP 中，隐藏层承担的核心作用是？',
        options: [{ key: 'A', text: '通过线性变换加非线性激活自动学习输入数据的高层特征表示' }, { key: 'B', text: '直接存储所有测试集标签' }, { key: 'C', text: '降低数据读取 I/O 速度' }, { key: 'D', text: '替代梯度下降优化器' }],
        answer: 'A',
        causes: { B: '模型不应死记测试标签', C: '与数据 I/O 无关', D: '隐藏层是模型结构而非优化器' },
        explanation: '隐藏层将原始低阶特征映射到线性可分或更易判别的高阶特征空间。',
      },
      {
        id: 'lec_k23_2', concept: 'K23', conceptName: '多层感知机', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '相比 CNN，直接用 MLP 处理高分辨率彩色图像（如 224×224×3）最大的局限性是？',
        options: [{ key: 'A', text: '展平后丢失二维空间邻域结构，且第一层权重参数量极其庞大易过拟合' }, { key: 'B', text: 'MLP 无法做多分类任务' }, { key: 'C', text: 'MLP 不能使用 ReLU' }, { key: 'D', text: 'MLP 无法用反向传播训练' }],
        answer: 'A',
        causes: { B: 'MLP 完全可以做多分类', C: 'MLP 常用 ReLU', D: '反向传播最初就是为 MLP 设计的' },
        explanation: '224×224×3 = 150,528 维输入接 1024 隐单元仅第一层就超 1.5 亿参数，且不具平移不变性。',
      },
    ],
  },
  K24: {
    id: 'K24',
    name: '前向传播',
    chapter: 4,
    summary: '前向传播按计算图顺序从输入层逐层计算并存储中间变量直至得到输出与目标函数值，既用于预测，也为反向传播准备中间值。',
    intuition: '顺流而下：输入数据 x 从山顶出发，依次经过每道关卡（线性乘、激活、损失、正则），最终汇成总损失 J。',
    formulas: [
      { title: '单隐藏层完整前向链路', latex: '\\mathbf{z} = \\mathbf{W}^{(1)}\\mathbf{x} \\to \\mathbf{h} = \\phi(\\mathbf{z}) \\to \\mathbf{o} = \\mathbf{W}^{(2)}\\mathbf{h} \\to L = l(\\mathbf{o}, y),\\ J = L + s', note: '训练时必须保留中间变量 z、h 等供反向传播复用。' },
    ],
    keyPoints: [
      '在 PyTorch 中继承 `nn.Module` 并实现 `forward(self, x)` 定义前向逻辑；调用模型请写 `model(x)` 而非 `model.forward(x)`。',
      '前向传播的每一步输出张量都会在训练模式下记录创建它的算子（`grad_fn`）。',
      '推理阶段只需前向传播，无需保存中间激活与执行反向传播。',
    ],
    code: {
      title: '自定义 nn.Module 的 forward 前向传播',
      snippet: `import torch, torch.nn as nn

class SimpleMLP(nn.Module):
    def __init__(self):
        super().__init__()
        self.fc1 = nn.Linear(10, 32)
        self.fc2 = nn.Linear(32, 3)

    def forward(self, x):
        h = torch.relu(self.fc1(x))  # 计算并缓存隐藏激活 h
        return self.fc2(h)           # 输出 logits`,
    },
    pitfalls: [
      '直接调用 `model.forward(x)` 而不是 `model(x)`，会跳过 PyTorch 注册的前向/反向钩子（Hooks）。',
      '在前向传播中混入不可微的 NumPy/Python 离散操作导致计算图断裂。',
    ],
    referenceNote: '参考《动手学深度学习》4.7 前向传播、反向传播和计算图',
    exercises: [
      {
        id: 'lec_k24_1', concept: 'K24', conceptName: '前向传播', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '在 PyTorch 中调用自定义模型 `net` 执行前向传播时，官方推荐写法是？',
        options: [{ key: 'A', text: 'net(x)' }, { key: 'B', text: 'net.forward(x)' }, { key: 'C', text: 'net.backward(x)' }, { key: 'D', text: 'net.step(x)' }],
        answer: 'A',
        causes: { B: '直接调 forward 会绕过 __call__ 中的 hooks 管理', C: 'backward 是反向传播', D: 'step 是优化器更新' },
        explanation: '`net(x)` 会通过 `__call__` 触发钩子机制后再调用 `forward(x)`。',
      },
      {
        id: 'lec_k24_2', concept: 'K24', conceptName: '前向传播', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '训练时的前向传播与纯预测（推理）时的前向传播最大的内存区别在于？',
        options: [{ key: 'A', text: '训练前向必须保留各层中间激活值直到反向传播结束' }, { key: 'B', text: '推理时不需要加载权重参数' }, { key: 'C', text: '训练前向不计算激活函数' }, { key: 'D', text: '两者显存占用完全相同' }],
        answer: 'A',
        causes: { B: '推理同样需要模型权重', C: '训练与推理执行相同的前向运算', D: '训练显存通常远高于推理' },
        explanation: '反向传播计算梯度高度依赖前向中间变量（如 h、z），因此训练需要额外保存它们。',
      },
    ],
  },
  K25: {
    id: 'K25',
    name: '过拟合',
    chapter: 4,
    summary: '过拟合指模型过度“死记硬背”了训练集的噪声与细节，导致训练误差极低但验证/测试泛化误差显著恶化。',
    intuition: '只背会了模拟卷的答案顺序，模拟考 100 分，结果一换正式考卷只考 55 分——这就是典型的过拟合。',
    formulas: [
      { title: 'L₂ 权重衰减（正则化目标）', latex: 'J(\\mathbf{W}) = L(\\mathbf{W}) + \\frac{\\lambda}{2}\\|\\mathbf{W}\\|_F^2', note: '通过惩罚过大权重限制模型复杂度，在 PyTorch 优化器中对应 `weight_decay=λ`。' },
    ],
    keyPoints: [
      '判断信号：训练损失持续下降，但验证损失拐头上升（出现剪刀差）。',
      '四大经典抑制手段：① 扩充数据/数据增强；② 权重衰减（L2 正则）；③ Dropout 随机失活；④ 早停（Early Stopping）。',
      '相反，训练误差与验证误差都很高则是“欠拟合”，应增大模型容量或延长训练。',
    ],
    code: {
      title: 'PyTorch 中同时启用 Dropout 与 Weight Decay 防过拟合',
      snippet: `import torch, torch.nn as nn

net = nn.Sequential(
    nn.Linear(784, 256), nn.ReLU(),
    nn.Dropout(p=0.5),            # 训练期随机丢弃 50% 神经元，eval() 自动关闭
    nn.Linear(256, 10)
)
# weight_decay 即 L2 正则化超参数 λ
optimizer = torch.optim.AdamW(net.parameters(), lr=1e-3, weight_decay=1e-2)`,
    },
    pitfalls: [
      '验证/测试阶段忘记切 `model.eval()`，导致 Dropout 仍在随机丢弃神经元、测试准确率飘忽不定！',
      '用测试集反复调超参数，本质上是对测试集过拟合（应严格划分训练/验证/测试三集）。',
    ],
    referenceNote: '参考《动手学深度学习》4.4–4.6 模型选择、权重衰减与暂退法',
    exercises: [
      {
        id: 'lec_k25_1', concept: 'K25', conceptName: '过拟合', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '训练曲线显示：训练准确率已达 99.5%，但验证准确率停留在 72% 且验证损失持续上升，这属于？',
        options: [{ key: 'A', text: '过拟合（Overfitting）' }, { key: 'B', text: '欠拟合（Underfitting）' }, { key: 'C', text: '梯度消失' }, { key: 'D', text: '学习率过小' }],
        answer: 'A',
        causes: { B: '欠拟合表现为训练集准确率也很低', C: '梯度消失通常训练准确率也上不去', D: '学习率过小训练精度不会快速达到 99.5%' },
        explanation: '训练与验证表现拉大差距且验证损失回升，是过拟合最典型的诊断特征。',
      },
      {
        id: 'lec_k25_2', concept: 'K25', conceptName: '过拟合', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '使用 Dropout 层防止过拟合时，在评估模型测试准确率之前必须执行什么操作？',
        options: [{ key: 'A', text: '调用 model.eval() 关闭随机失活，使用完整确定性网络推理' }, { key: 'B', text: '将 Dropout 概率调到 0.9' }, { key: 'C', text: '手动删除所有权重' }, { key: 'D', text: '开启 shuffle=True' }],
        answer: 'A',
        causes: { B: '测试时不能随机丢弃神经元', C: '会毁掉已学权重', D: 'shuffle 与 Dropout 无关' },
        explanation: '`model.eval()` 会自动关闭 Dropout（以及固定 BatchNorm 统计量），保证推理结果稳定可靠。',
      },
    ],
  },
}
