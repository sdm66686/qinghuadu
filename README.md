# 青花渡 · The Cobalt Crossing

> 一碗青花，万里渡海。

**青花渡**是一个以中国青花为核心的独立数字人文研究原型：用 47 件来自 The Metropolitan Museum of Art 与 Cleveland Museum of Art 的开放授权蓝白瓷，串起窑火、纹样、海路、图鉴与个人观察。它不是一座“完整”的线上博物馆，而是一次关于**蓝与白如何流动、如何被分类、又如何被误解**的小样本切片。

- 当前版本：研究原型 v0.1
- 数据快照：2026-12-18
- 样本：47 件开放馆藏（The Met 24 件，Cleveland Museum of Art 23 件）
- 技术：纯静态 HTML / CSS / JavaScript，无构建步骤、无外部 CDN；运行时不需要网络 API
- 项目目录：`qinghua_du/`，与“时光藏珍”项目相互独立
- 线上原型：<https://sdm66686.github.io/qinghuadu/>
- 源码仓库：<https://github.com/sdm66686/qinghuadu>

![青花渡首屏](previews/final/01_hero_1920.png)

---

## 01 / 这是什么

“青花渡”把博物馆的开放记录重新组织成一条旅程：

**入瓷 → 窑火 → 纹样 → 瓷路 → 图鉴 → 我的瓷录 → 研究说明**

它一方面提供观看入口——真实器物、可筛选图鉴、可交互的窑火实验、星图与海图；另一方面也保留“我们怎样知道”的说明：哪些字段来自馆方，哪些是项目组的工作字段；哪些关系可以描述，哪些结论不能从这张图里推出。

参考了“茶见八闽”“ASTRA MYTHOS”“唐妆录”的章节感与参与方式，但视觉语言独立：深钴蓝夜景、瓷白宋体、冰蓝小字、少量铜红印记。

---

## 02 / 六章与功能

| 章节 | 内容 | 可操作之处 |
|---|---|---|
| **入瓷** | 用元代青花鱼纹盘（The Met 39638，CC0）作为首屏主视觉，交代 47 件样本、6 个章节、2 家馆藏 | 点击瓷盘或图注打开馆藏记录；开始渡海 / 看研究说明 |
| **窑火** | 钴料来源（苏麻离青 / 平等青 / 氧化钴）、浓度、窑温、窑内气氛 | 参数变化会改变 SVG 示意盘的钴蓝、胎釉与铁锈斑；“入窑”生成烧成卡，可收进瓷录 |
| **纹样** | 15 个项目工作标签、32 组共现关系构成的星图 | 点击节点或标签查看说明、共现纹样、相关器物；可收藏纹样、跳到图鉴全部样本 |
| **瓷路** | 10 个港口/产地、3 个历史时段组成的示意航线 | 切换 14—15 世纪、16 世纪、17—18 世纪三条叙事；在图鉴中筛出同期样本 |
| **图鉴** | 47 件蓝白器；英文馆方原题 + 中文项目译名 | 搜索、地区、起始世纪、器形、纹样、只看收藏；详情、收藏、收藏筛选 |
| **我的瓷录** | 收藏器物、烧成卡、纹样；写观察；并置 2—3 件器物 | 本地保存，导出 Markdown，清空；不连接服务器 |
| **研究说明** | 数据来源、检索日期、筛选标准、边界、继续阅读、原始 JSON 下载 | 所有图注与原始馆方页面可追溯 |

---

## 03 / 数据与样本

### 样本统计

| 项目 | 数值 |
|---|---:|
| 器物总数 | 47 |
| The Metropolitan Museum of Art | 24 |
| Cleveland Museum of Art | 23 |
| 中国 | 21 |
| 日本 | 8 |
| 朝鲜半岛 | 3 |
| 越南 | 2 |
| 欧洲 | 9 |
| 伊斯兰世界 | 4 |
| 年代范围 | 1300—1925（14—20 世纪） |
| 纹样工作标签 | 15 |
| 纹样共现关系 | 32 |
| 航路时段 | 3 |
| 航路节点 | 10 |

数据文件：

- [`data/objects.json`](data/objects.json) — 47 件器物记录
- [`data/motifs.json`](data/motifs.json) — 15 个纹样工作标签
- [`data/routes.json`](data/routes.json) — 10 个节点、3 个时段、示意航段
- [`data/meta.json`](data/meta.json) — 数据来源、检索说明、筛选原则、边界说明

### 来源

- **The Metropolitan Museum of Art Collection API**
  - 对象详情：`/public/collection/v1/objects/{id}`
  - 检索：`/public/collection/v1.1/search`，使用 `offset` 与 `limit` 分页
  - 注意：原 `/public/collection/v1/search` 已于 **2026-10-01** 退役；原数据快照中的检索逻辑已改用 v1.1
  - 仅在 `isPublicDomain` 为真、且有图像的对象中选取样本
