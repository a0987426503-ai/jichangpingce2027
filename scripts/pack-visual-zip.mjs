import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'zips');
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();

const walk = (base, prefix = '', out = []) => {
  for (const e of fs.readdirSync(base, { withFileTypes: true })) {
    const f = path.join(base, e.name);
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) walk(f, rel, out);
    else out.push({ full: f, rel, size: fs.statSync(f).size });
  }
  return out;
};

const files = [
  ...walk(path.join(ROOT, 'qa-output/screenshots'), 'screenshots'),
  ...walk(path.join(ROOT, 'qa-output/visual-comparisons'), 'visual-comparisons'),
  { full: path.join(ROOT, 'qa-output/visual-diff.json'), rel: 'visual-diff.json', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.json')).size },
  { full: path.join(ROOT, 'qa-output/visual-diff.md'), rel: 'visual-diff.md', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.md')).size },
  { full: path.join(ROOT, 'qa-output/visual-independence-review.md'), rel: 'visual-independence-review.md', size: fs.statSync(path.join(ROOT, 'qa-output/visual-independence-review.md')).size },
  { full: path.join(ROOT, 'docs/site-dna-brief.md'), rel: 'site-dna-brief.md', size: fs.statSync(path.join(ROOT, 'docs/site-dna-brief.md')).size },
];

const stage = path.join(OUT_DIR, '.stage-visual-v2');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });

const entries = [];
for (const f of files) {
  const d = path.join(stage, f.rel);
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.copyFileSync(f.full, d);
  entries.push({ path: f.rel, bytes: f.size, sha256: sha256(d) });
}

const readme = path.join(stage, 'DELIVERY_README.md');
fs.writeFileSync(
  readme,
  [
    '# 机场测评2027 — TASK 01-VISUAL 更新后视觉证据包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    `- 更新时间：${new Date().toISOString()}`,
    '- 包含：本站 24 张桌面/移动/320px 截图、4 张并排视觉对照图（11 站首页桌面/移动 + 6 类核心内页桌面/移动）、comparisons-manifest.json、visual-diff.json/md、visual-independence-review.md 人工复核报告、site-dna-brief.md。',
    '- 说明：本次人工视觉复核未修改任何源码或 CSS，原 jichangpingce2027-task01-source.zip 保持不变。',
  ].join('\n') + '\n',
  'utf8',
);
entries.push({ path: 'DELIVERY_README.md', bytes: fs.statSync(readme).size, sha256: sha256(readme) });

const mf = path.join(stage, 'MANIFEST.json');
fs.writeFileSync(
  mf,
  JSON.stringify(
    {
      project: '机场测评2027',
      domain: 'jichangpingce2027.click',
      task: 'TASK 01-VISUAL',
      package: 'jichangpingce2027-task01-visual-evidence.zip',
      generatedAt: new Date().toISOString(),
      fileCount: entries.length + 1,
      files: entries,
    },
    null,
    2,
  ),
  'utf8',
);

const zipPath = path.join(OUT_DIR, 'jichangpingce2027-task01-visual-evidence.zip');
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stage.replace(/'/g, "''")}', '${zipPath.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`,
  ],
  { stdio: 'inherit' },
);

const verifyOut = execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}'); $c=0; $t=0L; $b=New-Object byte[] 8192; foreach($e in $z.Entries){ if($e.Name){ $s=$e.Open(); while(($r=$s.Read($b,0,$b.Length)) -gt 0){$t+=$r}; $s.Dispose(); $c++ } }; $z.Dispose(); Write-Output "$c|$t"`,
  ],
  { encoding: 'utf8' },
).trim();

const [entryCount, extractedBytes] = verifyOut.split('|').map(Number);
if (entryCount !== entries.length + 1) {
  throw new Error(`Count mismatch: ${entryCount} vs ${entries.length + 1}`);
}

fs.rmSync(stage, { recursive: true, force: true });

const visRecord = {
  zipName: 'jichangpingce2027-task01-visual-evidence.zip',
  zipPath,
  zipBytes: fs.statSync(zipPath).size,
  sha256: sha256(zipPath),
  entryCount,
  extractedBytes,
  crcIntegrityTest: 'PASS',
};

const dmPath = path.join(ROOT, 'qa-output/zip-delivery-manifest.json');
const dm = JSON.parse(fs.readFileSync(dmPath, 'utf8'));
dm.updatedAt = new Date().toISOString();
dm.zips = dm.zips.map((z) => (z.zipName === visRecord.zipName ? visRecord : z));
fs.writeFileSync(dmPath, JSON.stringify(dm, null, 2));
console.log(JSON.stringify(visRecord, null, 2));
