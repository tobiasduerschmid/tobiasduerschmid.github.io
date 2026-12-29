// The screening room can run alongside two active edits of the game. Use one
// committed engine snapshot for the entire session, even if the branch moves.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function engineSnapshot(root) {
  const git = (...args) => execFileSync('git', args, {cwd:root, maxBuffer:32*1024*1024});
  const ref = 'master';
  const revision = git('rev-parse', '--verify', ref+'^{commit}').toString().trim();
  const folder = mkdtempSync(join(tmpdir(),'stargazer-screening-'));
  process.once('exit',()=>rmSync(folder,{recursive:true,force:true}));
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>process.exit(0));
  const sources = git('archive','--format=tar',revision,'js/voidbound','js/face-engine','css','_includes','games/stargazer');
  execFileSync('tar',['-xf','-','-C',folder],{input:sources});
  console.log('Using '+ref+' at '+revision);
  return folder;
}
