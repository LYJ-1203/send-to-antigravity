# Send to Antigravity

A Claude Code mod that hands the current conversation to another agent. It adds two buttons above the prompt and one item to the desktop app's right-click menu. Everything runs locally with no model turn, so it costs no Claude tokens and adds nothing to the context.

A typical use: Claude's reply is hard to follow, so you press a button, Antigravity explains it in plain language, and you keep asking there.

[中文说明见下方](#中文说明)

## Requirements

- macOS. The paths and commands in the code are written for macOS.
- Claude Code 2.1.331 or newer.
- The Antigravity desktop app, installed and signed in. "Send to Antigravity" needs it; "Copy only" does not.

## Install

At the prompt of a terminal Claude Code session:

```text
/plugin install send-to-antigravity --marketplace LYJ-1203/send-to-antigravity
```

Or from a shell:

```bash
claude plugin install send-to-antigravity --marketplace LYJ-1203/send-to-antigravity
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `LYJ-1203/send-to-antigravity`, then Add plugin.

Conversations you open afterwards have the buttons. One that was already open needs `/reload-plugins`, or to be reopened.

## Three ways in

- **Send to Antigravity** (button above the prompt): starts a new Antigravity conversation from the last few turns, with your request on top (by default: explain the last Claude reply in plain language), and brings Antigravity to the front.
- **Copy only** (button above the prompt): puts the same text on the clipboard and nothing else, for Codex or any other agent you paste into.
- **Send selection to Antigravity** (right-click menu, desktop app only): select some text first. Only that text is asked about; the last few turns go along as background.

## What is sent

- What you asked and Claude's final replies. Tool output, thinking and the progress notes Claude writes while it works are left out.
- In a long conversation that Claude Code has compacted, your question may no longer be in the record. The replies are still sent, under the request as the compaction summary records it.
- Keys and tokens in the text are masked. This is best effort, not a guarantee.
- "Send to Antigravity" and the right-click item also put the text on the clipboard, so you can paste it by hand if the send fails.

## What it does on your computer

- Reads the recent messages of the current conversation through the interface Claude Code gives a mod, and keeps only their text.
- Writes what it sent to the mod's own data folder (`last-handoff.md`, overwritten each time).
- Reads the `hub_*.json` files under `~/.gemini/antigravity/daemon/` for the port and the local access token of the Antigravity desktop app's own local service, then runs Antigravity's own `agentapi new-conversation`. The token is used on this machine only; it is neither stored nor sent anywhere else.
- Runs `open -a Antigravity` to bring Antigravity to the front.
- What goes to Antigravity is passed by Antigravity to the model service behind it.
- When the session is under an organization's data rules, or their state is unknown, nothing is sent: the text is only copied.

## Settings

| Name | Meaning | Default |
|---|---|---|
| `language` | Language of the buttons, the messages and the text that is sent: `en` or `zh` | `en` |
| `turns` | How many recent turns to include, 1 to 10 | 3 |
| `ask` | What the two buttons ask the other agent to do | Explain the last Claude reply in plain language |
| `selection_ask` | What the right-click item asks about the selection | Explain the selected text in plain language |

Set them while installing with `--config`, for example `--config language=zh`. Afterwards, type `/plugin configure send-to-antigravity` in a terminal Claude Code session, or change one from a shell:

```bash
echo '{"turns": "5"}' | claude plugin configure send-to-antigravity@send-to-antigravity --values-stdin
```

Each value is a one-line string, and the settings you leave out keep their values. To see the current values:

```bash
claude plugin configure send-to-antigravity@send-to-antigravity
```

A change applies to conversations opened afterwards. One that is already open needs `/reload-plugins`, or to be reopened.

## Disable or uninstall

```bash
claude plugin disable send-to-antigravity@send-to-antigravity
```

```bash
claude plugin uninstall send-to-antigravity@send-to-antigravity
```

## Known limits

- A message you add while Claude is still working is not sent.
- It relies on a local interface of Antigravity that is internal (Antigravity's own scheduled automations use it too), so an Antigravity update may break it. When that happens the button says why, and the text is still on the clipboard.
- On a Claude Code older than 2.1.331 the buttons show, but a press says the version is too old; the right-click item does not exist there.
- When Antigravity is not running it is started first, which can take up to about 25 seconds.

## Changing the code

The code is in `hooks/register.tsx` and its tests in `hooks/register.test.tsx`. From the repository folder:

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

---

## 中文说明

Claude Code 的一个界面插件（mod）。把当前对话的文字交给另一个 Agent，整个过程不经过 Claude，不花 token，也不进上下文。

典型用法：Claude 的回复太难懂，点一下按钮，让 Antigravity 用大白话重讲一遍，然后在 Antigravity 里接着追问。

### 换成中文界面

装好后默认是英文。换成中文：

```bash
echo '{"language": "zh"}' | claude plugin configure send-to-antigravity@send-to-antigravity --values-stdin
```

也可以安装时直接带上 `--config language=zh`。下面提到的按钮名字，都是中文界面下的名字。

### 需要什么

- macOS。代码里的路径和命令是按 macOS 写的。
- Claude Code 2.1.331 或更新。
- 已安装并登录的 Antigravity 桌面端（“发到 Antigravity”要用；“只复制”不需要）。

### 安装

在终端版 Claude Code 的输入框里：

```text
/plugin install send-to-antigravity --marketplace LYJ-1203/send-to-antigravity
```

或者在命令行里：

```bash
claude plugin install send-to-antigravity --marketplace LYJ-1203/send-to-antigravity
```

在桌面端（那里不能用 `/plugin`）：点输入框旁边的 +，选 Plugins，在 Add marketplace 里填 `LYJ-1203/send-to-antigravity`，再点 Add plugin。

装好后，新开的对话里就有按钮；已经开着的对话要输入 `/reload-plugins` 或者重开。

### 三个入口

- **“发到 Antigravity”按钮**（输入框上方）：把最近几轮对话发到 Antigravity 的一个新对话里，并附上你的要求（默认是请它用大白话把最后一条 Claude 回复重讲一遍），然后把 Antigravity 切到前台。
- **“只复制”按钮**（输入框上方）：同样的内容只放进剪贴板，给 Codex 等其它 Agent 用，自己粘贴。
- **右键菜单**（只有桌面端有）：先选中一段文字，再右键选“把选中的文字发到 Antigravity”。只问这一段，最近几轮对话作为背景附在后面。

### 发出去的是什么

- 你的提问和 Claude 的最终回复。工具输出、思考过程、Claude 干活途中的进度话都不发。
- 对话太长被 Claude Code 自动压缩后，你的提问可能已经不在记录里。这时回复照样发，提问的位置换成压缩摘要记下的最初要求。
- 内容里的密钥和令牌会尽量打码。这是尽力而为，不保证全部识别。
- “发到 Antigravity”和右键菜单同时会把内容复制到剪贴板，万一没发成功可以手动粘贴。

### 它在你的电脑上做了什么

- 通过 Claude Code 提供给插件的接口，读当前对话最近的消息，只取文字。
- 把这次的内容写进插件自己的数据文件夹（`last-handoff.md`，每次覆盖）。
- 读 `~/.gemini/antigravity/daemon/` 下的 `hub_*.json`，拿到 Antigravity 桌面端本机服务的端口和本机访问令牌，再运行 Antigravity 自带的 `agentapi new-conversation` 新建对话。令牌只在本机使用，不保存，也不发到别处。
- 运行 `open -a Antigravity`，把 Antigravity 切到前台。
- 发到 Antigravity 的内容会由 Antigravity 交给它背后的模型服务。
- 如果当前会话受组织的数据规则限制，或者规则状态未知，就不自动发送，只复制到剪贴板。

### 设置项

| 名字 | 含义 | 默认 |
|---|---|---|
| `language` | 按钮、提示和发送内容的语言：`en` 英文，`zh` 中文 | `en` |
| `turns` | 带上最近几轮对话，1 到 10 | 3 |
| `ask` | 两个按钮附带的要求 | 用大白话重讲最后一条 Claude 回复 |
| `selection_ask` | 右键发送选中文字时附带的要求 | 用大白话解释选中的文字 |

在终端版 Claude Code 里输入 `/plugin configure send-to-antigravity`，或者在命令行里改（值写成一行的字符串，没写到的项保持原样）：

```bash
echo '{"turns": "5"}' | claude plugin configure send-to-antigravity@send-to-antigravity --values-stdin
```

改完后，新开的对话直接生效；已经开着的对话要输入 `/reload-plugins` 或者重开。

### 停用或卸载

```bash
claude plugin disable send-to-antigravity@send-to-antigravity
```

```bash
claude plugin uninstall send-to-antigravity@send-to-antigravity
```

### 已知限制

- 你在 Claude 干活途中追加的消息不会被发出去。
- 它用的是 Antigravity 的本地内部接口（Antigravity 自己的定时任务也用这个），Antigravity 升级后可能失效。失效时会提示原因，内容仍在剪贴板里。
- Claude Code 比 2.1.331 旧时，按钮会显示，但点了会提示版本太旧；右键菜单在旧版本里没有。
- Antigravity 没开时会先帮你打开，最多等 25 秒左右。
