/// <reference path="../../sdk/index.d.ts" />
// 兼容 OpenAI 的对话接口。只负责发请求、把结果和用量整理好；提示词、限额和检查结果都由 FYMS 做。

// 给人看的话用 t(代码, 原文, 参数) 写，译文在 plugin.json 的 i18n 里。旧版 FYMS 没有 fyms，只显示原文。
const t = typeof fyms === 'undefined' ? (code, text, values) => text.replace(/\{(\w+)\}/g, (slot, name) => [].concat(values[name]).join('、')) : fyms.t

const base = String(config.url || '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
const MODES = ['schema', 'object', 'prompt']
const REFUSED = ['content_filter', 'content_policy_violation', 'data_inspection_failed', 'sensitive', 'safety']

function fail(code, message, extra) {
  throw Object.assign(new Error(message), { code }, extra)
}

function call(method, path, body, ctx) {
  const headers = { Accept: 'application/json' }
  if (config.api_key) headers.Authorization = 'Bearer ' + config.api_key
  if (body) headers['Content-Type'] = 'application/json'
  // 留一点时间整理结果，免得刚拿到就到期。
  const timeoutMs = Math.max(1000, ctx.deadlineMs - Date.now() - 500)
  const response = http.fetch(base + path, { method, headers, body: body && JSON.stringify(body), timeoutMs })
  let data = null
  try { data = JSON.parse(response.body) } catch (e) { /* 不是 JSON，下面按状态码说明 */ }
  return { status: response.status, headers: response.headers, data }
}

// problem 取出服务商给的错误，各家放的位置不一样。
function problem(data) {
  const error = (data && data.error) || {}
  if (typeof error === 'string') return { code: '', message: hide(error) }
  return { code: String(error.code || error.type || ''), message: hide(String(error.message || (data && data.message) || '')) }
}

// hide 去掉错误说明里的密钥。要在截短之前做：截成半截以后，FYMS 的打码就认不出来了。
function hide(text) {
  return config.api_key ? text.split(config.api_key).join('***') : text
}

function refused(status, error) {
  return status === 400 && REFUSED.some((word) => error.code.includes(word))
}

function retryAfter(headers) {
  const seconds = Number(headers['Retry-After'])
  return seconds > 0 ? { retryAfterMs: Math.ceil(seconds * 1000) } : {}
}

function explain(response) {
  const { status, headers, data } = response
  const error = problem(data)
  const reason = error.message.slice(0, 200)
  // 服务商给了原因的，接在后面。
  const because = said => reason ? t('because', '{said}：{reason}', { said, reason }) : said
  if (/insufficient_quota|insufficient_balance|billing/i.test(error.code) || status === 402) fail('forbidden', because(t('no_credit', '余额或额度不足，请到服务商那里充值')))
  switch (status) {
    case 401: fail('auth_required', t('bad_key', '密钥不对，或者没有填'))
    case 403: fail('forbidden', because(t('refused', '服务商拒绝了请求，可能是没有这个模型的权限，或者所在地区不能用')))
    case 404: fail('invalid_config', because(t('no_model', '找不到这个模型或地址，请检查接口地址和模型的名字')))
    case 429: fail('rate_limited', because(t('too_often', '请求太频繁')), retryAfter(headers))
    case 400: case 413: case 422: fail('unsupported', because(t('bad_request', '服务商说请求不对')))
  }
  if (status >= 500) fail('unavailable', because(t('server_error', '服务商出错了，返回 {status}', { status })))
  if (status < 200 || status > 299) fail('invalid_config', t('not_api', '返回了 {status}，这个地址可能不是模型接口', { status }))
}

function request(q, mode, limitField) {
  const messages = q.messages.map(({ role, content }) => ({ role, content }))
  const body = { ...(plainObject(config.extra) ? config.extra : {}), model: config.model, messages, stream: false, [limitField]: q.maxTokens }
  if (typeof q.temperature === 'number') body.temperature = q.temperature
  if (!q.schema) return body
  if (mode === 'schema') {
    body.response_format = { type: 'json_schema', json_schema: { name: 'result', strict: true, schema: q.schema } }
    return body
  }
  const wanted = '只返回一个 JSON 对象，不要写别的内容，格式按这份 JSON Schema：' + JSON.stringify(q.schema)
  const system = messages.find((message) => message.role === 'system')
  if (system) system.content += '\n\n' + wanted
  else messages.unshift({ role: 'system', content: wanted })
  if (mode === 'object') body.response_format = { type: 'json_object' }
  return body
}

function plainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// send 按记住的写法发。服务商不认其中一项时换一种再试，把能用的记下来。
function send(q, ctx) {
  const key = 'shape:' + crypto.md5(base + '\n' + config.model + '\n' + (config.json_mode || ''))
  const shape = store.get(key) || { mode: config.json_mode || 'schema', limit: 'max_tokens' }
  let changed = false
  for (;;) {
    const response = call('POST', '/chat/completions', request(q, shape.mode, shape.limit), ctx)
    const error = problem(response.data)
    if (response.status === 400 || response.status === 422) {
      const text = error.message.toLowerCase()
      if (shape.limit === 'max_tokens' && text.includes('max_completion_tokens')) {
        shape.limit = 'max_completion_tokens'
        changed = true
        continue
      }
      if (typeof q.temperature === 'number' && text.includes('temperature')) {
        q = { ...q, temperature: undefined }
        continue
      }
      const next = MODES[MODES.indexOf(shape.mode) + 1]
      if (q.schema && next && /response_format|json_schema|json_object|structured|schema/.test(text)) {
        shape.mode = next
        changed = true
        continue
      }
    }
    if (changed && response.status === 200) store.set(key, shape, 30 * 86400)
    return response
  }
}

function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0
}

