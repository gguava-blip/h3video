#!/usr/bin/env python3
"""从 fanqienovel reader 页 __INITIAL_STATE__ 取章 + PUA 字体位图解码。
依赖：临时 clone fanqie-novel-downloader 到 /tmp/fanqie-dl + venv (.venv-fanqie)
用法：.venv-fanqie/bin/python scripts/fanqie-decode-chapter.py CHAPTER_ID OUT_PATH_OR_DIR
"""
import json
import os
import re
import sys
import tempfile
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
DL = Path(os.environ.get("FANQIE_DL_DIR", str(Path.home() / ".cache" / "fanqie-dl")))
sys.path.insert(0, str(DL))
import downloader as fq  # type: ignore


def decode_chapter(chapter_id: str, out_dir: Path) -> Path:
    html = requests.get(
        f"https://fanqienovel.com/reader/{chapter_id}", headers=fq.HEADERS
    ).text
    start = html.find("window.__INITIAL_STATE__=")
    if start < 0:
        raise RuntimeError("no __INITIAL_STATE__")
    j = html[start + 25 :]
    depth = 0
    end = 0
    for i, ch in enumerate(j):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    state = json.loads(j[:end])
    cd = state["reader"]["chapterData"]
    soup = fq.BeautifulSoup(cd["content"], "lxml")
    raw = soup.get_text()
    pua = sorted(set(c for c in raw if 0xE000 <= ord(c) <= 0xF8FF))
    font_url = re.search(
        r"url\((https:[^)]+woff2)", state["common"]["css"]
    ).group(1)
    tf = tempfile.NamedTemporaryFile(suffix=".woff2", delete=False)
    tf.write(requests.get(font_url, headers=fq.HEADERS).content)
    tf.close()
    ref = fq.download_reference_font()
    cache = fq.build_ref_cache(ref)
    mapping, matched, total = fq.decode_pua_chars(pua, tf.name, cache)
    os.unlink(tf.name)
    paras = []
    for p in soup.find_all("p"):
        line = "".join(mapping.get(ch, ch) for ch in p.get_text())
        line = fq.postprocess_text(line.strip())
        if line:
            paras.append(line)
    body = "\n\n".join(paras)
    # out may be a directory or a file path
    if out_dir.suffix.lower() == ".md":
        out_dir.parent.mkdir(parents=True, exist_ok=True)
        path = out_dir
    else:
        out_dir.mkdir(parents=True, exist_ok=True)
        path = out_dir / "ch01-from-html-decoded.md"
    path.write_text(
        f"# {cd['title']}\n\n"
        f"> PUA 解码 {matched}/{total} · itemId={chapter_id}\n\n{body}",
        encoding="utf-8",
    )
    print(f"decode {matched}/{total} → {path}")
    return path


if __name__ == "__main__":
    cid = sys.argv[1] if len(sys.argv) > 1 else "7410239839955583513"
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "assets/fanqie-voice-hall/ch01"
    decode_chapter(cid, out)
