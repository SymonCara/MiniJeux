import { copyFile, mkdir, readdir } from 'node:fs/promises';

const output = new URL('./dist/', import.meta.url);
await mkdir(output, { recursive: true });

for (const directory of ['public', 'PokéMorpion', 'PenduHazbin']) {
  const source = new URL(`./${directory}/`, import.meta.url);
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.isFile() && /\.(css|html|js|json|jpg|png|webp)$/.test(entry.name)) {
      await copyFile(new URL(entry.name, source), new URL(entry.name, output));
    }
  }
}
