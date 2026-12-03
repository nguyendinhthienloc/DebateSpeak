# Quickstart: FG-08 Fact-Checking
*Performed: Nguyễn Đình Thiên Lộc (24125093) | Reviewed: pending PR review | Edited: Nguyễn Đình Thiên Lộc (24125093)*

Target Feature: `008-fg08-fact-check`

## 1. Tests (no keys, no database)

```powershell
cd api/authify
./mvnw test -Dtest=FactCheck*
```

```powershell
cd web
npm run build
npm run lint
npx playwright test tests/fact-check.spec.ts
```

## 2. Demo with the offline fake

Leave `SEARCH_PROVIDER` and `LLM_PROVIDER` empty in `.env`. Start the stack (`docker compose up -d`, or the backend with `./mvnw spring-boot:run` and the web app with `npm run dev`).

1. Sign in as two users and debate in one room. Type a few turns with numbers, for example "Cars cause 40 percent of city air pollution." and "Everyone hates traffic."
2. End the debate. The wrap-up screen shows "Fact check" with a demo notice. Claims with numbers get a verdict and a demo source; "Everyone hates traffic." is Not verifiable.

## 3. Demo with real providers

In `.env` (never commit it):

```env
SEARCH_PROVIDER=tavily
SEARCH_API_KEY=<your Tavily key>
LLM_PROVIDER=gemini
LLM_API_KEY=<your Gemini API key>
LLM_MODEL=gemini-2.5-flash
```

Restart the backend and repeat step 2. The demo notice disappears and sources are real links. If a key is wrong or a provider times out, the panel says the check is unavailable and offers Try again.

## 4. API by hand

```powershell
curl.exe -X POST http://localhost:8000/api/v1/rooms/<room-id>/fact-check -H "Authorization: Bearer <access token>"
```
