# 三角学

## 三角函数定义

### 基本定义
锐角情形（直角三角形中）：
$$\sin\alpha = \frac{\text{对边}}{\text{斜边}}, \quad \cos\alpha = \frac{\text{邻边}}{\text{斜边}}, \quad \tan\alpha = \frac{\text{对边}}{\text{邻边}}$$

任意角需要用单位圆定义：设角 $\alpha$ 的终边与单位圆交于点 $P(x, y)$，则
$$\sin\alpha = y, \quad \cos\alpha = x, \quad \tan\alpha = \frac{y}{x} \ (x \neq 0)$$

正弦、余弦的诱导公式与和差公式适用于任意实数角。含正切、余切、正割或余割时，还须检查各项是否有定义。

### 基本关系
- $\sin^2\alpha + \cos^2\alpha = 1$
- $\tan\alpha = \frac{\sin\alpha}{\cos\alpha}$，其中 $\cos\alpha\ne0$
- $1 + \tan^2\alpha = \sec^2\alpha$，其中 $\cos\alpha\ne0$
- $1 + \cot^2\alpha = \csc^2\alpha$，其中 $\sin\alpha\ne0$

## 诱导公式

"奇变偶不变，符号看象限"：
- $\sin(\pi \pm \alpha) = \mp\sin\alpha$
- $\cos(\pi \pm \alpha) = -\cos\alpha$
- $\sin\left(\frac{\pi}{2} \pm \alpha\right) = \cos\alpha$
- $\cos\left(\frac{\pi}{2} \pm \alpha\right) = \mp\sin\alpha$

## 和差公式

$$\sin(\alpha \pm \beta) = \sin\alpha\cos\beta \pm \cos\alpha\sin\beta$$
$$\cos(\alpha \pm \beta) = \cos\alpha\cos\beta \mp \sin\alpha\sin\beta$$
$$\tan(\alpha \pm \beta) = \frac{\tan\alpha \pm \tan\beta}{1 \mp \tan\alpha\tan\beta}$$
正切和差公式要求 $\cos\alpha\ne0$、$\cos\beta\ne0$，并且按所选符号有 $1\mp\tan\alpha\tan\beta\ne0$。

## 倍角公式

$$\sin 2\alpha = 2\sin\alpha\cos\alpha$$
$$\cos 2\alpha = \cos^2\alpha - \sin^2\alpha = 2\cos^2\alpha - 1 = 1 - 2\sin^2\alpha$$
$$\tan 2\alpha = \frac{2\tan\alpha}{1 - \tan^2\alpha}$$
正切倍角公式要求 $\cos\alpha\ne0$ 且 $1-\tan^2\alpha\ne0$。

## 半角公式

$$\sin\frac{\alpha}{2} = \pm\sqrt{\frac{1 - \cos\alpha}{2}}$$
$$\cos\frac{\alpha}{2} = \pm\sqrt{\frac{1 + \cos\alpha}{2}}$$
$$\tan\frac{\alpha}{2} = \frac{\sin\alpha}{1 + \cos\alpha} \quad (1+\cos\alpha\ne0)$$
$$\tan\frac{\alpha}{2} = \frac{1 - \cos\alpha}{\sin\alpha} \quad (\sin\alpha\ne0)$$

$\pm$ 号**由 $\dfrac{\alpha}{2}$ 所在象限决定**，不能一律取正。已知 $\alpha$ 的范围时，要先推出 $\dfrac{\alpha}{2}$ 的范围再定号。$\tan\dfrac{\alpha}{2}$ 的两个写法不含根号，可以跳过定号这一步。

## 和差化积

$$\sin\alpha + \sin\beta = 2\sin\frac{\alpha+\beta}{2}\cos\frac{\alpha-\beta}{2}$$
$$\sin\alpha - \sin\beta = 2\cos\frac{\alpha+\beta}{2}\sin\frac{\alpha-\beta}{2}$$
$$\cos\alpha + \cos\beta = 2\cos\frac{\alpha+\beta}{2}\cos\frac{\alpha-\beta}{2}$$
$$\cos\alpha - \cos\beta = -2\sin\frac{\alpha+\beta}{2}\sin\frac{\alpha-\beta}{2}$$

## 积化和差

$$\sin\alpha\cos\beta = \frac{1}{2}[\sin(\alpha+\beta) + \sin(\alpha-\beta)]$$
$$\cos\alpha\sin\beta = \frac{1}{2}[\sin(\alpha+\beta) - \sin(\alpha-\beta)]$$
$$\cos\alpha\cos\beta = \frac{1}{2}[\cos(\alpha+\beta) + \cos(\alpha-\beta)]$$
$$\sin\alpha\sin\beta = -\frac{1}{2}[\cos(\alpha+\beta) - \cos(\alpha-\beta)]$$

## 解三角形

设 $A,B,C$ 为非退化三角形的内角，$a,b,c$ 为各角的对边，$R$ 为外接圆半径。

### 正弦定理
$$\frac{a}{\sin A} = \frac{b}{\sin B} = \frac{c}{\sin C} = 2R$$

### 余弦定理
$$a^2 = b^2 + c^2 - 2bc\cos A$$
$$b^2 = a^2 + c^2 - 2ac\cos B$$
$$c^2 = a^2 + b^2 - 2ab\cos C$$

### 三角形面积
$$S = \frac{1}{2}ab\sin C = \frac{1}{2}bc\sin A = \frac{1}{2}ac\sin B$$
