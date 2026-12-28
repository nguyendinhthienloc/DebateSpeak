# Quickstart & Verification Guide: FG-03 Room Management
*Performed: Nguyễn Anh Khoa (24125058) | Reviewed: Trần Lê Anh Tuấn (24125107) | Edited: Nguyễn Anh Khoa (24125058)*

Target Feature: `006-fg03-rooms`

---

## 1. Prerequisites & Environment Setup

Start local dependencies (PostgreSQL 16 & Redis 7):

```powershell
docker compose up -d db redis
```

Ensure environment variables in `.env` match:
```env
DATABASE_URL=jdbc:postgresql://localhost:5432/debatespeak
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

---

## 2. Running Backend & Frontend

### Terminal 1: Backend API (Spring Boot)
```powershell
cd api/authify
./mvnw spring-boot:run
```
*Backend runs at `http://localhost:8000`.*

### Terminal 2: Frontend Web App (React)
```powershell
cd web
npm run dev
```
*Frontend runs at `http://localhost:5173`.*

---

## 3. Verification Walkthrough (Two Browsers)

1. **Host Setup (Browser 1 - Chrome)**:
   - Sign in as `user1@example.com`.
   - Click **Set up room** $\rightarrow$ choose a motion from the list $\rightarrow$ choose **For** $\rightarrow$ **Create room**.
   - Note the 8-character invite code displayed (e.g., `ABCD2345`).
2. **Guest Join (Browser 2 - Firefox / Incognito)**:
   - Sign in as `user2@example.com`.
   - Under **Join with code**, enter the code $\rightarrow$ **Join** $\rightarrow$ **Take the open seat**.
   - Confirm the guest is **Against** and both browsers show the agree screen.
3. **Mutual Ready Test**:
   - In each browser: tick **I agree for this debate**, then allow the microphone with **Test microphone** or choose **Type instead**.
   - In Browser 1: Click **I'm ready**. Browser 2 shows that person "is ready".
   - In Browser 2: Click **I'm ready**.
   - Confirm both browsers show room state transition to `LIVE` and countdown timer triggers.
4. **Third-Party Intruder Test (Browser 3)**:
   - Attempt to join `ABCD2345` as a 3rd user.
   - Confirm the join request returns HTTP 409 with `room_unavailable`.
