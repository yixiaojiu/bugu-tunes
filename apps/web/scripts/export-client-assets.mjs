import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const dir = resolve(root, '../client/assets');
mkdirSync(dir, { recursive: true });
copyFileSync(resolve(root, 'public/audio/recorder.wav'), resolve(dir, 'recorder.wav'));
copyFileSync(resolve(root, 'public/audio/guitar.wav'), resolve(dir, 'guitar.wav'));
const { outputFiles } = await build({
  entryPoints: [resolve(root, 'src/features/import/import-prompt.ts')],
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { IMPORT_PROMPTS, TILE_PROMPTS } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
writeFileSync(resolve(dir, 'import-prompts.json'), JSON.stringify(IMPORT_PROMPTS, null, 2) + '\n');
writeFileSync(resolve(dir, 'tile-prompts.json'), JSON.stringify(TILE_PROMPTS, null, 2) + '\n');
