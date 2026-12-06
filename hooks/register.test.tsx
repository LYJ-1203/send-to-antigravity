import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const BAND = {
  plugin: 'send-to-antigravity',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 8,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 8 },
    view: {},
  },
} as const

// The desktop app's right-click menu, opened over selected text or over none.
const MENU = {
  plugin: 'send-to-antigravity',
  surface: 'desktop',
  component: 'ContextMenu',
} as const

// The mod speaks English unless `language` says `zh`. The tests that read its
// Chinese words run under this; the English ones are at the end of the file.
const ZH = { options: { language: 'zh' } } as const

// A row as `$.session.messages()` answers it; `tools` is how many tool calls
// an assistant row holds.
const row = (role: 'user' | 'assistant', text: string, tools = 0) => ({
  role,
  text,
  toolUses: Array.from({ length: tools }, (_, at) => ({
    tool_use_id: `tool-${at}`,
    tool: 'Bash',
    input: {},
  })),
})

// Four turns, with the rows a real session mixes in: a reminder inside a
// prompt, a skill's body, progress notes before tool calls (as a row of their
// own, and in the row that holds the call), tool results (no text) and a
// notice that starts a turn nobody typed.
const ROWS = [
  row('user', '最早的问题'),
  row('assistant', '最早的回答'),
  row('user', '<system-reminder>\nnot the person\n</system-reminder>\n第一个问题'),
  row('user', 'Base directory for this skill: /somewhere'),
  row('assistant', '先看一下日志'),
  row('assistant', '', 1),
  row('user', ''),
  row('assistant', '第一个回答'),
  row('user', '第二个问题'),
  row('assistant', '再查一个文件', 1),
  row('user', ''),
  row('assistant', '第二个回答'),
  row('user', '<task-notification>\ndone\n</task-notification>'),
  row('assistant', '', 1),
  row('user', ''),
  row('assistant', '通知后的补充'),
  row('user', '做按钮'),
  row('assistant', '', 1),
  row('user', ''),
  row('assistant', '第三个回答'),
]

const DEFAULT_ASK = '把【最后一条 Claude 回复】重新讲一遍'

type Stage = {
  rows?: readonly ReturnType<typeof row>[]
  hasHub?: boolean
  rules?: readonly string[] | 'unknown'
  isRefused?: boolean
  // An engine with no call to mask keys, as Claude Code before 2.1.331.
  isOutdated?: boolean
}

// Nothing sits beneath the plugin in a test: each hook here stands for the
// engine, and records what the plugin asked of it.
const stage = (on: On, options: Stage = {}) => {
  const {
    rows = ROWS,
    hasHub = true,
    rules = [],
    isRefused = false,
    isOutdated = false,
  } = options
  const seen = {
    clock: mock.clock(on),
    runs: [] as { argv: readonly string[]; env?: Record<string, string> }[],
    toasts: [] as string[],
    copied: '',
    copiedOn: '',
    written: {} as Record<string, string>,
  }
  const done = (exitCode: number, stdout = '') => ({
    value: {
      exitCode,
      stdout,
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  })

  on('session.messages', () => ({ value: [...rows] }))
  on('session.info', () => ({
    value:
      rules === 'unknown'
        ? { transcriptPath: '/t.jsonl' }
        : { transcriptPath: '/t.jsonl', dataRules: rules },
  }))

  if (!isOutdated) {
    on('session.redact', (_, e) => ({ value: e.text }))
  }

  on('env.get', (_, e) => ({
    value: e.name === 'HOME' ? '/home/me' : undefined,
  }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_DATA: '/data' } }))
  on('fs.write', (_, e) => {
    seen.written[e.path] = e.text

    return { value: undefined }
  })
  on('fs.exists', () => ({ value: true }))
  on('fs.list', () => ({
    value: hasHub
      ? [
          {
            name: 'hub_5000.json',
            kind: 'file' as const,
            size: 9,
            mtimeMs: 2,
            isLink: false,
          },
        ]
      : [],
  }))
  on('fs.read', () => ({
    value: JSON.stringify({ pid: 42, httpPort: 5000, csrfToken: 'tok' }),
  }))
  on('process.run', (_, e) => {
    seen.runs.push({ argv: e.argv, env: e.init?.env })

    if (e.argv[0] === '/bin/ps') {
      return done(
        0,
        '/Applications/Antigravity.app/Contents/Resources/bin/language_server\n',
      )
    }

    if (e.argv.includes('new-conversation')) {
      return isRefused
        ? done(1, JSON.stringify({ error: 'boom' }))
        : done(
            0,
            JSON.stringify({
              response: { newConversation: { conversationId: 'c-1' } },
            }),
          )
    }

    return done(0)
  })
  on('ui.copy', (_, e) => {
    seen.copied = e.text
    seen.copiedOn = e.surface ?? ''

    return { value: { isCopied: true as const } }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(e.text)

    return { value: undefined }
  })

  return seen
}

