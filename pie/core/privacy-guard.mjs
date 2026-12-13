// Guard the PIE engineering subtree. This is a narrow allowlist, not a general DLP scanner.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const files=execFileSync('git',['ls-files','-z','pie','tests/pie-evidence.test.mjs','tests/pie-private-store.test.mjs','tests/pie-source-adapters.test.mjs','tests/pie-interest-graph.test.mjs','tests/pie-dividual-engine.test.mjs','tests/pie-temporal-engine.test.mjs','tests/pie-profile-review.test.mjs','tests/pie-formation.test.mjs','tests/pie-formation-signals.test.mjs','tests/pie-formation-reconstruction.test.mjs','tests/pie-formation-genealogy.test.mjs','tests/pie-formation-review.test.mjs','tests/pie-formation-backfill.test.mjs','tests/pie-formation-experience.test.mjs','tests/pie-formation-links.test.mjs','tests/pie-formation-link-review.test.mjs','tests/pie-chatgpt-export-audit.test.mjs','tests/pie-formation-experience-fixture.mjs','tools/pie/smoke-formation-experience.mjs','tools/pie/benchmark-formation.mjs','.github/workflows/pie-foundation.yml'],{encoding:'utf8'}).split('\0').filter(Boolean);
const allowed=/^(pie\/(?:core\/[a-z-]+\.mjs|adapters\/(?:(?:fixture|github|cosense-snapshot|qiita|public-feed|notion-pages|chatgpt-export)\.mjs|feed-parser\.py)|schemas\/contracts\.schema\.json|experience\/(?:index\.html|styles\.css|app\.mjs|views\.mjs)|README\.md)|tests\/pie-(?:evidence|private-store|source-adapters|interest-graph|dividual-engine|temporal-engine|profile-review|formation|formation-signals|formation-reconstruction|formation-genealogy|formation-review|formation-backfill|formation-experience|formation-links|formation-link-review|chatgpt-export-audit)\.test\.mjs|tests\/pie-formation-experience-fixture\.mjs|tools\/pie\/(?:benchmark-formation|smoke-formation-experience)\.mjs|\.github\/workflows\/pie-foundation\.yml)$/;
const secretPatterns=[/gh[pousr]_[A-Za-z0-9]{30,}/,/github_pat_[A-Za-z0-9_]{30,}/,/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,/sk-[A-Za-z0-9_-]{30,}/];
for(const path of files){
 if(!allowed.test(path))throw Error('Unreviewed PIE path: '+path);
 const content=readFileSync(path,'utf8');
 if(secretPatterns.some(p=>p.test(content)))throw Error('Potential credential in '+path);
}
console.log('PIE tracked-path and credential-pattern guard passed');
