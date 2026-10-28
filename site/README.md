# Aldha's Media Toolkit landing page

This is a dependency-free static landing page for the app. It is bilingual (Spanish and English), works on mobile screens, and does not use external images or analytics.

## Preview locally

From the repository root:

```sh
python3 -m http.server 8000 --directory site
```

Open `http://127.0.0.1:8000`. Stop the server with `Ctrl+C`.

The GitHub Pages workflow in `../.github/workflows/deploy-pages.yml` publishes changes from the stable branch when files under `site/` change. The download call to action points to the GitHub profile because a public installer has not passed release validation yet. Keep capability and platform statements aligned with `../README.md` and `../README.es.md`.
