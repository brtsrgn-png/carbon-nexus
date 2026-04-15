import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');
const publishDir = path.join(rootDir, 'publish');

try {
  // --- 1. Versiyon numarasını artır ---
  console.log('📦 Versiyon numarası artırılıyor...');
  execSync('npm --no-git-tag-version version patch', { cwd: rootDir, stdio: 'inherit' });

  // --- 2. Güncel versiyonu oku ---
  const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const version = packageJson.version;
  const versionDir = path.join(publishDir, `v${version}`);
  console.log(`\n🔖 Güncel versiyon: v${version}`);

  // --- 3. Projeyi derle (build) ---
  console.log('\n⚙️  Derleme (build) işlemi başlıyor...');
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

  // --- 4. Derleme çıktısını versiyonlu klasöre kopyala ---
  console.log(`\n📂 Build dosyaları publish/v${version} klasörüne kopyalanıyor...`);
  if (!fs.existsSync(publishDir)) {
    fs.mkdirSync(publishDir, { recursive: true });
  }
  if (fs.existsSync(versionDir)) {
    fs.rmSync(versionDir, { recursive: true, force: true });
  }
  fs.cpSync(path.join(rootDir, 'dist'), versionDir, { recursive: true });

  // --- 5. Eski sürümleri temizle (sadece son 3 sürüm kalır) ---
  console.log('\n🧹 Eski sürümler kontrol ediliyor (en fazla son 3 sürüm tutulur)...');
  const parseVersion = (name) => name.replace(/^v/, '').split('.').map(Number);
  const versions = fs.readdirSync(publishDir)
    .filter(d => d.startsWith('v') && fs.statSync(path.join(publishDir, d)).isDirectory())
    .sort((a, b) => {
      const [a1, a2, a3] = parseVersion(a);
      const [b1, b2, b3] = parseVersion(b);
      if (a1 !== b1) return b1 - a1;
      if (a2 !== b2) return b2 - a2;
      return b3 - a3;
    });

  const toDelete = versions.slice(3);
  if (toDelete.length > 0) {
    for (const dir of toDelete) {
      console.log(`  🗑️  Eski sürüm siliniyor: ${dir}`);
      fs.rmSync(path.join(publishDir, dir), { recursive: true, force: true });
    }
  } else {
    console.log('  Temizlenecek eski sürüm yok.');
  }

  console.log(`\n✅ Publish işlemi başarıyla tamamlandı! → publish/v${version}`);
} catch (error) {
  console.error('\n❌ Publish sırasında hata oluştu:', error.message);
  process.exit(1);
}
