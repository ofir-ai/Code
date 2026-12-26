// Packs release/index.html into an Android app: release/backyard-front.apk.
// Usage: node android/build.mjs   (after npm run build)
// Needs a JDK and five small tools, on Ubuntu or Debian (or WSL):
//   sudo apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
/** Classes to compile against, and the resources that a theme and a manifest may name. */
const CLASSES = process.env.ANDROID_JAR || '/usr/lib/android-sdk/platforms/android-23/android.jar';
const FRAMEWORK = process.env.ANDROID_FRAMEWORK || '/usr/share/android-framework-res/framework-res.apk';
const MIN = '26'; // Android 8, the first one with icons that fit every launcher
const TARGET = '34';

const page = here('../release/index.html');
for (const f of [page, CLASSES, FRAMEWORK])
  if (!existsSync(f)) {
    console.error(`Missing: ${f}\n${f === page ? 'Run "npm run build" first.' : 'See the top of android/build.mjs for the packages to install.'}`);
    process.exit(1);
  }

const { version } = JSON.parse(readFileSync(here('../package.json'), 'utf8'));
const code = version.split('.').reduce((n, part) => n * 100 + Number(part), 0);
const work = mkdtempSync(join(tmpdir(), 'backyard-front-'));
const at = (...p) => join(work, ...p);
const run = (tool, ...args) => execFileSync(tool, args, { cwd: work, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const files = (dir, end) => readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(end)).map((f) => join(dir, f));

try {
  for (const d of ['assets', 'gen', 'classes', 'dex']) mkdirSync(at(d));
  cpSync(page, at('assets/index.html'));

  // Resources and manifest, with a class of their numbers for the Java code.
  run('aapt', 'package', '-f', '-m', '-J', at('gen'), '-M', here('AndroidManifest.xml'), '-S', here('res'), '-A', at('assets'), '-I', FRAMEWORK, '-F', at('app.apk'),
    '--min-sdk-version', MIN, '--target-sdk-version', TARGET, '--version-code', String(code), '--version-name', version);
  run('javac', '-nowarn', '-Xlint:-options', '-source', '8', '-target', '8', '-bootclasspath', CLASSES, '-d', at('classes'), ...files(here('src'), '.java'), ...files(at('gen'), '.java'));
  run('dalvik-exchange', '--dex', `--min-sdk-version=${MIN}`, `--output=${at('dex/classes.dex')}`, at('classes'));
  execFileSync('aapt', ['add', at('app.apk'), 'classes.dex'], { cwd: at('dex'), stdio: ['ignore', 'pipe', 'inherit'] });

  const apk = here('../release/backyard-front.apk');
  run('zipalign', '-f', '4', at('app.apk'), at('aligned.apk'));
  // A public test key, like the debug key of any Android project. It only lets
  // a new build install over an old one. An app for a store needs its own.
  run('apksigner', 'sign', '--ks', here('test-key.p12'), '--ks-pass', 'pass:android', '--ks-key-alias', 'test', '--out', apk, at('aligned.apk'));
  rmSync(apk + '.idsig', { force: true });
  console.log(`release/backyard-front.apk, version ${version} (${code}), ${(statSync(apk).size / 1e6).toFixed(1)} MB`);
} finally {
  rmSync(work, { recursive: true });
}
