// Add the mobile files after the existing service has unpacked its release.
import { access, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (process.env.RENDER === 'true') {
  const workers = new URL('./painter-python/', import.meta.url);
  await access(workers);
  process.env.LYCHEE_PAINTER_PYTHON_PATH = fileURLToPath(workers);
}
const bootstrap = process.env.LYCHEE_TEST_PAGE;
const launch = 'await import(pathToFileURL(join(folder,"server.mjs")).href);';
if (!bootstrap || bootstrap.split(launch).length !== 2) {
  throw new Error('Original service launch point changed. Review before deploying.');
}
const installer = new URL('./install.mjs', import.meta.url);
const installMobile = '{const mobile=await import(' + JSON.stringify(installer.href) +
  ');await mobile.installService(folder);await mobile.install(join(folder,"web"));}';
const adapted = bootstrap.replace(launch, () => installMobile + '\n' + launch);
const temporary = await mkdtemp(join(tmpdir(), 'lychee-start-'));
const entry = join(temporary, 'start.mjs');
await writeFile(entry, adapted, { mode: 0o600 });
await import(pathToFileURL(entry).href);
