# 来源与迁移说明

## 源代码快照

| 来源 | 提交 | 在融合仓中的用途 |
|---|---|---|
| `eiei-ee/math-solver` | `1484144bbaedaaf2418874c32792f3b728158b63` | Electron/React 基线、三种输入、多 Provider、SSE、答案操作 |
| `eiei-ee/math-solver-rag` | `b143fa4e5db9d2670bdc3f0f63b011920c8741f8` | 知识资料、COSTAR/负向提示、TF-IDF 行为与 RAG 设置 |

## 迁移映射

### 保留并改造

- `math-solver/src/renderer/**` → `src/renderer/**`
  - 保留双栏桌面工作流。
  - 增加 RAG 状态、来源条目、温度与图片关键词。
  - 修复 LaTeX 普通文本未转义、Windows 图片路径读取和图片历史丢失。
- `math-solver/src/shared/providers.ts` → `src/shared/providerCatalog.ts` + `src/shared/providers.ts`
  - 将 Renderer 可见的模型元数据与 Main-only 密钥/请求逻辑分离。
- `math-solver/src/main/ipc.ts` → `src/main/ipc.ts`、`settings.ts`、`sse.ts`、`messageMapper.ts`
  - 使用共享协议、`requestId`、运行时校验、流空闲超时和安全凭据存储。
- `math-solver-rag/prompts.py` → `src/shared/prompts.ts`
  - 保留 COSTAR、三输入类型和负向约束的意图，调整为更明确的 RAG 信任边界。
- `math-solver-rag/rag/loader.py` + `retriever.py` → `src/main/rag.ts` + `ragCore.ts`
  - 保留 Markdown、500/50 切分、字符 1–3 gram、TF-IDF、余弦 Top-5。
  - 不保留 pickle/npz 缓存，改为小语料内存索引。
- `math-solver-rag/rag/knowledge/*.md` → `resources/knowledge/*.md`
  - 导入通用数学资料，供本地检索。

### 不合并

- `app.py`、`desktop_app.py`、`ui/`：与 Electron UI 重复。
- `llm.py`、Python `providers.py`、`config.py`：会限制 Gemini/Claude 和多模态协议。
- `requirements.txt`、LangChain、Gradio、pywebview、NumPy/SciPy/scikit-learn：18KB 级语料不值得引入第二运行时。
- `.cache/*.pkl`、`.npz`：不安全、版本敏感且没有知识内容失效机制。
- 主仓课程任务书、评分表、课程报告与链接集合：不是产品运行时资产。
- `exam_problems/problem_01.md` 至 `problem_05.md`：标注为高考/考研真题，但没有年份、出处或再分发授权；融合仓在公开前不包含这些文本。

## 许可状态

两个源提交都没有 `LICENSE`、`COPYING` 或 `NOTICE`。两个源仓均属本项目权利人，因此融合仓在 2026-10-21 统一以 **MIT 许可证**发布，全文见根目录 [`LICENSE`](../LICENSE)。

2026-10-12 权利人曾决定暂不授予开源许可证、保留全部权利；2026-10-21 改为以 MIT 发布，此前版本的授权状态见 `RIGHTS.md`。代码许可已明确，知识文档仍需权利人确认：

1. 确认 `resources/knowledge/*.md` 的作者与引用来源，确保有权以 MIT 再分发。
2. 若重新加入考试题，记录年份、地区/考试、题号、来源链接和许可依据，或改用自编题。

## 内容质量提醒

源 RAG 文档存在系统性缺陷，主要是**省略成立条件**。2026-10-21 已修正下列问题：

- 均值不等式未要求各项非负（`algebra.md`、`methods.md`）。
- 极值点与拐点把充分条件写成判定条件（`calculus.md`）。
- 齐次方程组 $|A| = 0$ 的结论遗漏方阵前提（`linear_algebra.md`）。
- 直线垂直 $k_1k_2 = -1$ 遗漏"斜率存在"前提（`analytic_geometry.md`）。
- 洛必达法则条件不完整、半角公式未说明 $\pm$ 的定号依据、两点式未要求分母非零、射影定理符号未定义、数学归纳法只写 $n=1$、条件概率未要求 $P(A) > 0$。

已修正的部分只覆盖上列问题，**不构成全面审校**。这些资料仍只能作为辅助参考，不能替代可靠教材、教师或正式答案。
