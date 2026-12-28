"""Run python tests/hci_smoke.py PORT with Playwright Chromium.
Use a local static preview or a disposable FastAPI database with fresh guests.
This test creates demo records and changes guest settings.
"""
import os
import sys
import time

from playwright.sync_api import expect, sync_playwright


def smoke(browser, port):
    context = browser.new_context()
    context.set_default_timeout(6000)
    context.add_init_script("""window.Notification = class {
        static permission = localStorage.permission || 'default'
        static async requestPermission() {
            this.permission = localStorage.permission = 'granted'
            return 'granted'
        }
        constructor() { window.sent = true }
    }""")
    url = f'http://localhost:{port}/studywell/#/'
    page = context.new_page()

    def element(name):
        return page.get_by_test_id(name)

    def click(name):
        element(name).click()

    page.goto(url)
    click('btn-trigger-reminder-now')
    click('reminder-snooze')
    element('snooze-countdown').wait_for()
    expect(element('focus-clock')).to_have_count(0)
    page.reload()
    element('snooze-countdown').wait_for()
    click('mode-btn-normal')
    element('btn-start-focus').wait_for()
    click('mode-btn-demo')
    element('snooze-countdown').wait_for()
    page.get_by_text('取消延后', exact=True).click()
    page.reload()
    element('btn-start-focus').wait_for()
    click('btn-trigger-reminder-now')
    click('reminder-snooze')
    element('snooze-countdown').wait_for()
    page.close()
    time.sleep(5.2)
    page = context.new_page()
    page.goto(url)
    element('reminder-snoozed-badge').wait_for()
    page.reload()
    element('btn-start-focus').wait_for()
    click('nav-link-settings')
    expect(element('toggle-sound-enabled')).to_have_attribute('aria-pressed', 'false')
    assert not page.evaluate('localStorage.permission')
    click('toggle-notifications')
    click('toggle-reminder-enabled')
    click('toggle-sound-enabled')
    expect(element('toggle-sound-enabled')).to_have_attribute('aria-pressed', 'true')
    page.get_by_text('海蓝', exact=True).click()
    page.get_by_text('深色', exact=True).click()
    page.reload()
    expect(element('toggle-sound-enabled')).to_have_attribute('aria-pressed', 'true')
    expect(element('toggle-notifications')).to_have_attribute('aria-pressed', 'true')
    expect(element('toggle-reminder-enabled')).to_have_attribute('aria-pressed', 'false')
    expect(page.locator('html')).to_have_attribute('data-accent', 'blue')
    expect(page.locator('html')).to_have_attribute('data-tone', 'dark')
    click('nav-link-focus')
    click('btn-trigger-reminder-now')
    page.wait_for_function('window.sent')
    expect(element('gentle-reminder-card')).to_have_count(0)
    click('nav-link-exercises')
    expect(element('pose')).to_have_count(6)
    click('quiet-only')
    expect(element('pose')).to_have_count(5)
    element('btn-start-exercise-card').first.click()
    page.get_by_text('暂停跟练', exact=True).click()
    expect(element('exercise-guide-modal').get_by_test_id('pose')).to_have_count(1)
    clock = element('exercise-countdown-clock')
    paused = clock.inner_text()
    page.wait_for_timeout(1200)
    expect(clock).to_have_text(paused)
    page.get_by_text('继续倒计时', exact=True).click()
    expect(clock).not_to_have_text(paused)
    context.close()
    print('PASS', port)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        smoke(browser, int(sys.argv[1]))
        browser.close()
