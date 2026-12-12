<div align="center">

[English](README.md) · **简体中文**

# cinematic-html-deck

### 像电影一样播放的幻灯片。用 Codex 或 Claude Code 制作，交付一个 HTML 文件。

在 Codex 中输入 `$deck <你的主题>`，或在 Claude Code 中输入 `/deck <你的主题>`。<br>
助手会写好分镜脚本，为每一页编写专属的实时 WebGL 场景，配好声音，<br>
在无头浏览器里检查画面，并修好发现的问题。

[![MIT](https://img.shields.io/badge/license-MIT-f5c26b?style=flat-square)](LICENSE)
[![three.js](https://img.shields.io/badge/three.js-r187-white?style=flat-square&logo=threedotjs&logoColor=black)](https://threejs.org)
[![one file](https://img.shields.io/badge/%E4%BA%A4%E4%BB%98%E7%89%A9-%E5%8D%95%E4%B8%AA%20.html%20%E6%96%87%E4%BB%B6-6fa8ff?style=flat-square)](#你会得到什么)
[![Codex](https://img.shields.io/badge/skill-Codex-16866b?style=flat-square)](.agents/skills/deck/SKILL.md)
[![Claude Code](https://img.shields.io/badge/skill-Claude%20Code-d97757?style=flat-square)](.claude/skills/deck/SKILL.md)
[![no PowerPoint](https://img.shields.io/badge/PowerPoint-%E4%B8%8D%E9%9C%80%E8%A6%81-333?style=flat-square)](#常见问题)

<a href="https://cxbrucewayen.github.io/cinematic-html-deck/"><img src="docs/media/hero.webp" alt="《三分钟的永恒》片段：宇宙大爆炸、第一批恒星、宇宙时钟、冲进最后一秒、红巨星、一支蜡烛" width="760"></a>

**[▶ 在线观看演示](https://cxbrucewayen.github.io/cinematic-html-deck/)**：直接在浏览器里运行，带声音（点击开始）

</div>

---

## 为什么做这个

幻灯片本质上是放给一屋子人看的一组画面。大多数工具给你的是白底上的文本框；
这个项目给每一页配上自己的**镜头、光影、粒子、着色器和配乐**，而成品依然是
双击就能打开的一个文件：

- 🎬 **每一页都是一个场景。** 60 fps 的实时 3D 和着色器画面，不是视频：它会
  响应你的点击，后退时动画倒放，任何屏幕比例都铺满，不留黑边。
- ✍️ **每个字都会动。** 文字在 GPU 上逐字形绘制：上浮、模糊、对焦、旋入、
  散开、打字、翻转，或者你自己写的任何动作。
- 🎧 **每个声音都是合成的。** 约二十种音效、环境声和纯律音乐铺底，全部在浏览器
  里实时生成，没有任何音频文件。
- 📦 **一切都在一个文件里。** 引擎、场景、字体、声音，合计约 1.3 MB 的 HTML。
  可以发邮件、拷进 U 盘、离线演讲。
- 🤖 **Codex 和 Claude Code 二选一。** 你描述这场演讲，助手负责规划、编写、测试和
  打磨。任何场景你也都可以亲手改。

## 示例

<a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/deep-time.html"><img src="docs/media/deep-time.jpg" alt="Three Minutes of Forever"></a>

**[Three Minutes of Forever（三分钟的永恒）](https://cxbrucewayen.github.io/cinematic-html-deck/decks/deep-time.html)**：用三分钟讲完宇宙的一生，
与其说是演讲，不如说是一部短片。寂静之后，八万个粒子的大爆炸；第一批恒星点亮宇宙网；
整部历史压进一个由光组成的 24 小时时钟；冲进时间隧道里的最后两秒，一个人的一生只有
半毫秒；一只沙漏（“你在这里”）；太阳膨胀成红巨星；最后的恒星按十的幂次逐一熄灭；
时间尽头的一支蜡烛。**完全由 `/deck` 端到端生成**：导演智能体写了
[分镜](decks/deep-time/STORYBOARD.md)，八个场景作者并行完成八个场景，审阅者负责打磨。
按 <kbd>A</kbd> 自动播放，全片 3 分钟，配有合成配乐。

<table>
<tr>
<td width="50%"><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/light-years.html"><img src="docs/media/light-years.jpg" alt="Looking Back"></a></td>
<td width="50%"><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/example.html"><img src="docs/media/example.jpg" alt="One Percent"></a></td>
</tr>
<tr>
<td><b><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/light-years.html">Looking Back（回望）</a></b><br>
五个关于光与时间的场景：以光速飞行、一把“越远越古老”的尺子、仙女座星系。
<b>完全由 <code>/deck</code> 端到端生成</b>，只用了一段简短的提示；导演智能体写的分镜在
<a href="decks/light-years/STORYBOARD.md"><code>decks/light-years/</code></a>。</td>
<td><b><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/example.html">One Percent（百分之一）</a></b><br>
四个关于复利的场景：为什么每天进步 1%，一年后会变成 37 倍。这是展示场景 API
的参考演示（<a href="decks/example/"><code>decks/example/</code></a>）。</td>
</tr>
</table>

## 工作原理

```
 $deck（Codex）或 /deck（Claude Code）+ 你的主题
   │
   ├─ 🎬 导演 director ......... deck.json + STORYBOARD.md
   │                              配色、字体、调性与情绪、屏幕上的每个字、
   │                              节拍、演讲备注，每个场景一个视觉创意
   │
   ├─ ✍️ 场景编写 scene-writer .. 每个场景一个模块
   │   ├─ scenes/01-title.js      编写 → 截下每个节拍 → 查看 → 修正
   │   ├─ scenes/02-packets.js    编写 → 截下每个节拍 → 查看 → 修正
   │   └─ ...
   │
   ├─ 🔍 审阅 reviewer ......... 检查整份演示的每一帧和每个转场：
   │                              文字、对比度、节奏、一致性、声音 → 修正
   │
   └─ 📦 构建 build ............ decks/<slug>/dist/<slug>.html
```

[Codex 技能](.agents/skills/deck/SKILL.md) 和
[Claude Code 技能](.claude/skills/deck/SKILL.md) 共用同一套
[角色说明](.claude/agents/)和引擎。Claude Code 会调用各个子智能体。
Codex 可以独立完成三个角色的工作；在支持子智能体的环境里，也可以明确要求它
使用子智能体并行编写场景。

场景作者和审阅者**能看到自己的输出**。`npm run check` 会截取每个节拍停稳后的
画面和转场，加上 `--mid` 还会截取动画进行到一半的画面。

## 快速开始

浏览器检查需要 [Node.js](https://nodejs.org) 20+。创作工具任选
[Codex](https://developers.openai.com/codex/) 或
[Claude Code](https://claude.com/claude-code)。

```bash
git clone https://github.com/cxbrucewayen/cinematic-html-deck
cd cinematic-html-deck
npm ci
npm install --no-save playwright
npx playwright install chromium
```

用所选工具打开克隆下来的仓库。两个技能都随项目提供，无需全局安装。
请在助手的对话框中输入下面的提示词，不要在终端里执行。

**Codex**：在仓库根目录新开会话，输入 `$` 找到 **Cinematic HTML Deck**，
或直接输入：

```text
$deck 给新入职工程师讲 10 分钟：互联网如何路由一个数据包，用中文
```

**Claude Code**：

```text
/deck 给新入职工程师讲 10 分钟：互联网如何路由一个数据包，用中文
```

说明听众是谁、讲多久、用什么语言（中文、日文等都可以），并告诉它要用哪些笔记
或数据。几分钟后你就会得到 `decks/<slug>/dist/<slug>.html`。

## 你会得到什么

用 Chrome、Edge、Safari 或 Firefox 打开这个 `.html` 文件（笔记本的集成显卡就够）。
点击或按任意键开始，声音也从这时开始。

| 按键 | |
|---|---|
| → 空格 PageDown、单击 | 下一个节拍 / 场景 |
| ← PageUp、右键 | 后退（动画倒放） |
| Home / End、`3` 回车 | 跳转 |
| F | 全屏 |
| N / P | 演讲备注 / 带计时器的演讲者窗口 |
| M | 声音开 / 关 |
| A | 自动播放 |
| B | 黑屏 |
| ? | 帮助 |

像 `deck.html#3.2` 这样的链接会直接打开第 3 个场景的第 2 个节拍。在较慢的机器上，
演示会自动降低分辨率，保证动画流畅。

需要视频发社交媒体，或者会议只收 MP4？

```bash
npm run record -- my-talk --fps 30 --size 1920x1080
```

## 自己写场景

每个场景都是一个普通的 ES 模块。下面就是完整的一页：

```js
export default {
  id: 'hello',
  transition: 'burn',
  music: { mood: 'dream' },
  beats: [{ dur: 1.5, notes: '这里是我要说的话。' }, { dur: 2 }],
  create(ctx) {
    const layer = ctx.layer();
    const title = ctx.text('你好', { font: 'serif', size: 160, x: 960, y: 540, align: 'center', anchor: 'middle' });
    layer.add(title.mesh);
    const sky = ctx.pass(ctx.GLSL.noise + `void main(){ fragColor = vec4(vec3(fbm(vUv * 4. + uTime * .1)) * .2, 1.); }`);
    return {
      update(s) { title.show(s.k(0, 0, 1.5), { style: 'spiral' }); s.cue('chime', s.k(1) > 0); },
      render(target) { sky.render(target); ctx.draw(layer, ctx.view.cam, target, { clear: false }); },
    };
  },
};
```

```bash
npm run new -- my-talk "My Talk"
```

```bash
npm run dev -- my-talk
```

编辑 `decks/my-talk/scenes/*.js`，http://localhost:5173 的预览会在保存时自动刷新。
场景能用的一切都写在 [docs/SCENE_API.md](docs/SCENE_API.md)，引擎原理见
[docs/ENGINE.md](docs/ENGINE.md)（文档为英文）。

| 命令 | |
|---|---|
| `npm run build -- <deck>` | 在 `decks/<deck>/dist/` 生成一个自包含的 HTML 文件 |
| `npm run dev -- <deck>` | 实时预览，保存即刷新 |
| `npm run check -- <deck>` | 无头浏览器截下每个节拍和转场，生成缩略图总览和错误报告 |
| `npm run record -- <deck>` | 按自动播放的节奏把演示渲染成带声音的 MP4（需要 ffmpeg） |
| `npm run sounds` | 把每个合成音效导出为 WAV 文件 |
| `npm run gallery -- <deck> ...` | 把演示发布到 `docs/`（GitHub Pages），附带展示页 |

## 引擎内部

<details>
<summary><b>一屏看完引擎</b>（three.js r187，约 3,500 行，没有其他运行时依赖）</summary>

- **设计空间** 为 1920 × 1080，永不留黑边：更宽或更高的屏幕会看到更多场景。
- **节拍** 各有自己的时钟：后退时动画倒放，跳转落在停稳的画面上，节拍时长会
  自动拉伸到场景动画所需的长度。
- **文字** 在 GPU 上逐字形绘制，模糊使用 mipmap。内嵌 Geist、Geist Mono 和
  Newsreader；其他文字（包括中日韩）使用系统字体。
- **渲染**：半浮点渲染目标、六级泛光、AgX / ACES 色调映射、胶片颗粒、暗角、
  色差、抖动输出、自适应分辨率。
- **镜头** 始终保持 16:9 构图：环绕机位、手持晃动、关键帧路径、对数推拉、
  离轴“窗口”投影。
- **12 种转场**：fade、black、wipe、zoom、shatter、burn、glitch、ripple、
  pixel、slide、portal（下一个场景在当前场景的一扇窗里打开）、cut。转场期间
  两个场景都在继续运动。
- **声音**：状态变量滤波器、用逆 FFT 生成的 PADsynth 铺底、卷积混响、六种情绪、
  环境声层（风、水、速度、嗡鸣、持续音、张力），音乐随节拍推进。
- **健壮性**：着色器在加载时编译；某个场景抛出错误时，只在它自己那一页显示错误，
  不会拖垮整份演示。

</details>

## 常见问题

**能导出成 PowerPoint 或 PDF 吗？**
不能，这是有意为之。HTML 文件本身就是成品：PowerPoint 的一页装不下实时着色器和
合成配乐。如果是只收视频的场合（大屏、平台上传），用 `npm run record`。

**一定要用 Claude Code 吗？**
不需要。Codex 的 `$deck` 可以独立生成演示。两种工具编辑的都是 `decks/` 下的
同一套文件，可以中途切换。构建只需要 Node 和项目依赖，播放只需要浏览器。

**能离线用吗？公司电脑能打开吗？**
可以。构建出的文件不从网络加载任何东西：字体、代码和声音都在文件里面。

**支持中文吗？**
支持。用中文写演讲内容即可。内嵌字体覆盖拉丁文字，中文、日文、韩文等使用系统
字体，逐字动画效果完全一样。

**对观众的电脑要求高吗？**
近几年笔记本的集成显卡就够了。演示会测量自己的帧率，宁可降低分辨率也不掉帧。

## 参与贡献

欢迎提交新转场、新音效、新示例演示和各种修复。请保持引擎里没有针对某份演示的
代码，提交前运行一次 `npm run check -- example`。

如果它让你也想上台讲点什么，**点个 ⭐ 能帮更多人发现它。**

## 许可证

MIT（见 [`LICENSE`](LICENSE)）。内置字体：SIL Open Font License 1.1
（[`fonts/`](fonts/)）。three.js：MIT。
