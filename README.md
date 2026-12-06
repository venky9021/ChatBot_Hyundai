# Hyundai Automotive AI Assistant (MERN + LangChain.js + Gemini + MongoDB Atlas Vector Search)

A brochure-grounded Hyundai Automotive AI Assistant built exclusively with **JavaScript ES6+**, the **MERN stack**, **MongoDB Atlas Vector Search**, **MongoDB GridFS**, **LangChain.js**, and **Google Gemini**.

---

## Key Features

- **Secure Authentication**: Email/password registration and login using `bcrypt` hashing, signed JWTs in HTTP-only cookies (`SameSite=None; Secure` in production), Express auth middleware, CORS, Helmet, and auth rate limiting.
- **MongoDB GridFS Asset & Brochure Storage**: Uploaded PDF brochures, extracted vehicle images, and colour-linked images are stored in MongoDB GridFS (`hyundai_assets`) with per-user ownership validation.
- **Layout-Aware PDF Ingestion Pipeline**: Extracts page-by-page text, multi-column specification tables (Markdown table reconstruction), vehicle models, variants, verified exterior colours, and embedded vehicle images using **PDF.js** and **pdf-parse**. Supports SHA-256 duplicate prevention and idempotent retries.
- **Real MongoDB Atlas Vector Search + Hybrid Retrieval**: Uses MongoDB's `$vectorSearch` aggregation stage with cosine similarity and pre-filters (`userId`, `documentId`, `vehicleModel`, `modelYear`, `variantName`, `isShared`), supplemented with keyword/variant matching and separate per-vehicle retrieval for comparisons.
- **Grounded Structured AI Responses**: LangChain.js + Gemini + Zod structured outputs enforce strict brochure grounding (no invented specs, prices, variants, or colours), interactive recommendation cards, interactive exterior colour swatches, expandable specification tables, comparison tables, and clickable page citations opening an inline **React PDF** preview modal.

---

## Project Structure

```text
hyundai-ai-assistant/
├── frontend/                  # React.js + Vite + Tailwind + Framer Motion + React PDF
├── backend/                   # Node.js + Express + Mongoose + LangChain.js + Gemini
│   ├── config/
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   ├── scripts/seedBrochures.js
│   ├── tests/
│   ├── server.js
│   └── .env.example
├── documents/                 # Place the 4 official Hyundai PDF brochures here
├── render.yaml                # Render deployment blueprint (backend)
├── .gitignore
└── README.md
```

---

## 1. Prerequisites & Initial Brochure Files

1. **Node.js** `>= 20.x` and **npm**
2. **MongoDB Atlas** cluster (M0 free tier or higher)
3. **Google Gemini API Key** (from Google AI Studio)
4. Place the four official Hyundai PDF brochures inside `documents/`:
   - `documents/Hyundai_Alcazar_Brochure.pdf`
   - `documents/Hyundai_Creta_Brochure.pdf`
   - `documents/Hyundai_i20_Brochure.pdf`
   - `documents/Hyundai_Aura_Brochure.pdf`

---

## 2. Environment Variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and fill in your credentials:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/hyundai_ai?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_strong_64_char_random_secret
JWT_EXPIRES_IN=1d
GEMINI_API_KEY=your_gemini_api_key
GEMINI_CHAT_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIMENSIONS=768
VECTOR_INDEX_NAME=hyundai_vector_index
FRONTEND_URL=http://localhost:5173
MAX_FILE_SIZE_MB=25
```

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

---

## 3. MongoDB Atlas Vector Search Index Configuration

In **MongoDB Atlas**:

1. Open your cluster and go to **Atlas Search** -> **Create Search Index**.
2. Choose **Atlas Vector Search** -> **JSON Editor**.
3. Select database `hyundai_ai` (or the database name in your `MONGODB_URI`) and collection **`documentChunks`**.
4. Set the **Index Name** to **`hyundai_vector_index`** (matching `VECTOR_INDEX_NAME`).
5. Paste the following index definition (ensure `numDimensions` matches `EMBEDDING_DIMENSIONS`, e.g., `768` for `text-embedding-004`):

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    },
    {
      "type": "filter",
      "path": "documentId"
    },
    {
      "type": "filter",
      "path": "vehicleModel"
    },
    {
      "type": "filter",
      "path": "modelYear"
    },
    {
      "type": "filter",
      "path": "variantName"
    },
    {
      "type": "filter",
      "path": "isShared"
    }
  ]
}
```

6. Click **Next** -> **Create Search Index** and wait until the index status becomes **Active**.

---

## 4. Installation, Seeding & Running Locally

### Backend

```bash
cd backend
npm install
npm run seed:brochures
npm run dev
```

`npm run seed:brochures` runs the real PDF + Gemini Embeddings ingestion pipeline on the 4 brochures in `documents/`, storing the PDFs and extracted vehicle images in GridFS and indexing chunks into `documentChunks` as shared, read-only documents (`isShared: true`). Duplicate runs are automatically skipped via SHA-256 `fileHash`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Running Backend Tests

```bash
cd backend
npm test
```

---

