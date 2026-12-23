#!/usr/bin/env python3
"""Optional smoke test: run the real on-device model (Qwen2.5-0.5B) in headless Chromium.

This downloads ~786 MB (CPU q4 build) from huggingface.co on first use.
Usage: python3 e2e/ai_smoke.py http://127.0.0.1:4173 [timeout_seconds]
"""
from __future__ import annotations

import os
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173"
TIMEOUT = int(sys.argv[2]) if len(sys.argv) > 2 else 480
OUT = Path(__file__).resolve().parent / "screenshots"


def main() -> int:
    gpu_flags = ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-angle=swiftshader"]
    args = [] if os.environ.get("PW_GPU") == "0" else gpu_flags
    with sync_playwright() as p:
        browser = p.chromium.launch(args=args)
        ctx = browser.new_context(locale="en-US", viewport={"width": 1280, "height": 1000})
        page = ctx.new_page()
        logs: list[str] = []
        page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
        page.goto(BASE, wait_until="networkidle")
        has_gpu = page.evaluate("!!(navigator.gpu && navigator.gpu.requestAdapter)")
        print("navigator.gpu present:", has_gpu, flush=True)
        page.get_by_role("button", name="Parking permit (EN)").click()
        page.get_by_role("button", name="Explain in English", exact=True).click()

        start = time.time()
        last_line = ""
        while time.time() - start < TIMEOUT:
            page.wait_for_timeout(2000)
            elapsed = int(time.time() - start)
            if page.locator(".ai__error").count() > 0:
                print(f"[{elapsed}s] ERROR:", page.locator(".ai__error").inner_text()[:600], flush=True)
                page.screenshot(path=str(OUT / "05-ai-error.png"), full_page=True)
                print("\n".join(logs[-12:]))
                return 1
            if page.locator(".ai__output-label").count() > 0:
                label = page.locator(".ai__output-label").inner_text()
                out = page.locator(".ai__output").inner_text()
                if label != last_line or elapsed % 10 == 0:
                    print(f"[{elapsed}s] {label} | {out[:200]!r}", flush=True)
                    last_line = label
                if "Generated on your device" in label:
                    print("\n--- FINAL AI OUTPUT ---")
                    print(out)
                    print("-----------------------")
                    page.screenshot(path=str(OUT / "05-ai-generated.png"), full_page=True)
                    print("\n".join(logs[-6:]))
                    return 0 if len(out.strip()) > 30 else 1
            else:
                prog = page.locator(".ai__progress").inner_text() if page.locator(".ai__progress").count() else ""
                if elapsed % 6 == 0:
                    print(f"[{elapsed}s] loading… {prog.replace(chr(10), ' ')[:180]}", flush=True)
        print("TIMEOUT after", TIMEOUT, "s")
        print("\n".join(logs[-15:]))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
