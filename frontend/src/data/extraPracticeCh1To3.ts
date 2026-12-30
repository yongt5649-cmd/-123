import type { ConceptExtraPracticePack } from './codingChallenges'

export const EXTRA_PACK_CH1_TO_3: Record<string, ConceptExtraPracticePack> = {
  K01: {
    extraQuestions: [
      {
        id: 'ex_k01_3', concept: 'K01', conceptName: '标量与向量', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '向量 x = [3, -4]ᵀ 的 L₂ 欧氏范数 ||x||₂ 等于？',
        formula: '\\|\\mathbf{x}\\|_2 = \\sqrt{3^2 + (-4)^2}',
        options: [{ key: 'A', text: '5' }, { key: 'B', text: '7' }, { key: 'C', text: '25' }, { key: 'D', text: '1' }],
        answer: 'A',
        causes: { B: '算成了 L1 范数 |3| + |-4| = 7', C: '忘记开平方根', D: '误将分量直接相加' },
        explanation: 'L₂ 范数是各分量平方和开根号：√(9 + 16) = 5。',
      },
      {
        id: 'ex_k01_4', concept: 'K01', conceptName: '标量与向量', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '若两个非零向量的点积 xᵀy = 0，说明它们在几何上满足什么关系？',
        options: [{ key: 'A', text: '互相正交（夹角 90°）' }, { key: 'B', text: '方向完全一致（夹角 0°）' }, { key: 'C', text: '长度必然相等' }, { key: 'D', text: '方向完全相反（夹角 180°）' }],
        answer: 'A',
        causes: { B: '同向时点积取正最大值', C: '正交与向量长度无关', D: '反向时点积为负值' },
        explanation: '因为 xᵀy = ||x||·||y||·cosθ，点积为 0 即 cosθ = 0，两向量垂直正交。',
      },
      {
        id: 'ex_k01_5', concept: 'K01', conceptName: '标量与向量', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '在深度学习中，对权重向量施加 L₁ 范数正则化相比 L₂ 范数最显著的特点是？',
        options: [{ key: 'A', text: '更容易产生稀疏权重（大量不重要权重精确变为 0）' }, { key: 'B', text: '处处光滑可导' }, { key: 'C', text: '输出一定大于 L₂ 范数的平方' }, { key: 'D', text: '只能用于一维标量' }],
        answer: 'A',
        causes: { B: 'L1 在 0 点不可导', C: '大小取决于分量是否小于 1', D: 'L1 适用于任意维向量与张量' },
        explanation: 'L₁ 范数等高线为菱形，极易与损失等高线在坐标轴处相交，从而诱导稀疏解。',
      },
    ],
    coding: {
      id: 'code_k01', title: '手写向量点积、L1/L2 范数与余弦相似度', difficulty: '基础',
      prompt: '给定两个三维浮点向量 x 和 y，请使用 PyTorch 计算并打印：① 点积 dot_val；② x 的 L2 范数 norm_x；③ 两向量的余弦相似度 cos_sim = dot(x,y) / (||x||₂·||y||₂)。',
      expectedOutput: 'dot_val = 11.0, norm_x ≈ 3.7417, cos_sim ≈ 0.9608',
      starterCode: `import torch

x = torch.tensor([1.0, 2.0, 3.0])
y = torch.tensor([2.0, 3.0, 1.0])

# TODO 1: 计算点积 dot_val
dot_val = None

# TODO 2: 计算 x 和 y 的 L2 范数
norm_x = None
norm_y = None

# TODO 3: 计算余弦相似度 cos_sim
cos_sim = None

print(dot_val, norm_x, cos_sim)`,
      hint: '使用 torch.dot(x, y) 求点积，torch.norm(x, p=2)（或 torch.linalg.norm）求 L2 范数。',
      solutionCode: `import torch

x = torch.tensor([1.0, 2.0, 3.0])
y = torch.tensor([2.0, 3.0, 1.0])

dot_val = torch.dot(x, y)
norm_x = torch.norm(x, p=2)
norm_y = torch.norm(y, p=2)
cos_sim = dot_val / (norm_x * norm_y)

print(dot_val.item(), norm_x.item(), cos_sim.item())`,
      checks: [
        { label: '使用 torch.dot 或 @ 计算向量点积', pattern: '(torch\\.dot|@|sum\\s*\\()' },
        { label: '使用 torch.norm 或 linalg.norm 计算范数', pattern: '(torch\\.norm|linalg\\.norm|sqrt\\s*\\()' },
        { label: '完成余弦相似度归一化除法', pattern: '(cos_sim\\s*=\\s*(?!None\\b)[^\\n]+/|cosine_similarity\\s*\\()' },
      ],
    },
  },
  K02: {
    extraQuestions: [
      {
        id: 'ex_k02_3', concept: 'K02', conceptName: '矩阵乘法', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '若矩阵 A ∈ ℝ^{3×4}、B ∈ ℝ^{4×2}，计算 C = AB 需要执行多少次标量乘法？',
        options: [{ key: 'A', text: '24 次（3 × 4 × 2）' }, { key: 'B', text: '6 次（3 × 2）' }, { key: 'C', text: '12 次（3 × 4）' }, { key: 'D', text: '9 次（3 + 4 + 2）' }],
        answer: 'A',
        causes: { B: '那是输出元素个数，每个元素需做 4 次乘法', C: '遗漏了输出列数 2', D: '乘法次数应为三维连乘' },
        explanation: '输出有 3×2=6 个元素，每个元素由长度为 4 的内积算出，共 3×4×2=24 次乘法。',
      },
      {
        id: 'ex_k02_4', concept: 'K02', conceptName: '矩阵乘法', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '在 PyTorch 中，对于三维批矩阵 A(16, 4, 5) 和 B(16, 5, 3)，执行批量矩阵乘法最标准的写法是？',
        options: [{ key: 'A', text: 'torch.bmm(A, B) 或 A @ B，输出 (16, 4, 3)' }, { key: 'B', text: 'torch.mm(A, B)' }, { key: 'C', text: 'A * B' }, { key: 'D', text: 'torch.dot(A, B)' }],
        answer: 'A',
        causes: { B: 'torch.mm 仅支持二维矩阵', C: '* 是逐元素乘且此处形状不兼容', D: 'torch.dot 仅支持一维向量' },
        explanation: '`bmm` 或 `@` 会对第 0 维的 16 个样本分别执行 (4,5)×(5,3) 矩阵乘。',
      },
      {
        id: 'ex_k02_5', concept: 'K02', conceptName: '矩阵乘法', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '关于矩阵乘法 AB 与 BA 的关系，下列说法正确的是？',
        options: [{ key: 'A', text: '一般不满足交换律，甚至当 AB 有意义时 BA 的维度都可能无法相乘' }, { key: 'B', text: '任何两个矩阵总有 AB = BA' }, { key: 'C', text: '矩阵乘法也不满足结合律' }, { key: 'D', text: '只要 A、B 都是方阵就一定有 AB = BA' }],
        answer: 'A',
        causes: { B: '矩阵乘法一般不可交换', C: '矩阵乘法严格满足结合律 (AB)C = A(BC)', D: '方阵一般也不满足交换律' },
        explanation: '矩阵乘法满足结合律与分配律，但不满足交换律，写公式和代码时必须严守左右顺序。',
      },
    ],
    coding: {
      id: 'code_k02', title: '手写批量全连接前向变换 Z = X @ Wᵀ + b', difficulty: '基础',
      prompt: '模拟 `nn.Linear(784, 128)` 的底层矩阵运算：给定批量输入 X(32, 784)、权重 W(128, 784) 和偏置 b(128,)，请用矩阵乘法计算输出 Z，并断言其形状为 (32, 128)。',
      expectedOutput: 'Z.shape == torch.Size([32, 128])',
      starterCode: `import torch

X = torch.randn(32, 784)
W = torch.randn(128, 784)
b = torch.zeros(128)

# TODO: 对 W 转置后执行矩阵乘法并加上偏置 b
Z = None

assert Z is not None and Z.shape == (32, 128)
print("OK:", Z.shape)`,
      hint: '注意 W 形状是 (128, 784)，需要先用 W.T 转置为 (784, 128) 再与 X 相乘。',
      solutionCode: `import torch

X = torch.randn(32, 784)
W = torch.randn(128, 784)
b = torch.zeros(128)

Z = X @ W.T + b

assert Z.shape == (32, 128)
print("OK:", Z.shape)`,
      checks: [
        { label: '对权重 W 进行转置（W.T 或 W.t()）', pattern: 'W\\.(T|t\\(\\)|transpose)' },
        { label: '使用 @ 或 matmul 执行矩阵乘法', pattern: '(@|matmul|mm\\()' },
        { label: '加上偏置向量 b', pattern: '\\+\\s*b' },
      ],
    },
  },
  K03: {
    extraQuestions: [
      {
        id: 'ex_k03_3', concept: 'K03', conceptName: '导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '使用有限差分数值近似导数 [f(x+h) - f(x)] / h 时，步长 h 的选择需要注意什么？',
        options: [{ key: 'A', text: 'h 不能太大（截断误差大），也不能太小（浮点相减触发舍入精度丢失）' }, { key: 'B', text: 'h 越大越精确' }, { key: 'C', text: 'h 必须等于 0' }, { key: 'D', text: 'h 必须取整数' }],
        answer: 'A',
        causes: { B: 'h 太大偏离切线斜率', C: 'h=0 会导致除以 0 错误', D: '通常取 1e-4 到 1e-6 的小数' },
        explanation: '数值梯度检验常取中心差分 [f(x+h)-f(x-h)]/(2h) 且 h≈1e-5，兼顾截断误差与浮点精度。',
      },
      {
        id: 'ex_k03_4', concept: 'K03', conceptName: '导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '函数 f(x) = ln(x) 在 x = 2 处的切线斜率是？',
        options: [{ key: 'A', text: '0.5' }, { key: 'B', text: '2' }, { key: 'C', text: 'ln(2)' }, { key: 'D', text: '1' }],
        answer: 'A',
        causes: { B: '倒数算反了', C: '那是函数值而非导数值', D: '那是 x=1 处的导数' },
        explanation: '(ln x)\' = 1/x，代入 x = 2 得 1/2 = 0.5。',
      },
      {
        id: 'ex_k03_5', concept: 'K03', conceptName: '导数', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '函数 f(x) = x³ 在 x = 0 处导数 f\'(0) = 0，该点属于？',
        options: [{ key: 'A', text: '鞍点 / 拐点（既非极大值也非极小值）' }, { key: 'B', text: '全局最小值点' }, { key: 'C', text: '全局最大值点' }, { key: 'D', text: '不可导尖点' }],
        answer: 'A',
        causes: { B: 'x<0 时 x³<0，0 不是最小值', C: 'x>0 时 x³>0，0 不是最大值', D: '多项式处处光滑可导' },
        explanation: '一阶导数为 0 只是极值的必要条件而非充分条件，高维神经网络中鞍点远多于局部极小值。',
      },
    ],
    coding: {
      id: 'code_k03', title: '对比中心差分数值导数与 PyTorch 自动求导', difficulty: '基础',
      prompt: '对 f(x) = 3x² - 4x 在 x = 2.0 处，分别用①中心差分 (f(x+h)-f(x-h))/(2h)（取 h=1e-4）与②PyTorch `backward()` 计算导数，并验证两者误差小于 1e-4。',
      expectedOutput: '数值导数 ≈ 8.0, 自动求导 = 8.0',
      starterCode: `import torch

def f(x):
    return 3 * x ** 2 - 4 * x

# TODO 1: 用中心差分计算 x=2.0 处的数值导数
h = 1e-4
num_grad = None

# TODO 2: 用 PyTorch requires_grad + backward 计算解析导数
x = torch.tensor(2.0, requires_grad=True)
y = f(x)
# 调用 backward()

print("数值导数:", num_grad, "自动求导:", x.grad)`,
      hint: '中心差分：(f(2.0 + h) - f(2.0 - h)) / (2 * h)；自动求导只需调用 y.backward()。',
      solutionCode: `import torch

def f(x):
    return 3 * x ** 2 - 4 * x

h = 1e-4
num_grad = (f(2.0 + h) - f(2.0 - h)) / (2 * h)

x = torch.tensor(2.0, requires_grad=True)
y = f(x)
y.backward()

assert abs(num_grad - x.grad.item()) < 1e-4
print("数值导数:", num_grad, "自动求导:", x.grad.item())`,
      checks: [
        { label: '实现中心差分数值导数公式', pattern: 'f\\([^)]*\\+\\s*h[^)]*\\)\\s*-\\s*f\\([^)]*-\\s*h[^)]*\\)' },
        { label: '调用 y.backward() 计算自动微分', pattern: 'y\\.backward\\s*\\(\\s*\\)' },
        { label: '访问 x.grad 读取导数结果', pattern: 'x\\.grad' },
      ],
    },
  },
  K04: {
    extraQuestions: [
      {
        id: 'ex_k04_3', concept: 'K04', conceptName: '偏导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '对于三元函数 f(x, y, z) = 2xy + yz²，偏导数 ∂f/∂y 等于？',
        options: [{ key: 'A', text: '2x + z²' }, { key: 'B', text: '2x + 2yz' }, { key: 'C', text: '2y + z²' }, { key: 'D', text: '2x' }],
        answer: 'A',
        causes: { B: '误把 z² 也对 z 求了导', C: '求偏导未消去 y', D: '漏掉了第二项 yz²' },
        explanation: '将 x、z 视作常数，2xy 对 y 求偏导得 2x，yz² 对 y 求偏导得 z²。',
      },
      {
        id: 'ex_k04_4', concept: 'K04', conceptName: '偏导数', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '在单样本损失 L(w₁, w₂) = (w₁x₁ + w₂x₂ - y)² 中，若输入特征 x₁ = 0，则 ∂L/∂w₁ 的值为？',
        options: [{ key: 'A', text: '0（该样本不更新权重 w₁）' }, { key: 'B', text: '2(w₂x₂ - y)' }, { key: 'C', text: '1' }, { key: 'D', text: '不确定，取决于 w₁' }],
        answer: 'A',
        causes: { B: '忘记乘以因子 x₁=0', C: '忽略特征为 0 的截断效应', D: '偏导公式含乘子 x₁，乘 0 恒为 0' },
        explanation: '∂L/∂w₁ = 2(w₁x₁ + w₂x₂ - y)·x₁，当 x₁=0 时该样本对 w₁ 无任何梯度贡献。',
      },
      {
        id: 'ex_k04_5', concept: 'K04', conceptName: '偏导数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '为什么对多变量标量损失 L(w, b) 调用一次 `L.backward()` 就能同时得到 ∂L/∂w 和 ∂L/∂b？',
        options: [{ key: 'A', text: '反向模式自动微分从标量 L 出发逆向一次遍历即可回填所有叶子变量的偏导' }, { key: 'B', text: '因为 w 和 b 必须相等' }, { key: 'C', text: '因为内部自动运行了两次完整前向传播' }, { key: 'D', text: '只计算了 ∂L/∂w，∂L/∂b 是复制过来的' }],
        answer: 'A',
        causes: { B: 'w 与 b 是独立参数', C: '无需重复前向', D: '各自独立按链式法则求得' },
        explanation: '反向微分特别适合“多输入、单标量输出”的深度学习损失函数。',
      },
    ],
    coding: {
      id: 'code_k04', title: '手算与 Autograd 双验证 L(w, b) 的偏导数', difficulty: '基础',
      prompt: '已知单样本误差 L(w, b) = 0.5 * (w*x + b - y)²，给定 x=3.0, y=10.0, w=2.0, b=1.0。请用 PyTorch 求出 w.grad 与 b.grad，并与手算偏导 (wx+b-y)*x、(wx+b-y) 比对验证。',
      expectedOutput: '∂L/∂w = -9.0, ∂L/∂b = -3.0',
      starterCode: `import torch

w = torch.tensor(2.0, requires_grad=True)
b = torch.tensor(1.0, requires_grad=True)
x, y = 3.0, 10.0

# TODO 1: 定义损失 L 并执行 backward()
L = None

# TODO 2: 手算偏导并与 w.grad, b.grad 比较
print("∂L/∂w =", w.grad, "∂L/∂b =", b.grad)`,
      hint: 'L = 0.5 * (w * x + b - y) ** 2，然后调用 L.backward()。',
      solutionCode: `import torch

w = torch.tensor(2.0, requires_grad=True)
b = torch.tensor(1.0, requires_grad=True)
x, y = 3.0, 10.0

L = 0.5 * (w * x + b - y) ** 2
L.backward()

err = 2.0 * x + 1.0 - y
assert abs(w.grad.item() - err * x) < 1e-6
assert abs(b.grad.item() - err) < 1e-6
print("∂L/∂w =", w.grad.item(), "∂L/∂b =", b.grad.item())`,
      checks: [
        { label: '构造平方误差 L = 0.5 * (w * x + b - y) ** 2', pattern: '\\(w\\s*\\*\\s*x\\s*\\+\\s*b\\s*-\\s*y\\)\\s*\\*\\*\\s*2' },
        { label: '调用 L.backward() 触发偏导计算', pattern: 'L\\.backward\\s*\\(\\s*\\)' },
        { label: '读取 w.grad 与 b.grad', pattern: 'w\\.grad[\\s\\S]*b\\.grad' },
      ],
    },
  },
  K05: {
    extraQuestions: [
      {
        id: 'ex_k05_3', concept: 'K05', conceptName: '复合函数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '在 `nn.Sequential(nn.Linear(10, 16), nn.ReLU(), nn.Linear(16, 4))` 中，输入 x 依次经过了几个子函数复合？',
        options: [{ key: 'A', text: '3 个（线性1 → ReLU → 线性2）' }, { key: 'B', text: '1 个' }, { key: 'C', text: '16 个' }, { key: 'D', text: '2 个（ReLU 不算函数）' }],
        answer: 'A',
        causes: { B: 'Sequential 按顺序串接多个子模块', C: '16 是中间特征维度而非函数个数', D: 'ReLU 是关键的非线性映射函数' },
        explanation: '每一层都是一个函数映射，Sequential 按书写顺序复合执行 f₃(f₂(f₁(x)))。',
      },
      {
        id: 'ex_k05_4', concept: 'K05', conceptName: '复合函数', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '已知 f(x) = 2x + 1，g(u) = u²，则复合函数 g(f(x)) 在 x = 2 处的函数值为？',
        options: [{ key: 'A', text: '25' }, { key: 'B', text: '9' }, { key: 'C', text: '10' }, { key: 'D', text: '5' }],
        answer: 'A',
        causes: { B: '算成了反向复合 f(g(2)) = 2×4+1 = 9', C: '把平方算成了乘 2', D: '只算了内层 f(2) = 5' },
        explanation: '先算内层 f(2) = 2×2+1 = 5，再代入外层 g(5) = 5² = 25。',
      },
      {
        id: 'ex_k05_5', concept: 'K05', conceptName: '复合函数', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '将深度网络拆解成若干简单复合模块（如 Linear、Conv2d、ReLU）的工程最大好处是？',
        options: [{ key: 'A', text: '只需为每个基础算子编写一次前向与局部求导规则，即可任意自由组合' }, { key: 'B', text: '可以不用激活函数' }, { key: 'C', text: '可以彻底消除过拟合' }, { key: 'D', text: '所有层共享同一份权重矩阵' }],
        answer: 'A',
        causes: { B: '依然需要非线性激活', C: '模块化不自动消除过拟合', D: '各层拥有独立权重' },
        explanation: '模块化复合 + 链式法则正是 PyTorch `nn.Module` 乐高式搭积木的核心思想。',
      },
    ],
    coding: {
      id: 'code_k05', title: '用 nn.Sequential 搭建三层复合函数并验证形状', difficulty: '基础',
      prompt: '使用 `nn.Sequential` 组合一个复合映射：输入 8 维 → `Linear(8, 16)` → `ReLU()` → `Linear(16, 4)` → `ReLU()` → `Linear(4, 2)`，对形状为 (10, 8) 的输入 X 前向计算并打印输出形状。',
      expectedOutput: 'torch.Size([10, 2])',
      starterCode: `import torch
import torch.nn as nn

# TODO: 用 nn.Sequential 组合 8 -> 16 -> 4 -> 2 的复合网络（含 ReLU）
net = None

X = torch.randn(10, 8)
out = net(X)
print(out.shape)`,
      hint: '依次传入 nn.Linear(8, 16), nn.ReLU(), nn.Linear(16, 4), nn.ReLU(), nn.Linear(4, 2)。',
      solutionCode: `import torch
import torch.nn as nn

net = nn.Sequential(
    nn.Linear(8, 16),
    nn.ReLU(),
    nn.Linear(16, 4),
    nn.ReLU(),
    nn.Linear(4, 2),
)

X = torch.randn(10, 8)
out = net(X)
assert out.shape == (10, 2)
print(out.shape)`,
      checks: [
        { label: '使用 nn.Sequential 组合网络', pattern: 'nn\\.Sequential\\s*\\(' },
        { label: '包含 8->16->4->2 三个线性层', pattern: 'nn\\.Linear\\s*\\(\\s*8\\s*,\\s*16\\s*\\)[\\s\\S]*nn\\.Linear\\s*\\(\\s*16\\s*,\\s*4\\s*\\)[\\s\\S]*nn\\.Linear\\s*\\(\\s*4\\s*,\\s*2\\s*\\)' },
        { label: '在隐藏层之间插入非线性激活 nn.ReLU()', pattern: 'nn\\.ReLU\\s*\\(' },
      ],
    },
  },
  K06: {
    extraQuestions: [
      {
        id: 'ex_k06_3', concept: 'K06', conceptName: '链式法则', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '对于复合函数 y = (3x + 2)²，根据链式法则求得的导数 dy/dx 为？',
        options: [{ key: 'A', text: '6(3x + 2)' }, { key: 'B', text: '2(3x + 2)' }, { key: 'C', text: '3(3x + 2)' }, { key: 'D', text: '6x + 2' }],
        answer: 'A',
        causes: { B: '忘记乘以内层导数 3', C: '忘记外层平方导数系数 2', D: '展开求导常数项出错' },
        explanation: '外层求导 2(3x+2) 乘以内层导数 3，得 6(3x+2)。',
      },
      {
        id: 'ex_k06_4', concept: 'K06', conceptName: '链式法则', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '当参数 W 通过两条分支同时影响总损失 J = L(W) + s(W) 时，多分支链式法则给出？',
        options: [{ key: 'A', text: '∂J/∂W = ∂L/∂W + ∂s/∂W（分支梯度相加）' }, { key: 'B', text: '∂J/∂W = (∂L/∂W) · (∂s/∂W)' }, { key: 'C', text: '只保留 ∂L/∂W' }, { key: 'D', text: '取两条分支梯度的最小值' }],
        answer: 'A',
        causes: { B: '混淆了串联相乘与并联相加', C: '漏掉了正则化分支梯度', D: '梯度叠加不能取极值' },
        explanation: '计算图上同一起点分出多条路径汇入同一目标时，反向梯度遵循“路径内相乘、路径间相加”。',
      },
      {
        id: 'ex_k06_5', concept: 'K06', conceptName: '链式法则', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '教材反向传播公式里使用 `prod(∂Z/∂Y, ∂Y/∂X)` 运算符的用意是？',
        options: [{ key: 'A', text: '统一表达向量、矩阵与高维张量在必要转置后的链式相乘缩并' }, { key: 'B', text: '只表示两个标量相乘' }, { key: 'C', text: '表示求两个矩阵的并集' }, { key: 'D', text: '表示随机采样' }],
        answer: 'A',
        causes: { B: 'prod 专为高维张量推广而引入', C: '非集合运算', D: '确定性导数运算' },
        explanation: 'prod 屏蔽了不同阶张量换位、转置的繁琐记号，聚焦链式法则本质。',
      },
    ],
    coding: {
      id: 'code_k06', title: '代码验证多分支链式法则（数据损失 + L2 正则）', difficulty: '核心',
      prompt: '设 x=2.0, W=torch.tensor(3.0, requires_grad=True), λ=0.5。令主分支 L = (W*x - 4)²，正则分支 s = 0.5*λ*W²，总目标 J = L + s。请调用 J.backward() 并验证 W.grad 等于两分支导数之和 2*(W*x-4)*x + λ*W。',
      expectedOutput: 'W.grad = 9.5 (主分支 8.0 + 正则分支 1.5)',
      starterCode: `import torch

x = 2.0
lam = 0.5
W = torch.tensor(3.0, requires_grad=True)

# TODO 1: 定义主分支 L、正则分支 s 与总目标 J = L + s
L = None
s = None
J = None

# TODO 2: 反向传播并验证 W.grad
print("W.grad =", W.grad)`,
      hint: 'L = (W * x - 4) ** 2, s = 0.5 * lam * W ** 2, J = L + s, J.backward()。',
      solutionCode: `import torch

x = 2.0
lam = 0.5
W = torch.tensor(3.0, requires_grad=True)

L = (W * x - 4) ** 2
s = 0.5 * lam * (W ** 2)
J = L + s
J.backward()

manual = 2 * (3.0 * x - 4) * x + lam * 3.0
assert abs(W.grad.item() - manual) < 1e-6
print("W.grad =", W.grad.item(), "手算 =", manual)`,
      checks: [
        { label: '分别定义数据损失 L 与正则项 s 并求和得 J', pattern: 'J\\s*=\\s*L\\s*\\+\\s*s' },
        { label: '调用 J.backward() 反传多分支梯度', pattern: 'J\\.backward\\s*\\(\\s*\\)' },
        { label: '读取并核对 W.grad', pattern: 'W\\.grad' },
      ],
    },
  },
  K07: {
    extraQuestions: [
      {
        id: 'ex_k07_3', concept: 'K07', conceptName: '梯度', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '对于二次型函数 y = 2 xᵀx（即 2 Σ x_i²），其梯度向量 ∇_x y 等于？',
        formula: '\\nabla_{\\mathbf{x}}(2\\mathbf{x}^\\top\\mathbf{x}) = 4\\mathbf{x}',
        options: [{ key: 'A', text: '4x' }, { key: 'B', text: '2x' }, { key: 'C', text: '4' }, { key: 'D', text: 'x²' }],
        answer: 'A',
        causes: { B: '忘记 x² 求导出来的系数 2', C: '梯度应是向量而非标量', D: '未降幂求导' },
        explanation: 'D2L 经典例题：每个分量 2x_i² 求偏导得 4x_i，合起来即 4x。',
      },
      {
        id: 'ex_k07_4', concept: 'K07', conceptName: '梯度', chapter: 1, dimension: 'math', difficulty: '核心',
        prompt: '深层网络训练中出现“梯度爆炸”时，最常用的直接工程保护手段是？',
        options: [{ key: 'A', text: '梯度裁剪（torch.nn.utils.clip_grad_norm_）限制梯度总范数上限' }, { key: 'B', text: '把学习率放大 100 倍' }, { key: 'C', text: '删掉激活函数' }, { key: 'D', text: '关闭 zero_grad()' }],
        answer: 'A',
        causes: { B: '增大学习率会让爆炸更严重', C: '删掉激活函数模型退化为线性', D: '不清零梯度会持续累积加剧爆炸' },
        explanation: '当梯度范数超过阈值 θ 时按 θ/||g|| 缩放，保持方向不变但防止步长失控。',
      },
      {
        id: 'ex_k07_5', concept: 'K07', conceptName: '梯度', chapter: 1, dimension: 'math', difficulty: '基础',
        prompt: '函数 f(x) = aᵀx（a 为常向量）关于向量 x 的梯度 ∇_x f(x) 等于？',
        options: [{ key: 'A', text: 'a' }, { key: 'B', text: 'x' }, { key: 'C', text: '0' }, { key: 'D', text: 'aᵀx' }],
        answer: 'A',
        causes: { B: '对 x 求导应留系数 a 而非自变量 x', C: '线性项导数不为 0', D: '那是原标量函数值' },
        explanation: 'aᵀx = Σ a_i x_i，对每个 x_i 求偏导恰好是 a_i，故梯度为常向量 a。',
      },
    ],
    coding: {
      id: 'code_k07', title: '实现 D2L 经典向量梯度 y = 2 xᵀx 验证与梯度范数裁剪', difficulty: '基础',
      prompt: '创建向量 x = torch.tensor([1.0, 2.0, 3.0], requires_grad=True)，计算 y = 2 * torch.dot(x, x) 并反传，验证 x.grad == 4 * x；再计算梯度 L2 范数。',
      expectedOutput: 'x.grad = tensor([4., 8., 12.]), grad_norm ≈ 14.9666',
      starterCode: `import torch

x = torch.tensor([1.0, 2.0, 3.0], requires_grad=True)

# TODO 1: 定义 y = 2 * x^T x 并调用 backward()
y = None

# TODO 2: 验证梯度等于 4*x，并计算梯度的 L2 范数
grad_norm = None
print("梯度:", x.grad, "范数:", grad_norm)`,
      hint: '使用 y = 2 * torch.dot(x, x); y.backward(); grad_norm = torch.norm(x.grad)。',
      solutionCode: `import torch

x = torch.tensor([1.0, 2.0, 3.0], requires_grad=True)
y = 2 * torch.dot(x, x)
y.backward()

assert torch.allclose(x.grad, 4 * x)
grad_norm = torch.norm(x.grad)
print("梯度:", x.grad, "范数:", grad_norm.item())`,
      checks: [
        { label: '使用 torch.dot(x, x) 定义二次型 y', pattern: '2\\s*\\*\\s*(torch\\.dot\\(x,\\s*x\\)|\\(x\\s*\\*\\*\\s*2\\)\\.sum)' },
        { label: '调用 y.backward()', pattern: 'y\\.backward\\s*\\(\\s*\\)' },
        { label: '计算 x.grad 范数', pattern: 'norm\\s*\\(\\s*x\\.grad' },
      ],
    },
  },
  K08: {
    extraQuestions: [
      {
        id: 'ex_k08_3', concept: 'K08', conceptName: '张量', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '使用 `torch.tensor([1, 2, 3])` 创建张量时，PyTorch 默认推断的数据类型 `dtype` 是？',
        options: [{ key: 'A', text: 'torch.int64（长整型，不支持直接设 requires_grad=True）' }, { key: 'B', text: 'torch.float32' }, { key: 'C', text: 'torch.bool' }, { key: 'D', text: 'torch.float16' }],
        answer: 'A',
        causes: { B: '含小数点如 [1.0, 2.0] 才默认 float32', C: '仅布尔值默认 bool', D: 'float16 需显式指定' },
        explanation: '整数列表默认 int64；需要参与求导的权重与特征必须使用浮点类型 float32。',
      },
      {
        id: 'ex_k08_4', concept: 'K08', conceptName: '张量', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '如何编写设备无关代码，在有 NVIDIA GPU 时自动用 CUDA、无 GPU 时无缝回退到 CPU？',
        options: [{ key: 'A', text: 'device = torch.device("cuda" if torch.cuda.is_available() else "cpu")' }, { key: 'B', text: '直接写 .cuda() 即可在任何电脑运行' }, { key: 'C', text: 'torch.gpu_auto()' }, { key: 'D', text: '无需转移，CPU 张量可直接与 GPU 模型相乘' }],
        answer: 'A',
        causes: { B: '无 GPU 机器直接 .cuda() 会立刻报错崩溃', C: '无此 API', D: '跨设备运算会直接抛出 RuntimeError' },
        explanation: '通过 `torch.cuda.is_available()` 动态选择 device，再用 `.to(device)` 迁移模型与数据。',
      },
      {
        id: 'ex_k08_5', concept: 'K08', conceptName: '张量', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: 'CPU 上通过 `t = torch.from_numpy(arr)` 转换得到的张量与原 NumPy 数组之间是什么关系？',
        options: [{ key: 'A', text: '共享同一块底层内存，修改其中一个会同步影响另一个' }, { key: 'B', text: '完全深拷贝，互不影响' }, { key: 'C', text: '会自动移动到 GPU' }, { key: 'D', text: '原 NumPy 数组会被立即删除' }],
        answer: 'A',
        causes: { B: 'torch.tensor(arr) 才会复制数据，from_numpy 是零拷贝共享', C: '仍保留在 CPU', D: '两者共存于同一内存' },
        explanation: '零拷贝桥接极大加速数据读取，但原地修改时要注意可能引发意外联动。',
      },
    ],
    coding: {
      id: 'code_k08', title: '创建设备无关的图像批张量并核对属性', difficulty: '基础',
      prompt: '编写设备自适应代码 `device`，创建一个形状为 (8, 3, 32, 32)、类型为 `torch.float32` 的随机正态张量并迁移到 `device`，再创建同形状全 1 张量相加。',
      expectedOutput: 'shape=(8, 3, 32, 32), dtype=torch.float32',
      starterCode: `import torch

# TODO 1: 自动选择 cuda 或 cpu
device = None

# TODO 2: 创建 (8, 3, 32, 32) 的 float32 张量并放到 device 上
x = None

# TODO 3: 创建同形状全 1 张量并计算 y = x + ones
ones = None
y = None

print(y.shape, y.dtype, y.device)`,
      hint: '使用 torch.device("cuda" if torch.cuda.is_available() else "cpu") 和 torch.ones_like(x)。',
      solutionCode: `import torch

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
x = torch.randn(8, 3, 32, 32, dtype=torch.float32, device=device)
ones = torch.ones_like(x)
y = x + ones

print(y.shape, y.dtype, y.device)`,
      checks: [
        { label: '使用 torch.cuda.is_available() 自适应选择设备', pattern: 'torch\\.cuda\\.is_available\\s*\\(\\s*\\)' },
        { label: '创建 (8, 3, 32, 32) 浮点张量', pattern: 'randn\\s*\\(\\s*8\\s*,\\s*3\\s*,\\s*32\\s*,\\s*32' },
        { label: '使用 ones_like 或 ones 并完成相加', pattern: '(ones_like|torch\\.ones)[\\s\\S]*\\+' },
      ],
    },
  },
  K09: {
    extraQuestions: [
      {
        id: 'ex_k09_3', concept: 'K09', conceptName: '形状与索引', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '在 `x.reshape(-1, 4)` 中，参数 `-1` 的含义是什么？',
        options: [{ key: 'A', text: '由 PyTorch 根据总元素个数自动推断该维度的长度' }, { key: 'B', text: '删除最后一个元素' }, { key: 'C', text: '把张量倒序排列' }, { key: 'D', text: '把该维度设为负值' }],
        answer: 'A',
        causes: { B: '变形不增删元素', C: '不倒序元素', D: '维度长度不能为负' },
        explanation: '例如 12 个元素 `reshape(-1, 4)` 自动推断为 `(3, 4)`，每次变形最多只能出现一个 `-1`。',
      },
      {
        id: 'ex_k09_4', concept: 'K09', conceptName: '形状与索引', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '对转置后的非连续张量 `x.T` 调用 `.view(-1)` 时往往报错，正确的处理方式是？',
        options: [{ key: 'A', text: '改用 `.reshape(-1)` 或先调用 `.contiguous().view(-1)`' }, { key: 'B', text: '调用 `.squeeze()`' }, { key: 'C', text: '调用 `.backward()`' }, { key: 'D', text: '乘以 1.0 即可用 view' }],
        answer: 'A',
        causes: { B: 'squeeze 不会让内存连续', C: '与求导无关', D: 'reshape 或 contiguous 才是规范解法' },
        explanation: '转置只改步长不搬移内存导致非连续，`view` 要求连续内存，而 `reshape` 会在必要时自动处理。',
      },
      {
        id: 'ex_k09_5', concept: 'K09', conceptName: '形状与索引', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '使用 `torch.cat([A, B], dim=0)` 拼接两个形状均为 (4, 10) 的张量，结果形状为？',
        options: [{ key: 'A', text: '(8, 10)' }, { key: 'B', text: '(4, 20)' }, { key: 'C', text: '(2, 4, 10)' }, { key: 'D', text: '(4, 10)' }],
        answer: 'A',
        causes: { B: '那是 dim=1 拼接的结果', C: '那是 torch.stack 升维堆叠的结果', D: '拼接会累加对应维度长度' },
        explanation: '`cat` 在已有维度上拼接（不新增维度），`stack` 才会创建新维度。',
      },
    ],
    coding: {
      id: 'code_k09', title: '图像张量 HWC→CHW 换轴、增 batch 维与切片', difficulty: '基础',
      prompt: '模拟从 OpenCV 读入的单张图像 `img` 形状为 (28, 28, 3)：① 用 `permute` 转为 (3, 28, 28)；② 用 `unsqueeze` 增加 batch 维成 (1, 3, 28, 28)；③ 切片取出第 0 通道（保持 4D 形状 (1, 1, 28, 28)）。',
      expectedOutput: 'batched=(1, 3, 28, 28), ch0=(1, 1, 28, 28)',
      starterCode: `import torch

img = torch.randn(28, 28, 3)

# TODO 1: 转换通道顺序为 (3, 28, 28)
chw = None

# TODO 2: 增加 batch 维度为 (1, 3, 28, 28)
batched = None

# TODO 3: 切片提取第 0 通道，保持 4D 形状 (1, 1, 28, 28)
ch0 = None

print(batched.shape, ch0.shape)`,
      hint: '依次使用 img.permute(2, 0, 1)、chw.unsqueeze(0) 和 batched[:, 0:1, :, :]。',
      solutionCode: `import torch

img = torch.randn(28, 28, 3)
chw = img.permute(2, 0, 1)
batched = chw.unsqueeze(0)
ch0 = batched[:, 0:1, :, :]

assert batched.shape == (1, 3, 28, 28)
assert ch0.shape == (1, 1, 28, 28)
print(batched.shape, ch0.shape)`,
      checks: [
        { label: '使用 permute(2, 0, 1) 转换 HWC 到 CHW', pattern: 'permute\\s*\\(\\s*2\\s*,\\s*0\\s*,\\s*1\\s*\\)' },
        { label: '使用 unsqueeze(0) 添加批维度', pattern: 'unsqueeze\\s*\\(\\s*0\\s*\\)' },
        { label: '用区间切片 0:1 保持四维形状', pattern: '0\\s*:\\s*1' },
      ],
    },
  },
  K10: {
    extraQuestions: [
      {
        id: 'ex_k10_3', concept: 'K10', conceptName: '广播', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '对形状为 (16, 3, 32, 32) 的彩色图像批按通道减去均值 mean(3,)，应该先将 mean 变形为什么形状才能正确广播？',
        options: [{ key: 'A', text: '(1, 3, 1, 1)' }, { key: 'B', text: '(3, 1)' }, { key: 'C', text: '(16, 3)' }, { key: 'D', text: '无需变形直接相减' }],
        answer: 'A',
        causes: { B: '右对齐后 (3, 1) 会和 (32, 32) 冲突', C: '右对齐后 (16, 3) 与 (32, 32) 冲突', D: '右对齐 3 与 32 不匹配直接报错' },
        explanation: '将 3 对齐到第 1 维（通道维），其余维置 1，即 `(1, 3, 1, 1)`。',
      },
      {
        id: 'ex_k10_4', concept: 'K10', conceptName: '广播', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '张量 A(2, 1, 4) 与张量 B(1, 3, 4) 相加后，广播得到的输出形状为？',
        options: [{ key: 'A', text: '(2, 3, 4)' }, { key: 'B', text: '(2, 1, 4)' }, { key: 'C', text: '(3, 4)' }, { key: 'D', text: '报错无法广播' }],
        answer: 'A',
        causes: { B: '每个维度取两者较大值', C: '未保留第 0 维长度 2', D: '三组对应维 (2,1),(1,3),(4,4) 均合法' },
        explanation: '逐维取最大值：max(2,1)=2, max(1,3)=3, max(4,4)=4，结果为 (2, 3, 4)。',
      },
      {
        id: 'ex_k10_5', concept: 'K10', conceptName: '广播', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '广播机制在底层实现上为何极其高效？',
        options: [{ key: 'A', text: '通过设置步长 stride=0 虚拟扩展维度，无需真实复制一份大内存' }, { key: 'B', text: '它会把张量压缩为 1 位整数' }, { key: 'C', text: '它跳过了加法运算' }, { key: 'D', text: '它只计算前 10 个元素' }],
        answer: 'A',
        causes: { B: '保持原浮点精度', C: '逐元素运算照常执行', D: '全量计算所有元素' },
        explanation: '零拷贝步长视图让广播既简洁又省显存。',
      },
    ],
    coding: {
      id: 'code_k10', title: '使用四维广播完成 RGB 图像通道标准化', difficulty: '核心',
      prompt: '给定批量图像 imgs(16, 3, 28, 28) 及通道均值 mean=[0.5, 0.5, 0.5]、标准差 std=[0.25, 0.25, 0.25]，请通过 `view(1, 3, 1, 1)` 正确广播完成 `(imgs - mean) / std`，同时修复 y_hat(32,1) 与 y(32,) 的意外广播陷阱。',
      expectedOutput: 'norm_imgs.shape=(16, 3, 28, 28), diff.shape=(32, 1)',
      starterCode: `import torch

imgs = torch.rand(16, 3, 28, 28)
mean = torch.tensor([0.5, 0.5, 0.5])
std = torch.tensor([0.25, 0.25, 0.25])

# TODO 1: 变形 mean 和 std 并广播标准化 imgs
norm_imgs = None

# TODO 2: 正确对齐 y_hat 和 y 防止广播成 (32, 32)
y_hat = torch.randn(32, 1)
y = torch.randn(32)
diff = None

print(norm_imgs.shape, diff.shape)`,
      hint: 'mean.view(1, 3, 1, 1) 与 y.reshape(y_hat.shape)（或 y.unsqueeze(1)）。',
      solutionCode: `import torch

imgs = torch.rand(16, 3, 28, 28)
mean = torch.tensor([0.5, 0.5, 0.5]).view(1, 3, 1, 1)
std = torch.tensor([0.25, 0.25, 0.25]).view(1, 3, 1, 1)
norm_imgs = (imgs - mean) / std

y_hat = torch.randn(32, 1)
y = torch.randn(32)
diff = y_hat - y.reshape(y_hat.shape)

assert norm_imgs.shape == (16, 3, 28, 28) and diff.shape == (32, 1)
print(norm_imgs.shape, diff.shape)`,
      checks: [
        { label: '将 mean/std 变形为 (1, 3, 1, 1) 对齐通道维', pattern: '(view|reshape)\\s*\\(\\s*1\\s*,\\s*3\\s*,\\s*1\\s*,\\s*1\\s*\\)' },
        { label: '完成 (imgs - mean) / std 标准化', pattern: 'imgs\\s*-\\s*mean' },
        { label: '对齐 y 与 y_hat 形状避免 (32, 32) 广播', pattern: 'y\\.(reshape|view|unsqueeze)' },
      ],
    },
  },
  K11: {
    extraQuestions: [
      {
        id: 'ex_k11_3', concept: 'K11', conceptName: '矩阵运算', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '对于矩阵 X(6, 4)，执行 `X.mean(dim=0)` 是在计算？',
        options: [{ key: 'A', text: '每一列的均值（跨 6 个样本，结果长度为 4）' }, { key: 'B', text: '每一行的均值（结果长度为 6）' }, { key: 'C', text: '全部 24 个元素的总均值（标量）' }, { key: 'D', text: '矩阵的迹' }],
        answer: 'A',
        causes: { B: '那是 dim=1 的含义', C: '不传 dim 才是全局标量均值', D: '迹是对角线元素之和' },
        explanation: '沿 dim=0 归约会消去长度为 6 的行维，留下每列均值 (4,)。',
      },
      {
        id: 'ex_k11_4', concept: 'K11', conceptName: '矩阵运算', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '执行 `vals, indices = X.max(dim=1)` 时，返回值包含什么？',
        options: [{ key: 'A', text: '每行的最大值张量 vals 以及对应最大值的列下标 indices' }, { key: 'B', text: '仅返回一个全局标量最大值' }, { key: 'C', text: '每列的最小值' }, { key: 'D', text: '排序后的完整矩阵' }],
        answer: 'A',
        causes: { B: '不传 dim 才返回单一标量', C: 'max 求最大值而非最小值', D: '排序应使用 torch.sort' },
        explanation: '分类任务中常用 `logits.max(dim=1)` 同时拿到最高置信度与预测类别下标。',
      },
      {
        id: 'ex_k11_5', concept: 'K11', conceptName: '矩阵运算', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '在 PyTorch 中，函数名末尾带下划线（例如 `x.add_(1)`、`w.zero_()`）代表？',
        options: [{ key: 'A', text: '原地修改（In-place）张量内容，不分配新内存' }, { key: 'B', text: '私有不可调用方法' }, { key: 'C', text: '把张量转为双精度 float64' }, { key: 'D', text: '异步在后台线程运行' }],
        answer: 'A',
        causes: { B: 'Python 私有习惯是前导下划线，PyTorch 后缀下划线特指原地操作', C: '不改变精度', D: '与后台线程无关' },
        explanation: '原地操作节省内存，但在计算图中间变量上要谨慎使用以免破坏反向传播。',
      },
    ],
    coding: {
      id: 'code_k11', title: '按特征列标准化矩阵（keepdim=True）', difficulty: '基础',
      prompt: '给定特征矩阵 X(100, 5)，请使用 `mean(dim=0, keepdim=True)` 和 `std(dim=0, keepdim=True)` 计算每个特征列的 Z-score 标准化矩阵 `X_std = (X - mu) / (sigma + 1e-6)`，并验证标准化后列均值接近 0。',
      expectedOutput: '列均值绝对值 < 1e-5',
      starterCode: `import torch

X = torch.randn(100, 5) * 10 + 5

# TODO 1: 沿 dim=0 计算均值 mu 和标准差 sigma（保留维度 keepdim=True）
mu = None
sigma = None

# TODO 2: 广播计算标准化矩阵 X_std
X_std = None

print("标准化后各列均值:", X_std.mean(dim=0))`,
      hint: 'mu = X.mean(dim=0, keepdim=True); sigma = X.std(dim=0, keepdim=True)。',
      solutionCode: `import torch

X = torch.randn(100, 5) * 10 + 5
mu = X.mean(dim=0, keepdim=True)
sigma = X.std(dim=0, keepdim=True)
X_std = (X - mu) / (sigma + 1e-6)

assert X_std.mean(dim=0).abs().max().item() < 1e-5
print("标准化后各列均值:", X_std.mean(dim=0))`,
      checks: [
        { label: '沿 dim=0 计算均值且启用 keepdim=True', pattern: 'mean\\s*\\([^)]*dim\\s*=\\s*0[^)]*keepdim\\s*=\\s*True' },
        { label: '沿 dim=0 计算标准差', pattern: 'std\\s*\\([^)]*dim\\s*=\\s*0' },
        { label: '完成中心化与方差缩放', pattern: '\\(X\\s*-\\s*mu\\)\\s*/' },
      ],
    },
  },
  K12: {
    extraQuestions: [
      {
        id: 'ex_k12_3', concept: 'K12', conceptName: '自动求导', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '若中间变量 `u = y.detach()` 后再参与计算 `z = u * x`，调用 `z.backward()` 时梯度会流经 y 吗？',
        options: [{ key: 'A', text: '不会，`.detach()` 将 u 从计算图剥离，视作常数，阻断梯度流回 y' }, { key: 'B', text: '会完整流回 y' }, { key: 'C', text: '会报错无法调用 backward' }, { key: 'D', text: 'u 的数值会被清零' }],
        answer: 'A',
        causes: { B: 'detach 的核心作用正是阻断梯度传播', C: 'x 仍在图中，backward 正常执行', D: 'detach 保持数值不变' },
        explanation: 'D2L“分离计算”经典技巧：`u = y.detach()` 让反向传播把 u 当成固定常数。',
      },
      {
        id: 'ex_k12_4', concept: 'K12', conceptName: '自动求导', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '对非标量向量 `y = x * x` 直接调用 `y.backward()` 会报错，正确做法是？',
        options: [{ key: 'A', text: '先归约为标量如 `y.sum().backward()`，或显式传入同形权重 `y.backward(torch.ones_like(y))`' }, { key: 'B', text: '把 requires_grad 改为 False' }, { key: 'C', text: '调用 y.forward()' }, { key: 'D', text: '把 y 转为 int64' }],
        answer: 'A',
        causes: { B: '关闭追踪就无法求导', C: '张量没有 forward 方法', D: '整型不支持求导' },
        explanation: 'PyTorch 默认只对标量隐式构造上游梯度 1.0，向量输出需先求和成标量或传入上游梯度向量。',
      },
      {
        id: 'ex_k12_5', concept: 'K12', conceptName: '自动求导', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '为什么 PyTorch Autograd 能轻松对包含 Python `if / while` 循环控制流的函数求导？',
        options: [{ key: 'A', text: '因为每次前向动态记录实际执行路径上的计算图（Define-by-Run）' }, { key: 'B', text: '因为 PyTorch 忽略所有 if 分支' }, { key: 'C', text: '因为内部改用了数值差分' }, { key: 'D', text: '仅支持固定长度 for 循环' }],
        answer: 'A',
        causes: { B: '按实际走过的分支精准求导', C: '依然是精确自动微分', D: '支持动态任意控制流' },
        explanation: '动态计算图让 Python 原生控制流与自动微分天然融合，极大方便调试。',
      },
    ],
    coding: {
      id: 'code_k12', title: '实现 D2L 分离计算（detach）与梯度清零实验', difficulty: '核心',
      prompt: '设 x = torch.arange(4.0, requires_grad=True)，令 y = x * x，用 `u = y.detach()` 分离 y 后计算 z = u * x，对 `z.sum()` 反向传播，验证 `x.grad == u`（即把 u 视作常数而非 x²），最后清空 `x.grad`。',
      expectedOutput: 'x.grad = tensor([0., 1., 4., 9.])',
      starterCode: `import torch

x = torch.arange(4.0, requires_grad=True)
y = x * x

# TODO 1: 使用 detach() 分离 y 得到 u
u = None

# TODO 2: 定义 z = u * x 并对标量 z.sum() 反向传播
z = None

# TODO 3: 打印 x.grad 并清零梯度
print("分离后梯度:", x.grad)`,
      hint: 'u = y.detach(); z = u * x; z.sum().backward(); x.grad.zero_()。',
      solutionCode: `import torch

x = torch.arange(4.0, requires_grad=True)
y = x * x
u = y.detach()
z = u * x
z.sum().backward()

assert torch.allclose(x.grad, u)
print("分离后梯度:", x.grad)
x.grad.zero_()`,
      checks: [
        { label: '使用 y.detach() 阻断梯度回传', pattern: 'y\\.detach\\s*\\(\\s*\\)' },
        { label: '对 z.sum() 执行 backward()', pattern: 'z\\.sum\\s*\\(\\s*\\)\\.backward\\s*\\(\\s*\\)' },
        { label: '使用 x.grad.zero_() 清零梯度', pattern: 'x\\.grad\\.zero_\\s*\\(\\s*\\)' },
      ],
    },
  },
  K13: {
    extraQuestions: [
      {
        id: 'ex_k13_3', concept: 'K13', conceptName: '数据加载', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '100 个样本，设置 `DataLoader(..., batch_size=32, drop_last=False)`，每个 epoch 会迭代出几个 batch？',
        options: [{ key: 'A', text: '4 个（前 3 批各 32 个，最后 1 批 4 个）' }, { key: 'B', text: '3 个' }, { key: 'C', text: '100 个' }, { key: 'D', text: '32 个' }],
        answer: 'A',
        causes: { B: '那是 drop_last=True 时的批数', C: '那是 batch_size=1', D: '混淆了 batch_size 与批数' },
        explanation: '⌈100 / 32⌉ = 4 批，drop_last=False 保留末尾 4 个样本。',
      },
      {
        id: 'ex_k13_4', concept: 'K13', conceptName: '数据加载', chapter: 2, dimension: 'tensor', difficulty: '核心',
        prompt: '使用 BatchNorm 层训练时，有时会开启 `drop_last=True`，原因是什么？',
        options: [{ key: 'A', text: '防止最后一个尾批恰好只剩 1 个样本导致 BatchNorm 计算方差报错' }, { key: 'B', text: '为了让训练集变小加快 10 倍' }, { key: 'C', text: '为了自动打乱数据' }, { key: 'D', text: '避免使用 GPU' }],
        answer: 'A',
        causes: { B: '尾批占比极小不影响总速', C: '打乱由 shuffle 控制', D: '与 GPU 无关' },
        explanation: '单样本批无法计算无偏批方差，丢弃不足一批的尾批可消除此边界报错。',
      },
      {
        id: 'ex_k13_5', concept: 'K13', conceptName: '数据加载', chapter: 2, dimension: 'tensor', difficulty: '基础',
        prompt: '验证集与测试集的 `DataLoader` 通常将 `shuffle` 设为？',
        options: [{ key: 'A', text: 'False（保持确定顺序便于复现与逐样本错误分析）' }, { key: 'B', text: '必须设为 True' }, { key: 'C', text: '只能设为 None' }, { key: 'D', text: '无所谓，会影响最终测试准确率' }],
        answer: 'A',
        causes: { B: '评估阶段无需打乱', C: 'shuffle 接收布尔值', D: '顺序不影响指标但影响结果对齐分析' },
        explanation: '关闭评估集 shuffle 有助于将预测结果与原样本索引一一对应。',
      },
    ],
    coding: {
      id: 'code_k13', title: '手写自定义 Dataset 子类并接入 DataLoader', difficulty: '基础',
      prompt: '继承 `torch.utils.data.Dataset` 实现 `MyDataset`，实现 `__len__` 和 `__getitem__`，并用 `DataLoader` 以 `batch_size=16, shuffle=True` 迭代读取一批数据打印形状。',
      expectedOutput: 'batch_X: (16, 4), batch_y: (16,)',
      starterCode: `import torch
from torch.utils.data import Dataset, DataLoader

class MyDataset(Dataset):
    def __init__(self, X, y):
        self.X = X
        self.y = y

    # TODO 1: 实现 __len__ 与 __getitem__

X = torch.randn(50, 4)
y = torch.randint(0, 3, (50,))
# TODO 2: 构建 DataLoader 并取第一个 batch
loader = None
bx, by = next(iter(loader))
print(bx.shape, by.shape)`,
      hint: 'def __len__(self): return len(self.X); def __getitem__(self, idx): return self.X[idx], self.y[idx]。',
      solutionCode: `import torch
from torch.utils.data import Dataset, DataLoader

class MyDataset(Dataset):
    def __init__(self, X, y):
        self.X = X
        self.y = y

    def __len__(self):
        return len(self.X)

    def __getitem__(self, idx):
        return self.X[idx], self.y[idx]

X = torch.randn(50, 4)
y = torch.randint(0, 3, (50,))
loader = DataLoader(MyDataset(X, y), batch_size=16, shuffle=True)
bx, by = next(iter(loader))
print(bx.shape, by.shape)`,
      checks: [
        { label: '实现 __len__ 方法', pattern: 'def\\s+__len__\\s*\\(' },
        { label: '实现 __getitem__ 方法', pattern: 'def\\s+__getitem__\\s*\\(' },
        { label: '使用 DataLoader 且开启 shuffle=True', pattern: 'DataLoader\\s*\\([\\s\\S]*shuffle\\s*=\\s*True' },
      ],
    },
  },
  K14: {
    extraQuestions: [
      {
        id: 'ex_k14_3', concept: 'K14', conceptName: '线性模型', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '线性回归模型 `ŷ = w₁x₁ + w₂x₂ + b` 中，若已知某特征 x₂ 的权重 w₂ = -3.4，这代表？',
        options: [{ key: 'A', text: '其他条件不变时，x₂ 每增加 1 个单位，预测值 ŷ 线性下降 3.4' }, { key: 'B', text: 'x₂ 与预测值完全无关' }, { key: 'C', text: '模型发生过拟合' }, { key: 'D', text: 'x₂ 必须为负数' }],
        answer: 'A',
        causes: { B: '权重为 0 才代表无关', C: '负权重是正常负相关关系', D: '特征取值不受权重正负限制' },
        explanation: '线性模型权重直接刻画各特征对目标的边际线性影响方向与幅度。',
      },
      {
        id: 'ex_k14_4', concept: 'K14', conceptName: '线性模型', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '为什么线性模型无法单独解决经典的“异或（XOR）”二分类问题？',
        options: [{ key: 'A', text: '异或四点在平面上线性不可分，找不到一条直线把两类完美隔开' }, { key: 'B', text: '因为输入维度只有 2 维' }, { key: 'C', text: '因为线性模型不支持负数输入' }, { key: 'D', text: '因为没有偏置项' }],
        answer: 'A',
        causes: { B: '二维平面可解线性可分问题（如 AND/OR）', C: '支持任意实数输入', D: '即使加上偏置仍是一条直线' },
        explanation: 'XOR 是历史上推动多层感知机（隐藏层 + 非线性激活）诞生的经典反例。',
      },
      {
        id: 'ex_k14_5', concept: 'K14', conceptName: '线性模型', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '在 D2L 线性回归简洁实现中，初始化 `nn.Linear(2, 1)` 参数时通常将权重与偏置初始化为？',
        options: [{ key: 'A', text: '权重用小方差正态分布（如 N(0, 0.01²)），偏置初始化为 0' }, { key: 'B', text: '全部初始化为 1000' }, { key: 'C', text: '全部初始化为 NaN' }, { key: 'D', text: '权重全设为整数 1' }],
        answer: 'A',
        causes: { B: '过大初始值易导致梯度爆炸', C: 'NaN 会直接污染全部计算', D: '打破对称性应使用随机小值' },
        explanation: '小方差随机初始化既保持初始输出尺度稳定，又避免对称性问题。',
      },
    ],
    coding: {
      id: 'code_k14', title: '构造 D2L 合成线性数据集并搭建 nn.Linear 模型', difficulty: '基础',
      prompt: '生成满足 `y = X @ true_w + true_b + 噪声` 的 200 条合成数据（true_w=[2.0, -3.4], true_b=4.2），然后构建 `nn.Linear(2, 1)` 并用 `nn.init.normal_` 和 `nn.init.zeros_` 初始化参数。',
      expectedOutput: 'X:(200,2), y:(200,1), pred:(200,1)',
      starterCode: `import torch
import torch.nn as nn

true_w = torch.tensor([2.0, -3.4])
true_b = 4.2

# TODO 1: 生成 X(200, 2) 与带小噪声的 y(200, 1)
X = torch.randn(200, 2)
y = None

# TODO 2: 创建 nn.Linear(2, 1) 并初始化权重和偏置
net = None

print(y.shape, net(X).shape)`,
      hint: 'y = (X @ true_w + true_b + 0.01 * torch.randn(200)).reshape(-1, 1); net = nn.Linear(2, 1)。',
      solutionCode: `import torch
import torch.nn as nn

true_w = torch.tensor([2.0, -3.4])
true_b = 4.2

X = torch.randn(200, 2)
y = (X @ true_w + true_b + 0.01 * torch.randn(200)).reshape(-1, 1)

net = nn.Linear(2, 1)
nn.init.normal_(net.weight, mean=0.0, std=0.01)
nn.init.zeros_(net.bias)

print(y.shape, net(X).shape)`,
      checks: [
        { label: '按真实参数生成带噪声标签 y 并对齐列向量形状', pattern: 'true_w[\\s\\S]*true_b' },
        { label: '使用 nn.Linear(2, 1) 构建线性模型', pattern: 'nn\\.Linear\\s*\\(\\s*2\\s*,\\s*1\\s*\\)' },
        { label: '显式初始化模型 weight 与 bias', pattern: 'normal_\\s*\\([\\s\\S]*zero' },
      ],
    },
  },
  K15: {
    extraQuestions: [
      {
        id: 'ex_k15_3', concept: 'K15', conceptName: '均方误差', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '当回归数据集中混入了少量极端异常值（离群点）时，MSE 相比 L₁（MAE）损失有什么特点？',
        options: [{ key: 'A', text: 'MSE 因平方放大异常值误差而极易被离群点拉偏，L₁ / Huber Loss 更鲁棒' }, { key: 'B', text: 'MSE 完全不受异常值影响' }, { key: 'C', text: 'L₁ 损失对异常值惩罚更重' }, { key: 'D', text: '两者对异常值敏感度完全一致' }],
        answer: 'A',
        causes: { B: '平方项会成倍放大异常点梯度', C: 'L1 梯度恒定为 ±1，比 MSE 更抗噪', D: '平方与绝对值惩罚增长率不同' },
        explanation: '离群点误差为 100 时，MSE 产生 10000 级惩罚和极大梯度；Huber（SmoothL1Loss）结合了两者优点。',
      },
      {
        id: 'ex_k15_4', concept: 'K15', conceptName: '均方误差', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '在 PyTorch 中，`nn.MSELoss(reduction="sum")` 与默认 `reduction="mean"` 的区别是？',
        options: [{ key: 'A', text: '前者对整个批次的平方误差直接求和，后者还会除以元素总数求均值' }, { key: 'B', text: '前者会开平方根（RMSE）' }, { key: 'C', text: '前者返回逐样本向量' }, { key: 'D', text: '没有区别' }],
        answer: 'A',
        causes: { B: '两者都不开根号', C: 'reduction="none" 才返回逐样本张量', D: '两者相差 batch_size 倍' },
        explanation: '默认 `reduction="mean"` 让梯度尺度不受批量大小变化影响。',
      },
      {
        id: 'ex_k15_5', concept: 'K15', conceptName: '均方误差', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '从概率视角看，最小化均方误差（MSE）等价于在什么假设下执行最大似然估计（MLE）？',
        options: [{ key: 'A', text: '观测噪声服从零均值、同方差的高斯（正态）分布' }, { key: 'B', text: '观测噪声服从均匀分布' }, { key: 'C', text: '标签只能取 0 或 1' }, { key: 'D', text: '输入特征必须全为正数' }],
        answer: 'A',
        causes: { B: '高斯分布负对数似然才会导出平方项', C: '0/1 二分类对应伯努利分布（BCE）', D: '与输入符号无关' },
        explanation: '高斯概率密度函数含 exp(-(y-ŷ)²/(2σ²))，取负对数后正好化简为均方误差。',
      },
    ],
    coding: {
      id: 'code_k15', title: '手写 MSE 损失函数并与 nn.MSELoss 精度对齐', difficulty: '基础',
      prompt: '编写函数 `my_mse(y_hat, y)`，先确保 `y` 与 `y_hat` 形状对齐，再计算均方误差，并与 `nn.MSELoss()` 的结果验证误差小于 1e-6。',
      expectedOutput: '误差 < 1e-6',
      starterCode: `import torch
import torch.nn as nn

def my_mse(y_hat, y):
    # TODO: 对齐形状并计算均方误差
    return None

y_hat = torch.tensor([[2.5], [0.0], [2.0]])
y = torch.tensor([3.0, -0.5, 2.0])

val1 = my_mse(y_hat, y)
val2 = nn.MSELoss()(y_hat, y.reshape(y_hat.shape))
print(val1, val2)`,
      hint: '先 y = y.reshape(y_hat.shape)，再返回 ((y_hat - y) ** 2).mean()。',
      solutionCode: `import torch
import torch.nn as nn

def my_mse(y_hat, y):
    y = y.reshape(y_hat.shape)
    return ((y_hat - y) ** 2).mean()

y_hat = torch.tensor([[2.5], [0.0], [2.0]])
y = torch.tensor([3.0, -0.5, 2.0])

val1 = my_mse(y_hat, y)
val2 = nn.MSELoss()(y_hat, y.reshape(y_hat.shape))
assert abs(val1.item() - val2.item()) < 1e-6
print(val1.item(), val2.item())`,
      checks: [
        { label: '在函数内对齐 y 与 y_hat 形状', pattern: 'y\\.(reshape|view)\\s*\\(' },
        { label: '计算差值平方并求均值 mean()', pattern: '\\*\\*\\s*2[\\s\\S]*mean\\s*\\(\\s*\\)' },
      ],
    },
  },
  K16: {
    extraQuestions: [
      {
        id: 'ex_k16_3', concept: 'K16', conceptName: '学习率', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '如果在训练初期使用“学习率预热（Warmup：先从小 lr 线性升到目标 lr）”，主要作用是？',
        options: [{ key: 'A', text: '避免初始随机参数阶段因梯度方差过大而一步冲飞、稳定前期训练' }, { key: 'B', text: '让测试集提前进入训练' }, { key: 'C', text: '永久锁死学习率为 0' }, { key: 'D', text: '减少模型层数' }],
        answer: 'A',
        causes: { B: '与测试集无关', C: '预热后会升到目标学习率', D: '不改变网络结构' },
        explanation: '大模型与大批量训练中，Warmup + Cosine 衰减几乎是标配调度策略。',
      },
      {
        id: 'ex_k16_4', concept: 'K16', conceptName: '学习率', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '使用 `torch.optim.lr_scheduler`（如 StepLR / CosineAnnealingLR）时，`scheduler.step()` 通常在何时调用？',
        options: [{ key: 'A', text: '通常在每个 epoch 结束后调用一次（或按调度器约定在 optimizer.step() 之后）' }, { key: 'B', text: '在模型定义之前调用' }, { key: 'C', text: '只在验证集推理时调用' }, { key: 'D', text: '替代 loss.backward() 调用' }],
        answer: 'A',
        causes: { B: '需先创建 optimizer', C: '用于调节训练期学习率', D: '不计算梯度' },
        explanation: 'PyTorch 1.1+ 要求 `scheduler.step()` 放在 `optimizer.step()` 之后。',
      },
      {
        id: 'ex_k16_5', concept: 'K16', conceptName: '学习率', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '当把小批量损失从“总和 sum”改为“均值 mean”（缩小 B 倍）后，为保持相同单步更新量，学习率原则上应？',
        options: [{ key: 'A', text: '相应放大约 B 倍' }, { key: 'B', text: '缩小 B 倍' }, { key: 'C', text: '设为负数' }, { key: 'D', text: '必须设为 1.0' }],
        answer: 'A',
        causes: { B: '梯度已缩小 B 倍，再缩小 lr 会导致几乎不动', C: '学习率必须为正数', D: '取决于原始 lr 与 B' },
        explanation: 'D2L 课后经典思考题：η·g 乘积不变则单步更新量等价。',
      },
    ],
    coding: {
      id: 'code_k16', title: '配置 SGD 优化器与 CosineAnnealingLR 学习率衰减', difficulty: '基础',
      prompt: '创建一个 `nn.Linear(4, 1)`，绑定初始 `lr=0.1` 的 `SGD` 优化器与 `T_max=10` 的 `CosineAnnealingLR` 调度器，模拟 10 轮循环并在每轮打印当前学习率 `optimizer.param_groups[0]["lr"]`。',
      expectedOutput: '10 轮学习率从 0.1 平滑余弦衰减至 0.0',
      starterCode: `import torch
import torch.nn as nn

model = nn.Linear(4, 1)
# TODO 1: 定义 SGD 优化器 (lr=0.1) 与 CosineAnnealingLR (T_max=10)
optimizer = None
scheduler = None

for epoch in range(10):
    # 模拟一次参数更新后调度学习率
    optimizer.step()
    # TODO 2: 调用 scheduler.step() 并打印当前 lr`,
      hint: 'torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=10)，循环内调用 scheduler.step()。',
      solutionCode: `import torch
import torch.nn as nn

model = nn.Linear(4, 1)
optimizer = torch.optim.SGD(model.parameters(), lr=0.1)
scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=10)

for epoch in range(10):
    optimizer.step()
    scheduler.step()
    print(f"epoch {epoch+1}: lr={optimizer.param_groups[0]['lr']:.4f}")`,
      checks: [
        { label: '创建初始 lr=0.1 的 SGD 优化器', pattern: 'optim\\.SGD\\s*\\([\\s\\S]*lr\\s*=\\s*0\\.1' },
        { label: '创建 CosineAnnealingLR 调度器', pattern: 'CosineAnnealingLR\\s*\\(' },
        { label: '循环中调用 scheduler.step()', pattern: 'scheduler\\.step\\s*\\(\\s*\\)' },
      ],
    },
  },
  K17: {
    extraQuestions: [
      {
        id: 'ex_k17_3', concept: 'K17', conceptName: '梯度下降', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '带有“动量（Momentum）”的 SGD 相比普通 SGD 最主要的改进是什么？',
        options: [{ key: 'A', text: '累加历史梯度的指数移动平均，抑制峡谷方向震荡并加速平坦方向前进' }, { key: 'B', text: '完全不再需要计算梯度' }, { key: 'C', text: '自动增加隐藏层数量' }, { key: 'D', text: '把批量大小强制改为 1' }],
        answer: 'A',
        causes: { B: '仍依赖当前梯度', C: '优化器不改网络结构', D: '支持任意批量大小' },
        explanation: '动量就像滚下山的重球，具有惯性，能冲过小坑并平滑抖动。',
      },
      {
        id: 'ex_k17_4', concept: 'K17', conceptName: '梯度下降', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: 'Adam 优化器广受欢迎的核心原因是它结合了哪两种机制？',
        options: [{ key: 'A', text: '一阶动量（梯度均值）+ 二阶自适应学习率（梯度平方均值 RMSProp）' }, { key: 'B', text: 'Dropout + 池化' }, { key: 'C', text: '交叉熵 + 均方误差' }, { key: 'D', text: '数据增强 + 展平' }],
        answer: 'A',
        causes: { B: '那是网络层而非优化器', C: '那是损失函数', D: '与优化器无关' },
        explanation: 'Adam 为每个参数自适应调整有效步长，对初始学习率较不敏感、收敛快。',
      },
      {
        id: 'ex_k17_5', concept: 'K17', conceptName: '梯度下降', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '在手写梯度下降参数更新 `w -= lr * w.grad` 时，为什么外层必须包上 `with torch.no_grad():`？',
        options: [{ key: 'A', text: '防止参数更新操作本身被记录进 Autograd 计算图引发内存泄漏或报错' }, { key: 'B', text: '让学习率自动加倍' }, { key: 'C', text: '不包就无法做减法' }, { key: 'D', text: '为了把 w 移到 GPU' }],
        answer: 'A',
        causes: { B: '不改变学习率', C: '核心是关闭计算图追踪', D: '不改变设备' },
        explanation: '对叶子张量做原地修改时若未关闭梯度追踪，PyTorch 会直接报 RuntimeError。',
      },
    ],
    coding: {
      id: 'code_k17', title: '从零手写梯度下降求解 f(w) = (w - 3)² + 5 最小值', difficulty: '基础',
      prompt: '不借助 `torch.optim`，从初始点 `w = torch.tensor([10.0], requires_grad=True)` 出发，用学习率 `lr=0.1` 手写 30 步梯度下降（务必含 `torch.no_grad()` 与 `w.grad.zero_()`），观察 w 收敛到 3.0。',
      expectedOutput: '最终 w ≈ 3.008',
      starterCode: `import torch

w = torch.tensor([10.0], requires_grad=True)
lr = 0.1

for step in range(30):
    loss = (w - 3.0) ** 2 + 5.0
    # TODO: 反向传播、no_grad 原地更新 w、清零 w.grad

print("收敛结果 w =", w.item())`,
      hint: 'loss.backward(); with torch.no_grad(): w -= lr * w.grad; w.grad.zero_()。',
      solutionCode: `import torch

w = torch.tensor([10.0], requires_grad=True)
lr = 0.1

for step in range(30):
    loss = (w - 3.0) ** 2 + 5.0
    loss.backward()
    with torch.no_grad():
        w -= lr * w.grad
        w.grad.zero_()

print("收敛结果 w =", round(w.item(), 4))`,
      checks: [
        { label: '调用 loss.backward() 求导', pattern: 'loss\\.backward\\s*\\(\\s*\\)' },
        { label: '在 torch.no_grad() 内执行参数更新', pattern: 'with\\s+torch\\.no_grad\\s*\\(\\s*\\)' },
        { label: '沿负梯度更新 w 并清零 w.grad', pattern: 'w\\s*-=\\s*lr\\s*\\*\\s*w\\.grad[\\s\\S]*w\\.grad\\.zero_' },
      ],
    },
  },
  K18: {
    extraQuestions: [
      {
        id: 'ex_k18_3', concept: 'K18', conceptName: '小批量更新', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '数据集有 1,024 条训练样本，若 `batch_size=64`，每完整训练 1 个 epoch 会执行多少次 `optimizer.step()`？',
        options: [{ key: 'A', text: '16 次' }, { key: 'B', text: '64 次' }, { key: 'C', text: '1,024 次' }, { key: 'D', text: '1 次' }],
        answer: 'A',
        causes: { B: '64 是每批样本数而非更新次数', C: '那是 batch_size=1 时的次数', D: '那是全量梯度下降 BGD' },
        explanation: '1024 / 64 = 16 个小批量，每个小批量更新一次参数。',
      },
      {
        id: 'ex_k18_4', concept: 'K18', conceptName: '小批量更新', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '当把 `batch_size` 从 32 增大到 512 时，以下哪种现象最容易出现？',
        options: [{ key: 'A', text: '单步前向激活显存占用大幅上升，且可能需要配合调大学习率以维持泛化' }, { key: 'B', text: '显存占用降为原来的 1/16' }, { key: 'C', text: '每个 epoch 的参数更新次数变多 16 倍' }, { key: 'D', text: '模型参数量增大 16 倍' }],
        answer: 'A',
        causes: { B: '显存随批量增大而增大', C: '更新次数反而减少为 1/16', D: '权重参数量与 batch_size 无关' },
        explanation: '大批量吞吐高但吃显存、更新频次减少，常配合线性缩放规则与 Warmup。',
      },
      {
        id: 'ex_k18_5', concept: 'K18', conceptName: '小批量更新', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '批量大小 `batch_size=1` 对应的算法名称是？',
        options: [{ key: 'A', text: '纯随机梯度下降（SGD）' }, { key: 'B', text: '全量梯度下降（BGD）' }, { key: 'C', text: '牛顿法' }, { key: 'D', text: '网格搜索' }],
        answer: 'A',
        causes: { B: 'BGD 是 batch_size = 全数据集大小 N', C: '牛顿法使用二阶海森矩阵', D: '网格搜索用于超参选择' },
        explanation: '每次仅抽 1 个样本算梯度即为纯 SGD，单步最快但方差很大、无法发挥 GPU 并行。',
      },
    ],
    coding: {
      id: 'code_k18', title: '用 TensorDataset + DataLoader 实现小批量线性回归更新', difficulty: '基础',
      prompt: '对合成数据 (X, y) 使用 `TensorDataset` 与 `DataLoader(batch_size=16, shuffle=True)`，结合 `nn.Linear(2, 1)`、`nn.MSELoss()` 与 `SGD(lr=0.05)` 完成 3 个 epoch 的小批量更新。',
      expectedOutput: '3 个 epoch 后 MSE 损失显著下降',
      starterCode: `import torch
import torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader

X = torch.randn(160, 2)
y = (X @ torch.tensor([2.0, -3.0]) + 1.0).reshape(-1, 1)

# TODO 1: 构建 batch_size=16, shuffle=True 的 DataLoader
loader = None

net = nn.Linear(2, 1)
loss_fn = nn.MSELoss()
optimizer = torch.optim.SGD(net.parameters(), lr=0.05)

# TODO 2: 编写 3 轮小批量训练循环
for epoch in range(3):
    pass`,
      hint: 'loader = DataLoader(TensorDataset(X, y), batch_size=16, shuffle=True)，内层依次 zero_grad / loss / backward / step。',
      solutionCode: `import torch
import torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader

X = torch.randn(160, 2)
y = (X @ torch.tensor([2.0, -3.0]) + 1.0).reshape(-1, 1)
loader = DataLoader(TensorDataset(X, y), batch_size=16, shuffle=True)

net = nn.Linear(2, 1)
loss_fn = nn.MSELoss()
optimizer = torch.optim.SGD(net.parameters(), lr=0.05)

for epoch in range(3):
    for bx, by in loader:
        optimizer.zero_grad()
        loss = loss_fn(net(bx), by)
        loss.backward()
        optimizer.step()
    print(f"epoch {epoch+1}: loss={loss_fn(net(X), y).item():.4f}")`,
      checks: [
        { label: '使用 TensorDataset + DataLoader 打包小批量', pattern: 'DataLoader\\s*\\([^)]*TensorDataset' },
        { label: '循环执行 zero_grad → backward → step', pattern: 'zero_grad\\s*\\([\\s\\S]*backward\\s*\\([\\s\\S]*step\\s*\\(' },
      ],
    },
  },
  K19: {
    extraQuestions: [
      {
        id: 'ex_k19_3', concept: 'K19', conceptName: '训练循环', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '术语 **1 个 Epoch** 与 **1 个 Step（Iteration）** 的正确区别是？',
        options: [{ key: 'A', text: '1 个 Epoch 表示完整遍历一遍训练集；1 个 Step 表示处理完 1 个小批量并更新一次参数' }, { key: 'B', text: '两者完全等价' }, { key: 'C', text: '1 个 Step 包含多个 Epoch' }, { key: 'D', text: 'Epoch 指验证集样本数' }],
        answer: 'A',
        causes: { B: '通常 1 个 Epoch 包含数十至数千个 Step', C: '关系颠倒了', D: 'Epoch 指整轮训练遍历次数' },
        explanation: '例：60000 样本、batch_size=60 时，1 Epoch = 1000 Steps。',
      },
      {
        id: 'ex_k19_4', concept: 'K19', conceptName: '训练循环', chapter: 3, dimension: 'optim', difficulty: '核心',
        prompt: '在每个 epoch 训练循环开头显式写上 `model.train()` 的目的是？',
        options: [{ key: 'A', text: '确保 Dropout 随机失活与 BatchNorm 批统计量处于训练模式（防止被上轮验证的 eval 冻结）' }, { key: 'B', text: '自动开始反向传播' }, { key: 'C', text: '自动清空梯度' }, { key: 'D', text: '自动加载数据集' }],
        answer: 'A',
        causes: { B: '只切换标志位，不执行计算', C: '清零需调用 zero_grad', D: '与数据加载无关' },
        explanation: '若上一轮结尾跑了 `model.eval()` 验证却忘了切回 `model.train()`，后续训练行为会出错。',
      },
      {
        id: 'ex_k19_5', concept: 'K19', conceptName: '训练循环', chapter: 3, dimension: 'optim', difficulty: '基础',
        prompt: '在训练循环里计算整个 epoch 的平均损失时，为什么建议用 `loss.item() * X.size(0)` 累加后再除以总样本数？',
        options: [{ key: 'A', text: '避免末尾不足完整 batch_size 的尾批被赋予与整批相同的权重，保证精确加权平均' }, { key: 'B', text: '因为不乘 X.size(0) 会报错' }, { key: 'C', text: '为了把损失变成百分比' }, { key: 'D', text: '为了加速反向传播' }],
        answer: 'A',
        causes: { B: '直接平均批损失不报错但尾批权重会有偏差', C: '损失值本身不是百分比', D: '仅影响日志统计精度' },
        explanation: '按实际样本数加权求均值是标准的工程统计习惯。',
      },
    ],
    coding: {
      id: 'code_k19', title: '编写完整的单 Epoch 训练函数 train_one_epoch', difficulty: '核心',
      prompt: '实现规范的 `train_one_epoch(model, loader, loss_fn, optimizer, device)` 函数：开启 `model.train()`、迁移数据到 device、执行黄金四步，并用 `.item()` 按样本数精确统计并返回平均损失。',
      expectedOutput: '返回当前 epoch 浮点平均损失',
      starterCode: `import torch

def train_one_epoch(model, loader, loss_fn, optimizer, device):
    # TODO 1: 切换模型为训练模式
    total_loss, total_samples = 0.0, 0
    for X, y in loader:
        X, y = X.to(device), y.to(device)
        # TODO 2: 完成 zero_grad -> forward -> loss -> backward -> step
        # TODO 3: 用 loss.item() * X.size(0) 累加损失
        pass
    return total_loss / max(total_samples, 1)`,
      hint: 'model.train(); optimizer.zero_grad(); loss = loss_fn(model(X), y); loss.backward(); optimizer.step(); total_loss += loss.item() * X.size(0)。',
      solutionCode: `import torch

def train_one_epoch(model, loader, loss_fn, optimizer, device):
    model.train()
    total_loss, total_samples = 0.0, 0
    for X, y in loader:
        X, y = X.to(device), y.to(device)
        optimizer.zero_grad()
        logits = model(X)
        loss = loss_fn(logits, y)
        loss.backward()
        optimizer.step()
        total_loss += loss.item() * X.size(0)
        total_samples += X.size(0)
    return total_loss / max(total_samples, 1)`,
      checks: [
        { label: '开启 model.train() 训练模式', pattern: 'model\\.train\\s*\\(\\s*\\)' },
        { label: '严格按序执行 zero_grad → backward → step', pattern: 'zero_grad\\s*\\([\\s\\S]*backward\\s*\\([\\s\\S]*step\\s*\\(' },
        { label: '使用 loss.item() 提取标量防止显存泄漏', pattern: 'loss\\.item\\s*\\(\\s*\\)' },
      ],
    },
  },
}
