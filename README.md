# 中商联合 · AI 印刷智能客服（Web 前端）

面向印刷行业的 AI 智能客服前端：**客户描述需求 → AI 生成印刷效果图 → 一键报价 → 确认投产 → 生产到签收全链路追踪**。

## 快速开始

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 产物输出到 dist/
```

技术栈：React 18 + TypeScript + Vite + React Router（HashRouter，可直接静态部署）。无 UI 库依赖，样式集中在 `src/styles/global.css`。

## 业务流程

| 阶段 | 页面/组件 | 说明 |
|---|---|---|
| ① 需求沟通 | `ChatPanel` | 自然语言对话，AI 抽取品类、数量、尺寸、材质、工艺、色调、风格、品牌、标语；缺省项自动给出推荐值 |
| ② 效果设计 | `DesignPreview` + `SpecCard` | 每轮生成 3 套方案（经典居中 / 现代留白 / 视觉冲击），SVG 实时渲染，模拟烫金、烫银、UV、击凸、覆膜、牛皮纸等材质工艺；支持对话修改（“换成红色”“去掉烫金”“数量改为 5000”）、规格面板微调、历史版本回溯、放大预览 |
| ③ 报价确认 | `QuotePanel` | 材料印工 × 纸张系数 × 阶梯折扣 + 工艺费 + 制版费 + 运费 + 加急费 + 13% 增值税；数量/加急实时重算，展示工期与预计送达日期 |
| ④ 投产 | `CustomerForm` | 填写收货信息、确认协议后生成订单（PO 号），并通过短信通知客户 |
| ⑤ 全链路追踪 | `OrderDetail` | 订单确认 → 印前 → CTP 制版 → 上机印刷 → 印后工艺 → 质检 → 包装入库 → 运输 → 签收；含 MES 生产看板、物流路由、时间线、客户通知记录 |

## 3D 包装预览

包装盒和手提袋方案在工作台默认显示 3D。拖动旋转模型，使用加减按钮缩放，点「复位」返回初始视角。聚焦预览区后也可以用方向键旋转、加减键缩放，用 Home 复位。可以切回 2D，已下单方案也可在订单详情的「订单信息」查看 3D。

模型按面宽 × 面高 × 深度读取尺寸，支持 mm 和 cm。只输入两维时使用该品类的默认深度。2D 和 3D 共用包装正面图稿，均为屏幕效果预览。

## 目录结构

```
src/
├── types.ts                 # 领域模型：PrintSpec / DesignVariant / Quote / Order / Notice
├── store.tsx                # 全局状态（useReducer + localStorage 持久化 + 定时推进生产状态）
├── services/
│   ├── catalog.ts           # 品类、纸张、工艺、配色、生产阶段等基础数据
│   ├── ai.ts                # 需求解析 / 回复生成 / 设计方案生成（本地规则模拟 LLM）
│   ├── pricing.ts           # 报价引擎
│   ├── production.ts        # 订单创建、生产阶段推进、物流模拟、客户通知
│   └── utils.ts
├── components/
│   ├── Layout.tsx           # 顶部导航 + 通知中心
│   ├── Stepper.tsx          # 四步流程条
│   ├── ChatPanel.tsx        # AI 对话窗
│   ├── DesignPreview.tsx    # 印刷效果图 SVG 渲染器（7 品类 × 3 版式 × 8 配色 × 工艺）
│   ├── SpecCard.tsx         # 结构化需求编辑
│   ├── QuotePanel.tsx       # 报价单
│   ├── CustomerForm.tsx     # 下单信息
│   └── Modal.tsx
└── pages/
    ├── Workspace.tsx        # AI 设计工作台（对话 + 设计 + 报价）
    ├── Orders.tsx           # 订单列表 + 状态统计筛选
    └── OrderDetail.tsx      # 全链路追踪详情
```

## 对接真实后端（替换点）

当前 `services/` 为纯前端模拟，函数签名即接口契约，替换为 HTTP 调用即可：

| 模拟函数 | 建议后端接口 | 说明 |
|---|---|---|
| `parseRequirement` / `composeReply` | `POST /api/chat`（SSE 流式） | LLM + function calling 输出 `PrintSpec` JSON |
| `generateDesigns` | `POST /api/designs` | 文生图 / 模板引擎，返回效果图 URL 与印刷 PDF |
| `calcQuote` | `POST /api/quotes` | ERP/MIS 报价，前端仅预估 |
| `createOrder` | `POST /api/orders` | 生成工单，下发 MES |
| `advanceOrder` / `moveLogistics` | `WS /api/orders/:id/stream` | MES 工序回报 + 物流轨迹推送，替换 `store.tsx` 中的定时器 |
| 通知 | 后端短信/微信模板消息 | 前端只展示通知记录 |

## 演示说明

- 订单详情页默认开启“实时同步”，每 8 秒自动推进一个节点；也可点击“推进下一节点”手动演示。
- 数据保存在浏览器 localStorage（键 `print-ai-state-v1`），清除即可重置。
- 试试这些输入：
  - `设计 1000 张名片，公司叫「星河科技」，蓝色科技风，加烫金和覆哑膜`
  - `换成黑金高端风` / `去掉覆膜，加局部UV` / `数量改为 5000` / `换一批方案` / `报价`
  - `印 3000 个牛皮纸手提袋，品牌名“青禾茶舍”，自然绿色，简约风`
