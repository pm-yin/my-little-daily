// npm run deploy: build the web app for GitHub Pages and push it to the gh-pages branch.
// With a custom domain (public/CNAME) the site lives at the root of that domain;
// without one it is served at https://<user>.github.io/<repo>/, so assets go under /<repo>/.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const out = cmd => { try { return execSync(cmd).toString().trim(); } catch { return ''; } };

const remote = out('git remote get-url origin');
const repo = remote.replace(/\.git$/, '').split('/').pop();

const domain = existsSync('public/CNAME') ? readFileSync('public/CNAME', 'utf8').trim() : '';

sh(`npx vite build --base=${domain ? '/' : `/${repo}/`}`);
writeFileSync('dist/.nojekyll', '');                       // serve files as they are
// A copy of index.html as 404.html, so reloading a deep link still opens the app.
copyFileSync('dist/index.html', 'dist/404.html');

sh('git init -q -b gh-pages', 'dist');
sh('git add -A', 'dist');
sh(`git -c user.name="${out('git config user.name') || 'deploy'}" -c user.email="${out('git config user.email') || 'deploy@localhost'}" commit -q -m "Deploy ${out('git rev-parse --short HEAD')}"`, 'dist');
sh(`git push -f -q ${remote} gh-pages`, 'dist');
console.log(`\nDeployed: ${domain ? `https://${domain}/` : `https://${remote.split('/').at(-2)}.github.io/${repo}/`}`);
