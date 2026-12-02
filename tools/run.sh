#!/bin/bash
# usage: tools/run.sh cls variant eq out [scale] [only]
cd "$(dirname "$0")/.."
npx esbuild tools/preview.ts --bundle --platform=node --format=esm --loader:.png=dataurl --external:@napi-rs/canvas --outfile=tools/.preview.mjs --log-level=error --banner:js="import {createRequire} from 'module';const require=createRequire(import.meta.url);" && node tools/.preview.mjs "$@"
