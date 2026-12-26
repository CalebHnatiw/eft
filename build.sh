#!/bin/sh
# Cloudflare build: puts the site under dist/eft so it is served at calebhnatiw.com/eft/
set -e
rm -rf dist && mkdir -p dist/eft
for f in *; do case "$f" in dist|build.sh|wrangler.jsonc|worker.js|README.md|node_modules) ;; *) cp -r "$f" dist/eft/ ;; esac; done