const started = (seen: ReturnType<typeof stage>) =>
  seen.runs.find(run => run.argv.includes('new-conversation'))

const sentPrompt = (seen: ReturnType<typeof stage>) =>
  started(seen)?.argv.at(-1) ?? ''

test('the band draws both buttons on every surface', ZH, async $ => {
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    const send = await ui.find({ type: 'Button', key: 'send' })
    const copy = await ui.find({ type: 'Button', key: 'copy' })

    expect(send?.props.label).toBe('发到 Antigravity')
    expect(copy?.props.label).toBe('只复制')
    await ui.unmount()
  }
})

test('a press starts an Antigravity conversation from the last three turns', ZH, async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  const start = started(seen)
  const prompt = sentPrompt(seen)

  expect(start?.argv[0]).toBe('/home/me/.gemini/antigravity/bin/agentapi')
  expect(start?.argv.at(-2)).toBe('--')
  expect(start?.argv).toContain('--title=Claude 交接：做按钮')
  expect(start?.env).toEqual({
    ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:5000',
    ANTIGRAVITY_CSRF_TOKEN: 'tok',
  })
  expect(prompt).toContain('最近 3 轮')
  expect(prompt).toContain(DEFAULT_ASK)
  expect(prompt).toContain('【我】\n第一个问题\n\n【Claude】\n第一个回答')
  expect(prompt).toContain(
    '【我】\n第二个问题\n\n【Claude】\n第二个回答\n\n通知后的补充',
  )
  expect(prompt).toContain('【我】\n做按钮\n\n【Claude】\n第三个回答')
  expect(prompt).not.toContain('最早的问题')
  expect(prompt).not.toContain('system-reminder')
  expect(prompt).not.toContain('Base directory')
  expect(prompt).not.toContain('task-notification')
  expect(prompt).not.toContain('选中的文字')
  expect(seen.copied).toBe(prompt)
  expect(seen.copiedOn).toBe('desktop')
  expect(seen.written['/data/last-handoff.md']).toBe(prompt)
  expect(seen.runs.at(-1)?.argv).toEqual(['/usr/bin/open', '-a', 'Antigravity'])
  expect(seen.toasts.at(-1)).toStartWith('已发到 Antigravity（3 轮')
  expect((await ui.find({ type: 'Text' }))?.text).toStartWith('已发到 Antigravity')
  await ui.unmount()
})

test('the copy button puts the same text on the clipboard and sends nothing', ZH, async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  await ui.press({ key: 'copy' })

  expect(seen.runs).toEqual([])
  expect(seen.copiedOn).toBe('terminal')
  expect(seen.copied).toContain('最近 3 轮')
  expect(seen.copied).toContain(DEFAULT_ASK)
  expect(seen.copied).toContain('【我】\n做按钮\n\n【Claude】\n第三个回答')
  expect(seen.written['/data/last-handoff.md']).toBe(seen.copied)
  expect(seen.toasts.at(-1)).toStartWith('已复制（3 轮')
  await ui.unmount()
})

