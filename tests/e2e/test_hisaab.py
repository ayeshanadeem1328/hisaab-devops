"""
End-to-end tests: a real browser drives the deployed app through all three tiers
(nginx/React -> Node API -> PostgreSQL) exactly like a user would.
"""
import json
import os
import time
import urllib.request

from selenium.common.exceptions import StaleElementReferenceException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait


def wait(driver, seconds=15):
    # React re-renders replace DOM nodes; retry instead of failing on a stale reference
    return WebDriverWait(driver, seconds, ignored_exceptions=[StaleElementReferenceException])


def by_id(driver, element_id):
    return wait(driver).until(EC.element_to_be_clickable((By.ID, element_id)))


def add_member(driver, name):
    field = by_id(driver, "member-name")
    field.clear()
    field.send_keys(name)
    by_id(driver, "add-member").click()
    wait(driver).until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=member-list]"), name))


def add_expense(driver, title, amount, paid_by, category="food"):
    by_id(driver, "expense-title").send_keys(title)
    by_id(driver, "expense-amount").send_keys(str(amount))
    Select(by_id(driver, "expense-paid-by")).select_by_visible_text(paid_by)
    Select(by_id(driver, "expense-category")).select_by_value(category)
    by_id(driver, "add-expense").click()
    wait(driver).until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=expense-table]"), title))


def test_api_is_healthy(base_url):
    with urllib.request.urlopen(f"{base_url}/api/health", timeout=10) as res:
        body = json.load(res)
    assert body == {"status": "ok", "db": "up"}


def test_home_page_loads_and_shows_build(driver, base_url, shot):
    driver.get(base_url)
    assert "Hisaab" in driver.title
    build = wait(driver).until(EC.visibility_of_element_located((By.CSS_SELECTOR, "[data-testid=build-info]")))
    expected = os.environ.get("BUILD_TAG")
    if expected:
        wait(driver).until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=build-info]"), expected))
    assert "served by" in build.text
    shot("01-home")


def test_full_khata_flow(driver, base_url, shot):
    group = f"Hunza Trip {int(time.time())}"
    driver.get(base_url)

    by_id(driver, "new-group-name").send_keys(group)
    by_id(driver, "create-group").click()
    wait(driver).until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=group-title]"), group))
    shot("02-khata-created")

    for person in ("Arooba", "Hira", "Zainab"):
        add_member(driver, person)
    shot("03-members-added")

    add_expense(driver, "Jeep fuel", 9000, "Arooba", "travel")
    add_expense(driver, "Chai at Attabad", 300, "Hira", "food")
    shot("04-expenses-added")

    total = driver.find_element(By.CSS_SELECTOR, "[data-testid=group-total]").text
    assert "9,300" in total

    rows = driver.find_elements(By.CSS_SELECTOR, "[data-testid=expense-row]")
    assert len(rows) == 2

    # each person owes 3,100. Arooba paid 9,000 -> gets 5,900 back; Hira paid 300 -> owes 2,800; Zainab owes 3,100
    settlements = [s.text for s in driver.find_elements(By.CSS_SELECTOR, "[data-testid=settlement]")]
    assert len(settlements) == 2
    joined = " | ".join(settlements)
    assert "Zainab" in joined and "3,100" in joined
    assert "Hira" in joined and "2,800" in joined
    shot("05-settle-up")


def test_duplicate_member_is_rejected(driver, base_url, shot):
    driver.get(base_url)
    group = f"Room 12 {int(time.time())}"
    by_id(driver, "new-group-name").send_keys(group)
    by_id(driver, "create-group").click()
    wait(driver).until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, "[data-testid=group-title]"), group))
    add_member(driver, "Arooba")

    by_id(driver, "member-name").send_keys("arooba")
    by_id(driver, "add-member").click()
    alert = wait(driver).until(EC.visibility_of_element_located((By.CSS_SELECTOR, "[role=alert]")))
    assert "already" in alert.text
    shot("06-validation")
