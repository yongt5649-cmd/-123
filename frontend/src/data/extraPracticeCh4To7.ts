import type { ConceptExtraPracticePack } from './codingChallenges'

export const EXTRA_PACK_CH4_TO_7: Record<string, ConceptExtraPracticePack> = {
  K20: {
    extraQuestions: [
      {
        id: 'ex_k20_3', concept: 'K20', conceptName: '全连接层', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '当 `nn.Linear(64, 32, bias=False)` 被传入三维输入 `(batch=8, seq=10, dim=64)` 时，输出形状是？',
        options: [{ key: 'A', text: '(8, 10, 32)（nn.Linear 仅对最后一维生效）' }, { key: 'B', text: '(8, 32)' }, { key: 'C', text: '(32,)' }, { key: 'D', text: '报错，只能接受二维输入' }],
        answer: 'A',
        causes: { B: '保留前面所有维度，不会压缩 seq 维', C: '不会压平所有维度', D: 'PyTorch nn.Linear 原生支持任意多维前缀' },
        explanation: '`nn.Linear` 始终只变换最后一个特征维 `(*, in_features) → (*, out_features)`。',
      },
      {
        id: 'ex_k20_4', concept: 'K20', conceptName: '全连接层', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '在 `nn.Linear(128, 64)` 中，属性 `layer.weight.shape` 的存储形状是？',
        options: [{ key: 'A', text: '(64, 128)（即 out_features × in_features）' }, { key: 'B', text: '(128, 64)' }, { key: 'C', text: '(64, 64)' }, { key: 'D', text: '(128, 128)' }],
        answer: 'A',
        causes: { B: 'PyTorch 底层执行 x @ weight.T + bias，因此权重按 (out, in) 存储', C: '维度错误', D: '维度错误' },
        explanation: '牢记 `weight` 形状为 `(out_features, in_features)`，做自定义初始化或手动乘时不易出错。',
      },
      {
        id: 'ex_k20_5', concept: 'K20', conceptName: '全连接层', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '若紧跟在全连接层后面加了 BatchNorm 层，通常会把该全连接层的 `bias` 设为？',
        options: [{ key: 'A', text: 'False（因为 BatchNorm 减均值会直接抵消掉偏置 b）' }, { key: 'B', text: 'True 且初始化为 100' }, { key: 'C', text: '必须设为 None 以外的向量' }, { key: 'D', text: '无法与 BatchNorm 联用' }],
        answer: 'A',
        causes: { B: '偏置会被 BN 减均值操作完全消去，属冗余参数', C: 'bias 接受布尔值', D: 'Linear + BN 是常见组合' },
        explanation: 'BatchNorm 自带可学习平移参数 β，前一层线性偏置会被均值中心化抵消。',
      },
    ],
    coding: {
      id: 'code_k20', title: '手写自定义 MyLinear 全连接层模块', difficulty: '核心',
      prompt: '继承 `nn.Module` 实现 `MyLinear(in_features, out_features)`：用 `nn.Parameter` 注册可学习权重 `W(out, in)`（小正态初始化）与偏置 `b(out,)`，在 `forward` 中返回 `x @ self.weight.T + self.bias`。',
      expectedOutput: 'MyLinear(16, 8)(randn(4, 16)).shape == (4, 8)',
      starterCode: `import torch
import torch.nn as nn

class MyLinear(nn.Module):
    def __init__(self, in_features, out_features):
        super().__init__()
        # TODO 1: 用 nn.Parameter 定义 weight 与 bias
        self.weight = None
        self.bias = None

    def forward(self, x):
        # TODO 2: 返回仿射变换结果
        return None

layer = MyLinear(16, 8)
print(layer(torch.randn(4, 16)).shape)`,
      hint: 'self.weight = nn.Parameter(torch.randn(out_features, in_features) * 0.01); self.bias = nn.Parameter(torch.zeros(out_features))。',
      solutionCode: `import torch
import torch.nn as nn

class MyLinear(nn.Module):
    def __init__(self, in_features, out_features):
        super().__init__()
        self.weight = nn.Parameter(torch.randn(out_features, in_features) * 0.01)
        self.bias = nn.Parameter(torch.zeros(out_features))

    def forward(self, x):
        return x @ self.weight.T + self.bias

layer = MyLinear(16, 8)
out = layer(torch.randn(4, 16))
assert out.shape == (4, 8)
print(out.shape)`,
      checks: [
        { label: '使用 nn.Parameter 注册可学习参数', pattern: 'nn\\.Parameter\\s*\\(' },
        { label: '在 forward 中执行矩阵乘与偏置加法', pattern: 'def\\s+forward[\\s\\S]*(@|matmul)[\\s\\S]*\\+\\s*self\\.bias' },
      ],
    },
  },
  K21: {
    extraQuestions: [
      {
        id: 'ex_k21_3', concept: 'K21', conceptName: '激活函数', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '双曲正切函数 `tanh(z)` 的输出值域是什么？相比 Sigmoid 有何优势？',
        options: [{ key: 'A', text: '值域 (-1, 1)，以 0 为中心对称，缓解了 Sigmoid 恒正输出带来的梯度之字形震荡' }, { key: 'B', text: '值域 (0, +∞)' }, { key: 'C', text: '值域 (0, 1)' }, { key: 'D', text: '值域 (-∞, +∞)' }],
        answer: 'A',
        causes: { B: '那是 ReLU/Softplus 特征', C: '那是 Sigmoid 值域', D: 'tanh 有上下界 ±1' },
        explanation: '零中心化输出让下一层权重梯度可正可负，收敛通常优于 Sigmoid，但两端仍存在饱和区。',
      },
      {
        id: 'ex_k21_4', concept: 'K21', conceptName: '激活函数', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '现代大模型（如 BERT / GPT / ViT）的前馈层中最主流的平滑激活函数是？',
        options: [{ key: 'A', text: 'GELU（高斯误差线性单元）或 SiLU/SwiGLU' }, { key: 'B', text: '阶跃函数（Step）' }, { key: 'C', text: '恒等映射 y = x' }, { key: 'D', text: '绝对值函数 |x|' }],
        answer: 'A',
        causes: { B: '阶跃函数导数为 0 无法训练', C: '恒等映射无非线性', D: '不是主流激活函数' },
        explanation: 'GELU 在 0 附近光滑过渡且负半轴保留小梯度，在 Transformer 架构中表现优异。',
      },
      {
        id: 'ex_k21_5', concept: 'K21', conceptName: '激活函数', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '二分类任务若不使用 `BCEWithLogitsLoss`，而想直接将单个标量 logit 转为属于正类的概率 (0, 1)，应施加哪个激活函数？',
        options: [{ key: 'A', text: 'Sigmoid' }, { key: 'B', text: 'ReLU' }, { key: 'C', text: 'Tanh' }, { key: 'D', text: 'Flatten' }],
        answer: 'A',
        causes: { B: 'ReLU 输出无上界不是概率', C: 'Tanh 含负值不是概率', D: 'Flatten 是展平层' },
        explanation: 'σ(z) = 1 / (1 + e^-z) 严格落在 (0, 1) 之间，天然对应伯努利正类概率。',
      },
    ],
    coding: {
      id: 'code_k21', title: '对比 Sigmoid、Tanh 与 ReLU 在饱和区的梯度衰减', difficulty: '核心',
      prompt: '在输入 z = torch.tensor([-5.0, 0.0, 5.0], requires_grad=True) 处，分别计算 `torch.sigmoid(z)`、`torch.tanh(z)` 与 `torch.relu(z)` 的逐元素导数（记得每次清零 `z.grad`），观察 Sigmoid 在 ±5 处的梯度消失现象。',
      expectedOutput: 'Sigmoid 在 ±5 处梯度 ≈ 0.0066，ReLU 在 +5 处梯度 = 1.0',
      starterCode: `import torch

z = torch.tensor([-5.0, 0.0, 5.0], requires_grad=True)

for name, fn in [("Sigmoid", torch.sigmoid), ("Tanh", torch.tanh), ("ReLU", torch.relu)]:
    # TODO: 计算 fn(z).sum() 并 backward()，打印 z.grad，再清零 z.grad
    pass`,
      hint: 'out = fn(z).sum(); out.backward(); print(name, z.grad); z.grad.zero_()。',
      solutionCode: `import torch

z = torch.tensor([-5.0, 0.0, 5.0], requires_grad=True)

for name, fn in [("Sigmoid", torch.sigmoid), ("Tanh", torch.tanh), ("ReLU", torch.relu)]:
    out = fn(z).sum()
    out.backward()
    print(f"{name:8s} grad:", [round(v, 4) for v in z.grad.tolist()])
    z.grad.zero_()`,
      checks: [
        { label: '对激活输出求和后调用 backward()', pattern: 'backward\\s*\\(\\s*\\)' },
        { label: '打印或读取 z.grad 对比梯度', pattern: 'z\\.grad' },
        { label: '每轮循环后清零 z.grad.zero_()', pattern: 'z\\.grad\\.zero_\\s*\\(\\s*\\)' },
      ],
    },
  },
  K22: {
    extraQuestions: [
      {
        id: 'ex_k22_3', concept: 'K22', conceptName: 'ReLU', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '使用 ReLU 作为激活函数时，工程上最推荐配套的权重初始化方法是？',
        options: [{ key: 'A', text: 'Kaiming（He）初始化（考虑了 ReLU 截断一半负激活的方差修正）' }, { key: 'B', text: '全部初始化为 -10' }, { key: 'C', text: '全部初始化为 0' }, { key: 'D', text: '全部初始化为 +100' }],
        answer: 'A',
        causes: { B: '全负初始化会瞬间让所有 ReLU 神经元死亡', C: '全 0 无法打破对称性', D: '过大初始值导致梯度爆炸' },
        explanation: 'He 初始化方差设为 2 / n_in，精准补偿 ReLU 丢弃负半轴带来的方差减半。',
      },
      {
        id: 'ex_k22_4', concept: 'K22', conceptName: 'ReLU', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '已知 LeakyReLU(z) = max(0.01z, z)，输入 z = -10.0 时的输出与导数分别为？',
        options: [{ key: 'A', text: '输出 -0.1，导数 0.01' }, { key: 'B', text: '输出 0.0，导数 0.0' }, { key: 'C', text: '输出 10.0，导数 -1.0' }, { key: 'D', text: '输出 -10.0，导数 1.0' }],
        answer: 'A',
        causes: { B: '那是普通 ReLU 的行为', C: '混淆了绝对值函数', D: '忽略了负斜率 0.01' },
        explanation: '负半轴保留 0.01 的微小斜率，避免神经元彻底失去更新能力。',
      },
      {
        id: 'ex_k22_5', concept: 'K22', conceptName: 'ReLU', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '数学上 ReLU 在 z = 0 处存在尖角不可导，PyTorch 反向传播遇到 z = 0 时如何处理？',
        options: [{ key: 'A', text: '按工程次梯度约定直接取导数为 0（且浮点精确命中 0 的概率极低）' }, { key: 'B', text: '直接抛出除零异常终止训练' }, { key: 'C', text: '随机返回 -100 到 100' }, { key: 'D', text: '跳过整个 batch 不更新' }],
        answer: 'A',
        causes: { B: '框架做了稳定次梯度定义，不会报错', C: '确定性次梯度，不随机', D: '照常完成反向传播' },
        explanation: '次梯度约定保证了 ReLU 在全实数域的反向传播平稳无报错。',
      },
    ],
    coding: {
      id: 'code_k22', title: '从零手写 ReLU 与 LeakyReLU 并验证反向传播', difficulty: '基础',
      prompt: '不使用 `nn.ReLU`，仅用 `torch.clamp` 或 `torch.where` 实现 `my_relu(x)` 与 `my_leaky_relu(x, alpha=0.01)`，在 x = [-2.0, 0.5, 3.0] 上验证前向输出与反向梯度。',
      expectedOutput: 'my_relu grad=[0,1,1], leaky_relu grad=[0.01,1,1]',
      starterCode: `import torch

def my_relu(x):
    # TODO 1: 使用 torch.clamp(x, min=0.0) 或 torch.maximum 实现 ReLU
    return None

def my_leaky_relu(x, alpha=0.01):
    # TODO 2: 使用 torch.where 实现 LeakyReLU
    return None

x = torch.tensor([-2.0, 0.5, 3.0], requires_grad=True)
my_leaky_relu(x, 0.01).sum().backward()
print("LeakyReLU grad:", x.grad)`,
      hint: 'torch.clamp(x, min=0.0) 和 torch.where(x > 0, x, alpha * x)。',
      solutionCode: `import torch

def my_relu(x):
    return torch.clamp(x, min=0.0)

def my_leaky_relu(x, alpha=0.01):
    return torch.where(x > 0, x, alpha * x)

x = torch.tensor([-2.0, 0.5, 3.0], requires_grad=True)
my_leaky_relu(x, 0.01).sum().backward()
assert torch.allclose(x.grad, torch.tensor([0.01, 1.0, 1.0]))
print("LeakyReLU grad:", x.grad)`,
      checks: [
        { label: '手写 my_relu（clamp / maximum / where）', pattern: '(clamp|maximum|where)\\s*\\(' },
        { label: '手写 my_leaky_relu 处理负半轴 alpha * x', pattern: 'alpha\\s*\\*\\s*x' },
        { label: '验证反向梯度', pattern: 'backward\\s*\\(\\s*\\)' },
      ],
    },
  },
  K23: {
    extraQuestions: [
      {
        id: 'ex_k23_3', concept: 'K23', conceptName: '多层感知机', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '一个三层网络输入 784 维，两层隐藏层均为 256 维，输出 10 维（均含偏置），其总参数量约为？',
        options: [{ key: 'A', text: '约 26.9 万（784×256+256 + 256×256+256 + 256×10+10）' }, { key: 'B', text: '1,306（直接把各层维度相加）' }, { key: 'C', text: '7,840' }, { key: 'D', text: '超过 1,000 万' }],
        answer: 'A',
        causes: { B: '权重矩阵参数是相邻层维度的乘积而非求和', C: '遗漏了隐藏层', D: '高估了数量级' },
        explanation: '200,960 + 65,792 + 2,570 = 269,322 个可学习参数。',
      },
      {
        id: 'ex_k23_4', concept: 'K23', conceptName: '多层感知机', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '根据通用逼近定理，单隐藏层 MLP 理论上已能逼近任意连续函数，为什么实践中我们仍倾向于使用“更深”的网络？',
        options: [{ key: 'A', text: '深层结构通过层级特征复用，可以用指数级更少的参数表达复杂函数且泛化更好' }, { key: 'B', text: '因为单隐藏层在 PyTorch 中无法编写' }, { key: 'C', text: '因为深层网络永远不会过拟合' }, { key: 'D', text: '因为深层网络不需要激活函数' }],
        answer: 'A',
        causes: { B: '单隐藏层极易编写', C: '过深同样会过拟合', D: '深层同样依赖激活函数' },
        explanation: '层次化抽象（像素→边缘→纹理→物体）让深度网络在参数效率和泛化能力上远胜超宽浅层网络。',
      },
      {
        id: 'ex_k23_5', concept: 'K23', conceptName: '多层感知机', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '构建面向 Fashion-MNIST (1×28×28) 的 MLP 分类器时，输入进入第一个 `nn.Linear(784, 256)` 之前必须先加？',
        options: [{ key: 'A', text: 'nn.Flatten() 将图像展平为 (N, 784)' }, { key: 'B', text: 'nn.Softmax()' }, { key: 'C', text: 'nn.CrossEntropyLoss()' }, { key: 'D', text: 'nn.AvgPool2d(28)' }],
        answer: 'A',
        causes: { B: '不能在输入端加 Softmax', C: '损失函数不在网络输入层', D: '28×28 池化成 1×1 会丢光所有空间细节' },
        explanation: '全连接层要求二维特征矩阵 (N, 784)，因此前端需加 `nn.Flatten()`。',
      },
    ],
    coding: {
      id: 'code_k23', title: '搭建带 Dropout 的两隐藏层 MLP 并统计参数总量', difficulty: '基础',
      prompt: '使用 `nn.Sequential` 搭建面向 28×28 灰度图的多层感知机：`Flatten → Linear(784,256) → ReLU → Dropout(0.2) → Linear(256,128) → ReLU → Dropout(0.5) → Linear(128,10)`，输入 (16,1,28,28) 验证输出形状并打印总参数量。',
      expectedOutput: 'out.shape=(16, 10), params=235,146',
      starterCode: `import torch
import torch.nn as nn

# TODO 1: 构建 784 -> 256 -> 128 -> 10 的 MLP（含 Flatten, ReLU, Dropout）
mlp = None

x = torch.randn(16, 1, 28, 28)
out = mlp(x)
# TODO 2: 统计并打印总参数量
total_params = sum(p.numel() for p in mlp.parameters())
print(out.shape, total_params)`,
      hint: '参照 D2L 简洁实现依次填入 nn.Flatten(), nn.Linear, nn.ReLU, nn.Dropout。',
      solutionCode: `import torch
import torch.nn as nn

mlp = nn.Sequential(
    nn.Flatten(),
    nn.Linear(784, 256), nn.ReLU(), nn.Dropout(0.2),
    nn.Linear(256, 128), nn.ReLU(), nn.Dropout(0.5),
    nn.Linear(128, 10),
)

x = torch.randn(16, 1, 28, 28)
out = mlp(x)
total_params = sum(p.numel() for p in mlp.parameters())
assert out.shape == (16, 10)
print(out.shape, total_params)`,
      checks: [
        { label: '包含 nn.Flatten() 展平输入', pattern: 'nn\\.Flatten\\s*\\(' },
        { label: '包含 784→256→128→10 全连接结构', pattern: 'Linear\\s*\\(\\s*784\\s*,\\s*256\\s*\\)[\\s\\S]*Linear\\s*\\(\\s*256\\s*,\\s*128\\s*\\)[\\s\\S]*Linear\\s*\\(\\s*128\\s*,\\s*10\\s*\\)' },
        { label: '在隐藏层后加入 nn.Dropout', pattern: 'nn\\.Dropout\\s*\\(' },
      ],
    },
  },
  K24: {
    extraQuestions: [
      {
        id: 'ex_k24_3', concept: 'K24', conceptName: '前向传播', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '在 `class MyNet(nn.Module)` 的 `__init__` 方法开头，为什么必须调用 `super().__init__()`？',
        options: [{ key: 'A', text: '初始化父类 nn.Module 内部的参数/子模块注册字典，否则赋值子层会直接报错' }, { key: 'B', text: '只是注释规范，不写也能正常运行' }, { key: 'C', text: '用于自动下载数据集' }, { key: 'D', text: '用于把模型转到 GPU' }],
        answer: 'A',
        causes: { B: '不调用 super().__init__() 会立刻报 AttributeError', C: '与数据集无关', D: '与设备迁移无关' },
        explanation: '`nn.Module` 依赖父类初始化建立 `_modules` 与 `_parameters` 容器。',
      },
      {
        id: 'ex_k24_4', concept: 'K24', conceptName: '前向传播', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '在 `nn.Module` 中保存一组动态数量的子层时，应使用 `nn.ModuleList` 而不是普通 Python `list`，原因是？',
        options: [{ key: 'A', text: '普通 list 中的子层不会被注册进 model.parameters()，导致优化器更新不到且 .to(device) 失效' }, { key: 'B', text: 'Python list 不能存放对象' }, { key: 'C', text: 'ModuleList 只能存 2 个层' }, { key: 'D', text: '两者行为完全相同' }],
        answer: 'A',
        causes: { B: 'Python list 可以存放对象，但 PyTorch 扫描不到内部参数', C: '支持任意数量层', D: '参数注册机制完全不同' },
        explanation: '工程高频踩坑点：动态网络层列表必须用 `nn.ModuleList` 或 `nn.Sequential` 包装。',
      },
      {
        id: 'ex_k24_5', concept: 'K24', conceptName: '前向传播', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '如果在 `forward(self, x)` 中打印每层张量形状，最实用的用途是？',
        options: [{ key: 'A', text: '快速排查各层输入输出维度是否匹配（尤其是卷积到全连接衔接处）' }, { key: 'B', text: '提升模型测试集准确率' }, { key: 'C', text: '减少 GPU 显存占用' }, { key: 'D', text: '加速训练 5 倍' }],
        answer: 'A',
        causes: { B: '打印形状不影响精度', C: '不改变显存', D: '高频打印反而拖慢训练，调试完应关闭' },
        explanation: '用随机假输入 `torch.randn(1, ...)` 跑一遍前向检查每层 shape 是最快的排错方式。',
      },
    ],
    coding: {
      id: 'code_k24', title: '手写带残差跳跃连接（Residual Skip）的前向传播块', difficulty: '核心',
      prompt: '继承 `nn.Module` 实现一个残差块 `ResMLPBlock(dim)`：输入 x 先经 `Linear(dim, dim) → ReLU → Linear(dim, dim)` 得到 F(x)，再与原始输入做跳跃相加 `ReLU(F(x) + x)` 输出，并验证输入输出同形。',
      expectedOutput: 'out.shape == x.shape == (8, 32)',
      starterCode: `import torch
import torch.nn as nn

class ResMLPBlock(nn.Module):
    def __init__(self, dim):
        super().__init__()
        # TODO 1: 定义两层 Linear(dim, dim)
        self.fc1 = None
        self.fc2 = None

    def forward(self, x):
        # TODO 2: 实现残差前向 ReLU(fc2(ReLU(fc1(x))) + x)
        return None

block = ResMLPBlock(32)
x = torch.randn(8, 32)
print(block(x).shape)`,
      hint: 'h = torch.relu(self.fc1(x)); return torch.relu(self.fc2(h) + x)。',
      solutionCode: `import torch
import torch.nn as nn

class ResMLPBlock(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.fc1 = nn.Linear(dim, dim)
        self.fc2 = nn.Linear(dim, dim)

    def forward(self, x):
        h = torch.relu(self.fc1(x))
        return torch.relu(self.fc2(h) + x)

block = ResMLPBlock(32)
x = torch.randn(8, 32)
out = block(x)
assert out.shape == x.shape
print(out.shape)`,
      checks: [
        { label: '调用 super().__init__() 并定义两个 Linear 层', pattern: 'super\\(\\)\\.__init__[\\s\\S]*nn\\.Linear' },
        { label: '在 forward 中包含残差跳跃相加 + x', pattern: '\\+\\s*x' },
      ],
    },
  },
  K25: {
    extraQuestions: [
      {
        id: 'ex_k25_3', concept: 'K25', conceptName: '过拟合', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: 'Inverted Dropout 在训练期随机以概率 p 丢弃神经元时，为什么要把保留下来的激活值除以 `(1 - p)`？',
        options: [{ key: 'A', text: '保持训练期激活期望值不变，这样测试期关闭 Dropout 时无需任何额外缩放' }, { key: 'B', text: '为了让输出值变小' }, { key: 'C', text: '为了把权重衰减置为 0' }, { key: 'D', text: '为了防止除以 0' }],
        answer: 'A',
        causes: { B: '除以 (1-p) 是放大保留项以补偿被清零项', C: '与权重衰减无关', D: 'p=1 时会单独返回全 0' },
        explanation: 'D2L 暂退法经典考点：E[mask * X / (1-p)] = (1-p)*X / (1-p) = X，保证训练测试尺度一致。',
      },
      {
        id: 'ex_k25_4', concept: 'K25', conceptName: '过拟合', chapter: 4, dimension: 'optim', difficulty: '核心',
        prompt: '使用权重衰减（L₂ 正则化）时，为什么工程惯例通常只对权重 `weight` 衰减而很少对偏置 `bias` 衰减？',
        options: [{ key: 'A', text: '偏置仅控制整体平移而非拟合局部斜率，不衰减偏置可避免不必要欠拟合' }, { key: 'B', text: '因为偏置不能求平方' }, { key: 'C', text: '因为 PyTorch 禁止对偏置加 weight_decay' }, { key: 'D', text: '因为偏置永远为 0' }],
        answer: 'A',
        causes: { B: '数学上可求平方但通常无需惩罚', C: 'PyTorch 优化器支持参数分组精细控制', D: '偏置是可学习非零参数' },
        explanation: 'D2L 权重衰减经典思考题：正则化主要限制高维权重对单个特征的过度敏感。',
      },
      {
        id: 'ex_k25_5', concept: 'K25', conceptName: '过拟合', chapter: 4, dimension: 'optim', difficulty: '基础',
        prompt: '“早停（Early Stopping）”防止过拟合的核心操作是？',
        options: [{ key: 'A', text: '监控验证集损失，在验证损失连续多轮不再下降甚至回升前保存最佳模型并停止训练' }, { key: 'B', text: '只训练 1 个 batch 就立刻结束' }, { key: 'C', text: '把训练集删掉一半' }, { key: 'D', text: '训练到训练损失完全等于 0 为止' }],
        answer: 'A',
        causes: { B: '过早停止会导致严重欠拟合', C: '减少数据反而加剧过拟合', D: '训到训练损失为 0 往往已经严重过拟合' },
        explanation: '早停在验证泛化误差最低点及时锁住模型参数，简单且极有效。',
      },
    ],
    coding: {
      id: 'code_k25', title: '从零实现 D2L Inverted Dropout 层（含期望守恒验证）', difficulty: '核心',
      prompt: '编写 `dropout_layer(X, p)`：当 `p == 0` 返回原张量，当 `p == 1` 返回全 0，否则按 `mask = (torch.rand(X.shape) > p).float()` 返回 `mask * X / (1.0 - p)`，并在全 1 大矩阵上验证输出均值仍接近 1.0。',
      expectedOutput: '输出均值 ≈ 1.0（期望不变）',
      starterCode: `import torch

def dropout_layer(X, p):
    assert 0 <= p <= 1
    if p == 1:
        return torch.zeros_like(X)
    if p == 0:
        return X
    # TODO: 生成伯努利掩码 mask 并按 Inverted Dropout 缩放返回
    return None

X = torch.ones(1000, 100)
Y = dropout_layer(X, 0.5)
print("输出均值（应接近 1.0）:", Y.mean().item())`,
      hint: 'mask = (torch.rand(X.shape, device=X.device) > p).float(); return mask * X / (1.0 - p)。',
      solutionCode: `import torch

def dropout_layer(X, p):
    assert 0 <= p <= 1
    if p == 1:
        return torch.zeros_like(X)
    if p == 0:
        return X
    mask = (torch.rand(X.shape, device=X.device) > p).float()
    return mask * X / (1.0 - p)

X = torch.ones(1000, 100)
Y = dropout_layer(X, 0.5)
assert abs(Y.mean().item() - 1.0) < 0.05
print("输出均值:", round(Y.mean().item(), 4))`,
      checks: [
        { label: '使用 torch.rand 生成随机丢弃掩码 mask', pattern: 'torch\\.rand\\s*\\(' },
        { label: '按 Inverted Dropout 除以 (1.0 - p) 保持期望不变', pattern: '/\\s*\\(\\s*1(\\.0)?\\s*-\\s*p\\s*\\)' },
      ],
    },
  },
  K26: {
    extraQuestions: [
      {
        id: 'ex_k26_3', concept: 'K26', conceptName: '损失函数', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '对于二分类任务，PyTorch 官方更推荐使用 `nn.BCEWithLogitsLoss()` 而不是 `Sigmoid + nn.BCELoss()`，主要原因是？',
        options: [{ key: 'A', text: '内部融合 Log-Sum-Exp 技巧，数值更稳定且避免 log(0) 产生 NaN' }, { key: 'B', text: 'BCELoss 不支持 GPU' }, { key: 'C', text: 'BCEWithLogitsLoss 不需要标签' }, { key: 'D', text: '两者计算速度相差 100 倍' }],
        answer: 'A',
        causes: { B: '均支持 GPU', C: '监督损失均需标签', D: '核心优势是数值稳定性' },
        explanation: '将激活与对数似然合并在一个算子内计算，彻底消除极小概率取对数的下溢风险。',
      },
      {
        id: 'ex_k26_4', concept: 'K26', conceptName: '损失函数', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '当多分类数据集中某些类别样本极少（严重类别不平衡）时，给 `nn.CrossEntropyLoss(weight=...)` 传入类别权重的作用是？',
        options: [{ key: 'A', text: '放大少数类别错判时的损失惩罚，迫使模型重视少数类' }, { key: 'B', text: '直接删除多数类样本' }, { key: 'C', text: '改变模型输出维度' }, { key: 'D', text: '关闭反向传播' }],
        answer: 'A',
        causes: { B: '不删除样本，仅对损失加权', C: '不改变输出类别数', D: '正常反向传播' },
        explanation: '加权交叉熵（及 Focal Loss）是应对长尾与不平衡分类的经典损失改造策略。',
      },
      {
        id: 'ex_k26_5', concept: 'K26', conceptName: '损失函数', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '标签平滑（Label Smoothing，如 `nn.CrossEntropyLoss(label_smoothing=0.1)`）的作用是？',
        options: [{ key: 'A', text: '软化硬独热标签防止模型过度自信，提升泛化与校准度' }, { key: 'B', text: '把所有标签都变成 0' }, { key: 'C', text: '把回归问题转成分类问题' }, { key: 'D', text: '加速数据加载' }],
        answer: 'A',
        causes: { B: '只是把 1.0 微调为如 0.91，其余类分摊少量概率', C: '用于分类任务正则化', D: '作用于损失计算而非 I/O' },
        explanation: '防止 logits 无限拉大引发过拟合，是现代视觉与语言分类的常用技巧。',
      },
    ],
    coding: {
      id: 'code_k26', title: '按任务类型正确组合回归、二分类与多分类损失', difficulty: '基础',
      prompt: '分别对①回归预测 pred_reg(4,1) vs y_reg(4,1)、②二分类 logits_bin(4,1) vs y_bin(4,1)、③5 分类 logits_cls(4,5) vs y_cls(4,)（torch.long）计算 MSELoss、BCEWithLogitsLoss 与 CrossEntropyLoss。',
      expectedOutput: '三类损失均为正标量',
      starterCode: `import torch
import torch.nn as nn

# 1. 回归
pred_reg, y_reg = torch.randn(4, 1), torch.randn(4, 1)
# 2. 二分类
logits_bin, y_bin = torch.randn(4, 1), torch.tensor([[1.], [0.], [1.], [0.]])
# 3. 多分类 (5类)
logits_cls, y_cls = torch.randn(4, 5), torch.tensor([0, 2, 4, 1], dtype=torch.long)

# TODO: 分别实例化对应损失函数并计算 l_reg, l_bin, l_cls
l_reg = None
l_bin = None
l_cls = None

print(l_reg.item(), l_bin.item(), l_cls.item())`,
      hint: '依次使用 nn.MSELoss()、nn.BCEWithLogitsLoss() 和 nn.CrossEntropyLoss()。',
      solutionCode: `import torch
import torch.nn as nn

pred_reg, y_reg = torch.randn(4, 1), torch.randn(4, 1)
logits_bin, y_bin = torch.randn(4, 1), torch.tensor([[1.], [0.], [1.], [0.]])
logits_cls, y_cls = torch.randn(4, 5), torch.tensor([0, 2, 4, 1], dtype=torch.long)

l_reg = nn.MSELoss()(pred_reg, y_reg)
l_bin = nn.BCEWithLogitsLoss()(logits_bin, y_bin)
l_cls = nn.CrossEntropyLoss()(logits_cls, y_cls)

print(round(l_reg.item(), 4), round(l_bin.item(), 4), round(l_cls.item(), 4))`,
      checks: [
        { label: '回归任务使用 nn.MSELoss', pattern: 'nn\\.MSELoss\\s*\\(' },
        { label: '二分类任务使用 nn.BCEWithLogitsLoss', pattern: 'nn\\.BCEWithLogitsLoss\\s*\\(' },
        { label: '多分类任务使用 nn.CrossEntropyLoss', pattern: 'nn\\.CrossEntropyLoss\\s*\\(' },
      ],
    },
  },
  K27: {
    extraQuestions: [
      {
        id: 'ex_k27_3', concept: 'K27', conceptName: 'Softmax', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '在大语言模型或知识蒸馏中给 Softmax 引入温度参数 T：`softmax(o / T)`，当温度 T 增大（T > 1）时，输出概率分布会？',
        options: [{ key: 'A', text: '变得更加平缓均匀（熵增大，次优类别获得更高概率）' }, { key: 'B', text: '变得更加尖锐，趋近 one-hot' }, { key: 'C', text: '概率总和不再等于 1' }, { key: 'D', text: '所有概率变为负数' }],
        answer: 'A',
        causes: { B: 'T 趋近 0 时分布才变尖锐', C: '无论 T>0 取何值总和恒为 1', D: '指数输出恒正' },
        explanation: '除以较大温度 T 会缩小各 logit 差距，软化概率分布；T 很小时则突出最高分项。',
      },
      {
        id: 'ex_k27_4', concept: 'K27', conceptName: 'Softmax', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '当类别数 C = 2 时，Softmax 退化为以下哪个经典函数？',
        options: [{ key: 'A', text: 'Logistic Sigmoid 函数' }, { key: 'B', text: 'ReLU 函数' }, { key: 'C', text: 'L₂ 范数' }, { key: 'D', text: '均方误差' }],
        answer: 'A',
        causes: { B: 'ReLU 无概率归一化性质', C: '范数不是概率映射', D: 'MSE 是损失函数' },
        explanation: 'e^{o1}/(e^{o1}+e^{o2}) = 1 / (1 + e^{-(o1-o2)}) = σ(o1 - o2)。',
      },
      {
        id: 'ex_k27_5', concept: 'K27', conceptName: 'Softmax', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '对推理阶段的 logits 做分类预测时，如果只需要知道最终预测类别下标而不需要具体概率值，还需要调用 Softmax 吗？',
        options: [{ key: 'A', text: '不需要，因为 Softmax 单调保序，直接对 logits 取 `argmax(dim=1)` 结果完全一致' }, { key: 'B', text: '必须调用，否则 argmax 结果不同' }, { key: 'C', text: 'logits 不能调用 argmax' }, { key: 'D', text: '必须先做 ReLU 再 argmax' }],
        answer: 'A',
        causes: { B: 'exp 单调递增，最大值位置完全不变', C: '任意张量均可取 argmax', D: '若所有 logits 为负，ReLU 会毁掉大小排序' },
        explanation: 'Softmax 严格保序，跳过它直接 argmax 更省推理计算。',
      },
    ],
    coding: {
      id: 'code_k27', title: '从零手写数值稳定版 Softmax（防 exp(1000) 上溢）', difficulty: '核心',
      prompt: '编写 `stable_softmax(logits)`：先沿 `dim=1, keepdim=True` 减去每行最大值，再求指数并除以行和。在极大数值 `[[1000.0, 1001.0, 999.0]]` 上验证无 NaN 且与 `torch.softmax` 误差小于 1e-6。',
      expectedOutput: '无 NaN，概率和 = 1.0，误差 < 1e-6',
      starterCode: `import torch

def stable_softmax(logits):
    # TODO: 减去每行最大值（keepdim=True）再做指数归一化
    return None

big_logits = torch.tensor([[1000.0, 1001.0, 999.0]])
p1 = stable_softmax(big_logits)
p2 = torch.softmax(big_logits, dim=1)
print("手写:", p1, "官方:", p2)`,
      hint: 'shifted = logits - logits.max(dim=1, keepdim=True).values; exps = torch.exp(shifted); return exps / exps.sum(dim=1, keepdim=True)。',
      solutionCode: `import torch

def stable_softmax(logits):
    shifted = logits - logits.max(dim=1, keepdim=True).values
    exps = torch.exp(shifted)
    return exps / exps.sum(dim=1, keepdim=True)

big_logits = torch.tensor([[1000.0, 1001.0, 999.0]])
p1 = stable_softmax(big_logits)
p2 = torch.softmax(big_logits, dim=1)
assert not torch.isnan(p1).any() and torch.allclose(p1, p2)
print("手写:", p1)`,
      checks: [
        { label: '减去每行最大值 max(dim=1, keepdim=True) 防溢出', pattern: 'max\\s*\\([^)]*dim\\s*=\\s*1[^)]*keepdim\\s*=\\s*True' },
        { label: '使用 torch.exp 计算指数', pattern: 'torch\\.exp\\s*\\(' },
        { label: '沿 dim=1 求和归一化', pattern: 'sum\\s*\\([^)]*dim\\s*=\\s*1' },
      ],
    },
  },
  K28: {
    extraQuestions: [
      {
        id: 'ex_k28_3', concept: 'K28', conceptName: '交叉熵', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: 'Softmax 与交叉熵联合求导后，单个样本损失 l 对输出层 logits 向量 o 的梯度 ∂l/∂o 化简为极其优雅的形式：',
        formula: '\\frac{\\partial l}{\\partial \\mathbf{o}} = \\hat{\\mathbf{y}} - \\mathbf{y}_{\\text{one-hot}}',
        options: [{ key: 'A', text: 'ŷ - y（预测概率分布减去真实独热标签）' }, { key: 'B', text: 'ŷ · y' }, { key: 'C', text: 'log(ŷ)' }, { key: 'D', text: 'ŷ(1 - ŷ)' }],
        answer: 'A',
        causes: { B: '应是差值而非乘积', C: 'log 已在求导中被消去', D: '那是 Sigmoid 导数形式，正是交叉熵避免了它的饱和问题' },
        explanation: '预测概率偏离真实标签多少，梯度就精确反馈多少，无饱和停滞问题。',
      },
      {
        id: 'ex_k28_4', concept: 'K28', conceptName: '交叉熵', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '对于一个 10 分类任务，初始随机猜测（每类预测概率均为 0.1）时，期望交叉熵损失大约是多少？',
        formula: '-\\ln(0.1) = \\ln(10) \\approx 2.3026',
        options: [{ key: 'A', text: '约 2.30（即 ln 10）' }, { key: 'B', text: '约 0.10' }, { key: 'C', text: '约 10.0' }, { key: 'D', text: '约 0.0' }],
        answer: 'A',
        causes: { B: '那是概率值不是负对数', C: '忘记取自然对数', D: '预测全对时损失才趋近 0' },
        explanation: '这是调试分类模型的绝佳“哨兵数”：10 分类初始 loss 应在 2.30 附近，若偏离太远说明初始化或输入尺度有问题！',
      },
      {
        id: 'ex_k28_5', concept: 'K28', conceptName: '交叉熵', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '使用 `nn.CrossEntropyLoss()` 时，标签张量 `y` 的形状与数据类型必须满足？',
        options: [{ key: 'A', text: '一维整数索引张量，形状 (N,)，dtype 为 torch.long (int64)' }, { key: 'B', text: '二维浮点张量 (N, 1)' }, { key: 'C', text: '字符串列表 ["cat", "dog"]' }, { key: 'D', text: '布尔类型 torch.bool' }],
        answer: 'A',
        causes: { B: '传 (N, 1) 或 float 会直接报维度/类型错误', C: '须先映射为整数类号 0..C-1', D: '不能用布尔类型' },
        explanation: 'PyTorch `CrossEntropyLoss` 直接用整数下标索引对应类别的 log-softmax 值。',
      },
    ],
    coding: {
      id: 'code_k28', title: '手写负对数似然交叉熵并与官方 CrossEntropyLoss 验证梯度 ŷ - y', difficulty: '核心',
      prompt: '对 logits(2, 3)（`requires_grad=True`）和目标标签 y=[0, 2]，用 `F.log_softmax` + 高级索引手写交叉熵损失，验证与 `nn.CrossEntropyLoss()` 一致，并验证反向梯度 `logits.grad` 等于 `(softmax(logits) - one_hot(y)) / N`。',
      expectedOutput: '手写与官方损失误差 < 1e-6，梯度精确等于 (ŷ - y)/N',
      starterCode: `import torch
import torch.nn as nn
import torch.nn.functional as F

logits = torch.tensor([[2.0, 0.5, -1.0], [0.2, 0.1, 1.5]], requires_grad=True)
y = torch.tensor([0, 2], dtype=torch.long)

# TODO 1: 手写交叉熵: -log_softmax(logits, dim=1)[range(N), y].mean()
log_probs = F.log_softmax(logits, dim=1)
my_loss = None

# TODO 2: 对比官方 nn.CrossEntropyLoss 并验证反向梯度
ref_loss = nn.CrossEntropyLoss()(logits, y)
print("手写:", my_loss, "官方:", ref_loss)`,
      hint: 'my_loss = -log_probs[torch.arange(len(y)), y].mean(); my_loss.backward()。',
      solutionCode: `import torch
import torch.nn as nn
import torch.nn.functional as F

logits = torch.tensor([[2.0, 0.5, -1.0], [0.2, 0.1, 1.5]], requires_grad=True)
y = torch.tensor([0, 2], dtype=torch.long)

log_probs = F.log_softmax(logits, dim=1)
my_loss = -log_probs[torch.arange(len(y)), y].mean()
ref_loss = nn.CrossEntropyLoss()(logits, y)
assert torch.allclose(my_loss, ref_loss)

my_loss.backward()
expected_grad = (torch.softmax(logits.detach(), dim=1) - F.one_hot(y, 3).float()) / len(y)
assert torch.allclose(logits.grad, expected_grad)
print("验证通过! loss =", my_loss.item())`,
      checks: [
        { label: '使用 log_softmax 计算对数概率', pattern: 'log_softmax\\s*\\(' },
        { label: '按真实标签索引取负均值 -log_probs[..., y].mean()', pattern: '-\\s*log_probs\\[.*y\\]\\.mean\\s*\\(\\s*\\)' },
        { label: '调用 backward() 验证梯度', pattern: 'backward\\s*\\(\\s*\\)' },
      ],
    },
  },
  K29: {
    extraQuestions: [
      {
        id: 'ex_k29_3', concept: 'K29', conceptName: '计算图', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '在单隐藏层计算图中，若不给隐藏层加偏置，共有哪些中间变量需要前向缓存供反向传播复用？',
        options: [{ key: 'A', text: '线性中间变量 z、隐藏激活 h（以及输出 o）' }, { key: 'B', text: '不需要保存任何中间变量' }, { key: 'C', text: '只保存超参数 λ' }, { key: 'D', text: '只保存最终目标 J' }],
        answer: 'A',
        causes: { B: '不保存中间变量则反传时必须重算或无法算梯度', C: '超参数不是前向中间变量', D: '仅靠标量 J 无法求出 ∂J/∂W⁽¹⁾ 和 ∂J/∂W⁽²⁾' },
        explanation: '算 ∂J/∂W⁽²⁾ 需用 h，算 ∂J/∂z 需用 z 求 φ\'(z)，因此前向必须缓存这些中间变量。',
      },
      {
        id: 'ex_k29_4', concept: 'K29', conceptName: '计算图', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '在 PyTorch 中若想对同一个计算图连续调用两次 `.backward()`（例如计算高阶导或双损失项），第一次调用需传？',
        options: [{ key: 'A', text: 'retain_graph=True（保留计算图不立即释放）' }, { key: 'B', text: 'shuffle=True' }, { key: 'C', text: 'keepdim=True' }, { key: 'D', text: 'bias=False' }],
        answer: 'A',
        causes: { B: 'shuffle 属于 DataLoader', C: 'keepdim 属于归约运算', D: 'bias 属于网络层' },
        explanation: '默认第一次 backward() 后图即释放，显式 `retain_graph=True` 可保留图供二次反传。',
      },
      {
        id: 'ex_k29_5', concept: 'K29', conceptName: '计算图', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '在教材计算图中，最终节点 J = L + s 关于 L 与 s 的局部偏导数 ∂J/∂L 和 ∂J/∂s 分别是？',
        options: [{ key: 'A', text: '两者均为 1' }, { key: 'B', text: '分别为 λ 和 1' }, { key: 'C', text: '均为 0' }, { key: 'D', text: '分别为 L 和 s' }],
        answer: 'A',
        causes: { B: 'λ 在 s 内部，不在 J=L+s 节点', C: '加法算子导数为 1 不是 0', D: '混淆变量值与局部导数' },
        explanation: '加法门在反向传播中相当于“梯度分发器”，把上游梯度原样（×1）拷贝传给两个输入分支。',
      },
    ],
    coding: {
      id: 'code_k29', title: '构建带 L2 正则分支的单隐藏层 MLP 计算图并检查 grad_fn', difficulty: '核心',
      prompt: '严格复现教材计算图：x(4,1), W1(3,4), W2(2,3), λ=0.1。依次计算 `z=W1@x`、`h=tanh(z)`、`o=W2@h`、`L=0.5*(o**2).sum()`、`s=0.5*λ*(||W1||²+||W2||²)`、`J=L+s`，打印各节点的 `grad_fn` 并执行 `J.backward()`。',
      expectedOutput: '各节点 grad_fn 完整连通，W1.grad 与 W2.grad 非空',
      starterCode: `import torch

x = torch.randn(4, 1)
W1 = torch.randn(3, 4, requires_grad=True)
W2 = torch.randn(2, 3, requires_grad=True)
lam = 0.1

# TODO 1: 按计算图依次计算 z, h, o, L, s, J
z = None
h = None
o = None
L = None
s = None
J = None

# TODO 2: 打印 grad_fn 并执行 J.backward()
print("W1.grad shape:", W1.grad.shape, "W2.grad shape:", W2.grad.shape)`,
      hint: 'z = W1 @ x; h = torch.tanh(z); o = W2 @ h; L = 0.5 * (o ** 2).sum(); s = 0.5 * lam * ((W1**2).sum() + (W2**2).sum()); J = L + s; J.backward()。',
      solutionCode: `import torch

x = torch.randn(4, 1)
W1 = torch.randn(3, 4, requires_grad=True)
W2 = torch.randn(2, 3, requires_grad=True)
lam = 0.1

z = W1 @ x
h = torch.tanh(z)
o = W2 @ h
L = 0.5 * (o ** 2).sum()
s = 0.5 * lam * ((W1 ** 2).sum() + (W2 ** 2).sum())
J = L + s

print(z.grad_fn, h.grad_fn, J.grad_fn)
J.backward()
print("W1.grad shape:", W1.grad.shape, "W2.grad shape:", W2.grad.shape)`,
      checks: [
        { label: '按计算图构造 z, h, o 链路', pattern: 'W1\\s*@\\s*x[\\s\\S]*W2\\s*@\\s*h' },
        { label: '加入正则分支 s 并汇总 J = L + s', pattern: 'J\\s*=\\s*L\\s*\\+\\s*s' },
        { label: '执行 J.backward() 反传全图梯度', pattern: 'J\\.backward\\s*\\(\\s*\\)' },
      ],
    },
  },
  K30: {
    extraQuestions: [
      {
        id: 'ex_k30_3', concept: 'K30', conceptName: '反向传播', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '在教材单隐藏层模型中，最接近输入层的权重 W⁽¹⁾ 的完整梯度表达式为？',
        formula: '\\frac{\\partial J}{\\partial \\mathbf{W}^{(1)}} = \\frac{\\partial J}{\\partial \\mathbf{z}}\\mathbf{x}^\\top + \\lambda\\mathbf{W}^{(1)}',
        options: [{ key: 'A', text: '(∂J/∂z) xᵀ + λW⁽¹⁾' }, { key: 'B', text: '(∂J/∂h) xᵀ + λW⁽¹⁾' }, { key: 'C', text: '(∂J/∂o) hᵀ + λW⁽¹⁾' }, { key: 'D', text: 'λW⁽¹⁾' }],
        answer: 'A',
        causes: { B: '遗漏了激活函数导数 φ\'(z)', C: '那是输出层 W⁽²⁾ 的梯度', D: '遗漏了主损失反传梯度' },
        explanation: '因为 z = W⁽¹⁾x，所以链式法则把 ∂J/∂z 外积 xᵀ 再加上正则分支 λW⁽¹⁾。',
      },
      {
        id: 'ex_k30_4', concept: 'K30', conceptName: '反向传播', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '使用大批量（batch size）训练很深的神经网络时，最容易遇到“内存不足（OOM）”的直接原因是？',
        options: [{ key: 'A', text: '需要为反向传播保留的前向中间激活值总规模与“层数 × 批量大小”近似成正比' }, { key: 'B', text: '权重参数本身随批量大小线性变大' }, { key: 'C', text: '交叉熵损失变成二维矩阵' }, { key: 'D', text: '学习率自动增大' }],
        answer: 'A',
        causes: { B: '权重大小与 batch size 无关', C: '损失仍为标量', D: '学习率与显存无关' },
        explanation: '显存优化技术（如梯度检查点 Activation Checkpointing）正是通过少存中间激活、反传重算来省显存。',
      },
      {
        id: 'ex_k30_5', concept: 'K30', conceptName: '反向传播', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '在训练循环中，为什么说“前向传播和反向传播相互依赖”？',
        options: [{ key: 'A', text: '前向计算需要上次反向更新后的最新权重，反向计算又需要本次前向算出的中间激活值' }, { key: 'B', text: '两者必须同时在两个进程运行' }, { key: 'C', text: '前向和反向使用完全一样的公式' }, { key: 'D', text: '只需一次前向就可以做无限次反向' }],
        answer: 'A',
        causes: { B: '两者严格先后交替串行', C: '方向与算子均不同', D: '权重一变，旧中间值就失效' },
        explanation: '前向提供中间状态，反向提供参数更新，二者交替驱动模型收敛。',
      },
    ],
    coding: {
      id: 'code_k30', title: '手写单隐藏层 MLP 反向传播解析公式并与 PyTorch Autograd 对齐', difficulty: '进阶',
      prompt: '使用 `h = torch.tanh(z)`（导数 `1 - h²`），先用 `J.backward()` 得到自动梯度，再严格按教材公式手工推导 `dJ_do`、`dJ_dW2`、`dJ_dh`、`dJ_dz`、`dJ_dW1`，验证手工梯度与 `W1.grad`、`W2.grad` 误差均小于 1e-5！',
      expectedOutput: 'W1、W2 手工推导与 Autograd 误差均 < 1e-5',
      starterCode: `import torch

x = torch.randn(4, 1)
W1 = torch.randn(3, 4, requires_grad=True)
W2 = torch.randn(2, 3, requires_grad=True)
lam = 0.2

z = W1 @ x
h = torch.tanh(z)
o = W2 @ h
J = 0.5 * (o ** 2).sum() + 0.5 * lam * ((W1 ** 2).sum() + (W2 ** 2).sum())
J.backward()

# TODO: 按教材反向传播链式公式手工计算 dW2 和 dW1（不依赖 autograd）
with torch.no_grad():
    dJ_do = o
    dW2 = None
    dJ_dh = None
    dJ_dz = None   # 提示: tanh'(z) = 1 - h ** 2，按元素乘 *
    dW1 = None

print("W2 最大误差:", (W2.grad - dW2).abs().max().item())
print("W1 最大误差:", (W1.grad - dW1).abs().max().item())`,
      hint: 'dW2 = dJ_do @ h.T + lam * W2; dJ_dh = W2.T @ dJ_do; dJ_dz = dJ_dh * (1 - h ** 2); dW1 = dJ_dz @ x.T + lam * W1。',
      solutionCode: `import torch

x = torch.randn(4, 1)
W1 = torch.randn(3, 4, requires_grad=True)
W2 = torch.randn(2, 3, requires_grad=True)
lam = 0.2

z = W1 @ x
h = torch.tanh(z)
o = W2 @ h
J = 0.5 * (o ** 2).sum() + 0.5 * lam * ((W1 ** 2).sum() + (W2 ** 2).sum())
J.backward()

with torch.no_grad():
    dJ_do = o
    dW2 = dJ_do @ h.T + lam * W2
    dJ_dh = W2.T @ dJ_do
    dJ_dz = dJ_dh * (1.0 - h ** 2)
    dW1 = dJ_dz @ x.T + lam * W1

assert (W2.grad - dW2).abs().max().item() < 1e-5
assert (W1.grad - dW1).abs().max().item() < 1e-5
print("手写反传验证完全通过!")`,
      checks: [
        { label: '手工推导输出层梯度 dW2 = dJ_do @ h.T + lam * W2', pattern: 'dJ_do\\s*@\\s*h\\.T\\s*\\+\\s*lam\\s*\\*\\s*W2' },
        { label: '通过 W2.T @ dJ_do 与按元素乘激活导数求 dJ_dz', pattern: 'W2\\.T\\s*@\\s*dJ_do[\\s\\S]*\\*\\s*\\(\\s*1(\\.0)?\\s*-\\s*h\\s*\\*\\*\\s*2\\s*\\)' },
        { label: '手工推导输入层梯度 dW1 = dJ_dz @ x.T + lam * W1', pattern: 'dJ_dz\\s*@\\s*x\\.T\\s*\\+\\s*lam\\s*\\*\\s*W1' },
      ],
    },
  },
  K31: {
    extraQuestions: [
      {
        id: 'ex_k31_3', concept: 'K31', conceptName: '梯度清零', chapter: 5, dimension: 'backprop', difficulty: '核心',
        prompt: '使用 `optimizer.zero_grad(set_to_none=True)` 相比 `set_to_none=False`（置 0）有何工程优势？',
        options: [{ key: 'A', text: '直接释放梯度缓冲引用而非逐元素写 0，略微降低内存带宽开销且加速训练' }, { key: 'B', text: '会把模型权重设为 None' }, { key: 'C', text: '会跳过下一轮反向传播' }, { key: 'D', text: '仅能在 CPU 使用' }],
        answer: 'A',
        causes: { B: '只清空 .grad，不触碰权重 .data', C: '下一轮 backward 自动重新分配 .grad', D: 'GPU 上收益更明显' },
        explanation: 'PyTorch 2.x 已将 `set_to_none=True` 设为默认推荐行为。',
      },
      {
        id: 'ex_k31_4', concept: 'K31', conceptName: '梯度清零', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '在多步梯度累积（例如每 4 个小批量合并更新一次）时，每个小批量的损失在 `backward()` 前通常要？',
        options: [{ key: 'A', text: '除以累积步数 4（`(loss / 4).backward()`），保证累积后的梯度量级与大批量均值一致' }, { key: 'B', text: '乘以 4' }, { key: 'C', text: '取负号' }, { key: 'D', text: '加上 4' }],
        answer: 'A',
        causes: { B: '乘 4 会把梯度放大 16 倍', C: '取负号会变成梯度上升', D: '加常数不改变梯度但未缩放' },
        explanation: '4 步平均损失之和除以 4，恰好等于 4 倍大批量下的真实平均梯度。',
      },
      {
        id: 'ex_k31_5', concept: 'K31', conceptName: '梯度清零', chapter: 5, dimension: 'backprop', difficulty: '基础',
        prompt: '如果只用手动张量而没用 `optimizer`，给单个参数张量 `w` 清零梯度的正确写法是？',
        options: [{ key: 'A', text: 'w.grad.zero_()' }, { key: 'B', text: 'w.zero_()' }, { key: 'C', text: 'w.detach()' }, { key: 'D', text: 'del w' }],
        answer: 'A',
        causes: { B: 'w.zero_() 会把权重本身归零，毁掉参数！', C: 'detach 不会清零梯度', D: '删除变量会导致后续报错' },
        explanation: '务必对 `.grad` 属性清零，切勿误把参数 `w` 本身清零。',
      },
    ],
    coding: {
      id: 'code_k31', title: '实现 4 步梯度累积（Gradient Accumulation）训练片段', difficulty: '核心',
      prompt: '给定 `accum_steps = 4`，完善训练循环：每步执行 `(loss / accum_steps).backward()`，仅在 `(step + 1) % accum_steps == 0` 时调用 `optimizer.step()` 和 `optimizer.zero_grad(set_to_none=True)`。',
      expectedOutput: '每 4 个小批更新并清零一次参数梯度',
      starterCode: `import torch
import torch.nn as nn

model = nn.Linear(4, 2)
optimizer = torch.optim.SGD(model.parameters(), lr=0.05)
loss_fn = nn.CrossEntropyLoss()
accum_steps = 4
optimizer.zero_grad(set_to_none=True)

for step in range(8):
    x = torch.randn(8, 4)
    y = torch.randint(0, 2, (8,))
    loss = loss_fn(model(x), y)
    # TODO: 按 accum_steps 缩放损失反传，并每隔 4 步执行 step + zero_grad`,
      hint: '(loss / accum_steps).backward(); if (step + 1) % accum_steps == 0: optimizer.step(); optimizer.zero_grad(set_to_none=True)。',
      solutionCode: `import torch
import torch.nn as nn

model = nn.Linear(4, 2)
optimizer = torch.optim.SGD(model.parameters(), lr=0.05)
loss_fn = nn.CrossEntropyLoss()
accum_steps = 4
optimizer.zero_grad(set_to_none=True)

for step in range(8):
    x = torch.randn(8, 4)
    y = torch.randint(0, 2, (8,))
    loss = loss_fn(model(x), y)
    (loss / accum_steps).backward()
    if (step + 1) % accum_steps == 0:
        optimizer.step()
        optimizer.zero_grad(set_to_none=True)
        print(f"Step {step+1}: 完成一次 4 步累积更新")`,
      checks: [
        { label: '对损失除以 accum_steps 后调用 backward()', pattern: '\\(loss\\s*/\\s*accum_steps\\)\\.backward\\s*\\(\\s*\\)' },
        { label: '按 (step + 1) % accum_steps == 0 条件触发更新', pattern: '%\\s*accum_steps\\s*==\\s*0' },
        { label: '触发后依次调用 optimizer.step() 与 zero_grad', pattern: 'optimizer\\.step\\s*\\([\\s\\S]*optimizer\\.zero_grad\\s*\\(' },
      ],
    },
  },
  K32: {
    extraQuestions: [
      {
        id: 'ex_k32_3', concept: 'K32', conceptName: '图像张量', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '要把 PyTorch 中形状为 `(3, 224, 224)` 的 RGB 图像张量传给 `matplotlib.pyplot.imshow()` 显示，应先做？',
        options: [{ key: 'A', text: 'img.permute(1, 2, 0).cpu().numpy() 转为 (H, W, C)' }, { key: 'B', text: 'img.flatten()' }, { key: 'C', text: 'img.unsqueeze(0)' }, { key: 'D', text: '直接传入即可无需换轴' }],
        answer: 'A',
        causes: { B: '一维向量无法作为图像显示', C: 'imshow 不接受 4D 批张量', D: 'imshow 要求通道在最后一维 HWC' },
        explanation: 'PyTorch 用 CHW，Matplotlib/OpenCV 用 HWC，可视化前必须用 `permute(1, 2, 0)` 换轴。',
      },
      {
        id: 'ex_k32_4', concept: 'K32', conceptName: '图像张量', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '一张 28×28 的单通道灰度图（float32，每元素 4 字节）占用的内存大小约为？',
        options: [{ key: 'A', text: '3,136 字节（约 3.1 KB）' }, { key: 'B', text: '784 MB' }, { key: 'C', text: '28 字节' }, { key: 'D', text: '1 字节' }],
        answer: 'A',
        causes: { B: '数量级高估太多', C: '漏乘宽 28 和每元素 4 字节', D: '整张图有 784 个像素' },
        explanation: '1 × 28 × 28 × 4 bytes = 3,136 bytes。',
      },
      {
        id: 'ex_k32_5', concept: 'K32', conceptName: '图像张量', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '如果一张彩色图经 `Normalize(mean=0.5, std=0.5)` 后像素区间从 `[0, 1]` 映射到了什么范围？',
        options: [{ key: 'A', text: '[-1.0, +1.0]（以 0 为中心对称分布）' }, { key: 'B', text: '[0.5, 1.5]' }, { key: 'C', text: '[0, 255]' }, { key: 'D', text: '[-0.5, 0.5]' }],
        answer: 'A',
        causes: { B: '套错公式', C: '归一化后已是小浮点区间', D: '忘记除以 std=0.5' },
        explanation: '(0 - 0.5)/0.5 = -1.0，(1 - 0.5)/0.5 = +1.0，零中心输入更利于梯度优化。',
      },
    ],
    coding: {
      id: 'code_k32', title: '完成 uint8 图像张量 [0,255] → [-1,1] 规范化与反归一化', difficulty: '基础',
      prompt: '给定模拟的 HWC 格式 uint8 彩色图像 `raw_img(32, 32, 3)`，① 转 float32 并除以 255.0；② 换轴为 CHW 并补批维成 (1,3,32,32)；③ 线性映射到 [-1, 1] 区间 `(x - 0.5) / 0.5`。',
      expectedOutput: 'shape=(1, 3, 32, 32), 值域落在 [-1, 1]',
      starterCode: `import torch

raw_img = torch.randint(0, 256, (32, 32, 3), dtype=torch.uint8)

# TODO: 转为 float32 缩放到 [0,1]，转为 (1,3,32,32)，并映射到 [-1, 1]
tensor = None

print(tensor.shape, tensor.min().item(), tensor.max().item())`,
      hint: 'x = raw_img.float() / 255.0; x = x.permute(2, 0, 1).unsqueeze(0); tensor = (x - 0.5) / 0.5。',
      solutionCode: `import torch

raw_img = torch.randint(0, 256, (32, 32, 3), dtype=torch.uint8)
x = raw_img.float() / 255.0
x = x.permute(2, 0, 1).unsqueeze(0)
tensor = (x - 0.5) / 0.5

assert tensor.shape == (1, 3, 32, 32)
assert tensor.min() >= -1.0 and tensor.max() <= 1.0
print(tensor.shape, round(tensor.min().item(), 3), round(tensor.max().item(), 3))`,
      checks: [
        { label: '转为浮点并除以 255', pattern: 'float\\s*\\(\\s*\\)\\s*/\\s*255' },
        { label: '使用 permute(2, 0, 1) 与 unsqueeze(0) 转为 NCHW', pattern: 'permute\\s*\\(\\s*2\\s*,\\s*0\\s*,\\s*1\\s*\\)[\\s\\S]*unsqueeze\\s*\\(\\s*0\\s*\\)' },
        { label: '线性映射到 [-1, 1]', pattern: '-\\s*0\\.5\\s*\\)\\s*/\\s*0\\.5' },
      ],
    },
  },
  K33: {
    extraQuestions: [
      {
        id: 'ex_k33_3', concept: 'K33', conceptName: '卷积核', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '使用 1×1 卷积核（`nn.Conv2d(C_in, C_out, kernel_size=1)`）在现代 CNN（如 ResNet / GoogLeNet）中的核心作用是？',
        options: [{ key: 'A', text: '在不改变高宽空间分辨率的前提下，实现跨通道信息融合与通道升维/降维' }, { key: 'B', text: '把图像分辨率放大 2 倍' }, { key: 'C', text: '等价于 2×2 池化' }, { key: 'D', text: '毫无作用，等价于恒等映射' }],
        answer: 'A',
        causes: { B: '1×1 卷积不改变 H×W', C: '不执行下采样', D: '跨通道线性组合极有用，能大幅削减 3×3 卷积计算量' },
        explanation: '1×1 卷积等价于在每个像素位置上独立执行全连接层，是 Bottleneck 瓶颈块的核心。',
      },
      {
        id: 'ex_k33_4', concept: 'K33', conceptName: '卷积核', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '深度学习框架里的 `Conv2d` 严格数学上执行的是“互相关（Cross-correlation）”而非反转核后的卷积，这会影响学习效果吗？',
        options: [{ key: 'A', text: '完全不影响，因为卷积核权重是自动学习出来的，翻转前后表达能力完全等价' }, { key: 'B', text: '会导致准确率下降一半' }, { key: 'C', text: '导致无法反向传播' }, { key: 'D', text: '只能处理灰度图' }],
        answer: 'A',
        causes: { B: '翻转只是权重对称重排，拟合能力完全等价', C: '互相关完全可微', D: '与通道数无关' },
        explanation: 'D2L 6.2 经典说明：核权重是待学参数，是否翻转 180° 仅差一个对称索引。',
      },
      {
        id: 'ex_k33_5', concept: 'K33', conceptName: '卷积核', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '在 PyTorch 中，`nn.Conv2d(C_in, C_out, (k_h, k_w))` 的权重张量 `weight.shape` 顺序是？',
        options: [{ key: 'A', text: '(C_out, C_in, k_h, k_w)' }, { key: 'B', text: '(C_in, C_out, k_h, k_w)' }, { key: 'C', text: '(k_h, k_w, C_in, C_out)' }, { key: 'D', text: '(batch, C_out, k_h, k_w)' }],
        answer: 'A',
        causes: { B: '颠倒了输出与输入通道顺序', C: '那是 TensorFlow 的习惯', D: '权重不含 batch 维度' },
        explanation: '每个输出通道配备一组 C_in × k_h × k_w 的三维滤波器，故为 `(C_out, C_in, k_h, k_w)`。',
      },
    ],
    coding: {
      id: 'code_k33', title: '从零手写 D2L 二维互相关运算 corr2d(X, K)', difficulty: '核心',
      prompt: '不调用 `nn.Conv2d`，手写 D2L 经典函数 `corr2d(X, K)` 实现二维滑动窗口互相关，并在 3×3 输入 X 与 2×2 核 K 上验证输出为 `[[19, 25], [37, 43]]`。',
      expectedOutput: 'tensor([[19., 25.], [37., 43.]])',
      starterCode: `import torch

def corr2d(X, K):
    h, w = K.shape
    Y = torch.zeros((X.shape[0] - h + 1, X.shape[1] - w + 1))
    # TODO: 双重循环滑动窗口计算 (X[i:i+h, j:j+w] * K).sum()
    return Y

X = torch.tensor([[0., 1., 2.], [3., 4., 5.], [6., 7., 8.]])
K = torch.tensor([[0., 1.], [2., 3.]])
print(corr2d(X, K))`,
      hint: 'for i in range(Y.shape[0]): for j in range(Y.shape[1]): Y[i, j] = (X[i:i+h, j:j+w] * K).sum()。',
      solutionCode: `import torch

def corr2d(X, K):
    h, w = K.shape
    Y = torch.zeros((X.shape[0] - h + 1, X.shape[1] - w + 1))
    for i in range(Y.shape[0]):
        for j in range(Y.shape[1]):
            Y[i, j] = (X[i:i+h, j:j+w] * K).sum()
    return Y

X = torch.tensor([[0., 1., 2.], [3., 4., 5.], [6., 7., 8.]])
K = torch.tensor([[0., 1.], [2., 3.]])
Y = corr2d(X, K)
assert torch.allclose(Y, torch.tensor([[19., 25.], [37., 43.]]))
print(Y)`,
      checks: [
        { label: '双重循环遍历输出高宽', pattern: 'for\\s+i\\s+in\\s+range[\\s\\S]*for\\s+j\\s+in\\s+range' },
        { label: '截取局部窗口并与卷积核 K 逐元素乘求和', pattern: 'X\\[i\\s*:\\s*i\\s*\\+\\s*h\\s*,\\s*j\\s*:\\s*j\\s*\\+\\s*w\\]\\s*\\*\\s*K' },
      ],
    },
  },
  K34: {
    extraQuestions: [
      {
        id: 'ex_k34_3', concept: 'K34', conceptName: '步幅与填充', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: 'D2L 经典计算题：输入图像为 `3×224×224`，经过 `kernel_size=5, stride=2, padding=2` 的卷积层后，输出高宽是？',
        formula: '\\left\\lfloor \\frac{224 + 2\\times 2 - 5}{2} \\right\\rfloor + 1 = \\lfloor 223/2 \\rfloor + 1 = 112',
        options: [{ key: 'A', text: '112 × 112' }, { key: 'B', text: '110 × 110' }, { key: 'C', text: '224 × 224' }, { key: 'D', text: '56 × 56' }],
        answer: 'A',
        causes: { B: '套公式漏了 2p 或 +1', C: 'stride=2 会减半分辨率', D: 'stride=2 只减半一次不是四分之一' },
        explanation: '⌊(224 + 4 - 5)/2⌋ + 1 = 111 + 1 = 112。',
      },
      {
        id: 'ex_k34_4', concept: 'K34', conceptName: '步幅与填充', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '若输入 8×8、卷积核 3×3、padding=0、stride=2，输出高宽为？',
        options: [{ key: 'A', text: '3 × 3（向下取整）' }, { key: 'B', text: '4 × 4' }, { key: 'C', text: '6 × 6' }, { key: 'D', text: '报错无法整除' }],
        answer: 'A',
        causes: { B: '误做了向上取整', C: '忽略 stride=2', D: 'PyTorch 对无法整除的剩余边缘自动向下取整丢弃，不报错' },
        explanation: '⌊(8 - 3)/2⌋ + 1 = ⌊2.5⌋ + 1 = 3。',
      },
      {
        id: 'ex_k34_5', concept: 'K34', conceptName: '步幅与填充', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '使用填充（Padding）除了防止尺寸过快缩小，另一个重要作用是？',
        options: [{ key: 'A', text: '防止图像四周边缘像素参与卷积次数过少而导致边界特征迅速丢失' }, { key: 'B', text: '增加卷积核的可学习参数量' }, { key: 'C', text: '把彩色图变成灰度图' }, { key: 'D', text: '替代激活函数' }],
        answer: 'A',
        causes: { B: '填充不增加任何卷积核权重', C: '不改变通道数', D: '填充是纯几何补零' },
        explanation: '无填充时角落像素只被扫到 1 次，加填充让边界信息获得充分表达。',
      },
    ],
    coding: {
      id: 'code_k34', title: '编写卷积输出尺寸计算函数并与 nn.Conv2d 实测核对', difficulty: '基础',
      prompt: '实现公式函数 `conv_out_size(h_in, k, p=0, s=1)`，并在 `(224, k=5, p=2, s=2)` 与 `(28, k=5, p=2, s=1)` 上与真实 `nn.Conv2d` 的输出形状断言一致。',
      expectedOutput: '224 -> 112, 28 -> 28',
      starterCode: `import torch
import torch.nn as nn

def conv_out_size(h_in, k, p=0, s=1):
    # TODO: 返回向下取整公式 (h_in + 2*p - k) // s + 1
    return None

x = torch.randn(1, 3, 224, 224)
out = nn.Conv2d(3, 16, kernel_size=5, padding=2, stride=2)(x)
assert out.shape[2] == conv_out_size(224, 5, 2, 2)
print("验证通过:", out.shape)`,
      hint: 'return (h_in + 2 * p - k) // s + 1。',
      solutionCode: `import torch
import torch.nn as nn

def conv_out_size(h_in, k, p=0, s=1):
    return (h_in + 2 * p - k) // s + 1

x = torch.randn(1, 3, 224, 224)
out = nn.Conv2d(3, 16, kernel_size=5, padding=2, stride=2)(x)
assert out.shape[2] == conv_out_size(224, 5, 2, 2) == 112
print("验证通过:", out.shape)`,
      checks: [
        { label: '实现整除输出尺寸公式 (h_in + 2*p - k) // s + 1', pattern: '\\(\\s*h_in\\s*\\+\\s*2\\s*\\*\\s*p\\s*-\\s*k\\s*\\)\\s*//\\s*s\\s*\\+\\s*1' },
        { label: '用 nn.Conv2d 实测验证输出形状', pattern: 'nn\\.Conv2d\\s*\\(' },
      ],
    },
  },
  K35: {
    extraQuestions: [
      {
        id: 'ex_k35_3', concept: 'K35', conceptName: '特征图', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '连续堆叠两层 `3×3` 卷积（stride=1）后，第二层特征图上单个像素对应原始输入图的“感受野（Receptive Field）”大小是？',
        options: [{ key: 'A', text: '5 × 5（与单层 5×5 等效，但参数更少且多了一层非线性激活）' }, { key: 'B', text: '3 × 3' }, { key: 'C', text: '6 × 6' }, { key: 'D', text: '9 × 9' }],
        answer: 'A',
        causes: { B: '两层叠加感受野会扩大', C: '感受野公式为 3 + (3 - 1) = 5 而非直接相加', D: '三层 3×3 才是 7×7' },
        explanation: 'VGG 架构的核心洞察：2 个 3×3（18 参数/通道）比 1 个 5×5（25 参数/通道）更省参、非线性更强！',
      },
      {
        id: 'ex_k35_4', concept: 'K35', conceptName: '特征图', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '如果两张特征图形状都是 `(N, 16, 10, 10)`，把它们沿通道维拼接 `torch.cat([f1, f2], dim=1)` 后得到？',
        options: [{ key: 'A', text: '(N, 32, 10, 10)' }, { key: 'B', text: '(2N, 16, 10, 10)' }, { key: 'C', text: '(N, 16, 20, 10)' }, { key: 'D', text: '(N, 16, 10, 20)' }],
        answer: 'A',
        causes: { B: '那是 dim=0 拼接', C: '那是 dim=2 拼接', D: '那是 dim=3 拼接' },
        explanation: '多分支架构（如 Inception / DenseNet）常用 `cat(..., dim=1)` 汇聚不同尺度特征图。',
      },
      {
        id: 'ex_k35_5', concept: 'K35', conceptName: '特征图', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '深层卷积网络可视化浅层特征图与深层特征图时，通常呈现什么规律？',
        options: [{ key: 'A', text: '浅层响应边缘/颜色/线条，深层响应物体部件与高级类别语义' }, { key: 'B', text: '浅层直接识别完整物体，深层只看单个像素点' }, { key: 'C', text: '每层特征图完全一模一样' }, { key: 'D', text: '深层特征图全是 0' }],
        answer: 'A',
        causes: { B: '抽象层级颠倒了', C: '随感受野扩大逐层抽象', D: '正常训练不会全 0' },
        explanation: '由低级局部纹理到高级整体语义的层级表征是 CNN 成功的关键。',
      },
    ],
    coding: {
      id: 'code_k35', title: '构建两层 3×3 卷积块并逐层打印特征图形状与激活均值', difficulty: '基础',
      prompt: '使用 `nn.Sequential` 串联两个卷积块：`Conv2d(1, 8, 3, padding=1) → ReLU → MaxPool2d(2)` 与 `Conv2d(8, 16, 3, padding=1) → ReLU → MaxPool2d(2)`，逐层遍历前向传播并打印每层输出特征图形状。',
      expectedOutput: '(4, 8, 14, 14) -> (4, 16, 7, 7)',
      starterCode: `import torch
import torch.nn as nn

net = nn.Sequential(
    # TODO: 填入两层 3x3 卷积 + ReLU + MaxPool2d(2)
)

x = torch.randn(4, 1, 28, 28)
for layer in net:
    x = layer(x)
    print(f"{layer.__class__.__name__:12s} -> {tuple(x.shape)}")`,
      hint: 'nn.Conv2d(1, 8, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(8, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2)。',
      solutionCode: `import torch
import torch.nn as nn

net = nn.Sequential(
    nn.Conv2d(1, 8, kernel_size=3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
    nn.Conv2d(8, 16, kernel_size=3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
)

x = torch.randn(4, 1, 28, 28)
for layer in net:
    x = layer(x)
    print(f"{layer.__class__.__name__:12s} -> {tuple(x.shape)}")
assert x.shape == (4, 16, 7, 7)`,
      checks: [
        { label: '包含两层 3×3 卷积（1→8→16）且 padding=1', pattern: 'Conv2d\\s*\\(\\s*1\\s*,\\s*8[\\s\\S]*Conv2d\\s*\\(\\s*8\\s*,\\s*16' },
        { label: '使用 MaxPool2d(2) 进行空间下采样', pattern: 'MaxPool2d\\s*\\(\\s*2' },
      ],
    },
  },
  K36: {
    extraQuestions: [
      {
        id: 'ex_k36_3', concept: 'K36', conceptName: '池化', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '使用 `nn.AdaptiveAvgPool2d((1, 1))`（全局平均池化 GAP）放在卷积网络末端的主要优势是？',
        options: [{ key: 'A', text: '把任意 H×W 特征图直接压成 (N, C, 1, 1)，既支持任意尺寸输入又大幅削减全连接参数防过拟合' }, { key: 'B', text: '把通道数变成 1' }, { key: 'C', text: '需要额外训练几百万参数' }, { key: 'D', text: '把所有像素变成最大值' }],
        answer: 'A',
        causes: { B: '保留通道数 C，只把高宽压成 1×1', C: '无任何可学习参数', D: '求平均而非最大' },
        explanation: 'ResNet / MobileNet 等现代架构均用全局平均池化替代传统巨型全连接层。',
      },
      {
        id: 'ex_k36_4', concept: 'K36', conceptName: '池化', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '在反向传播经过 `MaxPool2d` 层时，梯度如何回传给前向 2×2 窗口内的 4 个输入像素？',
        options: [{ key: 'A', text: '全部梯度只路由传回前向取得最大值的那个位置，其余 3 个位置梯度为 0' }, { key: 'B', text: '平均分给 4 个位置各 1/4' }, { key: 'C', text: '全部置为 0' }, { key: 'D', text: '随机选一个位置回传' }],
        answer: 'A',
        causes: { B: '那是 AvgPool2d 的反传方式', C: '最大值位置导数为 1', D: '确定性回传给前向最大值索引' },
        explanation: 'MaxPool 前向记录 argmax 索引，反传精准路由给最大值像素；AvgPool 则均匀分配给窗口内每个像素。',
      },
      {
        id: 'ex_k36_5', concept: 'K36', conceptName: '池化', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '关于池化层对“局部微小平移”的鲁棒性，以下说法正确的是？',
        options: [{ key: 'A', text: '目标边缘在窗口内轻微偏移 1 个像素时，最大池化输出往往保持不变，降低位置敏感度' }, { key: 'B', text: '偏移 1 个像素就会让输出全变成 0' }, { key: 'C', text: '池化专门用来检测精确到亚像素的坐标' }, { key: 'D', text: '池化会增大输出分辨率' }],
        answer: 'A',
        causes: { B: '最大池化在局部窗口内抗微小平移', C: '高精度定位任务反而会减少池化次数', D: '池化缩小分辨率' },
        explanation: '局部不变性有助于分类任务容忍物体轻微抖动与形变。',
      },
    ],
    coding: {
      id: 'code_k36', title: '手写二维最大/平均池化函数 pool2d(X, pool_size, mode)', difficulty: '核心',
      prompt: '参考 D2L 6.5 实现二维单通道池化 `pool2d(X, pool_size, mode="max")`，支持 `"max"` 与 `"avg"` 两种模式（默认 stride=1），并在 3×3 输入上测试两种模式输出。',
      expectedOutput: 'max: [[4,5],[7,8]], avg: [[2,3],[5,6]]',
      starterCode: `import torch

def pool2d(X, pool_size, mode='max'):
    p_h, p_w = pool_size
    Y = torch.zeros((X.shape[0] - p_h + 1, X.shape[1] - p_w + 1))
    # TODO: 滑动窗口按 mode 取 .max() 或 .mean()
    return Y

X = torch.arange(9, dtype=torch.float32).reshape(3, 3)
print("Max:\n", pool2d(X, (2, 2), 'max'))
print("Avg:\n", pool2d(X, (2, 2), 'avg'))`,
      hint: 'if mode == "max": Y[i, j] = X[i:i+p_h, j:j+p_w].max() elif mode == "avg": Y[i, j] = X[i:i+p_h, j:j+p_w].mean()。',
      solutionCode: `import torch

def pool2d(X, pool_size, mode='max'):
    p_h, p_w = pool_size
    Y = torch.zeros((X.shape[0] - p_h + 1, X.shape[1] - p_w + 1))
    for i in range(Y.shape[0]):
        for j in range(Y.shape[1]):
            window = X[i:i+p_h, j:j+p_w]
            Y[i, j] = window.max() if mode == 'max' else window.mean()
    return Y

X = torch.arange(9, dtype=torch.float32).reshape(3, 3)
print("Max:\n", pool2d(X, (2, 2), 'max'))
print("Avg:\n", pool2d(X, (2, 2), 'avg'))`,
      checks: [
        { label: '遍历输出高宽切片提取局部窗口', pattern: 'X\\[i\\s*:\\s*i\\s*\\+\\s*p_h\\s*,\\s*j\\s*:\\s*j\\s*\\+\\s*p_w\\]' },
        { label: '同时支持 max() 与 mean() 两种汇聚模式', pattern: '\\.max\\s*\\(\\s*\\)[\\s\\S]*\\.mean\\s*\\(\\s*\\)' },
      ],
    },
  },
  K37: {
    extraQuestions: [
      {
        id: 'ex_k37_3', concept: 'K37', conceptName: '展平', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '使用 `nn.Flatten()` 展平特征图 `(N, C, H, W)` 时，该层包含的可学习参数个数是？',
        options: [{ key: 'A', text: '0 个（纯形状重排视图）' }, { key: 'B', text: 'C × H × W 个' }, { key: 'C', text: 'N 个' }, { key: 'D', text: '取决于激活函数' }],
        answer: 'A',
        causes: { B: '那是展平后的特征维数，不是参数量', C: 'N 是批量大小', D: '展平层无参数' },
        explanation: 'Flatten 只改变张量逻辑形状，不引入任何额外权重。',
      },
      {
        id: 'ex_k37_4', concept: 'K37', conceptName: '展平', chapter: 6, dimension: 'vision', difficulty: '核心',
        prompt: '将输入分辨率从 28×28 改成 32×32 后，如果 CNN 末端仍使用固定 `nn.Flatten() + nn.Linear(400, 120)`，会发生什么？',
        options: [{ key: 'A', text: '特征图尺寸变大导致展平维度不再等于 400，触发矩阵乘法维度不匹配报错' }, { key: 'B', text: '自动裁剪成 400 维正常运行' }, { key: 'C', text: '准确率自动提高 10%' }, { key: 'D', text: '自动变成全局平均池化' }],
        answer: 'A',
        causes: { B: '不会自动裁剪，会直接抛 RuntimeError', C: '无法完成前向传播', D: '需显式加入 AdaptiveAvgPool2d 或 LazyLinear' },
        explanation: '可用 `nn.AdaptiveAvgPool2d((5, 5))` 或 `nn.LazyLinear(120)` 解决分辨率变化导致的维度硬编码问题。',
      },
      {
        id: 'ex_k37_5', concept: 'K37', conceptName: '展平', chapter: 6, dimension: 'vision', difficulty: '基础',
        prompt: '在 `forward(self, x)` 中，以下哪种写法与 `nn.Flatten()(x)`（默认参数）完全等价？',
        options: [{ key: 'A', text: 'x.reshape(x.size(0), -1) 或 torch.flatten(x, 1)' }, { key: 'B', text: 'x.reshape(-1)' }, { key: 'C', text: 'x.squeeze()' }, { key: 'D', text: 'x.mean(dim=0)' }],
        answer: 'A',
        causes: { B: '会把 batch 维一并压成 1D', C: '只移除长度为 1 的维', D: '做了求均值而非展平' },
        explanation: '始终固定第 0 维 `x.size(0)`，把后续全部维度压进 `-1`。',
      },
    ],
    coding: {
      id: 'code_k37', title: '用 AdaptiveAvgPool2d + Flatten 让分类头兼容任意输入分辨率', difficulty: '核心',
      prompt: '组合一个小型头部 `nn.Sequential(nn.AdaptiveAvgPool2d((5, 5)), nn.Flatten(), nn.Linear(16 * 5 * 5, 10))`，分别用 `(4, 16, 5, 5)` 和 `(4, 16, 12, 12)` 两种不同空间尺寸的特征图测试，确认都能顺利输出 `(4, 10)`。',
      expectedOutput: '两种输入均输出 (4, 10)',
      starterCode: `import torch
import torch.nn as nn

# TODO: 组合 AdaptiveAvgPool2d((5, 5)) + Flatten() + Linear(400, 10)
head = None

out1 = head(torch.randn(4, 16, 5, 5))
out2 = head(torch.randn(4, 16, 12, 12))
print(out1.shape, out2.shape)`,
      hint: 'nn.Sequential(nn.AdaptiveAvgPool2d((5, 5)), nn.Flatten(), nn.Linear(16 * 5 * 5, 10))。',
      solutionCode: `import torch
import torch.nn as nn

head = nn.Sequential(
    nn.AdaptiveAvgPool2d((5, 5)),
    nn.Flatten(),
    nn.Linear(16 * 5 * 5, 10),
)

out1 = head(torch.randn(4, 16, 5, 5))
out2 = head(torch.randn(4, 16, 12, 12))
assert out1.shape == (4, 10) and out2.shape == (4, 10)
print(out1.shape, out2.shape)`,
      checks: [
        { label: '使用 nn.AdaptiveAvgPool2d((5, 5)) 统一空间尺寸', pattern: 'AdaptiveAvgPool2d\\s*\\(\\s*\\(?\\s*5\\s*,\\s*5' },
        { label: '衔接 nn.Flatten() 与 nn.Linear(..., 10)', pattern: 'nn\\.Flatten\\s*\\([\\s\\S]*nn\\.Linear\\s*\\(' },
      ],
    },
  },
  K38: {
    extraQuestions: [
      {
        id: 'ex_k38_3', concept: 'K38', conceptName: 'LeNet结构', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '把经典 LeNet-5 现代化改造以在 Fashion-MNIST 上收敛更快、精度更高，最直接有效的两处替换是？',
        options: [{ key: 'A', text: '将激活函数 Sigmoid 换为 ReLU，将平均池化 AvgPool2d 换为最大池化 MaxPool2d' }, { key: 'B', text: '把所有卷积层都删掉只留 1 层 Linear' }, { key: 'C', text: '把输出层维度从 10 改成 1' }, { key: 'D', text: '去掉所有激活函数' }],
        answer: 'A',
        causes: { B: '删掉卷积会丧失空间特征提取能力', C: '10 分类任务必须输出 10 维 logits', D: '无激活会坍缩为线性模型' },
        explanation: 'D2L 课后经典练习：ReLU 缓解梯度消失、MaxPool 突出显著边缘，通常能让 LeNet 精度再涨 2–4%。',
      },
      {
        id: 'ex_k38_4', concept: 'K38', conceptName: 'LeNet结构', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '在标准 D2L LeNet-5 中，大部分可学习参数集中在网络的哪一部分？',
        options: [{ key: 'A', text: '展平后的第一个全连接层 `nn.Linear(400, 120)`（占全网近 78% 参数）' }, { key: 'B', text: '第一个卷积层 `nn.Conv2d(1, 6, 5)`（仅 156 参数）' }, { key: 'C', text: '两个平均池化层' }, { key: 'D', text: 'Flatten 展平层' }],
        answer: 'A',
        causes: { B: '卷积层参数共享，权重极少', C: '池化层 0 参数', D: '展平层 0 参数' },
        explanation: '全网约 61,706 参数中，`400×120+120 = 48,120` 都在第一个全连接层，直观展现了卷积共享参数的威力。',
      },
      {
        id: 'ex_k38_5', concept: 'K38', conceptName: 'LeNet结构', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: 'LeNet-5 第二个卷积块的输出（经过 `Conv2d(6, 16, 5)` 与 `AvgPool2d(2, 2)` 之后）特征图形状是？',
        options: [{ key: 'A', text: '(N, 16, 5, 5)' }, { key: 'B', text: '(N, 6, 14, 14)' }, { key: 'C', text: '(N, 16, 10, 10)' }, { key: 'D', text: '(N, 16, 28, 28)' }],
        answer: 'A',
        causes: { B: '那是第一个卷积块的输出', C: '那是第二层卷积后、池化前的形状', D: '高宽已历经两次下采样与一次无填充卷积' },
        explanation: '14×14 → Conv5(无填充) 10×10 → Pool2 5×5，通道 16，即 (N, 16, 5, 5)。',
      },
    ],
    coding: {
      id: 'code_k38', title: '搭建现代改良版 LeNet（ReLU + MaxPool2d）并验证逐层形状', difficulty: '核心',
      prompt: '基于 D2L 官方 LeNet-5 结构实现现代改良版：将 Sigmoid 改为 `nn.ReLU()`、AvgPool2d 改为 `nn.MaxPool2d(2, 2)`，末端保持 400→120→84→10（输出 logits 不加 Softmax），输入 (8, 1, 28, 28) 验证输出为 (8, 10)。',
      expectedOutput: '最终输出形状 (8, 10)',
      starterCode: `import torch
import torch.nn as nn

# TODO: 搭建改良版 LeNet (1->6->16 卷积块 + Flatten + 400->120->84->10)
lenet = nn.Sequential(
    
)

x = torch.randn(8, 1, 28, 28)
out = lenet(x)
assert out.shape == (8, 10)
print("LeNet 输出:", out.shape)`,
      hint: 'Conv2d(1,6,5,padding=2), ReLU, MaxPool2d(2,2), Conv2d(6,16,5), ReLU, MaxPool2d(2,2), Flatten, Linear(400,120), ReLU, Linear(120,84), ReLU, Linear(84,10)。',
      solutionCode: `import torch
import torch.nn as nn

lenet = nn.Sequential(
    nn.Conv2d(1, 6, kernel_size=5, padding=2), nn.ReLU(),
    nn.MaxPool2d(kernel_size=2, stride=2),
    nn.Conv2d(6, 16, kernel_size=5), nn.ReLU(),
    nn.MaxPool2d(kernel_size=2, stride=2),
    nn.Flatten(),
    nn.Linear(16 * 5 * 5, 120), nn.ReLU(),
    nn.Linear(120, 84), nn.ReLU(),
    nn.Linear(84, 10),
)

x = torch.randn(8, 1, 28, 28)
out = lenet(x)
assert out.shape == (8, 10)
print("LeNet 输出:", out.shape)`,
      checks: [
        { label: '包含 Conv2d(1, 6, 5, padding=2) 与 Conv2d(6, 16, 5)', pattern: 'Conv2d\\s*\\(\\s*1\\s*,\\s*6[\\s\\S]*padding\\s*=\\s*2[\\s\\S]*Conv2d\\s*\\(\\s*6\\s*,\\s*16' },
        { label: '升级使用 ReLU 与 MaxPool2d', pattern: 'nn\\.ReLU\\s*\\([\\s\\S]*nn\\.MaxPool2d\\s*\\(' },
        { label: '包含 Flatten 与 400→120→84→10 分类头', pattern: 'nn\\.Flatten\\s*\\([\\s\\S]*120[\\s\\S]*84[\\s\\S]*10' },
      ],
    },
  },
  K39: {
    extraQuestions: [
      {
        id: 'ex_k39_3', concept: 'K39', conceptName: '分类数据预处理', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '使用 `transforms.Compose([ ... ])` 组合预处理步骤时，`transforms.Normalize()` 必须放在 `transforms.ToTensor()` 的？',
        options: [{ key: 'A', text: '后面（因为 Normalize 只接收 Tensor，而 ToTensor 负责把 PIL 图转为 Tensor）' }, { key: 'B', text: '前面' }, { key: 'C', text: '顺序完全无所谓' }, { key: 'D', text: '两者不能同时使用' }],
        answer: 'A',
        causes: { B: '放在前面会因输入是 PIL Image 而直接报 TypeError', C: '流水线严格按顺序执行', D: '两者是最经典搭档' },
        explanation: '图像增广（如裁剪翻转）一般在前作用于 PIL，接着 `ToTensor()`，最后 `Normalize()`。',
      },
      {
        id: 'ex_k39_4', concept: 'K39', conceptName: '分类数据预处理', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '在线数据增强（在 `Dataset.__getitem__` 中每次读取随机裁剪/翻转）相比提前把增强图片存硬盘的优势是？',
        options: [{ key: 'A', text: '不占额外硬盘空间，且每个 epoch 都能动态生成不同随机变体，多样性更高' }, { key: 'B', text: '可以让测试集准确率固定 100%' }, { key: 'C', text: '不需要写任何 transforms' }, { key: 'D', text: '可以跳过反向传播' }],
        answer: 'A',
        causes: { B: '数据增强缓解过拟合但不保证 100%', C: '依赖 transforms 实现', D: '与反向传播无关' },
        explanation: '动态增强配合 DataLoader 多进程预取是视觉训练标准范式。',
      },
      {
        id: 'ex_k39_5', concept: 'K39', conceptName: '分类数据预处理', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '当数据集中图片尺寸各不相同（如 300×400 与 500×500），打包进同一个 batch 之前必须先用什么统一尺寸？',
        options: [{ key: 'A', text: 'transforms.Resize((H, W)) 或 RandomResizedCrop' }, { key: 'B', text: 'transforms.ToTensor() 会自动统一不同图片大小' }, { key: 'C', text: 'nn.Flatten()' }, { key: 'D', text: 'nn.CrossEntropyLoss()' }],
        answer: 'A',
        causes: { B: 'ToTensor 不改变高宽，不同尺寸打包进 batch 会直接报错', C: '展平长度仍不一致无法堆叠成批', D: '与尺寸无关' },
        explanation: '同一个 batch 张量要求所有样本形状完全一致，因此必须 Resize/Crop 统一高宽。',
      },
    ],
    coding: {
      id: 'code_k39', title: '编写训练/验证分离的 torchvision 图像预处理管道', difficulty: '基础',
      prompt: '分别定义 `train_transform`（含 `Resize((28, 28))`、`RandomHorizontalFlip(0.5)`、`ToTensor()`、`Normalize((0.5,), (0.5,))`）与 `val_transform`（不含随机增强，仅确定性 Resize + ToTensor + Normalize）。',
      expectedOutput: '训练含增强、验证确定性，且顺序正确',
      starterCode: `from torchvision import transforms

# TODO 1: 定义训练集预处理管道（含随机水平翻转）
train_transform = transforms.Compose([
    
])

# TODO 2: 定义验证/测试集预处理管道（严格不含随机增强）
val_transform = transforms.Compose([
    
])

print(train_transform, val_transform)`,
      hint: '注意 Normalize 必须放在 ToTensor() 之后，且 val_transform 不要加入 RandomHorizontalFlip。',
      solutionCode: `from torchvision import transforms

train_transform = transforms.Compose([
    transforms.Resize((28, 28)),
    transforms.RandomHorizontalFlip(p=0.5),
    transforms.ToTensor(),
    transforms.Normalize(mean=(0.5,), std=(0.5,)),
])

val_transform = transforms.Compose([
    transforms.Resize((28, 28)),
    transforms.ToTensor(),
    transforms.Normalize(mean=(0.5,), std=(0.5,)),
])

print(train_transform, val_transform)`,
      checks: [
        { label: '使用 transforms.Compose 串联流水线', pattern: 'transforms\\.Compose\\s*\\(' },
        { label: '训练集加入 RandomHorizontalFlip 增强', pattern: 'RandomHorizontalFlip\\s*\\(' },
        { label: 'ToTensor() 严格排在 Normalize() 之前', pattern: 'ToTensor\\s*\\([\\s\\S]*Normalize\\s*\\(' },
      ],
    },
  },
  K40: {
    extraQuestions: [
      {
        id: 'ex_k40_3', concept: 'K40', conceptName: '模型训练', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '为了让两次运行的实验结果具备可复现性，训练脚本开头应执行什么操作？',
        options: [{ key: 'A', text: '固定随机数种子（如 `torch.manual_seed(42)` 及 Python/NumPy 种子）' }, { key: 'B', text: '把学习率设为 0' }, { key: 'C', text: '关闭优化器' }, { key: 'D', text: '只跑 1 个样本' }],
        answer: 'A',
        causes: { B: 'lr=0 无法训练', C: '无法训练', D: '无法学出有效模型' },
        explanation: '固定随机种子控制参数初始化与打乱顺序，确保消融对照实验公平可复现。',
      },
      {
        id: 'ex_k40_4', concept: 'K40', conceptName: '模型训练', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '在断点续训（Resume Training）时，除了保存 `model.state_dict()`，通常还需要一起保存什么才能无损恢复优化状态？',
        options: [{ key: 'A', text: 'optimizer.state_dict()（动量/Adam一二阶矩）、scheduler.state_dict() 与当前 epoch' }, { key: 'B', text: '不需要保存任何其他信息' }, { key: 'C', text: '保存全部原始图片到权重文件里' }, { key: 'D', text: '只需要保存 print 日志' }],
        answer: 'A',
        causes: { B: '丢弃 Adam/Momentum 内部状态会导致恢复初期损失突跳', C: '数据集与权重分开管理', D: '日志无法恢复优化器内部动量' },
        explanation: '打包字典 `{"epoch": e, "model": ..., "optimizer": ...}` 是完整的训练检查点规范。',
      },
      {
        id: 'ex_k40_5', concept: 'K40', conceptName: '模型训练', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '在训练 Fashion-MNIST 的 LeNet 时，使用 `net.apply(init_weights)` 对所有卷积层和全连接层统一做 Xavier 初始化的好处是？',
        options: [{ key: 'A', text: '递归遍历整个网络自动初始化每个子层，防止深层信号前向方差爆炸或坍缩' }, { key: 'B', text: '自动帮模型下载预训练权重' }, { key: 'C', text: '替代优化器更新参数' }, { key: 'D', text: '只初始化第一层' }],
        answer: 'A',
        causes: { B: '仅做数学随机初始化不联网', C: '只在训练前调用一次', D: 'apply 递归作用于全部子模块' },
        explanation: 'D2L 6.6 经典写法：`if isinstance(m, (nn.Linear, nn.Conv2d)): nn.init.xavier_uniform_(m.weight)`。',
      },
    ],
    coding: {
      id: 'code_k40', title: '编写模型统一 Xavier 初始化函数与最佳 Checkpoint 保存逻辑', difficulty: '核心',
      prompt: '① 编写 `init_weights(m)` 对 `nn.Linear` 和 `nn.Conv2d` 执行 `nn.init.xavier_uniform_(m.weight)`；② 固定随机种子并调用 `model.apply(init_weights)`；③ 写出当 `val_acc > best_acc` 时保存 `model.state_dict()` 的检查点逻辑。',
      expectedOutput: '完成统一初始化与最佳检查点保存',
      starterCode: `import torch
import torch.nn as nn

torch.manual_seed(42)

def init_weights(m):
    # TODO 1: 对 Linear 和 Conv2d 使用 xavier_uniform_ 初始化权重
    pass

model = nn.Sequential(nn.Conv2d(1, 6, 5, padding=2), nn.ReLU(), nn.Flatten(), nn.Linear(6 * 28 * 28, 10))
# TODO 2: 使用 model.apply(init_weights)

best_acc = 0.0
val_acc = 0.88
# TODO 3: 若 val_acc > best_acc 则更新并用 torch.save 保存 state_dict`,
      hint: 'if isinstance(m, (nn.Linear, nn.Conv2d)): nn.init.xavier_uniform_(m.weight); torch.save(model.state_dict(), "best_model.pt")。',
      solutionCode: `import torch
import torch.nn as nn

torch.manual_seed(42)

def init_weights(m):
    if isinstance(m, (nn.Linear, nn.Conv2d)):
        nn.init.xavier_uniform_(m.weight)

model = nn.Sequential(nn.Conv2d(1, 6, 5, padding=2), nn.ReLU(), nn.Flatten(), nn.Linear(6 * 28 * 28, 10))
model.apply(init_weights)

best_acc = 0.0
val_acc = 0.88
if val_acc > best_acc:
    best_acc = val_acc
    torch.save(model.state_dict(), "best_model.pt")
print("已保存最佳检查点, best_acc =", best_acc)`,
      checks: [
        { label: '对 Linear/Conv2d 使用 xavier_uniform_ 初始化', pattern: 'xavier_uniform_\\s*\\(' },
        { label: '通过 model.apply(init_weights) 递归应用初始化', pattern: 'model\\.apply\\s*\\(\\s*init_weights\\s*\\)' },
        { label: '使用 torch.save(model.state_dict(), ...) 保存最佳权重', pattern: 'torch\\.save\\s*\\([^)]*state_dict\\s*\\(\\s*\\)' },
      ],
    },
  },
  K41: {
    extraQuestions: [
      {
        id: 'ex_k41_3', concept: 'K41', conceptName: '验证与评估', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '已知二分类评估结果：TP = 40，FP = 10，FN = 40，TN = 110。精确率 Precision 和召回率 Recall 分别是？',
        formula: 'P = \\frac{40}{40+10} = 0.80,\\qquad R = \\frac{40}{40+40} = 0.50',
        options: [{ key: 'A', text: 'Precision = 0.80，Recall = 0.50' }, { key: 'B', text: 'Precision = 0.50，Recall = 0.80' }, { key: 'C', text: '两者均为 0.75' }, { key: 'D', text: 'Precision = 0.20，Recall = 0.50' }],
        answer: 'A',
        causes: { B: '把精确率（查准率）与召回率（查全率）颠倒了', C: '算成了总体准确率 150/200', D: '分子取成了 FP' },
        explanation: 'Precision = TP/(TP+FP) = 40/50 = 0.8；Recall = TP/(TP+FN) = 40/80 = 0.5。',
      },
      {
        id: 'ex_k41_4', concept: 'K41', conceptName: '验证与评估', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '使用装饰器 `@torch.no_grad()` 修饰整个 `evaluate()` 函数，它的作用等同于？',
        options: [{ key: 'A', text: '将函数体全部包裹在 `with torch.no_grad():` 中，彻底禁用梯度追踪' }, { key: 'B', text: '自动调用 model.eval()' }, { key: 'C', text: '把模型权重清零' }, { key: 'D', text: '跳过所有验证样本' }],
        answer: 'A',
        causes: { B: '切记：no_grad 不会自动切换 eval()，仍需手动调用 model.eval()！', C: '不改权重', D: '完整执行前向评估' },
        explanation: '黄金组合：`@torch.no_grad()` 管显存/计算图，`model.eval()` 管 Dropout/BatchNorm，两者缺一不可！',
      },
      {
        id: 'ex_k41_5', concept: 'K41', conceptName: '验证与评估', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '多分类混淆矩阵 `cm[i, j]` 中，主对角线元素之和除以矩阵全部元素之和等于什么指标？',
        options: [{ key: 'A', text: '总体分类准确率（Accuracy）' }, { key: 'B', text: '交叉熵损失' }, { key: 'C', text: '假正率 FPR' }, { key: 'D', text: '模型参数量' }],
        answer: 'A',
        causes: { B: '混淆矩阵基于离散类别计数，不含概率对数', C: '主对角线代表全部预测正确的样本', D: '与参数量无关' },
        explanation: '对角线元素 `cm[i, i]` 即第 i 类预测正确的样本数，汇总占比即为总体 Accuracy。',
      },
    ],
    coding: {
      id: 'code_k41', title: '实现完整的评估函数（准确率 + 精确率 + 召回率 + F1）', difficulty: '核心',
      prompt: '编写函数 `binary_metrics(preds, targets)`，根据 0/1 预测张量与真实标签计算 TP、FP、FN，并返回精确率 P、召回率 R 与 F1 分数（注意分母加 `1e-8` 防除零）。',
      expectedOutput: 'TP=3, FP=1, FN=1 -> P=0.75, R=0.75, F1=0.75',
      starterCode: `import torch

def binary_metrics(preds, targets):
    # TODO: 计算 TP, FP, FN 与 P, R, F1
    tp = None
    fp = None
    fn = None
    precision = None
    recall = None
    f1 = None
    return precision, recall, f1

preds   = torch.tensor([1, 1, 1, 1, 0, 0])
targets = torch.tensor([1, 1, 1, 0, 1, 0])
print(binary_metrics(preds, targets))`,
      hint: 'tp = ((preds == 1) & (targets == 1)).sum().item(); fp = ((preds == 1) & (targets == 0)).sum().item(); fn = ((preds == 0) & (targets == 1)).sum().item()。',
      solutionCode: `import torch

def binary_metrics(preds, targets):
    tp = ((preds == 1) & (targets == 1)).sum().item()
    fp = ((preds == 1) & (targets == 0)).sum().item()
    fn = ((preds == 0) & (targets == 1)).sum().item()
    precision = tp / (tp + fp + 1e-8)
    recall = tp / (tp + fn + 1e-8)
    f1 = 2 * precision * recall / (precision + recall + 1e-8)
    return round(precision, 4), round(recall, 4), round(f1, 4)

preds   = torch.tensor([1, 1, 1, 1, 0, 0])
targets = torch.tensor([1, 1, 1, 0, 1, 0])
print(binary_metrics(preds, targets))`,
      checks: [
        { label: '按条件正确统计 TP、FP、FN', pattern: 'preds\\s*==\\s*1[\\s\\S]*targets\\s*==\\s*1' },
        { label: '计算 Precision 与 Recall', pattern: 'tp\\s*/\\s*\\(\\s*tp\\s*\\+\\s*fp[\\s\\S]*tp\\s*/\\s*\\(\\s*tp\\s*\\+\\s*fn' },
        { label: '按调和平均公式计算 F1', pattern: '2\\s*\\*\\s*precision\\s*\\*\\s*recall' },
      ],
    },
  },
  K42: {
    extraQuestions: [
      {
        id: 'ex_k42_3', concept: 'K42', conceptName: '错误分析', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '当发现模型“训练误差高达 28%、验证误差 30%（两者都很高且接近）”时，按偏差-方差诊断，首要策略是？',
        options: [{ key: 'A', text: '解决高偏差（欠拟合）：增大模型容量、训练更久或改进特征/架构' }, { key: 'B', text: '加大 Dropout 到 0.8 并增强 L₂ 正则' }, { key: 'C', text: '立刻早停减少训练轮数' }, { key: 'D', text: '不做任何改变' }],
        answer: 'A',
        causes: { B: '高偏差时加强正则会让欠拟合雪上加霜', C: '早停是治过拟合的，治欠拟合反而更差', D: '需针对性提升表达能力' },
        explanation: '先看训练误差判偏差，再看训练-验证差值判方差，对症下药才不盲目调参。',
      },
      {
        id: 'ex_k42_4', concept: 'K42', conceptName: '错误分析', chapter: 7, dimension: 'vision', difficulty: '核心',
        prompt: '科研与工程中做“消融实验（Ablation Study）”的核心原则是？',
        options: [{ key: 'A', text: '每次只开关/改动一个变量，固定其余全部条件与随机种子，定量衡量该模块的真实贡献' }, { key: 'B', text: '一口气同时修改 5 个超参数和模型结构看最终分数' }, { key: 'C', text: '只保留结果变好的那一次，删掉失败实验记录' }, { key: 'D', text: '直接在测试集上反复调参' }],
        answer: 'A',
        causes: { B: '多变量同时变化无法归因到底是哪个改动起了作用', C: '所有失败与对照均需诚实保留', D: '严禁在测试集上调参' },
        explanation: '单变量控制对照是验证模型改进真实有效的科学基石（正如本项目的 A–F 消融框架）。',
      },
      {
        id: 'ex_k42_5', concept: 'K42', conceptName: '错误分析', chapter: 7, dimension: 'vision', difficulty: '基础',
        prompt: '构建 10 分类混淆矩阵后，如果发现第 6 类（衬衫）经常被错判为第 0 类（T 恤）和第 2 类（套头衫），这说明？',
        options: [{ key: 'A', text: '该三类外观轮廓高度相似，模型对局部衣领/纽扣细粒度特征提取不足' }, { key: 'B', text: '数据加载器 shuffle 坏了' }, { key: 'C', text: '学习率设成了负数' }, { key: 'D', text: 'GPU 驱动版本不对' }],
        answer: 'A',
        causes: { B: '错判集中在语义相似类，不是打乱故障', C: '负学习率会让全部类别崩溃', D: '与硬件驱动无关' },
        explanation: '混淆矩阵能精准揭示类间语义边界模糊区，指导有针对性的架构与数据升级。',
      },
    ],
    coding: {
      id: 'code_k42', title: '手写多分类混淆矩阵统计与 Top-K 高置信错例排查', difficulty: '核心',
      prompt: '给定 3 分类模型输出 `logits(6, 3)` 与真实标签 `y(6,)`：① 用 `torch.zeros((3, 3), dtype=torch.long)` 统计混淆矩阵 `cm[true, pred]`；② 提取预测错误且置信度最高的前 2 个错例下标 `top_wrong`。',
      expectedOutput: '输出 3×3 混淆矩阵与高置信错例索引',
      starterCode: `import torch

logits = torch.tensor([
    [3.0, 0.2, 0.1], [0.1, 4.0, 0.2], [0.2, 3.5, 0.3],
    [0.1, 0.2, 2.8], [2.5, 0.1, 0.2], [0.3, 0.2, 1.9],
])
y = torch.tensor([0, 1, 2, 2, 1, 0])

probs = torch.softmax(logits, dim=1)
conf, preds = probs.max(dim=1)

# TODO 1: 统计 3x3 混淆矩阵 cm[true, pred]
cm = torch.zeros((3, 3), dtype=torch.long)

# TODO 2: 找出所有错判样本并按预测置信度 conf 降序取前 2 个
top_wrong = None

print("混淆矩阵:\n", cm)
print("高置信错例下标:", top_wrong)`,
      hint: 'for t, p in zip(y, preds): cm[t, p] += 1; wrong_idx = torch.where(preds != y)[0]; order = conf[wrong_idx].argsort(descending=True); top_wrong = wrong_idx[order[:2]]。',
      solutionCode: `import torch

logits = torch.tensor([
    [3.0, 0.2, 0.1], [0.1, 4.0, 0.2], [0.2, 3.5, 0.3],
    [0.1, 0.2, 2.8], [2.5, 0.1, 0.2], [0.3, 0.2, 1.9],
])
y = torch.tensor([0, 1, 2, 2, 1, 0])

probs = torch.softmax(logits, dim=1)
conf, preds = probs.max(dim=1)

cm = torch.zeros((3, 3), dtype=torch.long)
for t, p in zip(y, preds):
    cm[t, p] += 1

wrong_idx = torch.where(preds != y)[0]
order = conf[wrong_idx].argsort(descending=True)
top_wrong = wrong_idx[order[:2]]

print("混淆矩阵:\n", cm)
print("高置信错例下标:", top_wrong.tolist())`,
      checks: [
        { label: '遍历 (y, preds) 填充混淆矩阵 cm[t, p] += 1', pattern: 'cm\\[[^\\]]+,[^\\]]+\\]\\s*\\+=\\s*1' },
        { label: '筛选错判样本 preds != y', pattern: 'preds\\s*!=\\s*y' },
        { label: '按置信度降序 argsort(descending=True) 提取高置信错例', pattern: 'argsort\\s*\\([^)]*descending\\s*=\\s*True' },
      ],
    },
  },
}