test(
  'the settings say how many turns go and what is asked',
  { options: { language: 'zh', turns: 1, ask: '翻译成英文。' } },
  async ($, on) => {
    const seen = stage(on)
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

    await ui.press({ key: 'send' })

    expect(sentPrompt(seen)).toContain('最近 1 轮')
    expect(sentPrompt(seen)).toContain('\n\n翻译成英文。\n\n')
    expect(sentPrompt(seen)).not.toContain(DEFAULT_ASK)
    expect(sentPrompt(seen)).not.toContain('第二个问题')
    await ui.unmount()
  },
)

test('a right-click on selected text sends that text, the turns behind it', ZH, async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({
    ...MENU,
    props: { selection: { text: '  一段看不懂的话\n第二行  ' } },
  })

  await ui.press({ key: 'explain' })

  const prompt = sentPrompt(seen)

  expect(started(seen)?.argv).toContain('--title=Claude 选段：一段看不懂的话 第二行')
  expect(prompt).toStartWith('下面是我从 Claude Code 的对话里选中的一段文字，后面附了最近 3 轮')
  expect(prompt).toContain('解释【选中的文字】在说什么')
  expect(prompt).not.toContain(DEFAULT_ASK)
  expect(prompt).toContain(
    '══════ 选中的文字开始 ══════\n\n一段看不懂的话\n第二行\n\n══════ 选中的文字结束 ══════',
  )
  expect(prompt).toContain('【我】\n做按钮\n\n【Claude】\n第三个回答')
  expect(prompt.indexOf('选中的文字开始')).toBeLessThan(
    prompt.indexOf('对话记录开始'),
  )
  expect(seen.copied).toBe(prompt)
  expect(seen.toasts.at(-1)).toStartWith('已把选中的文字发到 Antigravity（约')
  await ui.unmount()
})

test(
  'what is asked about a selection is a setting of its own',
  { options: { language: 'zh', selection_ask: '把这一段翻译成英文。' } },
  async ($, on) => {
    const seen = stage(on)
    const ui = await $.ui.mount({
      ...MENU,
      props: { selection: { text: '一段话' } },
    })

    await ui.press({ key: 'explain' })

    expect(sentPrompt(seen)).toContain('\n\n把这一段翻译成英文。\n\n')
    expect(sentPrompt(seen)).not.toContain('解释【选中的文字】')
    await ui.unmount()
  },
)

test('a selection goes alone where no question has an answer yet', ZH, async ($, on) => {
  const seen = stage(on, { rows: [row('user', '刚问的问题')] })
  const ui = await $.ui.mount({
    ...MENU,
    props: { selection: { text: '一段话' } },
  })

  await ui.press({ key: 'explain' })

  expect(sentPrompt(seen)).toStartWith('下面是我从 Claude Code 的对话里选中的一段文字。')
  expect(sentPrompt(seen)).toEndWith('一段话\n\n══════ 选中的文字结束 ══════')
  expect(sentPrompt(seen)).not.toContain('对话记录开始')
  await ui.unmount()
})

test('a right-click on no selection adds no row to the menu', ZH, async $ => {
  for (const props of [{}, { selection: { text: '   ' } }]) {
    const ui = await $.ui.mount({ ...MENU, props })

    expect(await ui.find({ type: 'Button' })).toBeUndefined()
    await ui.unmount()
  }
})

test('progress notes before tool calls are left out of an answered turn', ZH, async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).not.toContain('先看一下日志')
  expect(sentPrompt(seen)).not.toContain('再查一个文件')
  await ui.unmount()
})