- **Cleveland Museum of Art Open Access API**
  - `https://openaccess-api.clevelandart.org/api/artworks/`
  - 仅使用 `share_license_status = CC0`、有图像的对象
- 本批图片均为公共领域 / CC0 图像；每件器物详情中保留图像许可与馆方页面链接
- 后续可扩展：Art Institute of Chicago、Rijksmuseum 等来源。当前版本**不**包含这些馆的器物

### 选择标准（简述）

1. 有可用的开放图像，图像权利标记为公共领域或 CC0；
2. 以标题、馆方分类和可见图像共同判断是否为釉下钴蓝装饰（underglaze cobalt-blue）或锡釉蓝白（tin-glazed blue），排除明显非陶瓷、绘画、织物与黑白摄影；
3. 优先保留以釉下钴蓝为主要装饰色的器物，带明显多彩釉上彩的器物不进入本轮样本；
4. 中国青花为主体，日本、朝鲜半岛、越南、欧洲、伊斯兰世界的蓝白器作为比较；
5. 非随机抽样。样本用于检验网站叙事与数据工作流，不代表任何馆的全部蓝白瓷收藏。

### 字段与“项目工作字段”

每个器物记录至少保留：

- 馆方字段：`title`、`dateDisplay`、`periodRaw`、`cultureRaw`、`medium`、`dimensions`、`maker`、`accession`、`creditLine`、`isPublicDomain`、`license`、`imageCredit`、`sourceUrl`
- 项目字段：`titleZh`（中文译写）、`regionKey` / `regionZh`（地区归并）、`countryZh`、`siteZh`、`periodZh`、`typeGroup`、`motifKeys`、`sortOrder`
- 图片：本地 WebP 大图（最长边 1600px）与缩略图（最长边 480px），路径在 `image` / `imageSmall`

**中文题名、项目分期、地区归并与纹样标签均为项目工作字段**，不是馆方原始元数据。馆方英文标题保留不改，并始终与中文译名并列显示。

### 关于纹样标签

- 15 个标签来自器物标题与图像观察，是可多标的视觉工作标签，不是馆方分类；
- 共现只表示“同一件器物在本项目里获得了两个标签”，不等于历史上的影响关系；
- 星图中“花卉”是最大节点，是因为它是范围最宽的标签，不是因为它“最重要”；
- 以后若扩展样本，应重新审视标签定义，而不只是把新器物塞进旧标签。

### 关于窑火实验室

窑火实验室是一个**教学示意**：它把钴料来源、浓度、温度与气氛之间的定性关系显示为发色、胎釉与提示变化。结果由人工设定的关系生成，不能用于预测真实烧成，也不能代替成分分析、工艺复原或器物鉴定。

### 关于瓷路

- 10 个节点和三条航线是**研究性的叙事示意**，不是任何单件器物的实际流传证明；
- 航线的判断依据包括贸易史与陶瓷史研究，以及本项目对“主线/支线”的教学性区分；
- 本海图不描绘历史国界，也不等同于精确贸易统计；
- 当前路线时段覆盖 14—18 世纪；图鉴中的 19—20 世纪对象保留在图鉴中，没有被强行纳入航线叙事。

---

## 04 / 运行

公开站点（GitHub Pages）：

<https://sdm66686.github.io/qinghuadu/>

本地运行要求：一个能通过 HTTP 提供静态文件的本地服务器。

```powershell
cd qinghua_du
python -m http.server 8137
```

打开：

```text
http://127.0.0.1:8137/
```

- 不要直接双击 `index.html` 以 `file://` 打开；那样 `fetch` 可能无法读取 `data/*.json`；
- 不需要安装依赖、打包或编译器；
- ECharts 与 world map JSON 都在 `assets/vendor/`，运行时不会请求 CDN 或博物馆 API；
- 页面使用本地文件 `data/*.json` 与 `assets/objects/*.webp`；
- 在 URL 后添加 `?qa=1` 会设置 `document.documentElement.dataset.qa = "ready"`，只是本地测试用的标记，不影响正常页面。

### 展示物料

- A3 海报 PDF：[`deliverables/青花渡_项目总览_A3.pdf`](deliverables/青花渡_项目总览_A3.pdf)
- A3 海报高清 PNG（约 300 dpi）：[`deliverables/青花渡_项目总览_A3.png`](deliverables/青花渡_项目总览_A3.png)
- 屏幕预览：[`deliverables/青花渡_项目总览_预览.png`](deliverables/青花渡_项目总览_预览.png)
- 海报可编辑源文件：[`deliverables/poster.html`](deliverables/poster.html)
- 8 页展示简报（含演讲备注）：[`deliverables/青花渡_展示简报.pptx`](deliverables/青花渡_展示简报.pptx) / [`PDF 备份`](deliverables/青花渡_展示简报.pdf)
- 功能、数据来源与算法详细对照：[`deliverables/功能-数据-算法说明.md`](deliverables/功能-数据-算法说明.md)
- 5 分钟演示路线与打印建议：[`deliverables/展示说明.md`](deliverables/展示说明.md)

