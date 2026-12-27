#!/usr/bin/env python3
"""Collect the photo engine (background removal and face finder) for build_pwa.py --photo-engine.
Everything comes from pinned, checked downloads and is served from the Folio site itself.
Usage: tools/photo_engine.py OUT"""
import hashlib, io, sys, tarfile, urllib.request
from pathlib import Path
NPM = 'https://registry.npmjs.org/'
SOURCES = {
 NPM + 'onnxruntime-web/-/onnxruntime-web-1.20.1.tgz': ('0a38facf0672dfaaeaf352e8a9f44533732b60b4af93b9dd507fe7c2d2be437b', {'package/dist/ort.wasm.min.mjs': 'ort.wasm.min.mjs', 'package/dist/ort-wasm-simd-threaded.mjs': 'ort-wasm-simd-threaded.mjs', 'package/dist/ort-wasm-simd-threaded.wasm': 'ort-wasm-simd-threaded.wasm'}),
 NPM + '@mediapipe/tasks-vision/-/tasks-vision-0.10.18.tgz': ('d283ade293c9a3eb86afd362ac2558d3efc25e0d43ca1f5f32a04d80dbe36776', {'package/vision_bundle.mjs': 'vision_bundle.mjs', 'package/wasm/vision_wasm_internal.js': 'vision_wasm_internal.js', 'package/wasm/vision_wasm_internal.wasm': 'vision_wasm_internal.wasm'}),
 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task': ('64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff', 'face_landmarker.task'),
 'https://raw.githubusercontent.com/bhoglu050622/idphotokit/e5133c5942fd6fedc9e4dd43b62b71cc1fc98302/public/models/modnet.onnx': ('25f165da9bfd30830a575f1f0490f1acd995975cb349bc02f3d79332e1fe5cf6', 'modnet.onnx'),
}
NOTICE = '''Photo engine used by Folio. All parts run on the device; nothing is sent anywhere.
- ONNX Runtime Web 1.20.1, Copyright (c) Microsoft Corporation, MIT License, https://github.com/microsoft/onnxruntime
- MediaPipe Tasks Vision 0.10.18 and the Face Landmarker model, Copyright The MediaPipe Authors, Apache License 2.0, https://github.com/google-ai-edge/mediapipe
- MODNet portrait matting model, Copyright Zhanghan Ke et al., Apache License 2.0, https://github.com/ZHKKKe/MODNet (fp16 ONNX file as distributed by https://github.com/bhoglu050622/idphotokit)
MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
Apache License 2.0: see APACHE-2.0.txt
'''
out = Path(sys.argv[1])
if out.exists(): raise SystemExit('Choose a new folder: ' + str(out))
out.mkdir(parents=True)
def get(url): return urllib.request.urlopen(url, timeout=120).read()
for url, (sha, wanted) in SOURCES.items():
    data = get(url); found = hashlib.sha256(data).hexdigest()
    if found != sha: raise SystemExit(f'{url}: checksum {found} is not the expected one')
    if isinstance(wanted, str): (out / wanted).write_bytes(data); continue
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for name, target in wanted.items(): (out / target).write_bytes(tar.extractfile(name).read())
(out / 'NOTICE.txt').write_text(NOTICE)
(out / 'APACHE-2.0.txt').write_bytes((Path(__file__).parent / 'APACHE-2.0.txt').read_bytes())
print('Photo engine MiB:', round(sum(f.stat().st_size for f in out.iterdir()) / 2**20, 1))
