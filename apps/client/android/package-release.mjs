import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 只在本地打包。发布时使用同一个已签名 APK，镜像地址指向完全相同的字节。
const [key, passwordFile, notes] = process.argv.slice(2);
const mirrors = key === '--sources' ? process.argv.slice(3) : [];
if (key === '--sources' ? !mirrors.length : (!key || !passwordFile || !notes?.trim() || process.argv.length !== 5)) {
  throw new Error('Usage: node android/package-release.mjs KEYSTORE PASSWORD_FILE NOTES or --sources NAME=https://… …');
}
const sources = mirrors.map((entry) => {
  const separator = entry.indexOf('=');
  if (separator < 1) throw new Error('Expected NAME=https://…');
  const name = entry.slice(0, separator).trim();
  const url = new URL(entry.slice(separator + 1));
  if (!name || url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid download source');
  return { name, url: url.href };
});
const input = resolve(import.meta.dirname, '../build/app/outputs/apk/release');
const output = resolve(import.meta.dirname, '../../../output/android');
const tools = resolve(process.env.ANDROID_HOME, 'build-tools/36.0.0');
const meta = JSON.parse(readFileSync(resolve(input, 'output-metadata.json'), 'utf8'));
if (meta.variantName !== 'release' || meta.applicationId !== 'top.yixiaojiu.bugu_tunes' || meta.elements.length !== 1) {
  throw new Error('Expected a single Bugu Tunes release build');
}
const [{ versionCode, versionName, outputFile }] = meta.elements;
const apk = resolve(output, `bugu-tunes-${versionName}-${versionCode}-arm64.apk`);
const signer = resolve(tools,'apksigner');
const info = execFileSync(resolve(tools,'aapt'),['dump','badging',resolve(input,outputFile)],{encoding:'utf8'});
if (!info.includes("native-code: 'arm64-v8a'") || !info.includes(`versionCode='${versionCode}' versionName='${versionName}'`)) {
  throw new Error('Verify APK version and ABI');
}
mkdirSync(output,{recursive:true});
if (!sources.length) execFileSync(signer,['sign','--ks',key,'--ks-key-alias','bugu-tunes','--ks-pass','file:'+passwordFile,
  '--v4-signing-enabled','false','--out',apk,resolve(input,outputFile)],{stdio:'inherit'});
execFileSync(signer,['verify','--print-certs',apk],{stdio:'inherit'});
const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex');
const manifest = sources.length
  ? JSON.parse(readFileSync(resolve(output,'version.draft.json'),'utf8'))
  : {android:{versionCode,versionName,notes,sha256,sources}};
if (manifest.android.sha256 !== sha256 || manifest.android.versionCode !== versionCode ||
    manifest.android.versionName !== versionName) throw new Error('APK and draft mismatch');
manifest.android.sources = sources;
const file = resolve(output, sources.length ? 'version.json' : 'version.draft.json');
writeFileSync(file, JSON.stringify(manifest,null,2)+'\n');
console.log(apk,sha256,file);
