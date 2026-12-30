/**
 * 深度学习课程摸底考核与随堂练习题库（严格对应后端 SQLite 42 个知识点编号 K01-K42）。
 * 说明：用于首页入学摸底画像生成与讲义页随堂自测；与后端人工核验正式题库（verified=1）明确隔离，不伪造正式 attempt。
 */

export type PortraitDimension = 'math' | 'tensor' | 'optim' | 'backprop' | 'vision'

export interface DiagnosticQuestion {
  id: string
  concept: string
  conceptName: string
  chapter: number
  dimension: PortraitDimension
  difficulty: '基础' | '核心' | '进阶'
  prompt: string
  formula?: string
  options: { key: string; text: string }[]
  answer: string
  causes: Record<string, string>
  explanation: string
  relatedSection?: string
}

export const DIMENSION_META: Record<PortraitDimension, { label: string; short: string; chapters: string }> = {
  math: { label: '数学与链式法则', short: '数学基础', chapters: '第 1 章' },
  tensor: { label: '张量与自动求导', short: '张量求导', chapters: '第 2 章' },
  optim: { label: '优化与网络结构', short: '优化网络', chapters: '第 3–4 章' },
  backprop: { label: '计算图与反向传播', short: '反向传播', chapters: '第 5 章' },
  vision: { label: '卷积与视觉实战', short: '视觉实战', chapters: '第 6–7 章' },
}

