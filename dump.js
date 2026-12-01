const fs = require('fs');
const path = require('path');

// Настройки
const TARGET_DIR = path.join(__dirname, 'it-dashboard'); // Сканируем только it-dashboard
const OUTPUT_DIR = path.join(__dirname, 'dump_parts');
const MAX_LINES_PER_PART = 6000; // Оптимальный размер одной части для одного сообщения

// Что игнорируем полностью
const IGNORE_DIRS = new Set([
  'node_modules', '.git', '.angular', 'dist', 'build', 'coverage', '.vscode', '.idea'
]);

const IGNORE_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'db.json', 'full_dump.txt', 'dump-project.js'
]);

// Разрешенные расширения исходного кода
const ALLOWED_EXTS = new Set([
  '.ts', '.html', '.scss', '.css', '.js', '.json', '.md', '.yml', '.yaml', '.sh'
]);

function collectFiles(dir, fileList = []) {
  if (!fs.existsSync(dir)) return fileList;
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) {
        collectFiles(fullPath, fileList);
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!IGNORE_FILES.has(entry.name) && ALLOWED_EXTS.has(ext)) {
        fileList.push(fullPath);
      }
    }
  }
  return fileList;
}

function buildSmartDumps() {
  if (!fs.existsSync(TARGET_DIR)) {
    console.error(`Папка не найдена: ${TARGET_DIR}`);
    process.exit(1);
  }

  if (fs.existsSync(OUTPUT_DIR)) {
    fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(OUTPUT_DIR);

  const files = collectFiles(TARGET_DIR).sort();
  
  let currentPart = 1;
  let currentLines = 0;
  let currentBuffer = [];

  const flushPart = () => {
    if (currentBuffer.length === 0) return;
    const fileName = `part_${String(currentPart).padStart(2, '0')}.txt`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    const header = `=== PART ${currentPart} (Lines: ${currentLines}) ===\n\n`;
    fs.writeFileSync(filePath, header + currentBuffer.join('\n'), 'utf-8');
    console.log(`Создан файл: ${fileName} (${currentLines} строк)`);
    currentPart++;
    currentLines = 0;
    currentBuffer = [];
  };

  for (const filePath of files) {
    const relPath = path.relative(__dirname, filePath).replace(/\\/g, '/');
    let content = fs.readFileSync(filePath, 'utf-8');

    // Вырезаем длинные base64 строки, если они зашиты в код
    content = content.replace(/data:image\/[a-zA-Z+]+;base64,[A-Za-z0-9+/=]{200,}/g, '[BASE64_IMAGE_TRUNCATED]');

    const fileBlock = [
      `================================================================================`,
      `FILE: ${relPath}`,
      `================================================================================`,
      content,
      `\n`
    ].join('\n');

    const blockLines = fileBlock.split('\n').length;

    // Если текущий буфер не пуст и добавление файла превысит лимит — сохраняем текущую часть
    if (currentLines > 0 && (currentLines + blockLines) > MAX_LINES_PER_PART) {
      flushPart();
    }

    currentBuffer.push(fileBlock);
    currentLines += blockLines;
  }

  flushPart();
  console.log(`\nГотово! Всего частей: ${currentPart - 1}. Папка: ${OUTPUT_DIR}`);
}

buildSmartDumps();