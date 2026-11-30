# 数学题解答助手（知识库版）

[![CI](https://github.com/eiei-ee/math-solver-unified/actions/workflows/ci.yml/badge.svg)](https://github.com/eiei-ee/math-solver-unified/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

一个融合多模态大模型与本地 RAG 知识库的 Electron 桌面应用。它以 `math-solver` 的桌面交互和多模型适配为基础，将 `math-solver-rag` 的知识文档、COSTAR 提示词与 TF-IDF 检索移植为纯 TypeScript 实现，不需要 Python、LangChain、Gradio 或向量数据库。

## 下载与版本关系

Windows 测试包见 [GitHub Releases](https://github.com/eiei-ee/math-solver-unified/releases)。解压完整 ZIP 后运行应用，首次使用需自行配置模型服务商和 API Key。模型调用可能产生所选服务商的费用。

本仓是数学助手系列的主维护入口。`math-solver` 为 Electron 历史基线，`math-solver-rag` 为 Python RAG 原型；旧仓保留历史说明和来源，不再作为最新版本入口。

## 主要功能

- 文字、图片、LaTeX 三种题目输入
- 中文逐步推导与易错点提示。解答下方的本地校验会独立计算支持题型的最终数值或解集。
- Markdown 与 KaTeX 公式渲染
- DeepSeek、OpenAI、通义千问、GLM、Kimi、Gemini、Grok、Mistral、Claude
- OpenAI-compatible、Gemini、Claude 三类流式协议适配
- 按数学小节进行本地 TF-IDF 检索，展示来源、片段和检索相关度
- 可持久化的知识库开关与温度设置
- 停止生成、重新生成、复制、清空和 Markdown 导出
- 本地对话历史，支持搜索、新建、打开、重命名和删除
- 图片压缩、视觉模型能力检查，以及图片题检索关键词
- 炭黑琥珀主题，提供清晰的焦点、选中和语义状态

## 工作方式

```mermaid
flowchart LR
  UI["React 输入与答案界面"] --> IPC["类型化 IPC 请求"]
  IPC --> RAG{"启用知识库？"}
  RAG -->|是| RET["按章节检索，筛选最多五条参考"]
  RAG -->|否| PROMPT["COSTAR 系统提示词"]
  RET --> PROMPT
  PROMPT --> MODEL["主进程调用模型服务"]
  MODEL --> SSE["SSE 增量解析"]
  SSE --> UI
```

知识库文档启动后首次使用时在内存中建立索引：

1. 递归读取 `resources/knowledge/**/*.md`。
2. 按 Markdown 标题拆分小节，长段落再分块，参考片段保留章节名称。
3. 统一常见数学术语和公式记号，以正文和标题构建 TF-IDF 向量。
4. 结合余弦相似度和查询词的覆盖情况，过滤弱匹配并去重，返回零至五条参考。
5. 将命中片段作为有边界标记的参考资料加入系统提示词。

图片本身不能直接用于词法检索。图片题未填写“题目关键词或补充条件”时，应用会明确跳过 RAG，先交给视觉模型识别。

## 开发环境

- Node.js 20 或更高版本
- npm 10 或更高版本
- Windows 10/11（当前打包目标为 NSIS）

```powershell
npm ci
npm run dev
```

首次运行时打开设置，选择服务商与模型并输入对应 API Key。

## 验证与构建

```powershell
# 单元测试 + 两套严格 TypeScript 检查
npm test

# 只生成 Electron/Vite 生产资源
npm run build:app

# 测试后生成 Windows unpacked 应用目录
npm run build

# 测试后生成 NSIS 安装器
npm run build:installer
```

测试包含真实知识库上的标注检索题、数学答案的精确比较、旧版历史与凭据迁移、长对话重开及写入故障重试，也覆盖消息转换、SSE 和服务商请求格式。

### 独立答案校验与评测

本地校验支持有理数四则运算、展开式整系数一元一次方程和有理根的二次方程；题目明确限定实数范围时，也可核对无实根等结果。它只比较最终数值或完整解集。图片题、依赖前文的追问、证明题、超出支持范围或最终答案难以解析时，界面显示“未独立校验”。模型给出的推导仍需复核。

`tests/fixtures/mathAnswers.json` 提供带标准答案的评测题。对同一服务商和模型收集原始回复，以题目 ID 为键、完整回复为字符串保存为 JSON（例如 `{"order":"最终答案：14"}`）。运行 `npm test` 后执行 `node scripts/grade-answers.cjs answers.json`，可查看正确、错误、需人工判读和缺失的题数。评分在本机运行。

## 项目结构

```text
resources/knowledge/           内置数学知识 Markdown
src/shared/contracts.ts        Renderer / Preload / Main 共享协议
src/shared/providerCatalog.ts  可公开给界面的模型元数据
src/shared/providers.ts        主进程模型请求适配器
src/shared/prompts.ts          COSTAR、负向约束和 RAG 上下文
src/main/ragCore.ts            纯 TypeScript TF-IDF 核心
src/main/rag.ts                知识文件加载与索引生命周期
src/main/messageMapper.ts      多模态消息转换
src/main/sse.ts                增量 SSE 解析
src/main/settings.ts           版本化设置与 API Key 存储
src/main/conversations.ts      版本化对话历史与容量限制
src/main/ipc.ts                IPC 校验、RAG 编排和流式调用
src/preload/index.ts           最小化 contextBridge
src/renderer/                  React、Zustand、KaTeX 界面
tests/                         无真实 API 的确定性单元测试
docs/                          架构、探索报告和来源说明
```

## 隐私与安全

- API 请求只由 Electron 主进程发出，Renderer 不再取得或转发 API Key。
- API Key 通过系统安全存储加密。系统加密不可用时，Key 仅在本次运行的内存里保留，重启需重新输入。升级后首次读取设置会迁移旧版明文 Key。
- 切换服务商会清除旧 Key，避免把一个厂商的凭据误发给另一个厂商。
- Provider、模型、消息角色、消息数量、文本长度、图片格式和大小均在主进程运行时校验。
- BrowserWindow 开启沙箱、上下文隔离和导航限制；LaTeX 普通文本会先转义。
- 题目、答案和附件以本地明文 JSON 按会话保存。每次写入先刷盘，再原子替换原记录。旧版历史会自动迁移。模型仅接收最近最多 60 条消息，本机保留完整会话；单份会话上限为 128 MiB，写入失败时主界面提供重试。
- 知识检索完全离线，但最终题目、历史消息和命中片段会发送给所选模型服务商。

## 已知边界

- 当前 RAG 是小型词法检索，不是语义 embedding；追问“那第二问呢”这类缺少上下文关键词的查询可能命中较差。
- 内置资料在 2026-10-21 做过一轮勘误，但仍需持续审校；模型答案必须由使用者复核。
- 模型名称和第三方 API 可能变化，若服务商下线模型，需要更新注册表。
- 对话历史当前只保存在本机，不提供云同步或跨设备迁移。
- CI 只运行确定性的单元测试与类型检查，不调用真实模型，避免消耗配额和暴露密钥。

## 来源与许可

本项目以 **MIT 许可证**发布，全文见 [LICENSE](LICENSE)。

融合基线：

- [`eiei-ee/math-solver`](https://github.com/eiei-ee/math-solver) @ `1484144bbaedaaf2418874c32792f3b728158b63`
- [`eiei-ee/math-solver-rag`](https://github.com/eiei-ee/math-solver-rag) @ `b143fa4e5db9d2670bdc3f0f63b011920c8741f8`

两个源仓同属本项目权利人，因此可以统一以 MIT 重新许可。详细迁移关系见 [`docs/provenance.md`](docs/provenance.md)，完整代码探索见 [`docs/REPOSITORY_EXPLORATION.md`](docs/REPOSITORY_EXPLORATION.md)。

本仓库在 2026-10-12 曾决定保留全部权利；2026-10-21 权利人改为以 MIT 发布。2026-10-21 之前的历史提交与下载包仍适用当时的条款，详见 [RIGHTS.md](RIGHTS.md)。

第三方依赖（Electron、React、KaTeX、Tailwind 等）各自遵循原有许可证，不因本项目改用 MIT 而改变。

## 内容准确性

内置知识库是检索用的辅助材料，不是教材：

- 覆盖常见公式与方法的索引，不做完整讲解
- 尚未经过外部数学教师审校
- 模型输出可能出错，答案必须由使用者自行核对

知识库的每条结论都应写明成立条件。若你发现漏了前提、把充分条件写成充要条件，或收录了来源不明的题目，欢迎按 [CONTRIBUTING.md](CONTRIBUTING.md#知识库贡献) 提 PR。

## 参与贡献

- 提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)
- 安全问题请走[私密报告通道](https://github.com/eiei-ee/math-solver-unified/security/advisories/new)，不要开公开 issue
- 行为准则见 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- 安全问题的影响面与已知设计取舍见 [SECURITY.md](SECURITY.md)
