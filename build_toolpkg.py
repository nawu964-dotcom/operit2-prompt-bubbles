#!/usr/bin/env python3
"""打包提示词气泡为 .toolpkg（zip，manifest 与 main.js 必须在归档根）。

本机没有 zip 命令，用 zipfile。出包前做文档一致性校验，
避免「市场登记版本 / 包内 manifest / 文档下载链接」三者打架
（1.0.3 就是因为市场 1.0.2 而包内 1.0.1 被审核打回）。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'plugins', 'packages', 'external', 'com.bluefish.prompt_bubbles')
OUT_DIR = os.path.join(ROOT, 'artifacts')

SKIP_DIRS = {'tools', 'repo', 'node_modules', '__pycache__', '.git', 'dist-test'}
SKIP_FILES = {'tsconfig.json', 'tsconfig.test.json', 'build_toolpkg.py'}
SKIP_EXT = {'.pyc', '.ts.map'}


def collect():
    rows = []
    for base, dirs, files in os.walk(SRC):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            if name.startswith('.') or name in SKIP_FILES:
                continue
            if os.path.splitext(name)[1] in SKIP_EXT:
                continue
            full = os.path.join(base, name)
            rel = os.path.relpath(full, SRC).replace(os.sep, '/')
            rows.append((full, rel))
    rows.sort(key=lambda row: row[1])
    return rows


def check_docs(manifest, version):
    """校验三处版本一致，不一致直接拒绝出包。"""
    errors = []

    # CHANGELOG 首段版本
    changelog = os.path.join(SRC, 'CHANGELOG.md')
    if os.path.exists(changelog):
        with open(changelog, encoding='utf-8') as handle:
            text = handle.read()
        found = re.findall(r'^##\s*\[?v?([0-9][0-9A-Za-z.\-]*)', text, re.M)
        if found and found[0].lstrip('v') != version:
            errors.append(
                'CHANGELOG.md 首段版本是 %s，而 manifest 是 %s' % (found[0], version)
            )
        elif not found:
            errors.append('CHANGELOG.md 找不到版本标题')
    else:
        errors.append('CHANGELOG.md 缺失')

    # README 内的 Release 下载链接版本
    readme = os.path.join(SRC, 'README.md')
    if os.path.exists(readme):
        with open(readme, encoding='utf-8') as handle:
            text = handle.read()
        links = re.findall(r'releases/download/v([0-9][0-9A-Za-z.\-]*)/', text)
        if not links:
            errors.append('README.md 里没有指到具体版本的 Release 下载链接')
        for link_version in set(links):
            if link_version != version:
                errors.append(
                    'README.md 下载链接版本是 %s，而 manifest 是 %s' % (link_version, version)
                )
        if 'AAswordman' in text:
            errors.append('README.md 仍指向旧仓库 AAswordman')
    else:
        errors.append('README.md 缺失')

    if errors:
        print('出包被拒绝，文档与版本不一致：')
        for item in errors:
            print('  - ' + item)
        return False
    print('文档一致性校验：通过（manifest / CHANGELOG / README 均为 %s）' % version)
    return True


def main():
    import zipfile

    manifest_path = os.path.join(SRC, 'manifest.json')
    with open(manifest_path, encoding='utf-8') as handle:
        manifest = json.load(handle)
    version = manifest.get('version', '0.0.0')
    package_id = manifest['toolpkg_id']

    if not check_docs(manifest, version):
        sys.exit(1)

    os.makedirs(OUT_DIR, exist_ok=True)
    target = os.path.join(OUT_DIR, '%s-%s.toolpkg' % (package_id, version))

    rows = collect()
    names = [rel for _, rel in rows]
    if 'manifest.json' not in names:
        sys.exit('manifest.json 必须在归档根目录')
    if manifest.get('main') not in names:
        sys.exit('main 入口文件缺失')
    for res in manifest.get('resources', []):
        if res.get('path') not in names:
            sys.exit('resources 声明的文件不存在: %s' % res.get('path'))

    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as archive:
        for full, rel in rows:
            archive.write(full, rel)

    with zipfile.ZipFile(target) as archive:
        listed = archive.namelist()
    print('产物:', target)
    print('大小: %d 字节' % os.path.getsize(target))
    print('条目: %d 个' % len(listed))
    for name in listed:
        print('  -', name)
    print('OK')


if __name__ == '__main__':
    main()