import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validatePackage } from '../scripts/pack-release.mjs';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const targets = (value: unknown): string[] => typeof value === 'string' ? [value.replace(/^\.\//u, '')]
  : value && typeof value === 'object' ? Object.values(value).flatMap(targets) : [];
const files = [manifest.main, manifest.types, ...targets(manifest.exports), 'cordis.patch.yml',
  'LICENSE', 'docs/CONTRIBUTOR-LICENSE.md', 'README.md', 'README.en.md', 'CHANGELOG.md', 'docs/TROUBLESHOOTING.md', 'docs/TECHNICAL.md', 'docs/RELEASING.md',
  'helper/dsh_remote_helper.py', 'helper/dsh_transfer.py', 'helper/dsh_terminal_state.py', 'helper/PROTOCOL.md'];

describe('release archive validation', () => {
  it('ships the current terms and preserves the MIT contributor notice', () => {
    expect(manifest.license).toBe('SEE LICENSE IN LICENSE');
    const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8');
    const notice = readFileSync(new URL('../docs/CONTRIBUTOR-LICENSE.md', import.meta.url), 'utf8');
    expect(license).toContain('SPDX-License-Identifier: LicenseRef-MITNC-1.0');
    expect(notice).toContain('Copyright (c) 2026 CrazyShout');
    expect(notice).toContain('Permission is hereby granted, free of charge');
    for (const missing of ['LICENSE', 'docs/CONTRIBUTOR-LICENSE.md']) {
      expect(() => validatePackage(manifest, files.filter(path => path !== missing))).toThrow('Missing release asset');
    }
  });

  it('rejects mismatched release versions and missing bundled helper extensions', () => {
    expect(() => validatePackage(manifest, files, '0.10.1')).toThrow('versions differ');
    for (const missing of ['helper/dsh_transfer.py', 'helper/dsh_terminal_state.py', 'lib/client.js']) {
      expect(() => validatePackage(manifest, files.filter(path => path !== missing))).toThrow('Missing release asset');
    }
    expect(() => validatePackage(manifest, files)).not.toThrow();
  });

  it('rejects a package requiring install-time compilation or containing a linked dependency tree', () => {
    expect(() => validatePackage({ ...manifest, scripts: { ...manifest.scripts, prepare: 'npm run build' } }, files)).toThrow('install lifecycle');
    expect(() => validatePackage(manifest, [...files, 'node_modules/private-package/index.js'])).toThrow();
  });
});
