# Claude 101 - Course Materials

Static GitHub Pages site with presentations and materials for each lecture.

To add a lecture: put files in `lectures/l<N>/` and add a `<section>` in `index.html`.

## Polls and text questions

Add to any section of `index.html`:

```html
<div class="poll" data-question="my-poll-id" data-options="Yes|No|Not sure">Question text?</div>
<div class="ask" data-question="my-text-id">Question text?</div>
```

Question ids: lowercase letters, digits and dashes; use a new id for each new question.
Read answers at `admin.html` with the admin key (`CLAUDE101_ADMIN_KEY` in the local `.env`, not committed).

Answers are stored by a Cloudflare Worker + D1 database (`worker/`). To redeploy it:

```bash
cd worker
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npx wrangler@4 deploy
```