/** 首页入学摸底考核（6 题覆盖 5 大能力维度，支持跳过，用于生成学习画像并解锁下一步）。 */
export const ONBOARDING_QUESTIONS: DiagnosticQuestion[] = [
  {
    id: 'ob_k06_chain',
    concept: 'K06',
    conceptName: '链式法则',
    chapter: 1,
    dimension: 'math',
    difficulty: '基础',
    prompt: '设有复合函数关系 Y = f(X) 与 Z = g(Y)，根据微积分链式法则，Z 关于 X 的导数应如何分解计算？',
    formula: '\\frac{\\partial Z}{\\partial X} = \\text{prod}\\left(\\frac{\\partial Z}{\\partial Y},\\ \\frac{\\partial Y}{\\partial X}\\right)',
    options: [
      { key: 'A', text: '将输出关于中间变量的偏导与中间变量关于输入的偏导按维度对应相乘' },
      { key: 'B', text: '把两层偏导直接逐元素相加即可得到复合导数' },
      { key: 'C', text: '只需计算最外层函数 g 的导数，无需经过中间变量 Y' },
      { key: 'D', text: '必须先把所有张量拉平为一维标量才能求导' },
    ],
    answer: 'A',
    causes: {
      B: '混淆了求和法则与链式法则（乘法组合）',
      C: '忽略了中间变量 Y 的梯度传递路径',
      D: '误解了高维张量 prod 运算符的维度匹配规则',
    },
    explanation: '链式法则通过中间变量串联梯度：先求 ∂Z/∂Y，再与 ∂Y/∂X 通过 prod（向量/矩阵乘法或高维对应缩并）结合，这正是反向传播的数学核心。',
    relatedSection: '反向传播',
  },
  {
    id: 'ob_k12_autograd',
    concept: 'K12',
    conceptName: '自动求导',
    chapter: 2,
    dimension: 'tensor',
    difficulty: '基础',
    prompt: '在 PyTorch 训练循环中，为什么每次执行 loss.backward() 之前通常需要调用 optimizer.zero_grad()（梯度清零）？',
    options: [
      { key: 'A', text: '因为 PyTorch 默认会将新计算的梯度累加到参数的 .grad 属性中' },
      { key: 'B', text: '因为不清空会导致模型权重参数 W 被重置为 0' },
      { key: 'C', text: '因为前向传播计算图无法在 GPU 上保存中间激活值' },
      { key: 'D', text: '因为激活函数 ReLU 在负区间会产生 NaN 梯度' },
    ],
    answer: 'A',
    causes: {
      B: '混淆了参数值（weight.data）与梯度缓冲区（weight.grad）',
      C: '混淆了前向中间变量缓存与梯度累加机制',
      D: '误以为梯度清零用于修复 ReLU 死区',
    },
    explanation: 'PyTorch 默认采用梯度累加设计（便于多步累积大批量梯度），若普通小批量训练前不清零，历史批次的梯度会叠加到当前批次导致更新方向偏差。',
  },
  {
    id: 'ob_k17_gd',
    concept: 'K17',
    conceptName: '梯度下降',
    chapter: 3,
    dimension: 'optim',
    difficulty: '基础',
    prompt: '使用小批量随机梯度下降更新参数时，若学习率 η 设置得过大，训练过程最容易出现什么现象？',
    formula: '\\theta \\leftarrow \\theta - \\eta \\nabla_{\\theta} J(\\theta)',
    options: [
      { key: 'A', text: '损失值在极小值附近剧烈震荡，甚至发散到无穷大' },
      { key: 'B', text: '模型一定更快收敛到全局最优解且泛化更好' },
      { key: 'C', text: '梯度向量方向会变成反方向导致永远单调上升' },
      { key: 'D', text: '前向传播的计算复杂度会呈指数级增加' },
    ],
    answer: 'A',
    causes: {
      B: '低估了过大步长跨越谷底引发震荡的风险',
      C: '混淆了步长大小与梯度方向的概念',
      D: '将优化超参数误认为影响单步前向计算量',
    },
    explanation: '学习率决定沿负梯度方向迈出的步长。步长过大会直接越过损失函数谷底，造成损失剧烈震荡或数值发散；过小则收敛极慢。',
  },
  {
    id: 'ob_k29_graph',
    concept: 'K29',
    conceptName: '计算图',
    chapter: 5,
    dimension: 'backprop',
    difficulty: '核心',
    prompt: '在单隐藏层神经网络的前向传播计算图中，正则化目标函数 J = L + s 里的变量依赖于哪些路径？',
    formula: 'z = W^{(1)}x,\\quad h = \\phi(z),\\quad o = W^{(2)}h,\\quad J = l(o,y) + s(W^{(1)},W^{(2)})',
    options: [
      { key: 'A', text: 'W^(1) 和 W^(2) 同时经由“数据损失 L”和“正则项 s”两条路径影响目标函数 J' },
      { key: 'B', text: 'W^(1) 只影响隐藏层 z，与正则化项 s 没有任何连接边' },
      { key: 'C', text: '前向传播从输出 J 开始，反向计算输入样本 x 的值' },
      { key: 'D', text: '激活函数输出 h 仅在预测阶段计算，训练阶段无需保存' },
    ],
    answer: 'A',
    causes: {
      B: '遗漏了 L2 权重衰减项 s 对 W^(1) 和 W^(2) 的分支贡献',
      C: '颠倒了前向传播与反向传播的数据流方向',
      D: '忽略了反向传播需要复用前向保存的中间激活值 h',
    },
    explanation: '计算图清晰展示了多路径依赖：每个权重矩阵既参与前向输出得到损失 L，也进入 L2 正则项 s，因此反向求导时需要将两条路径的梯度相加。',
    relatedSection: '前向传播计算图',
  },
  {
    id: 'ob_k30_backprop',
    concept: 'K30',
    conceptName: '反向传播',
    chapter: 5,
    dimension: 'backprop',
    difficulty: '核心',
    prompt: '为什么训练神经网络比单纯执行前向推理（预测）消耗更多的内存 / 显存？',
    options: [
      { key: 'A', text: '因为反向传播计算梯度时必须复用并保留前向传播过程中产生的中间变量（激活值）' },
      { key: 'B', text: '因为推理阶段不需要加载模型权重参数 W^(1) 和 W^(2)' },
      { key: 'C', text: '因为反向传播会把原始数据集图片在显存里永久复制 10 份' },
      { key: 'D', text: '因为损失函数计算只能在 CPU 上完成，无法释放缓存' },
    ],
    answer: 'A',
    causes: {
      B: '误以为推理阶段无需权重参数',
      C: '误解了训练显存占用的真正来源（中间激活值）',
      D: '混淆了计算设备与激活缓存机制',
    },
    explanation: '反向传播按从输出层到输入层的逆序复用前向传播保存的中间变量（如 h、z），直到反向计算完成才能释放，因此层数越深、批量越大，显存占用越高。',
    relatedSection: '训练神经网络',
  },
  {
    id: 'ob_k33_conv',
    concept: 'K33',
    conceptName: '卷积核',
    chapter: 6,
    dimension: 'vision',
    difficulty: '进阶',
    prompt: '相比于直接用全连接层处理高分辨率图像，卷积神经网络（CNN）通过卷积核滑动带来的核心优势是什么？',
    options: [
      { key: 'A', text: '局部连接与参数共享大幅减少参数量，并保留图像的二维空间结构特征' },
      { key: 'B', text: '完全不需要激活函数和反向传播就能自动完成图像分类' },
      { key: 'C', text: '输入图像必须先展平为一维向量，卷积核才可生效' },
      { key: 'D', text: '卷积核尺寸越大，参数数量一定越少' },
    ],
    answer: 'A',
    causes: {
      B: '混淆了卷积层的特征提取作用与网络训练机制',
      C: '混淆了全连接层输入与卷积层二维空间输入',
      D: '错误理解卷积核尺寸与参数量的正比关系',
    },
    explanation: '卷积核在整张图像上共享同一组权重并聚焦局部感受野，既显著降低了参数规模，又天然适配图像的平移等变性与局部空间相关性。',
  },
]

