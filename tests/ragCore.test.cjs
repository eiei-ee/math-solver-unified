const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildIndex, searchIndex, splitText } = require('../.test-dist/main/ragCore.js')

function readKnowledgeDocuments(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) return readKnowledgeDocuments(absolute)
    if (!entry.name.endsWith('.md')) return []
    return [{
      source: path.relative(directory, absolute).replaceAll('\\', '/'),
      content: fs.readFileSync(absolute, 'utf8')
    }]
  })
}

test('splitText enforces the configured size', () => {
  const chunks = splitText('甲'.repeat(420) + '\n\n' + '乙'.repeat(420), 500, 50)
  assert.ok(chunks.length >= 2)
  assert.ok(chunks.every(chunk => chunk.length <= 500))
})

test('built-in knowledge base retrieves algebra for a quadratic query', () => {
  const root = path.join(__dirname, '..', 'resources', 'knowledge')
  const documents = readKnowledgeDocuments(root)
  assert.ok(documents.length >= 9)
  const hits = searchIndex(
    buildIndex(documents),
    '一元二次方程 标准形式 ax^2 + bx + c = 0 判别式 Δ = b^2 - 4ac 求根公式',
    5
  )
  assert.ok(hits.length > 0)
  assert.equal(hits[0].source.endsWith('algebra.md'), true)
  assert.ok(hits.every((hit, index) => index === 0 || hits[index - 1].score >= hit.score))
})

test('empty query returns no knowledge hits', () => {
  const index = buildIndex([{ source: 'a.md', content: '二次方程与判别式' }])
  assert.deepEqual(searchIndex(index, '   '), [])
})

test('section retrieval works on new documents without a built-in topic mapping', () => {
  const index = buildIndex([{ source: 'extra.md', content:
    '# Analysis\n\n## Banach spaces\nA complete normed vector space.\n\n## Compactness\nEvery open cover has a finite subcover.' }])
  const [hit] = searchIndex(index, 'compactness')
  assert.ok(hit.excerpt.includes('finite subcover'))
  assert.ok(!hit.excerpt.includes('normed vector space'))
  assert.deepEqual(searchIndex(index, 'intergalactic spacecraft'), [])
})

// Headings and term overlap alone do not establish usefulness. Labels refer to
// actual equations or rules in each returned excerpt; a compound query needs all.
test('labelled retrieval benchmark on the checked-in knowledge base', t => {
  const corpus = readKnowledgeDocuments(path.join(__dirname, '..', 'resources', 'knowledge'))
  const index = buildIndex(corpus)
  const cases = require('./fixtures/retrieval.cjs')
  let firstRelevant = 0
  let answerable = 0
  let relevant = 0
  let retrieved = 0
  let rejected = 0
  for (const [group, query, expected] of cases) {
    const hits = searchIndex(index, query)
    if (expected.length === 0) {
      assert.deepEqual(hits, [], group + ': ' + query)
      rejected++
      continue
    }
    answerable++
    const matches = hit => expected.some(pattern => pattern.test(hit.excerpt))
    if (hits[0] && matches(hits[0])) firstRelevant++
    relevant += hits.filter(matches).length
    retrieved += hits.length
    for (const pattern of expected) {
      assert.ok(hits.some(hit => pattern.test(hit.excerpt)), group + ': ' + query + ' missing ' + pattern)
    }
  }
  t.diagnostic('Top-1: ' + firstRelevant + '/' + answerable + '; all required passages in top 5: '
    + answerable + '/' + answerable + '; labelled relevant hits: ' + relevant + '/' + retrieved
    + '; rejected out-of-scope: ' + rejected + '/' + rejected)
  assert.ok(firstRelevant / answerable >= 0.85)
  assert.ok(relevant / retrieved >= 0.5)
})
