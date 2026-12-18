# Selenium test runner: headless Chromium + matching chromedriver from Debian,
# so browser and driver versions can never drift apart.
FROM python:3.12-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium chromium-driver fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /e2e
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY test_hisaab.py conftest.py ./

ENV HOME=/tmp CHROME_BIN=/usr/bin/chromium CHROMEDRIVER=/usr/bin/chromedriver \
    BASE_URL=http://localhost:30080 REPORT_DIR=/reports
CMD ["pytest", "-v", "--junitxml=/reports/junit-e2e.xml", "-p", "no:cacheprovider"]