/** 讲义页随堂巩固练习库（按知识点精准关联，尤其是已发布教材的 K06、K29、K30）。 */
export const CONCEPT_PRACTICE_BANK: Record<string, DiagnosticQuestion[]> = {
  K30: [
    {
      id: 'prac_k30_1',
      concept: 'K30',
      conceptName: '反向传播',
      chapter: 5,
      dimension: 'backprop',
      difficulty: '基础',
      prompt: '在带 L2 正则化的单隐藏层 MLP 中，目标函数 J = L + s 关于输出层权重 W^(2) 的梯度包含哪两项之和？',
      formula: '\\frac{\\partial J}{\\partial \\mathbf{W}^{(2)}} = \\frac{\\partial J}{\\partial \\mathbf{o}} \\mathbf{h}^\\top + \\lambda \\mathbf{W}^{(2)}',
      options: [
        { key: 'A', text: '来自输出误差路径的 (∂J/∂o)hᵀ 与来自正则化路径的 λW^(2)' },
        { key: 'B', text: '来自输入样本路径的 xᵀ 与激活函数导数 φ\'(z)' },
        { key: 'C', text: '仅包含损失项梯度 ∂L/∂o，正则化项 s 的导数恒为 0' },
        { key: 'D', text: '仅包含 λW^(2)，与隐藏层输出 h 无关' },
      ],
      answer: 'A',
      causes: {
        B: '混淆了 W^(1) 与 W^(2) 所处的网络层级',
        C: '遗漏了 L2 正则项 s 对 W^(2) 的偏导 λW^(2)',
        D: '忽略了数据损失 L 经输出 o 反传的主梯度项',
      },
      explanation: '根据计算图，W^(2) 同时指向输出 o = W^(2)h 和正则项 s = (λ/2)(||W^(1)||² + ||W^(2)||²)，由多路径链式法则求和即得 (∂J/∂o)hᵀ + λW^(2)。',
      relatedSection: '反向传播',
    },
    {
      id: 'prac_k30_2',
      concept: 'K30',
      conceptName: '反向传播',
      chapter: 5,
      dimension: 'backprop',
      difficulty: '核心',
      prompt: '从隐藏层输出 h 反传到线性中间变量 z = W^(1)x 时，为什么使用按元素乘法运算符 ⊙ 而不是普通矩阵乘法？',
      formula: '\\frac{\\partial J}{\\partial \\mathbf{z}} = \\frac{\\partial J}{\\partial \\mathbf{h}} \\odot \\phi\'(\\mathbf{z})',
      options: [
        { key: 'A', text: '因为激活函数 φ 是按元素独立作用于向量 z 的每个分量的' },
        { key: 'B', text: '因为向量 ∂J/∂h 和 φ\'(z) 的长度不同，无法做点积' },
        { key: 'C', text: '因为按元素乘法可以跳过计算激活函数的导数' },
        { key: 'D', text: '因为权重矩阵 W^(1) 必须是对角矩阵' },
      ],
      answer: 'A',
      causes: {
        B: '误判了 ∂J/∂h 与 φ\'(z) 的维度（两者同属 ℝʰ）',
        C: '误以为 ⊙ 可以省略 φ\'(z)',
        D: '混淆了激活函数的逐元素性质与权重矩阵结构',
      },
      explanation: 'h_i = φ(z_i) 仅依赖对应的 z_i，雅可比矩阵是对角阵，因此 ∂J/∂z 简化为同维向量 ∂J/∂h 与 φ\'(z) 的按元素乘积（Hadamard 积 ⊙）。',
      relatedSection: '反向传播',
    },
    {
      id: 'prac_k30_3',
      concept: 'K30',
      conceptName: '反向传播',
      chapter: 5,
      dimension: 'backprop',
      difficulty: '进阶',
      prompt: '当批量大小（batch size）与网络层数同时增大时，训练过程最直接面临的资源瓶颈是什么？',
      options: [
        { key: 'A', text: '前向保存的中间变量总规模近似按“层数 × 批量大小”增长，易触发内存/显存不足（OOM）' },
        { key: 'B', text: '目标函数 J = L + s 中的 λ 会自动失效' },
        { key: 'C', text: '链式法则在层数超过 3 层后数学上不再成立' },
        { key: 'D', text: '模型权重 W^(1) 的维度会随 batch size 线性膨胀' },
      ],
      answer: 'A',
      causes: {
        B: '混淆了超参数与显存开销的关系',
        C: '对链式法则的任意层数递归适用性存在误解',
        D: '混淆了中间激活张量（与 batch size 成正比）和权重参数（与 batch size 无关）',
      },
      explanation: '教材明确指出：反向传播需保留前向中间值直至反向完成，中间值大小与网络层数和批量大小大致成正比，这是深层大批量训练容易 OOM 的直接原因。',
      relatedSection: '训练神经网络',
    },
  ],
  K29: [
    {
      id: 'prac_k29_1',
      concept: 'K29',
      conceptName: '计算图',
      chapter: 5,
      dimension: 'backprop',
      difficulty: '基础',
      prompt: '在本节绘制的前向传播计算图中，正方形节点与圆形节点分别代表什么含义？',
      options: [
        { key: 'A', text: '正方形表示变量（如 x、z、h、o、W），圆圈表示操作符（如矩阵乘、激活 φ、损失 l）' },
        { key: 'B', text: '正方形表示超参数，圆圈表示最终损失值' },
        { key: 'C', text: '正方形表示 GPU 显存，圆圈表示 CPU 线程' },
        { key: 'D', text: '正方形表示梯度，圆圈表示输入样本' },
      ],
      answer: 'A',
      causes: {
        B: '混淆了计算图的图元约定',
        C: '将数学依赖图误解为硬件架构图',
        D: '颠倒了变量与算子的图形表示',
      },
      explanation: '计算图用正方形表达数据/参数变量，用圆形表达数学运算操作符，箭头方向清晰刻画了前向数据依赖与反向梯度回流的路径。',
      relatedSection: '前向传播计算图',
    },
    {
      id: 'prac_k29_2',
      concept: 'K29',
      conceptName: '计算图',
      chapter: 5,
      dimension: 'backprop',
      difficulty: '核心',
      prompt: '在训练循环中，前向传播与反向传播之间为何被称为“相互依赖”？',
      options: [
        { key: 'A', text: '前向传播依赖上次反向传播更新后的参数值，反向传播又依赖本次前向传播算出的中间变量（如 h）' },
        { key: 'B', text: '前向传播和反向传播必须完全同时并行计算同一个矩阵' },
        { key: 'C', text: '两者使用完全相同的公式且方向一致' },
        { key: 'D', text: '只要做一次前向传播就可以无限次反向更新参数' },
      ],
      answer: 'A',
      causes: {
        B: '忽略了前向与反向之间的严格时序依赖',
        C: '未区分前向求值与反向求导的方向差异',
        D: '忽略了参数更新后旧中间变量即失效的事实',
      },
      explanation: '前向计算正则项 s 与激活值 h 需要最新权重 W；反向计算 ∂J/∂W^(2) 又需要前向给出的 h，因此训练必须交替执行前向与反向传播。',
      relatedSection: '训练神经网络',
    },
  ],
  K06: [
    {
      id: 'prac_k06_1',
      concept: 'K06',
      conceptName: '链式法则',
      chapter: 1,
      dimension: 'math',
      difficulty: '基础',
      prompt: '若标量损失 J 经由向量 o ∈ ℝ^q 依赖于向量 h ∈ ℝ^h，且 o = W^(2)h（W^(2) ∈ ℝ^{q×h}），则 ∂J/∂h 的正确表达式与维度是？',
      formula: '\\frac{\\partial J}{\\partial \\mathbf{h}} = {\\mathbf{W}^{(2)}}^\\top \\frac{\\partial J}{\\partial \\mathbf{o}} \\in \\mathbb{R}^h',
      options: [
        { key: 'A', text: 'W^(2)ᵀ · (∂J/∂o)，结果为长度 h 的向量' },
        { key: 'B', text: 'W^(2) · (∂J/∂o)，结果为长度 q 的向量' },
        { key: 'C', text: '(∂J/∂o) · hᵀ，结果为 q×h 矩阵' },
        { key: 'D', text: 'λ · h，结果为长度 h 的向量' },
      ],
      answer: 'A',
      causes: {
        B: '未对权重矩阵转置导致矩阵乘法维度不匹配（q×h 与 q×1 无法相乘）',
        C: '混淆了 ∂J/∂h 与 ∂J/∂W^(2) 的表达式',
        D: '误将正则项导数形式套用到隐藏层激活值上',
      },
      explanation: 'W^(2)ᵀ 维度为 h×q，右乘 ∂J/∂o（q×1）恰好得到与 h 同维度的 h×1 梯度向量，体现了 prod 运算符自动转置匹配维度的思想。',
      relatedSection: '反向传播',
    },
    {
      id: 'prac_k06_2',
      concept: 'K06',
      conceptName: '链式法则',
      chapter: 1,
      dimension: 'math',
      difficulty: '核心',
      prompt: '假设标量函数 f(X) 的输入 X 是 n×m 矩阵，那么 f 相对于 X 的梯度 ∂f/∂X 的维数是多少？（教材原版练习第 1 题）',
      options: [
        { key: 'A', text: '与输入矩阵 X 完全相同，仍为 n×m' },
        { key: 'B', text: '必然转置为 m×n' },
        { key: 'C', text: '变成 1×1 标量' },
        { key: 'D', text: '变成 (n+m)×1 向量' },
      ],
      answer: 'A',
      causes: {
        B: '将矩阵求导的梯度形状与中间转置乘法混淆',
        C: '误以为标量输出决定了梯度是标量',
        D: '错误合并矩阵行列维度',
      },
      explanation: '标量函数对任意形状张量 X 的梯度与 X 具有完全相同的形状（每个位置对应 f 对该元素的偏导数），这样才能直接执行 X ← X - η(∂f/∂X)。',
      relatedSection: '练习',
    },
  ],
}

export function getPracticeForConcept(conceptId: string): DiagnosticQuestion[] {
  if (CONCEPT_PRACTICE_BANK[conceptId]) return CONCEPT_PRACTICE_BANK[conceptId]
  const matched = ONBOARDING_QUESTIONS.filter((q) => q.concept === conceptId)
  return matched.length ? matched : []
}
