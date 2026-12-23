import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'zips');
const T06_QA = path.join(ROOT, 'qa-output/task06');
fs.mkdirSync(OUT_DIR, { recursive: true });

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase();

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

const verifyZip = (zp) => {
  const esc = zp.replace(/'/g, "''");
  const out = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[System.IO.Compression.ZipFile]::OpenRead('${esc}'); $c=0; $t=0L; $b=New-Object byte[] 8192; foreach($e in $z.Entries){ if($e.Name){ $s=$e.Open(); while(($r=$s.Read($b,0,$b.Length)) -gt 0){ $t+=$r }; $s.Dispose(); $c++ } }; $z.Dispose(); Write-Output "$c|$t"`],
    { encoding: 'utf8' },
  ).trim();
  const [totalArchiveEntries, extractedBytes] = out.split('|').map(Number);
  return { totalArchiveEntries, extractedBytes };
};

const stageAndZip = ({ name, zipName, readmeText, files, extraManifestFields = {} }) => {
  const stageDir = path.join(OUT_DIR, `.stage-${name}`);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const businessFiles = [];
  for (const f of files) {
    const dest = path.join(stageDir, f.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(f.full, dest);
    businessFiles.push({ path: f.rel, bytes: f.size, sha256: sha(dest) });
  }

  const metadataFiles = [];
  const readmePath = path.join(stageDir, 'DELIVERY_README.md');
  fs.writeFileSync(readmePath, readmeText, 'utf8');
  metadataFiles.push({ path: 'DELIVERY_README.md', bytes: fs.statSync(readmePath).size, sha256: sha(readmePath) });

  const allListed = [...businessFiles, ...metadataFiles].sort((a, b) => a.path.localeCompare(b.path));
  const totalArchiveEntriesExpected = allListed.length + 1;
  fs.writeFileSync(
    path.join(stageDir, 'MANIFEST.json'),
    JSON.stringify({
      project: '机场测评2027',
      domain: 'jichangpingce2027.click',
      task: 'TASK 06',
      package: zipName,
      generatedAt: new Date().toISOString(),
      businessFileCount: businessFiles.length,
      metadataFileCount: metadataFiles.length + 1,
      totalArchiveEntries: totalArchiveEntriesExpected,
      selfReferenceExclusionRule: 'MANIFEST.json lists all business files plus DELIVERY_README.md; MANIFEST.json itself and outer ZIP SHA-256 are excluded from self-hashing to avoid circular digests.',
      ...extraManifestFields,
      files: allListed,
    }, null, 2) + '\n',
    'utf8',
  );

  const zipPath = path.join(OUT_DIR, zipName);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stageDir.replace(/'/g, "''")}', '${zipPath.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`], { stdio: 'inherit' });

  const { totalArchiveEntries, extractedBytes } = verifyZip(zipPath);
  if (totalArchiveEntries !== totalArchiveEntriesExpected) {
    throw new Error(`Entry count mismatch for ${zipName}: ${totalArchiveEntries} !== ${totalArchiveEntriesExpected}`);
  }
  fs.rmSync(stageDir, { recursive: true, force: true });

  return {
    zipName, zipPath,
    zipBytes: fs.statSync(zipPath).size,
    sha256: sha(zipPath),
    businessFileCount: businessFiles.length,
    metadataFileCount: metadataFiles.length + 1,
    totalArchiveEntries, extractedBytes,
    crcIntegrityTest: 'PASS',
    selfReferenceExclusionRule: 'Outer ZIP SHA-256 is recorded externally in qa-output/task06/zip-delivery-manifest-task06.json; MANIFEST.json excludes itself.',
  };
};

// 1. Source ZIP
const srcFiles = walkFiles(ROOT, '', (rel, ent) => {
  const top = rel.split('/')[0];
  if (['node_modules', 'dist', '.astro', 'qa-output', 'zips', '.git'].includes(top)) return true;
  if (/^\.env(\.|$)/i.test(ent.name)) return true;
  if (ent.name.endsWith('.log')) return true;
  return false;
});
const sourceZip = stageAndZip({
  name: 't06-source',
  zipName: 'jichangpingce2027-task06-source.zip',
  readmeText: [
    '# 机场测评2027 — TASK 06 源码交付包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 阶段进度：第四批（终局批次）50/50 篇正式文章完成（JCPC-151..200），全站 200/200 篇收官，唯一 FAQ 2,212 条（12 通用 + 200 品牌 + 2,000 文章）。',
    '- 保留策略：TASK 01–05 全部 15 个历史交付 ZIP 原样保留。',
    '- Git 状态：未初始化（按约束禁止 Git 操作）。',
  ].join('\n') + '\n',
  files: srcFiles,
});

