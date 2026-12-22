// `tsc` only emits code. The DDEX schemas are read from disk at run time, so
// they are copied next to the compiled validator.
const { cpSync } = require('fs');
const { join } = require('path');

const assets = [['src/modules/ddex/xsd', 'dist/modules/ddex/xsd']];

for (const [from, to] of assets) {
  cpSync(join(__dirname, '..', from), join(__dirname, '..', to), { recursive: true });
}
