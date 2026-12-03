# CraftWeb agency site

## Backend APIs

The project inquiry form posts to `POST /api/inquiries`. The API validates submissions, applies a small per-IP rate limit and honeypot check, stores accepted inquiries in MongoDB, and returns a reference only after MongoDB confirms the insert. Audit follow-up requests are saved in the same `inquiries` collection through `POST /api/audit-requests`.

The free audit tool uses `POST /api/audits`, which calls Google's PageSpeed Insights v5 API and returns live mobile Lighthouse performance, accessibility, best-practices, SEO scores, and failed audit findings. Set `PAGESPEED_API_KEY` in `.env` for a higher Google API quota; the API can be used without a key at lower quotas. The follow-up form posts to `POST /api/audit-requests` and saves the request in the same lead database.

Configure `MONGODB_URI`, `MONGODB_DB`, and `ADMIN_TOKEN` in the ignored `.env` file. The local `.env` is configured for the `CraftWebStudios` database; change `MONGODB_DB` if you want a different database. Percent-encode special characters in the URI username or password (for example, `@` as `%40`). Use Node.js 20 or newer and install dependencies with `npm install`, then run the frontend and API in separate terminals:

```sh
npm run dev
npm run dev:api
```

Vite proxies `/api` to `http://127.0.0.1:3001` during development. The production Node server serves the built frontend and API from one origin. On Render, set the build command to `npm ci && npm run build` and the start command to `npm start`; Render supplies the `PORT` value, and its environment settings must include `MONGODB_URI`, `MONGODB_DB`, and `ADMIN_TOKEN`. MongoDB stores data outside the app container.

`GET /api/health` is a health check. To retrieve recent inquiries, set a strong `ADMIN_TOKEN` secret on the API and call `GET /api/admin/inquiries` with `Authorization: Bearer <token>`. The optional `limit` query parameter is capped at 500. Treat this token and database as sensitive customer data.

No email provider is configured, so the API stores inquiries and returns a reference but does not send confirmation or notification emails. Configure a mail provider before promising email delivery.
