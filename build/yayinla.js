// Yeni sürüm yayınlar: package.json içindeki sürümü artır, commit et, sonra "npm run yayinla".
// Testler geçmezse ya da kaydedilmemiş değişiklik varsa durur. GitHub girişini gh aracından alır.
const { execSync } = require('child_process');
const run = (c, o = {}) => execSync(c, { stdio: 'inherit', ...o }); const out = (c) => execSync(c, { encoding: 'utf8' }).trim();
const v = `v${require('../package.json').version}`;
if (out('git status --porcelain')) throw new Error('Önce değişiklikleri commit et.');
run('npm test'); run('git push');
if (out(`git ls-remote --tags origin ${v}`)) throw new Error(`${v} zaten yayınlanmış, package.json içindeki sürümü artır.`);
run('npx electron-builder --win --publish always', { env: { ...process.env, GH_TOKEN: out('gh auth token') } });
console.log(`${v} yayınlandı. Açık uygulamalar en geç üç saat içinde indirir.`);
