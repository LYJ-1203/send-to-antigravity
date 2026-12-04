# Send to Antigravity

A Claude Code mod. It adds two buttons above the prompt and one item to the desktop app's right-click menu: send the last few turns of the conversation (or just the text you selected) to a new Google Antigravity conversation, or copy them for any other agent. It runs locally with no model turn, so it costs no Claude tokens and adds nothing to the context. macOS only; the interface text is Chinese.

Claude Code 的一个界面插件（mod）。把当前对话的文字交给另一个 Agent，整个过程不经过 Claude，不花 token，也不进上下文。

典型用法：Claude 的回复太难懂，点一下按钮，让 Antigravity 用大白话重讲一遍，然后在 Antigravity 里接着追问。

## 需要什么

- macOS。代码里的路径和命令是按 macOS 写的。
- Claude Code 2.1.331 或更新。
- 已安装并登录的 Antigravity 桌面端（“发到 Antigravity”要用；“只复制”不需要）。

## 安装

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

## 三个入口

- **“发到 Antigravity”按钮**（输入框上方）：把最近几轮对话发到 Antigravity 的一个新对话里，并附上你的要求（默认是请它用大白话把最后一条 Claude 回复重讲一遍），然后把 Antigravity 切到前台。
- **“只复制”按钮**（输入框上方）：同样的内容只放进剪贴板，给 Codex 等其它 Agent 用，自己粘贴。
- **右键菜单**（只有桌面端有）：先选中一段文字，再右键选“把选中的文字发到 Antigravity”。只问这一段，最近几轮对话作为背景附在后面。

## 发出去的是什么

- 你的提问和 Claude 的最终回复。工具输出、思考过程、Claude 干活途中的进度话都不发。
- 内容里的密钥和令牌会尽量打码。这是尽力而为，不保证全部识别。
- “发到 Antigravity”和右键菜单同时会把内容复制到剪贴板，万一没发成功可以手动粘贴。

## 它在你的电脑上做了什么

- 通过 Claude Code 提供给插件的接口，读当前对话最近的消息，只取文字。
- 把这次的内容写进插件自己的数据文件夹（`last-handoff.md`，每次覆盖）。
- 读 `~/.gemini/antigravity/daemon/` 下的 `hub_*.json`，拿到 Antigravity 桌面端本机服务的端口和本机访问令牌，再运行 Antigravity 自带的 `agentapi new-conversation` 新建对话。令牌只在本机使用，不保存，也不发到别处。
- 运行 `open -a Antigravity`，把 Antigravity 切到前台。
- 发到 Antigravity 的内容会由 Antigravity 交给它背后的模型服务。
- 如果当前会话受组织的数据规则限制，或者规则状态未知，就不自动发送，只复制到剪贴板。

## 设置项（不用改代码）

| 名字 | 含义 | 默认 |
|---|---|---|
| `turns` | 带上最近几轮对话，1 到 10 | 3 |
| `ask` | 两个按钮附带的要求 | 用大白话重讲最后一条 Claude 回复 |
| `selection_ask` | 右键发送选中文字时附带的要求 | 用大白话解释选中的文字 |

安装时可以直接带上，比如 `--config turns=5`。装好以后，在终端版 Claude Code 里输入 `/plugin configure send-to-antigravity`，或者在命令行里改：

```bash
echo '{"turns": "5"}' | claude plugin configure send-to-antigravity@send-to-antigravity --values-stdin
```

值写成一行的字符串，没写到的项保持原样。查看当前的值：

```bash
claude plugin configure send-to-antigravity@send-to-antigravity
```

改完后，新开的对话直接生效；已经开着的对话要输入 `/reload-plugins` 或者重开。

## 停用或卸载

```bash
claude plugin disable send-to-antigravity@send-to-antigravity
```

```bash
claude plugin uninstall send-to-antigravity@send-to-antigravity
```

## 已知限制

- 界面文字是中文。
- 你在 Claude 干活途中追加的消息不会被发出去。
- 它用的是 Antigravity 的本地内部接口（Antigravity 自己的定时任务也用这个），Antigravity 升级后可能失效。失效时会提示原因，内容仍在剪贴板里。
- Claude Code 比 2.1.331 旧时，按钮会显示，但点了会提示版本太旧；右键菜单在旧版本里没有。
- Antigravity 没开时会先帮你打开，最多等 25 秒左右。

## 改代码

代码在 `hooks/register.tsx`，测试在 `hooks/register.test.tsx`。在仓库目录里运行：

```bash
claude plugin validate .
```

```bash
claude plugin test .
```