test('a long text before a tool call stays, as an answer', ZH, async ($, on) => {
  const long = '解释'.repeat(200)
  const seen = stage(on, {
    rows: [
      row('user', '问题'),
      row('assistant', long),
      row('assistant', '', 1),
      row('user', ''),
      row('assistant', '短结论'),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain(`【Claude】\n${long}\n\n短结论`)
  await ui.unmount()
})

test('a question Claude is still working on is left out behind an answered one', ZH, async ($, on) => {
  const seen = stage(on, {
    rows: [
      row('user', '已答的问题'),
      row('assistant', '已有的回答'),
      row('user', '还在做的问题'),
      row('assistant', '正在查'),
      row('assistant', '', 1),
      row('user', ''),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain('最近 1 轮')
  expect(sentPrompt(seen)).toContain('【我】\n已答的问题\n\n【Claude】\n已有的回答')
  expect(sentPrompt(seen)).not.toContain('还在做的问题')
  expect(sentPrompt(seen)).not.toContain('正在查')
  await ui.unmount()
})

test('with no answer anywhere yet, the progress notes are what is sent', ZH, async ($, on) => {
  const seen = stage(on, {
    rows: [
      row('user', '问题'),
      row('assistant', '正在查'),
      row('assistant', '', 1),
      row('user', ''),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain('【我】\n问题\n\n【Claude】\n正在查')
  await ui.unmount()
})

test('the outcome leaves the band after a while', ZH, async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })
  expect(await ui.find({ type: 'Text' })).toBeDefined()

  await seen.clock.advance(20000)
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await ui.unmount()
})

test('with Antigravity neither running nor starting, the text is only copied', ZH, async ($, on) => {
  const seen = stage(on, { hasHub: false })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  await ui.press({ key: 'send' })

  expect(started(seen)).toBeUndefined()
  expect(seen.copied).toContain('第三个回答')
  expect(seen.copiedOn).toBe('terminal')
  expect(seen.toasts.at(-1)).toBe(
    '没连上 Antigravity。内容已复制到剪贴板，可以手动粘贴。',
  )
  await ui.unmount()
})

// The engine's stand-ins are registered before a test first calls `$`, so each
// case is a test of its own.
for (const rules of [['zdr'], 'unknown'] as const) {
  const name = rules === 'unknown' ? 'one not yet known' : 'a data rule'

  test(`under ${name}, nothing is sent`, ZH, async ($, on) => {
    const seen = stage(on, { rules })
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

    await ui.press({ key: 'send' })

    expect(seen.runs).toEqual([])
    expect(seen.copied).toContain('第三个回答')
    expect(seen.toasts.at(-1)).toContain('数据规则限制')
    await ui.unmount()
  })
}

test('a refusal from Antigravity is told with its reason', ZH, async ($, on) => {
  const seen = stage(on, { isRefused: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(seen.toasts.at(-1)).toBe(
    '没发成功（boom）。内容已复制到剪贴板，可以手动粘贴。',
  )
  expect(seen.runs.some(run => run.argv[0] === '/usr/bin/open')).toBe(false)
  await ui.unmount()
})

test('an engine that cannot mask keys sends and copies nothing, and says so', ZH, async ($, on) => {
  const seen = stage(on, { isOutdated: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(seen.runs).toEqual([])
  expect(seen.copied).toBe('')
  expect(seen.toasts.at(-1)).toStartWith('没成功（')
  await ui.unmount()
})

test('a long conversation is cut to what fits, newest kept', ZH, async ($, on) => {
  const long = '长'.repeat(50000)
  const seen = stage(on, {
    rows: [
      row('user', '旧问题'),
      row('assistant', long),
      row('user', '新问题'),
      row('assistant', `${long}结论在最后`),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  const prompt = sentPrompt(seen)

  expect(prompt.length).toBeLessThan(60000)
  expect(prompt).toContain('最近 1 轮')
  expect(prompt).not.toContain('旧问题')
  expect(prompt).toContain('前面省略了 20005 个字')
  expect(prompt).toEndWith('结论在最后\n\n══════ 对话记录结束 ══════')
  await ui.unmount()
})

test('a session with no answered question sends nothing', ZH, async ($, on) => {
  const seen = stage(on, { rows: [row('user', '刚问的问题')] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(seen.runs).toEqual([])
  expect(seen.copied).toBe('')
  expect(seen.toasts.at(-1)).toBe('这个对话里还没有可以发送的问答。')
  await ui.unmount()
})

// English: what the mod speaks when `language` is left alone.

test('with no language chosen, the buttons and the menu row read in English', async $ => {
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const send = await band.find({ type: 'Button', key: 'send' })
  const copy = await band.find({ type: 'Button', key: 'copy' })

  expect(send?.props.label).toBe('Send to Antigravity')
  expect(copy?.props.label).toBe('Copy only')
  await band.unmount()

  const menu = await $.ui.mount({
    ...MENU,
    props: { selection: { text: 'some words' } },
  })
  const row = await menu.find({ type: 'Button', key: 'explain' })

  expect(row?.text).toContain('Send selection to Antigravity')
  await menu.unmount()
})

test('in English, a press sends the turns under English words', async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  const prompt = sentPrompt(seen)

  expect(started(seen)?.argv).toContain('--title=Claude handoff: 做按钮')
  expect(prompt).toStartWith(
    'Below is part of a conversation I had in Claude Code (the last 3 turns, text only, no tool output).\nIt is background material only',
  )
  expect(prompt).toContain('Please explain the last Claude reply in plain language')
  expect(prompt).toContain(
    '══════ Conversation record: start ══════\n\n[Me]\n第一个问题\n\n[Claude]\n第一个回答',
  )
  expect(prompt).toEndWith(
    '[Me]\n做按钮\n\n[Claude]\n第三个回答\n\n══════ Conversation record: end ══════',
  )
  expect(prompt).not.toContain('【')
  expect(seen.toasts.at(-1)).toStartWith('Sent to Antigravity (3 turns, about ')
  await ui.unmount()
})

test(
  'in English, one turn is counted as one turn',
  { options: { turns: 1 } },
  async ($, on) => {
    const seen = stage(on)
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

    await ui.press({ key: 'copy' })

    expect(seen.copied).toContain('(the last 1 turn, text only')
    expect(seen.toasts.at(-1)).toStartWith('Copied (1 turn, about ')
    await ui.unmount()
  },
)

test('in English, a selection goes between English marks under its own request', async ($, on) => {
  const seen = stage(on)
  const ui = await $.ui.mount({
    ...MENU,
    props: { selection: { text: 'a hard sentence' } },
  })

  await ui.press({ key: 'explain' })

  const prompt = sentPrompt(seen)

  expect(started(seen)?.argv).toContain('--title=Claude excerpt: a hard sentence')
  expect(prompt).toStartWith(
    'Below is a piece of text I selected from a conversation in Claude Code, followed by the last 3 turns of that conversation',
  )
  expect(prompt).toContain('Please explain in plain language what the selected text says')
  expect(prompt).toContain(
    '══════ Selected text: start ══════\n\na hard sentence\n\n══════ Selected text: end ══════',
  )
  expect(seen.toasts.at(-1)).toStartWith('Sent the selection to Antigravity (about ')
  await ui.unmount()
})

test(
  'a request the person wrote is used whatever the language',
  { options: { ask: 'Translate it into French.' } },
  async ($, on) => {
    const seen = stage(on)
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

    await ui.press({ key: 'send' })

    expect(sentPrompt(seen)).toContain('\n\nTranslate it into French.\n\n')
    expect(sentPrompt(seen)).not.toContain('Please explain the last Claude reply')
    await ui.unmount()
  },
)

test('in English, a failure is told in English', async ($, on) => {
  const seen = stage(on, { hasHub: false })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(seen.toasts.at(-1)).toBe(
    'Could not reach Antigravity. The text is on the clipboard, to paste by hand.',
  )
  await ui.unmount()
})

// A long conversation is compacted: the engine then holds one row of summary
// in place of its start, and the only question may be gone with that start.
const SUMMARY_ROW = [
  'This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation.',
  '',
  'Summary:',
  '1. Primary Request and Intent:',
  '   用户想要一份学习计划。',
  '',
  '2. Key Technical Concepts:',
  '   - 一些概念',
  '',
  '3. Files and Code Sections:',
  '   无',
].join('\n')

test('a compacted conversation still goes, under the request its summary records', ZH, async ($, on) => {
  const answer = `最终方案${'。'.repeat(300)}`
  const seen = stage(on, {
    rows: [
      row('user', SUMMARY_ROW),
      row('assistant', '继续处理'),
      row('assistant', '', 1),
      row('user', ''),
      row('assistant', answer),
      row('user', '<task-notification>\ndone\n</task-notification>'),
      row('assistant', '收尾说明'),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  const prompt = sentPrompt(seen)

  expect(prompt).toContain('最近 1 轮')
  expect(prompt).toContain(
    '【我】\n（这个对话很长，开头已被自动压缩，原始提问不在记录里了。下面是压缩摘要记下的最初要求。）\n用户想要一份学习计划。\n\n【Claude】\n最终方案',
  )
  expect(prompt).toEndWith('。\n\n收尾说明\n\n══════ 对话记录结束 ══════')
  expect(prompt).not.toContain('继续处理')
  expect(prompt).not.toContain('Key Technical Concepts')
  expect(started(seen)?.argv).toContain(
    `--title=Claude 交接：最终方案${'。'.repeat(20)}`,
  )
  expect(seen.toasts.at(-1)).toStartWith('已发到 Antigravity（1 轮')
  await ui.unmount()
})

test('replies with neither a question nor a summary go under a line that says so', ZH, async ($, on) => {
  const seen = stage(on, { rows: [row('assistant', '只有回答')] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain(
    '【我】\n（这段回复对应的提问已经不在记录里了。）\n\n【Claude】\n只有回答',
  )
  await ui.unmount()
})

test('what came before the first question is left out once a question is answered', ZH, async ($, on) => {
  const seen = stage(on, {
    rows: [
      row('user', SUMMARY_ROW),
      row('assistant', '压缩前的回复'),
      row('user', '新问题'),
      row('assistant', '新回答'),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain('最近 1 轮')
  expect(sentPrompt(seen)).toContain('【我】\n新问题\n\n【Claude】\n新回答')
  expect(sentPrompt(seen)).not.toContain('压缩前的回复')
  expect(sentPrompt(seen)).not.toContain('压缩摘要')
  await ui.unmount()
})

test('the mark ahead of a reply that quotes is not sent', ZH, async ($, on) => {
  const seen = stage(on, {
    rows: [
      row('user', '<!-- reply 1 -->\n> 引用的话\n\n我的回复'),
      row('assistant', '回答'),
    ],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain('【我】\n> 引用的话\n\n我的回复\n\n【Claude】\n回答')
  expect(sentPrompt(seen)).not.toContain('<!-- reply')
  await ui.unmount()
})

test('in English, a compacted conversation is introduced in English', async ($, on) => {
  const seen = stage(on, {
    rows: [row('user', SUMMARY_ROW), row('assistant', 'the answer')],
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  await ui.press({ key: 'send' })

  expect(sentPrompt(seen)).toContain(
    '[Me]\n(This conversation is long and its start was compacted, so the question itself is no longer in the record. Below is the original request as the compaction summary records it.)\n用户想要一份学习计划。\n\n[Claude]\nthe answer',
  )
  expect(seen.toasts.at(-1)).toStartWith('Sent to Antigravity (1 turn, about ')
  await ui.unmount()
})