---

## 05 / 项目结构

```text
qinghua_du/
├─ index.html              单页 HTML（六章 + 研究说明 + 抽屉/模态框）
├─ style.css               深钴蓝 / 瓷白 / 冰蓝 / 铜红视觉系统与响应式
├─ app.js                  数据加载、实验室、星图、航线、图鉴、瓷录、模态框、无障碍
├─ data/
│  ├─ objects.json         47 件器物规范化记录
│  ├─ motifs.json          15 个纹样工作标签
│  ├─ routes.json          航路节点、时段、航段
│  └─ meta.json            来源、筛选说明、边界
├─ assets/
│  ├─ objects/             47 张大图（WebP）
│  ├─ objects/thumbs/      47 张缩略图
│  ├─ hero/plate_fish.webp 首屏主视觉
│  ├─ vendor/echarts.min.js
│  ├─ vendor/world.json
│  ├─ favicon.svg
│  └─ grain.png
├─ deliverables/
│  ├─ poster.html          海报可编辑源文件
│  ├─ 青花渡_项目总览_A3.pdf
│  ├─ 青花渡_项目总览_A3.png
│  ├─ 青花渡_项目总览_预览.png
│  ├─ qr_qinghuadu.png     指向线上原型的二维码
│  ├─ 青花渡_展示简报.pptx  8 页课堂展示简报（含备注）
│  ├─ 青花渡_展示简报.pdf   PPT 的 PDF 备份
│  ├─ 功能-数据-算法说明.md 功能、来源、算法、字段的详细对照
│  └─ 展示说明.md           5 分钟演示路线与打印建议
├─ scripts/
│  └─ build_data.py        数据构建、图像处理、bgColor 计算
├─ data_raw/               本地原始 API 快照、源图、候选拼图（不随公开仓库发布）
├─ previews/               首屏概念稿与最终截图
├─ test/                   早期 ECharts 地图测试（本地）
├─ 青花渡_项目蓝图_v0.1.md  概念蓝图
├─ .gitignore
├─ .nojekyll
└─ README.md
```

---

## 06 / 数据重建

当前站点直接读取已经生成好的 `data/*.json` 和本地图像，运行时不需要调用 API。若要重建或扩展数据：

```powershell
cd qinghua_du
python scripts/build_data.py
```

`scripts/build_data.py` 的主要工作：

1. 读取 `data_raw/met_final_raw.json` 与 `data_raw/cleveland_final_raw.json`；
2. 按脚本里的 `SELECTED` 人工清单决定入选项，而不是把搜索结果全部收进来；
3. 用 Pillow 处理下载的源图，生成最长边 1600px 的 WebP 大图与最长边 480px 的缩略图；
4. 从源图边缘像素估计 `bgColor`，让图鉴与详情的图像背景尽量融入底色；
5. 人工填入中文题名、地区归并、分期与纹样工作标签；
6. 输出 `objects.json`、`motifs.json`、`routes.json`、`meta.json`。

注意：

- 重新跑构建脚本前应确认 `SELECTED` 里的所有对象仍然开放授权、字段可用、图像未变化；
- `data_raw` 里的旧候选与黑白/多彩器等排除项仍可能保留，以便追溯“为什么没有选它”；
- The Met 的旧 v1 search 接口已退役，若重新检索，请使用 v1.1 并按返回的分页信息取值；
- 新增器物时，应同步检查其图像是否适合放入 `assets/objects/`，并重新检查总样本与纹样计数。

> 公开仓库不包含 `data_raw/`（约 135 MB 原始快照）与 `test/`，以保持仓库轻量；完整研究资料中另含原始数据与构建材料。若要在新机器上重建数据，需先补齐 `data_raw/`，再运行 `python scripts/build_data.py`。

---

## 07 / 本地数据与隐私

“我的瓷录”只保存在当前浏览器的 `localStorage` 中，键名：

```text
qinghuadu_record_v2
```

存储内容：

```json
{
  "objects": [{ "id": "met-39638", "note": "…", "addedAt": "…" }],
  "kilns": [{ "id": "kiln-…", "sourceLabel": "苏麻离青", "…": "…" }],
  "motifs": [{ "key": "fish", "note": "…", "addedAt": "…" }],
  "compare": ["met-39638", "met-42491"]
}
```

