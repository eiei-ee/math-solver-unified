# 概率论与统计

## 概率基础

### 古典概型
样本空间由有限个等可能的基本结果组成时，可按个数计算概率：
$$P(A) = \frac{A\text{包含的基本事件数}}{\text{基本事件总数}}$$

### 条件概率
当 $P(A) > 0$ 时：
$$P(B|A) = \frac{P(AB)}{P(A)}$$

$P(A)=0$ 时，上述比值无定义。

### 全概率公式
若 $B_1, B_2, \ldots, B_n$ 构成完备事件组（两两互斥、并集为全集，且 $P(B_i) > 0$），则：
$$P(A) = \sum_{i=1}^{n} P(B_i)P(A|B_i)$$

### 贝叶斯公式
沿用上述完备事件组，并要求观测事件满足 $P(A)>0$。
$$P(B_i|A) = \frac{P(B_i)P(A|B_i)}{\sum_{j=1}^{n} P(B_j)P(A|B_j)}$$

### 事件独立性
$A$ 与 $B$ 独立 $\iff P(AB) = P(A)P(B)$

## 随机变量

### 期望
- 离散型随机变量取值 $x_i$ 的概率为 $p_i$。若 $\sum_i |x_i|p_i<\infty$，其有限期望为 $E(X)=\sum_i x_i p_i$。
- 若 $X$ 有概率密度 $f$，且 $\int_{-\infty}^{\infty}|x|f(x)\,dx<\infty$，则 $E(X)=\int_{-\infty}^{\infty}xf(x)\,dx$。
- 当 $E(|X|)<\infty$，$a,b$ 为实常数时，$E(aX+b)=aE(X)+b$。

### 方差
对满足 $E(X^2)<\infty$ 的实随机变量 $X$ 和实常数 $a,b$，有
$$D(X) = E[(X - E(X))^2] = E(X^2) - [E(X)]^2$$
$$D(aX + b) = a^2 D(X)$$

### 常见分布

| 分布 | 记号与参数 | 期望 | 方差 |
|------|------|------|------|
| 二项分布 | $B(n,p)$，$n$ 为非负整数，$0\le p\le 1$ | $np$ | $np(1-p)$ |
| 泊松分布 | $P(\lambda)$，$\lambda>0$（$\lambda=0$ 为退化情形） | $\lambda$ | $\lambda$ |
| 连续均匀分布 | $U[a,b]$，$a<b$ | $\frac{a+b}{2}$ | $\frac{(b-a)^2}{12}$ |
| 指数分布 | $E(\lambda)$，$\lambda>0$ 为速率参数 | $\frac{1}{\lambda}$ | $\frac{1}{\lambda^2}$ |
| 正态分布 | $N(\mu,\sigma^2)$，$\mu$ 为实数，$\sigma>0$ | $\mu$ | $\sigma^2$ |

### 正态分布标准化
若 $X \sim N(\mu, \sigma^2)$ 且标准差 $\sigma>0$，则 $Z = \frac{X-\mu}{\sigma} \sim N(0, 1)$。

## 统计基础

### 样本均值与方差
对 $n\ge1$ 个观测值，样本均值为
$$\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$$
当 $n\ge2$ 时，采用 $n-1$ 作分母的样本方差为
$$s^2 = \frac{1}{n-1}\sum_{i=1}^{n} (x_i - \bar{x})^2$$

### 协方差与相关系数
设实随机变量 $X,Y$ 都有有限二阶矩。
- $\text{Cov}(X, Y) = E(XY) - E(X)E(Y)$
- 两者方差均大于零时，$\rho_{XY} = \frac{\text{Cov}(X, Y)}{\sqrt{D(X)D(Y)}}$。任一变量方差为零时，相关系数无定义。
