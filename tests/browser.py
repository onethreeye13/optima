"""Run against a built local instance with python tests/browser.py."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_PATH") or None)
    page = browser.new_page(viewport={"width": 1440, "height": 980})
    errors = []
    static = os.getenv("TEST_PAGES") == "1"
    if static:
        page.on(
            "request",
            lambda r: (
                errors.append(r.url) if "/api/" in r.url or r.method != "GET" else None
            ),
        )
        page.on("console", lambda m: print(m.text) if m.type == "error" else None)
        page.on(
            "response",
            lambda r: (
                errors.append(str(r.status) + " " + r.url) if r.status >= 400 else None
            ),
        )

    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.set_default_timeout(30000)

    def ready():
        page.locator(".app[aria-busy=false]").wait_for()
        page.locator(".toast.error").wait_for(state="hidden", timeout=1500)

    def btn(x):
        return page.get_by_role("button", name=x, exact=True)

    def nav(x):
        page.locator("nav button").filter(has_text=x).click()
        ready()

    def shot(x):
        if os.getenv("CAPTURE"):
            page.evaluate("document.fonts.ready")
            page.locator(".toast").wait_for(state="hidden")
            page.wait_for_timeout(350)
            page.screenshot(path=str(root / "docs" / f"{x}.png"), full_page=True)

    page.goto(os.getenv("OPTIMA_URL", "http://127.0.0.1:8000"))
    ready()
    expect(page.locator("h1")).to_have_text("Operations overview")
    shot("overview")
    page.get_by_label("Reporting period").select_option("1")
    expect(page.locator(".kpi").first).to_contain_text("347")
    with page.expect_download() as report:
        btn("Weekly report").click()
    assert "Executive summary" in report.value.path().read_text(encoding="utf-8")
    nav("Demand forecast")
    expect(page.locator("table").first).to_contain_text("Seasonal naive")
    page.get_by_role("combobox", name="Model").select_option("Naive")
    ready()
    expect(page.locator("table").last.locator("tbody tr").first).to_contain_text("347")
    page.get_by_role("combobox", name="Model").select_option("Auto")
    ready()
    page.get_by_label("Forecast days").select_option("30")
    expect(page.locator("table").last.locator("tbody tr")).to_have_count(30)
    nav("Workforce")
    expect(btn("Export CSV")).to_be_visible()
    shot("workforce")
    page.locator(".blocks button").first.click()
    ready()
    expect(page.get_by_text("No verified schedule")).to_be_visible()
    btn("Clear 1 locks").click()
    ready()
    expect(btn("Export CSV")).to_be_visible()
    btn("Team").click()
    btn("Edit").first.click()
    page.get_by_label("Name or alias").fill("Delta")
    btn("Save employee").click()
    ready()
    expect(page.locator("tbody")).to_contain_text("Delta")
    nav("Queue simulator")
    expect(page.locator("tbody tr").nth(2)).to_be_visible()
    page.get_by_label("Stations").fill("4")
    btn("Run simulation").click()
    expect(page.get_by_text("4 stations · utilization")).to_be_visible()
    btn("Apply service settings").click()
    ready()
    nav("Overview")
    expect(page.locator(".pairs")).to_contain_text("0.7 min")
    nav("Queue simulator")
    expect(page.locator("tbody tr").first).to_be_visible()
    page.get_by_label("Arrivals / hour").fill("60")
    page.get_by_label("Service distribution").select_option("Fixed")
    btn("Run simulation").click()
    expect(page.get_by_text("60 arrivals/h", exact=False)).to_be_visible()
    expect(page.locator("tbody")).to_contain_text("Unstable")
    nav("Inventory")
    btn("Edit").first.click()
    page.get_by_label("On hand").fill("1234")
    btn("Save SKU").click()
    ready()
    expect(page.locator("table").first).to_contain_text("1,234")
    nav("Process analysis")
    btn("Stage").click()
    page.get_by_label("Stage name").fill("Review")
    page.get_by_label("Minutes per job").fill("5")
    btn("Save stage").click()
    ready()
    expect(page.locator(".stats")).to_contain_text("12.0/h")
    nav("Scenario lab")
    btn("Save & compare").click()
    ready()
    expect(page.locator("table")).to_contain_text("Morning rush")
    page.reload()
    ready()
    nav("Scenario lab")
    expect(page.locator("table")).to_contain_text("Morning rush")
    nav("Decision assistant")
    expect(page.locator(".action").first).to_be_visible()
    nav("Reports")
    expect(page.locator("pre")).to_contain_text("Morning rush")
    nav("Settings")
    if static:
        expect(page.locator("input[type=file]")).to_have_count(0)
        expect(page.get_by_text("Demo data & privacy")).to_be_visible()
    else:
        source = page.locator("input[type=file]").first
        source.set_input_files(str(root / "data/template.csv"))
        expect(page.get_by_role("alert")).to_contain_text("28")
        source.set_input_files(str(root / "data/days-2.csv"))
        ready()
        expect(page.locator(".badge")).to_contain_text("Imported history")
        page.locator("input[type=file]").last.set_input_files(
            str(root / "data/team-2.csv")
        )
        ready()
        nav("Workforce")
        expect(page.locator("table")).to_contain_text("Jean")
        nav("Settings")
    btn("Reset all demo data").click()
    ready()
    expect(page.locator(".badge")).to_contain_text("Demo data")
    page.get_by_label("Location or department").select_option("1")
    ready()
    nav("Overview")
    expect(page.locator(".heading")).to_contain_text("Harbourfront")
    page.set_viewport_size({"width": 390, "height": 844})
    for name in [
        "Workforce",
        "Queue simulator",
        "Inventory",
        "Process analysis",
        "Scenario lab",
        "Decision assistant",
        "Reports",
        "Settings",
        "Demand forecast",
        "Overview",
    ]:
        btn("Open navigation").click()
        nav(name)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), name
    assert not errors, errors
    print("Browser workflow passed, including all ten mobile routes.")
    browser.close()