- 不需要登录，也不会向服务器发送内容；
- 关闭浏览器后仍会保留在当前浏览器中；
- 清理浏览器站点数据、换浏览器或换设备不会保留；
- 导出的 Markdown 只包含文字与馆方链接，不包含图像文件。

---

## 08 / 无障碍与响应式（已完成的部分）

- 已有键盘操作：星图节点可用 Tab 聚焦，Enter/Space 选择；瓷录抽屉、详情框、并置框与移动端菜单支持焦点循环、Esc 关闭与关闭后焦点返回；
- 页面声明了 `lang="zh-CN"`、跳转主内容的 skip link、图像 alt、按钮名称、`aria-expanded` / `aria-pressed` / `aria-selected` 等状态；
- 实验室结果、图鉴摘要、纹样面板为 `aria-live` 区域；
- 尊重 `prefers-reduced-motion`；
- 在 1920、1366、1024、820、768、390px 等宽度下做过溢出与主要交互检查；
- 移动端针对星图增大节点标签、隐藏次要计数，针对瓷路放大并重排标签；复杂图表在窄屏上仍以视觉阅读为主，并提供图鉴/标签列表作为可操作替代；
- 尚未做完整的 WCAG 审计、屏幕阅读器逐流程测试或跨浏览器逐一验证。

---

## 09 / 素材、授权与免责声明

- 器物图像：The Metropolitan Museum of Art 与 Cleveland Museum of Art 的 Open Access / Public Domain / CC0 图像；每件器物详情保留馆方页面与图像许可；
- 器物元数据：来自上述两馆的开放 API / 开放数据；本项目不是任何馆的官方项目，也不代表其立场；
- ECharts 5.6.0：Apache-2.0；world map JSON 来自 ECharts 4.9.0 所附带的世界地图数据（Natural Earth 衍生）；
- 字体：只使用系统中文字体与西文衬线体回退，不打包字体文件；
- 中文题名、解说、项目分类、航路示意与个人记录界面由本项目编写。公开部署时请保留馆方来源链接与图像许可说明；
- 本项目为课程 / 研究原型，不构成学术定论，也不构成文物鉴定、材料检测或贸易史统计。

---

## 10 / 已知局限与下一步

**局限**

- 47 件不是全面收藏，也不是随机样本；比较范围目前只有两家馆；
- 纹样标签由人工视觉判断，带有解释性；共现关系并不等于历史影响；
- 地图、港口和时代切片是叙事示意，未建立逐件器物层面的流传数据；
- 窑火实验是定性示意，不是科学模型；
- 大部分客观字段为英文馆方原文，中文界面并未做完整英译界面；
- “我的瓷录”没有账户与云同步，只在当前浏览器可用。

**可继续的方向**

1. 加入 Art Institute of Chicago 等开放馆藏，扩大样本并保留样本框；
2. 扩展至 150—200 件，增加器形、窑口、市场与收藏史的交叉筛选；
3. 为每件器物增加项目组研究笔记与明确的馆方/项目字段对照；
4. 为星图和航线提供数据导出与更明确的证据等级；
5. 做完整的无障碍审计与移动端实机测试；
6. 项目已部署到独立的公开仓库 `sdm66686/qinghuadu`，使用 GitHub Pages；后续可绑定自定义域名并继续补充证据级。

---

## 11 / 本地验证

本项目在开发过程中用无头 Chromium 做过本地检查；最终截图保存在 `previews/final/`。

线上版本已部署到 <https://sdm66686.github.io/qinghuadu/>；海报从同一 HTML/CSS 导出为单页 A3 PDF，并保留约 300 dpi PNG。

已验证的主要流程：

- 47 件数据成功加载，47 张大图和 47 张缩略图均在本地存在；
- 首屏、窑火、纹样、瓷路、图鉴、瓷录、研究说明均可在 1920×1080 下单屏可视；
- 窑火参数会改变示意盘色彩，入窑后可保存烧成卡；
- 纹样节点/标签选择、共现与对象跳转、全部标签入口；
- 瓷路三个时段切换、地图渲染、同期样本进入图鉴；
- 图鉴搜索、地区、起始世纪、器形、纹样、收藏筛选、加载更多；
- 器物详情、收藏、并置 2—3 件、备注、导出 Markdown、清空；
- 移动端 390px 页面无横向溢出，菜单、瓷录抽屉与章节滚动可用；
- 移动端 390px 下星图与航路图标签经过专门调整；
- 键盘焦点循环、Esc 关闭、`aria-hidden` 状态与 `localStorage` 重载持久化。

尚未做的：真实用户测试、屏幕阅读器逐流程测试、Safari/Firefox 的逐项回归、不同图片压缩质量下的视觉审查。

---

*青花渡 · The Cobalt Crossing · 研究原型 v0.1 · 2026*