function usage(data) {
  const given = (data && data.usage) || {}
  const input = count(given.prompt_tokens), output = count(given.completion_tokens)
  const result = { input, output }
  if (config.price_input > 0 || config.price_output > 0) {
    result.cost = (input * (config.price_input || 0) + output * (config.price_output || 0)) / 1e6
  }
  return result
}

function chat(q, ctx) {
  const response = send(q, ctx)
  const error = problem(response.data)
  if (refused(response.status, error)) {
    return { ok: true, data: { text: '', model: config.model, usage: usage(response.data), finish: 'refused' } }
  }
  explain(response)
  const choice = response.data && response.data.choices && response.data.choices[0]
  if (!choice || !choice.message) fail('unavailable', t('unreadable', '返回的内容看不懂，这个地址可能不是兼容 OpenAI 的接口'))
  let text = choice.message.content
  if (Array.isArray(text)) text = text.map((part) => part.text || '').join('')
  // 有的本地模型把思考过程写在正文前面。
  text = String(text || '').replace(/^\s*<think>[\s\S]*?<\/think>\s*/, '')
  let finish = choice.finish_reason === 'length' ? 'length' : 'stop'
  if (choice.message.refusal || REFUSED.includes(choice.finish_reason)) finish = 'refused'
  return { ok: true, data: { text, model: String(response.data.model || config.model), usage: usage(response.data), finish } }
}

function models(q, ctx) {
  const response = call('GET', '/models', null, ctx)
  explain(response)
  const list = (response.data && response.data.data) || []
  return { ok: true, data: { items: list.filter((item) => item && item.id).slice(0, 500).map((item) => ({ id: String(item.id) })) } }
}

definePlugin({
  ai: { chat, models },
  test(q, ctx) {
    const { data } = chat({ messages: [{ role: 'user', content: '只回复两个字：可用' }], maxTokens: 200 }, ctx)
    if (data.finish === 'refused') fail('forbidden', t('model_refused', '模型拒绝回答'))
    if (!data.text.trim()) fail('unsupported', t('no_text', '模型没有返回文字。会先思考的模型可能把长度用完了，可以在「附加参数」里关掉思考'))
    return { ok: true, data: { message: t('connected', '连接正常，模型 {model}，这次用了 {used} 个用量单位。要翻译简介，到「系统 → 服务设置 → AI」里打开', { model: data.model, used: data.usage.input + data.usage.output }) } }
  },
})
