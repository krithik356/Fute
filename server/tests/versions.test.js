const fs = require('fs');
const path = require('path');
const { setup, teardown, loginAs } = require('./helpers');
const fixture = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n));

const V2_TEXT = fs.readFileSync(path.join(__dirname, '../../sample-data/alpha-project-a-v2.txt'));

let app;
let url; // /api/projects/<alpha id>/versions
beforeAll(async () => {
  app = await setup();
  const { Organisation, Project } = require('../src/models');
  const alpha = await Organisation.findOne({ slug: 'alpha' });
  const project = await Project.findOne({ orgId: alpha._id });
  url = `/api/projects/${project._id}/versions`;
}, 120000);
afterAll(teardown);

describe('uploading versions', () => {
  test('designer uploads TXT: becomes the next version, with uploader and timestamp', async () => {
    const { upload } = await loginAs(app, 'designer');
    const res = await upload(url, V2_TEXT, 'brief-v2.txt');
    expect(res.status).toBe(201);
    expect(res.body.version.versionNo).toBe(2);
    expect(res.body.version.content).toMatch(/terracotta/);
    expect(res.body.version.uploadedBy.name).toBe('Alpha Designer');
    expect(res.body.version.createdAt).toBeTruthy();
  });

  test('text-based PDF is accepted and its text extracted', async () => {
    const { upload } = await loginAs(app, 'designer');
    const res = await upload(url, fixture('text.pdf'), 'brief.pdf');
    expect(res.status).toBe(201);
    expect(res.body.version.content).toContain('Entrance facade: glass');
  });

  test('earlier versions are never overwritten', async () => {
    const { agent } = await loginAs(app, 'designer');
    const before = (await agent.get(url)).body.versions.find((v) => v.versionNo === 1);
    const { upload } = await loginAs(app, 'designer');
    await upload(url, Buffer.from('Project: changed again'), 'again.txt');
    const after = (await agent.get(url)).body.versions.find((v) => v.versionNo === 1);
    expect(after).toEqual(before);

    const { DocumentVersion } = require('../src/models');
    await expect(DocumentVersion.updateOne({ _id: before._id }, { content: 'hacked' })).rejects.toThrow(/immutable/);
    await expect(DocumentVersion.deleteOne({ _id: before._id })).rejects.toThrow(/immutable/);
  });

  test('three simultaneous uploads get three distinct version numbers', async () => {
    const { upload } = await loginAs(app, 'designer');
    const results = await Promise.all([1, 2, 3].map((i) => upload(url, Buffer.from(`Concurrent ${i}`), `c${i}.txt`)));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(new Set(results.map((r) => r.body.version.versionNo)).size).toBe(3);
  });
});

describe('upload validation', () => {
  const cases = [
    ['wrong type (.docx)', Buffer.from('hello'), 'brief.docx', 400, /only \.txt and \.pdf/i],
    ['wrong type (.exe renamed .txt, binary bytes)', Buffer.from([0x4d, 0x5a, 0x00, 0x03, 0x00]), 'x.txt', 400, /plain text/i],
    ['.pdf extension but not a PDF', Buffer.from('just text'), 'fake.pdf', 400, /not a valid pdf/i],
    ['empty text file', Buffer.from('   \n  '), 'empty.txt', 400, /no readable text/i],
    ['PDF with no text layer', fixture('blank.pdf'), 'scan.pdf', 400, /no readable text/i],
    ['corrupt PDF (valid header only)', Buffer.from('%PDF-1.4\ngarbage'), 'bad.pdf', 400, /could not read/i],
  ];
  test.each(cases)('rejects %s', async (_name, buf, filename, status, message) => {
    const { upload } = await loginAs(app, 'designer');
    const res = await upload(url, buf, filename);
    expect(res.status).toBe(status);
    expect(res.body.error).toMatch(message);
  });

  test('rejects a file over the size limit with 413', async () => {
    const { upload } = await loginAs(app, 'designer');
    const res = await upload(url, Buffer.alloc(1.5 * 1024 * 1024, 'a'), 'big.txt');
    expect(res.status).toBe(413);
  });

  test('rejects a request with no file', async () => {
    const { post } = await loginAs(app, 'designer');
    expect((await post(url, {})).status).toBe(400);
  });

  test('a rejected upload does not create a version', async () => {
    const { agent, upload } = await loginAs(app, 'designer');
    const count = async () => (await agent.get(url)).body.versions.length;
    const before = await count();
    await upload(url, Buffer.from('  '), 'empty.txt');
    expect(await count()).toBe(before);
  });
});

describe('who may upload and read', () => {
  test('Reviewer can read history but not upload (403)', async () => {
    const { agent, upload } = await loginAs(app, 'alphaReviewer');
    expect((await agent.get(url)).status).toBe(200);
    expect((await upload(url, V2_TEXT, 'x.txt')).status).toBe(403);
  });

  test('Marketing can neither read nor upload (403)', async () => {
    const { agent, upload } = await loginAs(app, 'marketing');
    expect((await agent.get(url)).status).toBe(403);
    expect((await upload(url, V2_TEXT, 'x.txt')).status).toBe(403);
  });

  test("Beta Reviewer cannot read Alpha's history (404)", async () => {
    const { agent } = await loginAs(app, 'betaReviewer');
    expect((await agent.get(url)).status).toBe(404);
  });

  test('upload without the CSRF header is 403', async () => {
    const { agent } = await loginAs(app, 'designer');
    const res = await agent.post(url).attach('file', V2_TEXT, { filename: 'x.txt' });
    expect(res.status).toBe(403);
  });

  test('history is newest first and includes content', async () => {
    const { agent } = await loginAs(app, 'alphaReviewer');
    const { versions } = (await agent.get(url)).body;
    const numbers = versions.map((v) => v.versionNo);
    expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
    expect(versions[versions.length - 1].content).toMatch(/limestone/);
  });
});
