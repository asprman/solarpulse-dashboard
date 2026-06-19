# SolarPulse Dashboard 部署说明

这是一个纯静态单页原型，可直接部署到 Vercel、Netlify 或任意静态文件服务器。

## 文件结构

```text
solarpulse-dashboard-deploy/
├── index.html
├── assets/
│   ├── app.js
│   └── charts.js
├── _shared/
│   └── js/
│       └── echarts.min.js
├── netlify.toml
└── vercel.json
```

## Netlify 部署

方式一：拖拽部署

1. 打开 Netlify Drop。
2. 将整个 `solarpulse-dashboard-deploy` 文件夹拖入页面。
3. Netlify 会自动生成公网预览链接。

方式二：Git 仓库部署

1. 将本目录提交到 GitHub。
2. 在 Netlify 新建站点并连接仓库。
3. Build command 留空。
4. Publish directory 填写 `.`。

## Vercel 部署

方式一：命令行部署

```bash
npx vercel --prod
```

方式二：Git 仓库部署

1. 将本目录提交到 GitHub。
2. 在 Vercel 新建项目并导入仓库。
3. Framework Preset 选择 `Other`。
4. Build Command 留空。
5. Output Directory 填写 `.`。

## 本地预览

```bash
python3 -m http.server 8765
```

然后访问：

```text
http://localhost:8765
```

## 原型说明

该原型包含：

- 实时指标看板：当前功率、今日累计发电量、天气与辐照、预测精度。
- 预测对比图：Predicted Power 与 Actual Power 双曲线，并模拟 14:00 左右云层遮挡导致的实际功率下跌。
- AI 运维助手：输入“分析今日发电异常”后，可基于图表异常段生成诊断结论与处置建议。