## 5. API Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service & MongoDB connection health | Public |
| `POST` | `/api/auth/register` | Register user, hash password, set HTTP-only JWT cookie | Rate-limited |
| `POST` | `/api/auth/login` | Verify password, set HTTP-only JWT cookie | Rate-limited |
| `POST` | `/api/auth/logout` | Clear authentication cookie | Public |
| `GET` | `/api/auth/me` | Return authenticated user profile | Protected |
| `POST` | `/api/documents/upload` | Upload PDF (`%PDF-` verified), store in GridFS, start indexing | Protected |
| `GET` | `/api/documents` | List shared + user's private brochures | Protected |
| `GET` | `/api/documents/:id` | Get document details and `VehicleAsset` metadata | Protected |
| `GET` | `/api/documents/:id/status` | Poll processing status (`Pending`/`Processing`/`Ready`/`Failed`) | Protected |
| `GET` | `/api/documents/:id/preview` | Stream PDF inline from GridFS | Protected |
| `GET` | `/api/documents/:id/download` | Download PDF attachment from GridFS | Protected |
| `DELETE` | `/api/documents/:id` | Delete private brochure, GridFS files, chunks, and assets | Owner only |
| `POST` | `/api/documents/:id/retry` | Retry failed ingestion without duplicate chunks | Owner only |
| `POST` | `/api/chat` | Execute LangChain + Atlas Vector Search + Gemini RAG turn | Protected |
| `POST` | `/api/conversations` | Create new conversation | Protected |
| `GET` | `/api/conversations` | List user's conversations | Protected |
| `GET` | `/api/conversations/:id/messages` | Get conversation message history | Owner only |
| `DELETE` | `/api/conversations/:id` | Delete conversation and messages | Owner only |
| `GET` | `/api/assets/:id` | Stream verified GridFS vehicle image with access check | Protected |

---

## 6. Deployment Guide (Render + MongoDB Atlas)

### Full-Stack Deployment on Render (Recommended — Single Service)
1. Push the project folder (containing `package.json`, `render.yaml`, `backend/`, `frontend/`, and `documents/`) to GitHub.
2. In **Render**, click **New -> Blueprint** (or **New -> Web Service**) and connect your GitHub repository.
   - `render.yaml` automatically configures:
     - **Build Command**: `npm run build` (installs backend production deps, installs frontend deps including Vite, and builds `frontend/dist`)
     - **Start Command**: `npm start` (runs Express, which serves `/api/*` and the built React SPA on the same origin)
     - **Health Check Path**: `/api/health`
3. Set the secret environment variables in Render:
   - `MONGODB_URI` (your MongoDB Atlas connection string)
   - `GEMINI_API_KEY` (from Google AI Studio; or set `XAI_API_KEY` if using xAI Grok)
   - `JWT_SECRET` is auto-generated by `render.yaml`.
4. Ensure your MongoDB Atlas Vector Search index (`hyundai_vector_index` on `documentChunks`) is **Active** and run `npm run seed:brochures` once against `MONGODB_URI` (locally with `backend/.env` or in Render Shell) to index the shared Hyundai brochures.
5. (Optional split deployment): If you prefer hosting the frontend separately on Vercel (`frontend/vercel.json`), set `VITE_API_URL=https://<your-render-service>.onrender.com/api` on Vercel and `FRONTEND_URL=https://<your-vercel-app>.vercel.app` on Render.

---

## 7. Demonstration Video Script (~4–5 Minutes)

1. **0:00 – 0:40 | Introduction & Architecture Overview**:
   - Show the running application and briefly explain the MERN stack, MongoDB Atlas Vector Search (`hyundai_vector_index`), GridFS asset storage, and LangChain.js + Gemini RAG pipeline.
2. **0:40 – 1:20 | Secure Authentication & Shared Knowledge Base**:
   - Register a new user or sign in (highlight HTTP-only JWT cookie session in DevTools Network/Application tab).
   - Navigate to **Brochure Library** and show the 4 seeded official shared Hyundai brochures (`Alcazar`, `Creta`, `i20`, `Aura`) marked as Shared Read-Only.
3. **1:20 – 2:10 | Private Brochure Upload, Status Polling & PDF Preview**:
   - Upload a private Hyundai PDF brochure via **Upload Private Brochure**.
   - Show real-time status transition (`Pending` -> `Processing` -> `Ready`) and click **Preview** to open the **React PDF** viewer streaming directly from MongoDB GridFS.
4. **2:10 – 2:55 | Alcazar Feature Explanation & Citation Verification**:
   - Return to **AI Advisor** and click **Alcazar Key Features**.
   - Show the grounded Markdown explanation with inline page citations, then click a citation badge to jump directly to the exact cited page inside the PDF preview modal.
5. **2:55 – 3:40 | Alcazar vs Creta & Alcazar Variant Comparisons**:
   - Run **Alcazar vs Creta** to demonstrate separate per-vehicle `$vectorSearch` retrieval and the structured `ComparisonTable`.
   - Run **Alcazar Variants** to demonstrate layout-aware specification table retrieval across trims.
6. **3:40 – 4:30 | i20 vs Aura Interactive Recommendation & Colour Selector**:
   - Run **i20 vs Aura Recommendation**.
   - Showcase the Hyundai **RecommendationCard**: engine spec tiles, reasoning, honest trade-offs, expandable categorized specification accordions, and **interactive exterior colour swatches** switching GridFS-verified images (or clearly noting when a colour-specific image is not separately embedded in the PDF).
