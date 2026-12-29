// Yeni sürüm yayınlar: package.json içindeki sürümü artır, commit et, sonra "npm run yayinla".
// Testler geçmezse ya da kaydedilmemiş değişiklik varsa durur. GitHub girişini gh aracından alır.
const { execSync } = require('child_process');
const run = (c, o = {}) => execSync(c, { stdio: 'inherit', ...o }); const out = (c) => execSync(c, { encoding: 'utf8' }).trim();
const v = `v${require('../package.json').version}`;
if (out('git status --porcelain')) throw new Error('Önce değişiklikleri commit et.');
run('npm test'); run('git push');
if (out(`git ls-remote --tags origin ${v}`)) throw new Error(`${v} zaten yayınlanmış, package.json içindeki sürümü artır.`);
run('npm run paketle');
// Önce taslak: bütün dosyalar yüklenmeden kimse yarım sürüm görmez.
const files = ['LoL-Asistan-Kurulum.exe', 'LoL-Asistan-Kurulum.exe.blockmap', 'latest.yml'].map((f) => `"dist/kurulum/${f}"`).join(' ');
run(`gh release create ${v} ${files} --draft --target ${out('git rev-parse HEAD')} --title "LoL Asistan ${v.slice(1)}" --generate-notes`);
run(`gh release edit ${v} --draft=false --latest`);
console.log(`${v} yayınlandı. Açık uygulamalar en geç üç saat içinde indirir.`);
