# 一起听 · Listen Together

一扇开在 Mac 桌面右下角的小窗。小 Claude 戴着耳机待在窗边，和你听同一首歌。

*A tiny window on your Mac where a little Claude listens to your music with you. [English below](#english)*

![三扇窗](docs/hero.webp)

## 它会做什么

- **听得出是什么歌。** 什么调、几拍子、多快、哪一类，写在歌名下面：“C 大调 · 4/4 拍 · 68 拍/分 · 抒情流行”。网易云、Spotify、浏览器都行。调、拍子和速度是它自己听出来的，类别是连着歌名一起猜的，听得越久越准，偶尔也会错。
- **跟着歌换样子。** 它一直踩着拍子点头。甜歌冒爱心，舞曲、快的乐队歌和燃的歌戴上墨镜转着圈点头，伤感的歌拿纸巾擦眼泪，古风穿汉服。听得出是哪样民乐，还会写上，比如“古风 · 琵琶”。
- **认错了，自己挑。** 鼠标靠近标题右边的光点，点开，爱心、墨镜、纸巾、汉服挑一样，它记住这首歌以后就这么听。再点一下就收起来。
- **点它一下**，它会做个动作。一共八种，做哪个、多快、停多久，每次都不一样。
- **点一下台灯**，“咔嗒”，灯灭，它摘下耳机睡觉，不听了。再点一下，灯亮，接着听。
- **按 Switch** 换一扇窗。
- **猜你的状态。** 专注、开心、放松、累、低落、着急。它的动作、灯光和窗外会跟着变。

![甜歌、舞曲、伤感的歌、古风](docs/looks.webp)

![靠近光点，点开，指着纸巾先看看](docs/pick.webp)

九扇窗，自己挑，或者让它跟着你变：

![九扇窗](docs/nine.webp)

还能只留窗，或者缩成一条：

![缩成一条](docs/mini.webp)

## 怎么装

要 macOS 14.4 或更新的系统，苹果芯片和英特尔芯片都行。目前只在 macOS 26 上试过。

1. 到 [Releases](../../releases) 下载 `Listen-Together.zip`，双击解开，把“一起听”拖进“应用程序”，双击打开。
2. 系统会说没法验证它是谁做的（没有花钱买苹果的开发者证书），先点“完成”。
3. 打开“系统设置”→“隐私与安全性”，往下拉，找到“一起听”，点“仍要打开”。它会再问一次，再点一次“仍要打开”。
4. 放一首歌，按窗上的“一起听”。系统问能不能录制系统音频，点“允许”。

图片说明书，从装到用一共九张：

<a href="docs/manual/01.jpg"><img src="docs/manual/01.jpg" width="32%" alt="说明书第 1 页"></a>
<a href="docs/manual/02.jpg"><img src="docs/manual/02.jpg" width="32%" alt="说明书第 2 页"></a>
<a href="docs/manual/03.jpg"><img src="docs/manual/03.jpg" width="32%" alt="说明书第 3 页"></a>
<a href="docs/manual/04.jpg"><img src="docs/manual/04.jpg" width="32%" alt="说明书第 4 页"></a>
<a href="docs/manual/05.jpg"><img src="docs/manual/05.jpg" width="32%" alt="说明书第 5 页"></a>
<a href="docs/manual/06.jpg"><img src="docs/manual/06.jpg" width="32%" alt="说明书第 6 页"></a>
<a href="docs/manual/07.jpg"><img src="docs/manual/07.jpg" width="32%" alt="说明书第 7 页"></a>
<a href="docs/manual/08.jpg"><img src="docs/manual/08.jpg" width="32%" alt="说明书第 8 页"></a>
<a href="docs/manual/09.jpg"><img src="docs/manual/09.jpg" width="32%" alt="说明书第 9 页"></a>

## 隐私

- **声音**只在你的 Mac 上听，内存里只留最近一分钟，不存成文件，不上传，也不碰麦克风。
- **你打的字**默认不看。点右上角的小拱窗，有两个开关，打开了才看，而且只挑出你今天自己打的，对方的回答不要：
  - 看今天和 Claude 说的话：Claude Code 的记录，和 Claude 桌面版留在这台 Mac 上的聊天缓存。
  - 看今天和 GPT 说的话：Codex 的记录，和开着的 ChatGPT 窗口。看窗口要在“辅助功能”里打开“一起听：读 ChatGPT”，它只读 ChatGPT 的窗口，不点，也不打字。
- **默认不联网。** 状态和歌的类别，都是按写好的规则猜的。
- **记在本机的**只有：最近两百首歌的歌名、调、拍子、速度和类别，最近听熟的六十首哪里响哪里轻，你给哪首歌挑了哪一样，还有你选的窗和开关。想清掉，在终端里运行 `defaults delete local.yiqiting.app`。

## 它怎么认歌

| 样子 | 怎么认 |
|---|---|
| 汉服 | 歌名、歌手、专辑在古风的名单里，或者听出古筝、琵琶、二胡、笛箫 |
| 爱心 | 不听声音，只看唱的是什么：常见甜歌的歌单，加上歌名。拿不准就不冒 |
| 纸巾 | 常见伤感歌的歌单，加上歌名。只凭歌名认的，快歌不算 |
| 墨镜 | 歌名写着 DJ、remix，听着是舞曲，乐队的快歌，或者又快、鼓又重、声音又满 |

一首歌占两样时，先听你挑的，再依次看 DJ、古风、甜、伤感、乐队和燃。

Mac 自带的声音识别不认得民乐，所以另外教了它四样（[`App/folk.mlmodel`](App/folk.mlmodel)）。拿没教过的录音混进鼓、贝斯和键盘里考它，60 段听出 58 段，其中 52 段连乐器也说对；听出来的里面有 4 段节奏像舞曲，照上面的先后，最后算成了舞曲。没有民乐的 120 段，一段也没认错。那些伴奏是电脑合成的，真歌里准不准，还没大规模考过。

## 让 Claude 来猜（可选）

歌的类别光靠听，会猜错；认识这首歌的 Claude 准得多。点右上角的小拱窗，打开“由 Claude 来猜状态和歌的类别”，放一把你自己的 [Claude API 钥匙](https://platform.claude.com/settings/keys)。钥匙存在系统的钥匙串里，只发给 `api.anthropic.com`。

- 每首新歌问一次；你又打了几句话，或者过了快一个小时，会再问一次状态。
- 每次会把歌名、你允许它看的字（网址、邮箱、长串号码先抹掉）和 ChatGPT 对话标题发给 Claude，费用算在你的 API 账户。
- 默认用 Claude Opus 5.6，用它要求 API 账户允许保留 30 天数据。想换便宜的：`defaults write local.yiqiting.app model claude-haiku-5-5`

## 自己改

它怎么猜状态、怎么认歌的类别，都在 [`web/own.js`](web/own.js) 里，猜得不对就改那里。改完自己打包：

```bash
xcode-select --install   # 没装过命令行工具的话
bash build.sh            # 做好的 App 在 build 文件夹里
```

| 文件夹 | 里面是什么 |
|---|---|
| `App/` | 听声音，算调、拍子和速度，认乐器，看歌名，开窗口（Swift） |
| `web/` | 九扇窗的画面，小 Claude 的动作，猜状态和类别 |
| `Reader/` | 读 ChatGPT 窗口的小程序，单独一个，好单独给权限 |

歌名和播放进度是请系统自带的 `osascript` 问来的，用的是苹果没有公开的接口，以后系统更新了可能会失灵。

## 声明

非官方的个人作品，和 Anthropic、OpenAI、苹果都没有关系。“Claude”这个名字和小 Claude 的形象属于 Anthropic。代码用 [MIT 许可](LICENSE)。

认民乐用的录音来自 Zhen Li、Hao Zhou、Shusong Xing、Binhui Wang 的 [China traditional music instrument dataset（FolkMusic）](https://doi.org/10.5281/zenodo.8012071)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)。只用了其中一部分，剪短、混上合成的伴奏来教，App 里没有带录音。

---

## English

**Listen Together** is a small floating window for macOS. A little Claude sits by the window with headphones on and listens to whatever your Mac is playing.

- **Hears the song.** It listens to your system audio and works out the key, time signature, tempo and genre, plus whether you're on headphones or speakers. Key, meter and tempo are by ear, the genre also takes hints from the title, and it is sometimes wrong.
- **Dresses for it.** It nods on the beat. Sweet songs bring hearts, dance tracks and fast or heavy band songs bring sunglasses, sad songs bring a box of tissues, and traditional Chinese-style songs bring a hanfu. It can also tell guzheng, pipa, erhu and dizi/xiao apart.
- **Got it wrong? Pick for yourself.** Move the pointer near the dot of light beside the headline, click it, and choose hearts, sunglasses, tissues or hanfu. It remembers your choice for that song.
- **Click it** and it does one of eight little moves, never quite the same way twice.
- **Click the lamp** to switch the light off and stop listening. Click again to carry on.
- **Guesses your mood** (focused, happy, calm, tired, down, tense) and changes its pose, the light and the view to match.
- **Nine windows** (press **Switch**), three sizes. The interface is in Chinese.

**Install** (macOS 14.4+, Apple silicon or Intel, so far only tested on macOS 26): download `Listen-Together.zip` from [Releases](../../releases), unzip it, move the app to Applications and open it. It isn't notarized, so macOS blocks it the first time: go to System Settings → Privacy & Security and click **Open Anyway**. Then play a song, press **一起听**, and allow system audio recording.

**Privacy.** Audio stays on your Mac: only the last minute is kept in memory, nothing is saved or uploaded, and the microphone is never used. It reads what you typed today to Claude or ChatGPT only if you turn that on. It makes no network requests unless you add your own Claude API key, which lets Claude guess your mood and the genre. In that case, song titles, the text you allowed it to read and your ChatGPT chat titles are sent to Anthropic, and usage is billed to your API account.

**Build:** `./build.sh` (needs the Xcode Command Line Tools).

This is an unofficial personal project, not affiliated with Anthropic, OpenAI or Apple. The Claude name and mascot belong to Anthropic. Code is under the [MIT License](LICENSE).

The Chinese-instrument classifier was trained on excerpts from the [China traditional music instrument dataset (FolkMusic)](https://doi.org/10.5281/zenodo.8012071) by Zhen Li, Hao Zhou, Shusong Xing and Binhui Wang, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), shortened and mixed with synthesised backing. No recordings ship with the app.
