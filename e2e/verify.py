#!/usr/bin/env python3
"""End-to-end verification of the Plainly MVP with Playwright (Chromium).

Usage: python3 e2e/verify.py http://127.0.0.1:4173
Saves screenshots into e2e/screenshots/ and exits non-zero on the first failed check.
"""
from __future__ import annotations

import os
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173"
OUT = Path(__file__).resolve().parent / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)

CHECKS: list[str] = []


def ok(name: str) -> None:
    CHECKS.append(name)
    print(f"  ✓ {name}")


def main() -> int:
    console_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ------------------------------------------------------------------ #
        # 1) Korean desktop session
        # ------------------------------------------------------------------ #
        ctx = browser.new_context(locale="ko-KR", viewport={"width": 1440, "height": 950})
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
        page = ctx.new_page()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: console_errors.append(f"pageerror: {e}"))

        print("Korean desktop")
        page.goto(BASE, wait_until="networkidle")
        expect(page.locator(".result__title")).to_contain_text("지역건강보험료 납부 안내문", timeout=10000)
        ok("auto-previews the first sample on first visit")
        expect(page.locator(".fact--deadline .fact__value")).to_contain_text("2026년 12월 31일 (목)")
        ok("deadline card shows 2026년 12월 31일 (목)")
        expect(page.locator(".fact--amount .fact__value")).to_contain_text("148,320원")
        ok("amount card shows 148,320원")
        expect(page.locator(".doc-chip").first).to_contain_text("영수증")
        ok("document chip found (영수증)")
        expect(page.locator(".todo-list li")).to_have_count(5)
        ok("checklist has 5 items (3 generated + 2 from the notice)")
        assert page.locator(".source__text .hl").count() >= 5, "expected highlighted evidence spans"
        ok("source text has highlighted evidence spans")
        expect(page.locator(".net-meter")).to_contain_text("0건")
        ok("network meter reports 0 off-site requests before any AI use")
        expect(page.locator(".dday__num")).to_contain_text("D-12")
        ok("D-day badge shows D-12")
        page.screenshot(path=str(OUT / "01-ko-desktop.png"), full_page=True)

        # appointment sample
        page.get_by_role("button", name="건강검진 예약").click()
        expect(page.locator(".result__title")).to_contain_text("2027년 건강검진 예약 안내")
        expect(page.locator(".fact--deadline .fact__value")).to_contain_text("2027년 1월 14일 (목)")
        expect(page.locator(".fact--deadline .fact__value")).to_contain_text("오전 9시 30분")
        expect(page.locator(".doc-chip")).to_have_count(2)
        ok("appointment sample: date, 09:30 time and two documents")

        # fine sample
        page.get_by_role("button", name="과태료 부과 통지").click()
        expect(page.locator(".result__title")).to_contain_text("과태료 부과 통지서")
        assert page.locator(".risk-chip").count() >= 3, "expected risk chips for the fine notice"
        ok("fine sample: risk chips (과태료/가산금/기한)")

        # custom text + analyze
        page.locator("#notice-text").fill(
            "동네 도서관 안내\n\n여름 독서교실 신청을 2027년 1월 3일(일)까지 받습니다.\n신청서와 신분증을 도서관 1층에 제출하세요.\n문의: 02-0000-0000\n"
        )
        page.get_by_role("button", name="안내문 분석하기").click()
        expect(page.locator(".result__title")).to_contain_text("동네 도서관 안내")
        expect(page.locator(".fact--deadline .fact__value")).to_contain_text("2027년 1월 3일 (일)")
        ok("custom notice analysed: deadline 2027-01-03")
        expect(page.locator(".history__item")).to_have_count(1)
        ok("custom notice saved to device history (samples are not saved)")

        # evidence link opens the source and pulses
        page.locator(".fact--deadline .evidence-btn").click()
        expect(page.locator("details.source")).to_have_attribute("open", "")
        expect(page.locator(".hl.is-pulse")).to_have_count(1)
        ok("‘근거 보기’ opens the source text and pulses the matching span")

        # checklist tick persists across reload
        first_todo = page.locator(".todo-list li").first
        first_todo.locator("input[type=checkbox]").check(force=True)
        expect(first_todo).to_have_class("is-done")
        ok("checklist item can be ticked")

        # .ics download
        with page.expect_download() as dl_info:
            page.get_by_role("button", name="캘린더에 추가 (.ics)").click()
        download = dl_info.value
        ics_path = OUT / "downloaded.ics"
        download.save_as(str(ics_path))
        ics_text = ics_path.read_text("utf-8")
        assert "BEGIN:VCALENDAR" in ics_text and "DTSTART;VALUE=DATE:20270103" in ics_text, ics_text[:400]
        assert "BEGIN:VALARM" in ics_text and "TRIGGER:-P1D" in ics_text
        assert download.suggested_filename == "plainly-20270103.ics"
        ok(f"calendar download: {download.suggested_filename} with all-day event + reminder")

        # copy summary
        page.get_by_role("button", name="요약 복사").click()
        page.wait_for_timeout(300)
        clip = page.evaluate("navigator.clipboard.readText()")
        assert "동네 도서관 안내" in clip and "[x] 1." in clip, clip[:300]
        ok("“요약 복사” copies the summary with ticked state")

        # share link round-trip
        page.get_by_role("button", name="가족에게 링크로 보내기").click()
        page.wait_for_timeout(500)
        share_url = page.evaluate("navigator.clipboard.readText()")
        assert "#doc=" in share_url, share_url[:120]
        assert "동네 도서관 안내" not in share_url, "document text must be inside the compressed fragment, not plain"
        ok(f"share link built ({len(share_url)} chars, document is inside #doc=)")

        page.reload(wait_until="networkidle")
        expect(page.locator(".result__title")).to_contain_text("동네 도서관 안내")
        expect(page.locator(".todo-list li").first).to_have_class("is-done")
        ok("reload restores the latest analysis and ticked state from localStorage")

        shared = ctx.new_page()
        shared.goto(share_url, wait_until="networkidle")
        expect(shared.locator(".result__title")).to_contain_text("동네 도서관 안내")
        expect(shared.locator(".fact--deadline .fact__value")).to_contain_text("2027년 1월 3일 (일)")
        ok("opening the share link in a new tab reproduces the analysis")
        shared.close()

        # empty input validation
        page.get_by_role("button", name="지우기", exact=True).click()
        expect(page.locator(".result--empty")).to_be_visible()
        assert page.get_by_role("button", name="안내문 분석하기").is_disabled()
        ok("clear resets the result; analyze is disabled on empty input")

        # mobile overflow check will be done in its own context
        ctx.close()

        # ------------------------------------------------------------------ #
        # 2) English session + AI error path
        # ------------------------------------------------------------------ #
        print("English desktop + AI offline path")
        ctx_en = browser.new_context(locale="en-US", viewport={"width": 1440, "height": 950})
        ctx_en.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
        page_en = ctx_en.new_page()
        page_en.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page_en.on("pageerror", lambda e: console_errors.append(f"pageerror: {e}"))
        page_en.goto(BASE, wait_until="networkidle")
        expect(page_en.locator(".hero__title")).to_contain_text("Official letters")
        expect(page_en.locator(".gist__text")).to_contain_text("₩148,320")
        ok("English UI by default for en-US locale; gist shows ₩148,320")
        expect(page_en.locator("#composer-title")).to_have_text("Paste a notice")
        ok("English labels")

        page_en.get_by_role("button", name="Parking permit (EN)").click()
        expect(page_en.locator(".result__title")).to_contain_text("Residential Parking Permit Renewal Notice")
        expect(page_en.locator(".fact--deadline .fact__value")).to_contain_text("Fri, Jan 15, 2027")
        expect(page_en.locator(".fact--amount .fact__value")).to_contain_text("$45")
        expect(page_en.locator(".doc-chip")).to_have_count(3)
        expect(page_en.locator(".result__sender")).to_contain_text("City of Maplewood")
        ok("English sample: title, sender, deadline Jan 15 2027, $45, 3 documents")
        page_en.screenshot(path=str(OUT / "02-en-desktop.png"), full_page=True)

        # AI path with the model hosts blocked → must fail gracefully
        page_en.route("**/*huggingface*/**", lambda route: route.abort())
        page_en.route("**/*huggingface.co/**", lambda route: route.abort())
        page_en.route("**/*jsdelivr.net/**", lambda route: route.abort())
        page_en.get_by_role("button", name="Explain in English", exact=True).click()
        expect(page_en.locator(".ai__error")).to_be_visible(timeout=45000)
        ok("AI model download blocked → graceful error panel (no crash)")
        page_en.screenshot(path=str(OUT / "03-en-ai-error.png"), full_page=True)
        # after the failed fetch the network meter should mention external requests (model files only)
        expect(page_en.locator(".net-meter")).to_be_visible()
        ctx_en.close()

        # ------------------------------------------------------------------ #
        # 3) Korean mobile viewport
        # ------------------------------------------------------------------ #
        print("Korean mobile")
        ctx_m = browser.new_context(locale="ko-KR", viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page_m = ctx_m.new_page()
        page_m.on("pageerror", lambda e: console_errors.append(f"pageerror: {e}"))
        page_m.goto(BASE, wait_until="networkidle")
        expect(page_m.locator(".result__title")).to_contain_text("지역건강보험료 납부 안내문")
        overflow = page_m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        assert overflow <= 1, f"horizontal overflow on mobile: {overflow}px"
        ok("no horizontal overflow at 390px width")
        page_m.screenshot(path=str(OUT / "04-ko-mobile.png"), full_page=True)
        ctx_m.close()

        browser.close()

    relevant_errors = [
        e
        for e in console_errors
        if "huggingface" not in e.lower()
        and "jsdelivr" not in e.lower()
        and "failed to fetch" not in e.lower()
        and "net::err_failed" not in e.lower()
        and "err_blocked_by_client" not in e.lower()
        and "onnxruntime" not in e.lower()
    ]
    if relevant_errors:
        print("\nConsole errors:")
        for e in relevant_errors:
            print("  !", e)
        return 1
    print(f"\nALL {len(CHECKS)} CHECKS PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
