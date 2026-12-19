#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const kind = process.argv[2] || 'patch';
if (!['patch', 'minor', 'major'].includes(kind)) {
  console.error('Uso: node scripts/bump-version.js [patch|minor|major]');
  process.exit(1);
}

const packagePath = path.join(root, 'package.json');
const lockPath = path.join(root, 'package-lock.json');
const gradlePath = path.join(root, 'android', 'app', 'build.gradle');
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const parts = pkg.version.split('.').map(Number);
if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part))) {
  throw new Error(`Versão semântica inválida em package.json: ${pkg.version}`);
}

if (kind === 'major') { parts[0] += 1; parts[1] = 0; parts[2] = 0; }
else if (kind === 'minor') { parts[1] += 1; parts[2] = 0; }
else parts[2] += 1;
const nextVersion = parts.join('.');

pkg.version = nextVersion;
fs.writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);

const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
lock.version = nextVersion;
if (lock.packages && lock.packages['']) lock.packages[''].version = nextVersion;
fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);

if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  if (!/versionCode\s+\d+/.test(gradle) || !/versionName\s+"[^"]+"/.test(gradle)) {
    throw new Error('Não encontrei versionCode/versionName em android/app/build.gradle.');
  }
  gradle = gradle.replace(/versionCode\s+(\d+)/, (_, current) => `versionCode ${Number(current) + 1}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);
  fs.writeFileSync(gradlePath, gradle);
} else {
  console.warn('Projeto Android ainda não criado; rode cap:add:android antes de gerar o APK.');
}

console.log(`Versão atualizada para ${nextVersion}${fs.existsSync(gradlePath) ? ' (Android versionCode incrementado)' : ''}.`);
