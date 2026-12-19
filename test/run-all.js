'use strict';
const { execFileSync } = require('child_process');
for (const f of ['main.test.js', 'renderer.test.js']) execFileSync(process.execPath, [require('path').join(__dirname, f)], { stdio: 'inherit' });
