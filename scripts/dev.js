// Arranca Expo SIEMPRE contra la base de desarrollo (.env.development), aunque la
// terminal haya quedado con NODE_ENV=production o variables EXPO_PUBLIC_* cargadas
// (esas variables le ganan a los archivos .env).
const { spawn } = require('child_process');
const path = require('path');

const env = { ...process.env, NODE_ENV: 'development' };
for (const key of Object.keys(env)) {
  if (key.startsWith('EXPO_PUBLIC_')) delete env[key];
}

const cli = path.join(__dirname, '..', 'node_modules', 'expo', 'bin', 'cli');
spawn(process.execPath, [cli, ...process.argv.slice(2)], { stdio: 'inherit', env }).on(
  'exit',
  code => process.exit(code ?? 0),
);
