'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const crypto = require('node:crypto')

test('website sends each click to durable outbox and chatbot with the same retry ID, reference, time and destination', async () => {
  const jobs = [], requests = []
  const source = fs.readFileSync(path.resolve(__dirname, '../app/api/whatsapp-click/route.js'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '') + '\nmodule.exports = { capture };'
  const context = { module: { exports: {} }, crypto, process: { env: { CHATBOT_TRACKER_ID: 'test-tracker' } }, AbortSignal,
    connectToDatabase: async () => {}, consumeRateLimit: () => ({ allowed: true }), getRequestIp: () => '127.0.0.1',
    normalizeCrmTrackingContext: input => ({ ...input, location: { city: 'Delhi' } }), recordVisitorEvent: async () => {},
    enqueueChatbotCapture: async (kind, id, payload) => jobs.push({ kind, id, payload }),
    LAPTOPEX_WHATSAPP_PHONE: '918826297962', core: { tracking: () => ({ utm_source: 'google', gclid: 'abc' }), campaign: () => ({ key: 'web_campaign1' }) },
    fetch: async (_, options) => { requests.push(JSON.parse(options.body)); return { ok: true } }
  }
  vm.runInNewContext(source, context)
  const body = { ref_id: 'cb123456789012', page_url: 'https://laptopex.com/test' }
  const a = await context.module.exports.capture({}, body)
  const b = await context.module.exports.capture({}, body)
  assert.equal(a.ref_id, b.ref_id)
  assert.notEqual(jobs[0].id, jobs[1].id)
  for (let i = 0; i < 2; i++) {
    assert.equal(jobs[i].payload.event_id, requests[i].event_id)
    assert.equal(jobs[i].payload.clicked_at, requests[i].clicked_at)
    assert.equal(requests[i].destination_phone, '918826297962')
    assert.equal(requests[i].event_type, 'whatsapp_click')
  }
  const event_id = crypto.randomUUID()
  await context.module.exports.capture({}, { ...body, event_id })
  await context.module.exports.capture({}, { ...body, event_id })
  assert.equal(jobs[2].id, jobs[3].id)
  assert.equal(requests[2].event_id, requests[3].event_id)
})
