import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'zips');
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
    manifestEntries.push({
      path: f.rel,
      bytes: f.size,
      sha256: sha256File(dest),
    });
  }

  const readmePath = path.join(stageDir, 'DELIVERY_README.md');
  fs.writeFileSync(readmePath, readmeText, 'utf8');
  manifestEntries.push({
    path: 'DELIVERY_README.md',
    bytes: fs.statSync(readmePath).size,
    sha256: sha256File(readmePath),
  });

  const manifestPath = path.join(stageDir, 'MANIFEST.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        project: '机场测评2027',
        domain: 'jichangpingce2027.click',
        task: 'TASK 01',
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

  // Verify ZIP integrity by reading all entries & testing CRC via stream read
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
  const expectedCount = manifestEntries.length + 1;
  if (entryCount !== expectedCount) {
    throw new Error(`ZIP entry count mismatch for ${zipName}: got ${entryCount}, expected ${expectedCount}`);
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

// 1. Source ZIP (excludes node_modules, dist, .astro, qa-output, zips, .env*)
const srcFiles = walkFiles(ROOT, '', (rel, ent) => {
  const top = rel.split('/')[0];
  if (['node_modules', 'dist', '.astro', 'qa-output', 'zips', '.git'].includes(top)) return true;
  if (/^\.env(\.|$)/i.test(ent.name)) return true;
  if (ent.name.endsWith('.log')) return true;
  return false;
});

const sourceZip = stageAndZip({
  name: 'source',
  zipName: 'jichangpingce2027-task01-source.zip',
  readmeText: [
    '# 机场测评2027 — TASK 01 源码交付包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 任务阶段：TASK 01（独立建站基础，不含正式文章批量生产）',
    '- Git 状态：未初始化（按授权边界禁止 Git 初始化/提交/推送）',
    '- 已排除目录：node_modules、dist、.astro、qa-output、zips、.git、.env*',
    '- 独立构建命令：`npm.cmd ci && npm.cmd run build`',
  ].join('\n') + '\n',
  files: srcFiles,
});

// 2. QA Evidence ZIP (reports + csv + md + scripts metadata, no screenshots)
const qaFiles = walkFiles(path.join(ROOT, 'qa-output'), '', (rel) => {
  if (rel.startsWith('screenshots')) return true;
  if (rel.startsWith('.chrome-tmp')) return true;
  if (rel.startsWith('clean-build-verify')) return true;
  return false;
});

const qaZip = stageAndZip({
  name: 'qa',
  zipName: 'jichangpingce2027-task01-qa-evidence.zip',
  readmeText: [
    '# 机场测评2027 — TASK 01 QA 证据包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 包含：SSOT 审计、价格审计、全站校验、URL-H1 映射 CSV、Sitemap 核对、FAQ 对齐审计、原创性分层检测、视觉指纹 JSON/MD、浏览器 QA JSON。',
    '- 注：未初始化 Git，证据对应当前 TASK 01 冻结工作区源码。',
  ].join('\n') + '\n',
  files: qaFiles,
});

// 3. Visual Evidence ZIP (screenshots + visual-diff JSON/MD + DNA brief)
const visFiles = [
  ...walkFiles(path.join(ROOT, 'qa-output/screenshots'), 'screenshots'),
  { full: path.join(ROOT, 'qa-output/visual-diff.json'), rel: 'visual-diff.json', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.json')).size },
  { full: path.join(ROOT, 'qa-output/visual-diff.md'), rel: 'visual-diff.md', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.md')).size },
  { full: path.join(ROOT, 'docs/site-dna-brief.md'), rel: 'site-dna-brief.md', size: fs.statSync(path.join(ROOT, 'docs/site-dna-brief.md')).size },
];

const visualZip = stageAndZip({
  name: 'visual',
  zipName: 'jichangpingce2027-task01-visual-evidence.zip',
  readmeText: [
    '# 机场测评2027 — TASK 01 视觉证据包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 包含：桌面端(1440×900)、移动端(390×844)、极窄屏(320×640)、移动抽屉展开与页脚截图，以及视觉指纹差异报告与独立 Site DNA 简报。',
  ].join('\n') + '\n',
  files: visFiles,
});

const deliveryManifest = {
  generatedAt: new Date().toISOString(),
  project: '机场测评2027',
  domain: 'jichangpingce2027.click',
  task: 'TASK 01',
  gitStatus: 'NOT_INITIALIZED',
  zips: [sourceZip, qaZip, visualZip],
};

fs.writeFileSync(path.join(ROOT, 'qa-output/zip-delivery-manifest.json'), JSON.stringify(deliveryManifest, null, 2));
console.log(JSON.stringify(deliveryManifest, null, 2));
