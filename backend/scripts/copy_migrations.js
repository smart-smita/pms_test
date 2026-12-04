const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '../../database/migrations');
const destDir = path.resolve(__dirname, '../dist/database/migrations');

if (!fs.existsSync(srcDir)) {
  console.warn('⚠️ copy_migrations: source directory not found:', srcDir);
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.sql'));
for (const file of files) {
  fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
}
console.log(`✅ Copied ${files.length} SQL migration(s) to ${destDir}`);

