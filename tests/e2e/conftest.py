import os
import pathlib

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service

BASE_URL = os.environ.get("BASE_URL", "http://localhost:30080").rstrip("/")
SHOTS = pathlib.Path(os.environ.get("REPORT_DIR", "reports")) / "screenshots"


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture
def driver():
    options = Options()
    options.binary_location = os.environ.get("CHROME_BIN", "/usr/bin/chromium")
    for arg in ("--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--window-size=1440,900", "--lang=en-US"):
        options.add_argument(arg)
    service = Service(os.environ.get("CHROMEDRIVER", "/usr/bin/chromedriver"))
    drv = webdriver.Chrome(service=service, options=options)
    drv.implicitly_wait(2)
    yield drv
    drv.quit()


@pytest.fixture
def shot(driver):
    """shot('03-expense-added') saves a screenshot into reports/screenshots for the project report."""
    SHOTS.mkdir(parents=True, exist_ok=True)

    def _take(name):
        driver.save_screenshot(str(SHOTS / f"{name}.png"))

    return _take
