# 词野 · 科研阅读 | word-farm-zotero

Zotero 内置阅读器的离线英汉词卡。选中单个英文词即可查看原形、音标和中文义项。可以听本机发音、编辑释义、切换词本和收藏。独立运行，无需游戏网页或 Windows 助手。

**当前状态**　0.1.5 为丰富释义与快捷收藏候选版，尚未发布。词典、查询规则、构建工具和测试都在本仓库内。最初的开发记录见 [word-farm #28](https://github.com/Cacpln3580/word-farm/pull/28)。网页游戏仍在 [word-farm](https://github.com/Cacpln3580/word-farm) 维护。

![模拟阅读器菜单，非 Zotero 实机截图](docs/screens/zotero-contract.png)

## 安装和升级

1. 已装 0.1.3 可以继续用。该版本的更新地址固定在旧仓库的空清单，无法自动迁移。等独立版通过审核并发布后，从本仓库 Releases 下载对应 XPI，手动覆盖安装一次即可。不用卸载旧版。
2. 在 Zotero 的「工具 → 插件 → 齿轮 → 从文件安装插件」选择 XPI。插件 ID 保持 reader@word-farm.local，已有词本路径和格式不变。清单声明 Zotero 7–10，Windows 10.0.11 的新包仍待实机复测。
3. 打开有可选文字的 PDF，选中 Sketch 或 equations。无法选词时用「工具 → 词野 · 查词与导出」手动输入。

## 快速查词

- 默认展开丰富释义。绿色高亮表示将要收藏的义项，长列表可滚动。点击其他义项可改选，点「编辑释义 / 新建词本」可手动填写。
- 「收起释义」只显示选中的一条，「展开释义」恢复列表。插件在本机记住这个选择，重启后继续沿用。右上角的减号只收起当前词卡。
- 在论文里选词，等弹出的「收藏 ↵」可用后直接按 Enter，存入卡片上选定的词本。同本重复收藏保留原义。输入、下拉框、原生标注按钮和组合键保留各自操作。工具菜单里的 Enter 仍用于查词。

## 本机词本与隐私

查词只处理短选区，无需重新解析 PDF，不读剪贴板，不上传文章。Zotero 自身检查更新时可以访问 GitHub。收藏按 Zotero 配置目录隔离，Zotero 文献同步和插件自动更新都不会同步词本。插件尚未接入词野账号。同本去重并保留原义，其他含义可另存。

在工具菜单选择「导出当前词本 TXT」，将 UTF-8 文本导入网页新建的空词书，每批最多 5000 词。网页端开启自定义词书同步后可在同账号的网页设备间同步，插件以后的收藏仍需重新导出。升级前建议逐本导出，并在退出 Zotero 后备份当前配置目录的 word-farm-reader.json。卸载插件保留词本。

## 独立构建

在仓库根目录运行以下命令。构建只需要 Python 3.10 或更高版本和标准库，无需下载词典。安装包生成到 dist 目录。

```sh
python3 build.py
python3 tests/update.py
```

浏览器模拟测试需要 Node.js 20+、unzip 和 Chromium。已有 Chromium 时设置 CHROMIUM 为可执行文件路径，或使用下面的安装命令。

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
```

[版本记录](CHANGELOG.md) · [维护与发布](AGENTS.md) · [待验收](TODO.md) · [数据许可](data/ECDICT-LICENSE.txt)

词典来自 ECDICT 的精简数据及原项目的词形索引，附词野科研义项。共 86,179 个键，包含变形索引。构建时分成 64 片嵌入 XPI，查词时最多缓存三片解析结果。
