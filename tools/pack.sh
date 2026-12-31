#!/bin/sh
# Checks the offline file list matches what is really in app/, then zips it.
set -e; cd "$(dirname "$0")/.."
node -e "
const fs=require('fs'),s=fs.readFileSync('app/sw.js','utf8');const l=[...s.match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]).filter(f=>f!=='./');
const w=(d,p='')=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?w(d+'/'+e.name,p+e.name+'/'):[p+e.name]);const have=w('app').filter(f=>!['sw.js','index.html'].includes(f));
const a=have.filter(f=>!l.includes(f)),b=l.filter(f=>!have.includes(f));if(a.length||b.length){console.error('not cached:',a,'missing:',b);process.exit(1)}console.log('offline list matches',l.length,'files')"
rm -f frostline.zip; zip -qr frostline.zip app INSTALL.md; ls -la frostline.zip
