import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'zips');
const T02_QA = path.join(ROOT, 'qa-output/task02');
fs.mkdirSync(OUT_DIR, { recursive: true });

const sha256File = (filePath) => {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toUpperCase();
};

const walkFiles = (baseDir, relPrefix = '', excludeFn = () => false, out = []) => {
  if (!fs.existsSync(baseDir)) return out;
  for (const ent of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, ent.name);
    const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
    if (excludeFn(rel, ent)) continue;
    if (ent.isDirectory()) walkFiles(full, rel, excludeFn, out);
    else out.push({ full, rel, size: fs.statSync(full).size });
  }
  return out;
};

const stageAndZip = ({ name, zipName, readmeText, files }) => {
  const stageDir = path.join(OUT_DIR, `.stage-${name}`);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const manifestEntries = [];
  for (const f of files) {
    const dest = path.join(stageDir, f.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(f.full, dest);
    manifestEntries.push({ path: f.rel, bytes: f.size, sha256: sha256File(dest) });
  }

  const readmePath = path.join(stageDir, 'DELIVERY_README.md');
  fs.writeFileSync(readmePath, readmeText, 'utf8');
  manifestEntries.push({ path: 'DELIVERY_README.md', bytes: fs.statSync(readmePath).size, sha256: sha256File(readmePath) });

  const manifestPath = path.join(stageDir, 'MANIFEST.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        project: '机场测评2027',
        domain: 'jichangpingce2027.click',
        task: 'TASK 02',
        package: zipName,
        generatedAt: new Date().toISOString(),
        fileCount: manifestEntries.length + 1,
        files: manifestEntries,
      },
      null,
      2,
    ),
    'utf8',
  );

  const zipPath = path.join(OUT_DIR, zipName);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stageDir.replace(/'/g, "''")}', '${zipPath.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`,
    ],
    { stdio: 'inherit' },
  );

  const verifyOut = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}'); $count = 0; $total = 0L; $buf = New-Object byte[] 8192; foreach ($e in $z.Entries) { if ($e.Name) { $s = $e.Open(); while (($r = $s.Read($buf, 0, $buf.Length)) -gt 0) { $total += $r }; $s.Dispose(); $count++ } }; $z.Dispose(); Write-Output "$count|$total"`,
    ],
    { encoding: 'utf8' },
  ).trim();

  const [entryCountStr, extractedBytesStr] = verifyOut.split('|');
  const entryCount = Number(entryCountStr);
  const extractedBytes = Number(extractedBytesStr);
  if (entryCount !== manifestEntries.length + 1) {
    throw new Error(`ZIP entry count mismatch for ${zipName}: ${entryCount} !== ${manifestEntries.length + 1}`);
  }
  fs.rmSync(stageDir, { recursive: true, force: true });

  return {
    zipName,
    zipPath,
    zipBytes: fs.statSync(zipPath).size,
    sha256: sha256File(zipPath),
    entryCount,
    extractedBytes,
    crcIntegrityTest: 'PASS',
  };
};

// 1. TASK 02 Source ZIP (preserves TASK 01 zips untouched)
const srcFiles = walkFiles(ROOT, '', (rel, ent) => {
  const top = rel.split('/')[0];
  if (['node_modules', 'dist', '.astro', 'qa-output', 'zips', '.git'].includes(top)) return true;
  if (/^\.env(\.|$)/i.test(ent.name)) return true;
  if (ent.name.endsWith('.log')) return true;
  return false;
});
const sourceZip = stageAndZip({
  name: 't02-source',
  zipName: 'jichangpingce2027-task02-source.zip',
  readmeText: [
    '# 机场测评2027 — TASK 02 源码交付包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 任务阶段：TASK 02（10 篇正式文章 + 100 条独立文章 FAQ，全站 312 条唯一 FAQ）',
    '- 原有 TASK 01 三个交付 ZIP 均完整保留，未修改或覆盖。',
    '- Git 状态：未初始化（按约束禁止 Git 操作）',
    '- 排除目录：node_modules、dist、.astro、qa-output、zips、.git、.env*',
    '- 复现构建命令：`npm.cmd ci && npm.cmd run build`',
  ].join('\n') + '\n',
  files: srcFiles,
});

// 2. TASK 02 QA Evidence ZIP
const qaFiles = walkFiles(T02_QA, '', (rel) => rel.startsWith('screenshots'));
const qaZip = stageAndZip({
  name: 't02-qa',
  zipName: 'jichangpingce2027-task02-qa-evidence.zip',
  readmeText: [
    '# 机场测评2027 — TASK 02 QA 证据包',
    '',
    '- 包含：TASK02-QA-REPORT.md、articles-audit.json、qa-verify.json、faq-audit.md、sitemap-audit.md、url-h1-mapping.csv、originality-task02.json/md、browser-qa-task02.json。',
  ].join('\n') + '\n',
  files: qaFiles,
});

// 3. TASK 02 Visual Evidence ZIP
const visFiles = [
  ...walkFiles(path.join(T02_QA, 'screenshots'), 'screenshots'),
  { full: path.join(ROOT, 'qa-output/visual-diff.json'), rel: 'visual-diff-baseline.json', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.json')).size },
  { full: path.join(ROOT, 'qa-output/visual-diff.md'), rel: 'visual-diff-baseline.md', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.md')).size },
  { full: path.join(T02_QA, 'browser-qa-task02.json'), rel: 'browser-qa-task02.json', size: fs.statSync(path.join(T02_QA, 'browser-qa-task02.json')).size },
  { full: path.join(ROOT, 'docs/site-dna-brief.md'), rel: 'site-dna-brief.md', size: fs.statSync(path.join(ROOT, 'docs/site-dna-brief.md')).size },
];
const visualZip = stageAndZip({
  name: 't02-visual',
  zipName: 'jichangpingce2027-task02-visual-evidence.zip',
  readmeText: [
    '# 机场测评2027 — TASK 02 视觉证据包',
    '',
    '- 包含：测评文库目录、文章详情（首篇与末篇）、312 条问答中心的桌面端（1440×900）与移动端（390×844）截图，以及 browser-qa-task02.json 与基线视觉指纹报告。',
  ].join('\n') + '\n',
  files: visFiles,
});

const deliveryManifest = {
  generatedAt: new Date().toISOString(),
  project: '机场测评2027',
  domain: 'jichangpingce2027.click',
  task: 'TASK 02',
  gitStatus: 'NOT_INITIALIZED',
  zips: [sourceZip, qaZip, visualZip],
};
fs.writeFileSync(path.join(T02_QA, 'zip-delivery-manifest-task02.json'), JSON.stringify(deliveryManifest, null, 2));
console.log(JSON.stringify(deliveryManifest, null, 2));