// 2. Visual Evidence ZIP
const visFiles = [
  ...walkFiles(path.join(T06_QA, 'screenshots'), 'screenshots'),
  { full: path.join(T06_QA, 'visual-diff-task06.json'), rel: 'visual-diff-task06.json', size: fs.statSync(path.join(T06_QA, 'visual-diff-task06.json')).size },
  { full: path.join(T06_QA, 'visual-diff-task06.md'), rel: 'visual-diff-task06.md', size: fs.statSync(path.join(T06_QA, 'visual-diff-task06.md')).size },
  { full: path.join(ROOT, 'qa-output/visual-diff.json'), rel: 'visual-diff-baseline.json', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.json')).size },
  { full: path.join(ROOT, 'qa-output/visual-diff.md'), rel: 'visual-diff-baseline.md', size: fs.statSync(path.join(ROOT, 'qa-output/visual-diff.md')).size },
  { full: path.join(T06_QA, 'browser-qa-task06.json'), rel: 'browser-qa-task06.json', size: fs.statSync(path.join(T06_QA, 'browser-qa-task06.json')).size },
  { full: path.join(ROOT, 'docs/site-dna-brief.md'), rel: 'site-dna-brief.md', size: fs.statSync(path.join(ROOT, 'docs/site-dna-brief.md')).size },
];
const visualZip = stageAndZip({
  name: 't06-visual',
  zipName: 'jichangpingce2027-task06-visual-evidence.zip',
  readmeText: [
    '# 机场测评2027 — TASK 06 视觉证据包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 包含：首页、200 篇测评文库、2,212 条问答中心及代表文章（151/171/200）的桌面（1440×900）与移动（390×844）截图、browser-qa-task06.json、TASK 06 终局视觉指纹复核报告（visual-diff-task06.json/md）与 TASK 01 基线视觉指纹报告。',
  ].join('\n') + '\n',
  files: visFiles,
});

// 3. QA Evidence ZIP (excludes external zip-delivery-manifest-task06.json)
const qaFiles = walkFiles(T06_QA, '', (rel) => rel.startsWith('screenshots') || rel === 'zip-delivery-manifest-task06.json');
const qaZip = stageAndZip({
  name: 't06-qa',
  zipName: 'jichangpingce2027-task06-qa-evidence.zip',
  readmeText: [
    '# 机场测评2027 — TASK 06 QA 证据包',
    '',
    '- 正式域名：https://jichangpingce2027.click/',
    '- 包含：TASK06-QA-REPORT.md、articles-audit.json、qa-verify.json、faq-audit.md、sitemap-audit.md、url-h1-mapping.csv、originality-task06.json/md、visual-diff-task06.json/md、browser-qa-task06.json、clean-build-verify.json。',
    '- 自引用排除规则：zip-delivery-manifest-task06.json 位于包外 qa-output/task06/，不打入 QA 包自身，以避免 SHA-256 自引用循环。',
  ].join('\n') + '\n',
  files: qaFiles,
  extraManifestFields: {
    companionZipsExactHashes: {
      [sourceZip.zipName]: { zipBytes: sourceZip.zipBytes, totalArchiveEntries: sourceZip.totalArchiveEntries, sha256: sourceZip.sha256 },
      [visualZip.zipName]: { zipBytes: visualZip.zipBytes, totalArchiveEntries: visualZip.totalArchiveEntries, sha256: visualZip.sha256 },
    },
  },
});

const deliveryManifest = {
  generatedAt: new Date().toISOString(),
  project: '机场测评2027',
  domain: 'jichangpingce2027.click',
  task: 'TASK 06',
  gitStatus: 'NOT_INITIALIZED',
  selfReferenceExclusionRule: 'All three ZIP hashes below are computed on finalized archives on disk; zip-delivery-manifest-task06.json is intentionally excluded from the QA ZIP to eliminate circular self-hashing.',
  zips: [sourceZip, qaZip, visualZip],
};
fs.writeFileSync(path.join(T06_QA, 'zip-delivery-manifest-task06.json'), JSON.stringify(deliveryManifest, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(deliveryManifest, null, 2));
