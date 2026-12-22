# Interactive GitHub Pages edition

The public demo uses the same React views as the Python-backed local edition. Vite mode pages loads an in-browser computation adapter. Its only network dependencies are static files served from the site. The normal Vite build keeps its FastAPI integration and full CSV import capabilities.

## Reproduce the deployment

With the Python development dependencies and Node.js 24 installed, run these commands from the repository root.

~~~sh
python -m backend.pages
cd frontend
npm ci
npm run build:pages
cd ..
mkdir -p /tmp/optima-preview/optima
cp -R frontend/pages-dist/. /tmp/optima-preview/optima/
python -m http.server 8040 --bind 127.0.0.1 --directory /tmp/optima-preview
~~~

In another shell run the browser workflow after installing Playwright's Chromium.

~~~sh
TEST_PAGES=1 OPTIMA_URL=http://127.0.0.1:8040/optima/ python tests/browser.py
~~~

The Pages workflow runs on pull requests and pushes to main. Only a successful build from main is eligible for publication. The publish job has separate, restricted permissions. The live URL is [https://onethreeye13.github.io/optima/](https://onethreeye13.github.io/optima/). Forks with another repository name should update the Vite base and preview subpath.

## Model boundaries

- Only the two synthetic histories in data/demo.json enter the build. Each available model's daily predictions and holdout errors come from the Python forecast engine. The demo does not train on visitor inputs.
- The schedule uses a binary mixed-integer program in a dedicated worker. It checks coverage, qualifications, locks, availability, rest and weekly bounds after rounding. The demo only displays solutions with optimal solver status, subject to a 0.1% relative gap. It may return a different equally good schedule from SciPy.
- The browser simulates exponential interarrivals, with a fixed seed and common arrival and service draws across crew sizes. The Python simulation uses conditional uniform arrival times and NumPy. Analytical results match under the same assumptions. Sample estimates can differ between implementations.
- The browser inventory model uses a numerical normal CDF approximation and bisection. The scenario engine receives the same 2,000 seeded standard normal draws as the Python version. Tiny rounding differences are possible.
- Edits use a separate browser storage key. They are not uploaded to Optima. GitHub Pages handles ordinary hosting requests for assets. Avoid personal and business data on the public site. No sign-in, analytics service or hosted API is required.

See [the methodology](methods.md) for equations and [third-party notices](../THIRD_PARTY_NOTICES.txt) for bundled components.
