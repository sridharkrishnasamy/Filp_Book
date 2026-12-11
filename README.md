<!--
  Purpose: Complete project documentation covering architecture, data storage, setup, API endpoints, and every backend/frontend function.
  Current Status: Complete and up to date with the FastAPI + React mockup UI codebase.
  Updated: 2026-12-11
-->

# Flipbook Diary

A web application that turns `.txt` diary entries, PDFs, images, and text files into a tactile page-turning e-book using **FastAPI**, **MongoDB Atlas (`pymongo` `AsyncMongoClient`)**, **React (Vite + Tailwind CSS)**, and **StPageFlip (`react-pageflip`)**.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Backend API | Python 3.12, FastAPI, Pydantic v2, Uvicorn |
| Database | MongoDB Atlas M0 (`pymongo.AsyncMongoClient` + `certifi`) |
| PDF & Images | PyMuPDF (`pymupdf`), Pillow |
| Frontend | React 18, Vite, React Router DOM, Tailwind CSS |
| Page-flip | `react-pageflip` (StPageFlip) |
| Fonts & Icons | Local `@fontsource` (`Nunito`, `Satisfy`, `Caveat`, `Patrick Hand`, `Kalam`) & `material-symbols` |
| Tests | `pytest` (backend), `vitest` + `@testing-library/react` (frontend) |

---

## Project Structure

```text
flipbook/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app, CORS, static mounts, /health, /api/storage, /api/shared/{token}
│   │   ├── config.py                # Settings loaded from backend/.env
│   │   ├── db.py                    # AsyncMongoClient connection, ObjectId & serialization helpers
│   │   ├── schemas.py               # Pydantic v2 models & validators
│   │   ├── routers/
│   │   │   ├── books.py             # Book CRUD, diary import/preview, manual entry, uploads, share, ZIP export
│   │   │   ├── pages.py             # Entry edit, photo attach/remove, soft/hard delete, restore
│   │   │   └── templates.py         # List built-in/custom templates & upload custom background
│   │   └── services/
│   │       ├── diary_parser.py      # Parse .txt diaries into dated entries + warnings
│   │       └── uploads.py           # Render PDFs (<=60 pages), compress/resize images, chunk text, cleanup
│   ├── tests/
│   │   ├── conftest.py              # In-memory fake async DB + TestClient fixtures
│   │   ├── test_api.py              # API endpoint tests
│   │   └── test_diary_parser.py     # Diary parser unit tests
│   ├── uploads/                     # Generated PDF/image uploads (runtime)
│   ├── .env.example
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── public/
│   │   ├── assets/                  # Handmade template images (cover.jpg, diary.jpg)
│   │   └── templates/               # Custom uploaded template backgrounds
│   ├── src/
│   │   ├── main.jsx                 # React root, BrowserRouter, local fonts & icons
│   │   ├── index.css                # Tailwind directives, ruled-paper CSS, handmade layout, print CSS
│   │   ├── App.jsx                  # Route definitions
│   │   ├── api/client.js            # Fetch & XHR API helpers
│   │   ├── utils/
│   │   │   ├── paginate.js          # DOM-measured pagination for long entries
│   │   │   └── theme.js             # Theme styles, date/byte/relative formatters
│   │   ├── components/              # CoverPage, DiaryPage, ImagePage, TextPage, Flipbook, FilesUploadModal, MobileNav
│   │   ├── pages/                   # LandingPage, LibraryPage, NewBookPage, EditorPage, ImportPreviewPage, SharedViewPage
│   │   └── __tests__/               # App.test.jsx, paginate.test.js
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── sample_diary.txt                 # 3-entry sample file (includes year 205 typo repair test)
├── .gitignore
└── README.md
```

---

## How Data Is Stored

1. **MongoDB (`flipbook` database)**:
   - **`books` collection**: `_id`, `title`, `author`, `grateful` (max 110 chars), `template` (`theme:cream`, `theme:handmade`, `theme:night`, `theme:pastel`, `theme:grid`, `theme:classic`, or `img:<file>`), `font`, `imported_hashes` (SHA-256 list to block duplicate `.txt` imports), `share_token`, `created`, `updated`.
   - **`pages` collection**: `_id`, `book_id` (ObjectId referencing `books._id`), `type` (`diary`, `image`, or `text`), `date` (`DD/MM/YYYY`), `day` (`0=Mon ... 6=Sun`, or `null`), `text`, `mood`, `weather`, `grateful` (optional per-entry override), `url` (image/PDF page path), `photo_url` (attached entry photo), `deleted` (soft-delete flag for 8-second Undo).
2. **Local Disk**:
   - `backend/uploads/` stores compressed uploaded images, rendered PDF pages, and entry photo attachments (served at `/uploads/...` and removed when a page or book is permanently deleted).
   - `frontend/public/templates/` stores user-uploaded `+ Mine` template backgrounds (served at `/templates/...`).

---

## Setup & Running Locally

### 1. MongoDB Atlas Setup

1. Create a free **M0** cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas).
2. Add a database user under **Database Access**.
3. Under **Security → Network Access → IP Access List**, add your current IP (or `0.0.0.0/0` for local testing). *If your IP is not whitelisted, PyMongo raises `ServerSelectionTimeoutError` (`TLSV1_ALERT_INTERNAL_ERROR`).*
4. Copy the connection string under **Connect → Drivers** into `backend/.env` (using `backend/.env.example` as a template).

### 2. Run the Backend

```powershell
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env and paste your MONGO_URI
uvicorn app.main:app --reload
```

- API runs at `http://localhost:8000`
- Interactive Swagger docs at `http://localhost:8000/docs`

### 3. Run the Frontend

```powershell
cd frontend
npm install
npm run dev
```

- Open `http://localhost:5173` (Vite proxies `/api` and `/uploads` to `http://127.0.0.1:8000`).

### 4. Verify & Test

```powershell
# Backend tests (uses mocked async DB in tests/conftest.py)
cd backend
.\venv\Scripts\pytest.exe -v

# Frontend tests and production build
cd frontend
npm test
npm run build
```

---

## API Endpoints

| Method & Path | Purpose |
| --- | --- |
| `GET /health` | Health check returning `{"status": "ok"}` |
| `GET /api/storage` | Returns upload bytes, MongoDB `dataSize`, 512 MB limit, book & page counts |
| `GET /api/books?q=` | List books (optional title/author search) with active page counts |
| `POST /api/books` | Create a new book |
| `GET /api/books/{bid}` | Read book metadata and non-deleted pages |
| `PATCH /api/books/{bid}` | Update book title, author, grateful, template, or font |
| `DELETE /api/books/{bid}` | Delete book, all pages, and uploaded disk files |
| `POST /api/books/{bid}/import-diary` | Parse `.txt`, `.pdf`, or `.docx` (`?preview=true` previews; `?mode=auto\|diary\|pages`; `?force=true` overrides duplicate check) |
| `POST /api/books/{bid}/diary` | Add a single diary entry manually (with optional day, mood, weather, grateful) |
| `POST /api/books/{bid}/upload` | Upload PDFs (up to 60 pages), images, `.docx`, or `.txt`/`.md` files |
| `POST /api/books/{bid}/share` | Generate or retrieve a read-only `share_token` |
| `DELETE /api/books/{bid}/share` | Revoke the book's read-only share link |
| `GET /api/books/{bid}/export` | Download a `.zip` backup (`book.json` + referenced `/uploads/` files) |
| `GET /api/books/{bid}/export-pdf` | Generate and download a multi-page `.pdf` of the entire book |
| `GET /api/shared/{token}` | Fetch a shared book and its pages in read-only mode |
| `PATCH /api/pages/{pid}` | Edit an entry's date, weekday circle, text, mood, weather, or grateful |
| `POST /api/pages/{pid}/photo` | Attach and compress a photo on an existing entry |
| `DELETE /api/pages/{pid}/photo` | Remove an entry's attached photo from DB and disk |
| `DELETE /api/pages/{pid}?soft=true` | Soft-delete (`soft=true`) for Undo, or permanently delete page and disk files |
| `POST /api/pages/{pid}/restore` | Restore a soft-deleted entry |
| `GET /api/templates` | List built-in themes and custom template IDs |
| `GET /api/templates/catalog` | Return full template metadata including decoded custom definitions from `templates.json` |
| `POST /api/templates/decode` | Analyze an uploaded template image and return ink tone, center-art flag, and safe field coordinates |
| `POST /api/templates/upload` | Save a named custom template image and decoded field layout into `templates.json` |

---

## Complete Function & Component Reference

### Backend (`backend/`)

#### `backend/app/config.py`
- `_parse_origins(raw: str) -> list[str]`: Splits comma-separated CORS origins from env config.
- `Settings`: Dataclass holding `mongo_uri`, `db_name`, `cors_origins`, `uploads_dir`, `templates_dir`, `max_upload_file_bytes` (20 MB), `max_image_dim` (1600 px), and `max_pdf_pages` (60).

#### `backend/app/db.py`
- `_client_kwargs(uri: str) -> dict[str, Any]`: Configures `serverSelectionTimeoutMS` and `certifi` `tlsCAFile` for Atlas TLS URIs.
- `connect_db() -> None`: Initializes the module-level `AsyncMongoClient` on FastAPI startup if `MONGO_URI` is set.
- `close_db() -> None`: Closes the `AsyncMongoClient` cleanly on shutdown.
- `get_db() -> Any`: FastAPI dependency returning `client[settings.db_name]` (or HTTP 503 if `MONGO_URI` is missing).
- `parse_object_id(value: str) -> ObjectId | None`: Safely converts a hex string into a BSON `ObjectId`, returning `None` if invalid.
- `serialize_doc(doc: dict[str, Any]) -> dict[str, Any]`: Converts `_id` and `book_id` `ObjectId` fields into JSON-safe strings (`id`, `book_id`).

#### `backend/app/main.py`
- `lifespan(_app: FastAPI)`: Manages DB connection startup/teardown via `connect_db` and `close_db`.
- `health() -> dict[str, str]`: `GET /health` liveness endpoint.
- `get_storage_stats(db) -> dict[str, int]`: `GET /api/storage` summing `backend/uploads/` size and MongoDB `dbStats` `dataSize` against the 512 MB limit.
- `get_shared_book(token: str, db) -> dict[str, Any]`: `GET /api/shared/{token}` returning a read-only book and its active pages.

#### `backend/app/schemas.py`
- `BookCreate`: Validates book creation (`title` 1–80 chars, `author` <= 40, `grateful` <= 110, `template`, `font` in `ALLOWED_FONTS`) with `clean_title` and `check_font` validators.
- `BookUpdate`: Validates partial book updates with `clean_title` and `check_font` validators.
- `BookOut`, `PageOut`, `BookDetailOut`: Output schemas for books, pages, and detailed book views.
- `DiaryEntryCreate`: Validates manual entry input (`text` non-empty, `day` 0–6, `mood` in `ALLOWED_MOODS`, `weather` in `ALLOWED_WEATHER`, `grateful` <= 110) with `clean_text`, `clean_grateful`, `check_mood`, and `check_weather`.
- `PageUpdate`: Validates entry edits (`date`, `day`, `clear_day`, `text`, `mood`, `weather`, `grateful`) with `clean_text`, `check_mood`, and `check_weather`.
- `ImportResponse`, `ImportPreviewEntry`, `ImportPreviewResponse`, `UploadResponse`, `StorageStatsOut`, `ShareResponse`: Structured response schemas.

#### `backend/app/routers/books.py`
- `_require_book(db, bid: str) -> dict[str, Any]`: Validates `bid` and returns the book document or raises 400/404.
- `_now_iso() -> str`: Returns current UTC ISO-8601 timestamp string.
- `_parse_entry_date(raw_date: str | None) -> dt.date`: Parses `YYYY-MM-DD` or `DD/MM/YYYY` (defaults to today) or raises 422.
- `_clean_book_out(book, page_count: int) -> dict[str, Any]`: Serializes book output, strips `imported_hashes`, and attaches `page_count`.
- `list_books(q: str, db)`: `GET /api/books` listing books filtered by `q`.
- `create_book(payload: BookCreate, db)`: `POST /api/books` inserting a new book.
- `get_book(bid: str, db)`: `GET /api/books/{bid}` returning the book and non-deleted pages.
- `update_book(bid: str, payload: BookUpdate, db)`: `PATCH /api/books/{bid}` updating book fields and `updated` timestamp.
- `delete_book(bid: str, db)`: `DELETE /api/books/{bid}` removing local upload/photo files, pages, and the book.
- `import_diary(bid: str, file, preview: bool, force: bool, db)`: `POST /api/books/{bid}/import-diary` supporting preview mode and SHA-256 duplicate prevention (409 unless `force=true`).
- `add_diary_entry(bid: str, payload: DiaryEntryCreate, db)`: `POST /api/books/{bid}/diary` creating one diary page.
- `upload_files(bid: str, files, db)`: `POST /api/books/{bid}/upload` processing batch PDF/image/text uploads.
- `create_share_link(bid: str, db)`: `POST /api/books/{bid}/share` generating/returning a `share_token`.
- `revoke_share_link(bid: str, db)`: `DELETE /api/books/{bid}/share` clearing `share_token`.
- `export_book_backup(bid: str, db)`: `GET /api/books/{bid}/export` streaming a ZIP backup of `book.json` and referenced uploads.

#### `backend/app/routers/pages.py`
- `_now_iso() -> str`: Returns current UTC ISO-8601 timestamp string.
- `_parse_page_date(raw_date: str) -> dt.date`: Parses `DD/MM/YYYY` or `YYYY-MM-DD` or raises 422.
- `_require_page(db, pid: str) -> dict[str, Any]`: Validates `pid` and returns the page document or raises 400/404.
- `update_page(pid: str, payload: PageUpdate, db)`: `PATCH /api/pages/{pid}` editing date, weekday, text, mood, weather, and grateful.
- `attach_page_photo(pid: str, file, db)`: `POST /api/pages/{pid}/photo` compressing/saving an image and updating `photo_url`.
- `remove_page_photo(pid: str, db)`: `DELETE /api/pages/{pid}/photo` deleting `photo_url` from disk and DB.
- `delete_page(pid: str, soft: bool, db)`: `DELETE /api/pages/{pid}` supporting soft-delete (`soft=true`) or permanent deletion with disk cleanup.
- `restore_page(pid: str, db)`: `POST /api/pages/{pid}/restore` clearing `deleted` on a soft-deleted entry.

#### `backend/app/routers/templates.py`
- `_slugify(name: str) -> str`: Converts a user-provided template name into a URL/file-safe slug.
- `list_templates() -> list[str]`: `GET /api/templates` returning built-in themes plus custom template IDs from `templates.json`.
- `get_templates_catalog() -> list[dict[str, Any]]`: `GET /api/templates/catalog` returning built-in themes and full decoded custom template definitions.
- `decode_template_preview(file, kind)`: `POST /api/templates/decode` running `decode_template_image` and returning paper tone, artwork occupancy, and suggested fillable field boxes.
- `upload_custom_template(file, name, kind, fields_json, page_file)`: `POST /api/templates/upload` requiring a user-given `name`, storing image(s) and decoded layout in `frontend/public/templates/templates.json`.

#### `backend/app/services/template_decoder.py`
- `_band_busyness(activity, y0, y1, x0, x1) -> float`: Computes pixel-activity density in normalized bands to avoid placing text over artwork.
- `decode_template_image(image_bytes: bytes, kind: str) -> dict[str, Any]`: Analyzes paper luminance (`is_dark`, `ink_color`, `paper_hex`), center artwork (`has_center_art`), margins, and outputs clean `%` coordinates for `title`, `author`, `date`, `body`, and `grateful` (also runnable as a CLI script).
- `load_templates_registry(templates_dir: Path)` & `save_templates_registry(templates_dir: Path, items)`: Read/write custom template definitions in `templates.json`.

#### `backend/app/services/diary_parser.py`
- `_match_header(line: str) -> dict[str, Any] | None`: Matches numeric (`23/10/2025`, `23-10-25`) and month-name (`23 Oct 2025`) date headers with optional day names.
- `parse_diary(raw: str) -> tuple[list[dict[str, Any]], list[str]]`: Splits raw text into diary entries, repairs 3-digit year typos using the most common 4-digit year, resolves/verifies weekdays, skips day circles on invalid calendar dates, and returns deduplicated warnings.
- `extract_text_from_file(raw_bytes: bytes, filename: str) -> tuple[str, list[str], str]`: Extracts text from `.txt`, `.pdf` (via PyMuPDF), and `.docx` (via `python-docx`) and rejects legacy `.doc` with a friendly message.

#### `backend/app/services/uploads.py`
- `chunk_text(text: str, size: int = 850) -> list[str]`: Splits plain text/markdown into paragraph-preserving page chunks.
- `_save_compressed_image(data: bytes, uploads_dir: Path, ext: str) -> str`: Validates images with Pillow, downscales images exceeding `max_image_dim` (1600 px), compresses, and saves with a UUID filename.
- `save_image_bytes(data: bytes, target_dir: Path, ext: str) -> str`: Async wrapper calling `_save_compressed_image` for entry photos and custom templates.
- `process_uploaded_files(files, uploads_dir) -> tuple[list[dict], list[str], list[str]]`: Renders up to 60 PDF pages via PyMuPDF, processes images and `.txt`/`.md` chunks, enforces 20 MB per-file size limit, and returns `(docs, warnings, errors)`.
- `delete_upload_file(url: str | None, uploads_dir: Path) -> None`: Safely unlinks local `/uploads/...` files inside `uploads_dir`.

#### `backend/tests/`
- `conftest.py`: `FakeCursor`, `FakeInsertOneResult`, `FakeDeleteResult`, `_matches`, `FakeCollection`, `FakeDatabase`, `fake_db`, `client`.
- `test_api.py`: `test_books_crud_and_validation`, `test_import_preview_duplicate_prevention_and_manual_entry`, `test_upload_50_page_pdf_image_compression_and_disk_cleanup`, `test_templates_and_docs`, `test_edit_page_soft_delete_photo_share_export_and_storage`.
- `test_diary_parser.py`: `test_parse_sample_diary_file`, `test_missing_day_name_calculated_from_date`, `test_invalid_date_skips_day_circle_with_warning`, `test_alternative_date_formats_and_day_mismatch_warning`.

---

### Frontend (`frontend/src/`)

#### `frontend/src/App.jsx`
- `App()`: Defines React Router routes (`/`, `/library`, `/new`, `/books/:bookId`, `/books/:bookId/import`, `/view/:token`).

#### `frontend/src/api/client.js`
- `requestJson(url, options)`: Fetch wrapper parsing JSON/text and throwing enriched `Error` objects with HTTP `status`.
- `listBooks(q)`, `createBook(payload)`, `getBook(bookId)`, `updateBook(bookId, payload)`, `deleteBook(bookId)`: Book API helpers.
- `listTemplates()`, `getTemplatesCatalog()`, `decodeTemplatePreview(file, kind)`, `uploadCustomTemplate({ file, name, kind, fields, pageFile })`, `getStorageStats()`: Template catalog, decoder, upload, and storage API helpers.
- `previewDiaryImport(bookId, file, mode)`, `importDiary(bookId, file, { force, mode })`: `.txt`/`.pdf`/`.docx` import preview & commit helpers.
- `addDiaryEntry(bookId, payload)`, `updatePage(pageId, payload)`, `attachPagePhoto(pageId, file)`, `removePagePhoto(pageId)`, `deletePage(pageId, { soft })`, `restorePage(pageId)`: Entry CRUD, photo, and Undo helpers.
- `createShareLink(bookId)`, `revokeShareLink(bookId)`, `getSharedBook(token)`, `getExportBackupUrl(bookId)`: Sharing and ZIP backup helpers.
- `uploadFiles(bookId, files, onProgress)`: `XMLHttpRequest` multipart uploader emitting `0–100%` progress.

#### `frontend/src/utils/paginate.js` & `frontend/src/utils/theme.js`
- `paginateText(text, measureBodyEl, fallbackChars)`: Splits long entries and unspaced words using hidden DOM `scrollHeight` measurement (with character fallback for jsdom).
- `getTemplateLabel(tpl)`, `getTemplateMeta(tpl)`: Returns display labels and Tailwind surface/icon tokens for each template.
- `formatSidebarDate(dateStr, dayIdx)`, `formatBytes(bytes)`, `formatRelativeDate(isoStr)`: UI formatting helpers.

#### `frontend/src/components/`
- `CoverPage`: `React.forwardRef` front/back cover component with `computeCoverFontSize(author)` auto-shrinking for `theme:handmade` and CSS botanical covers for mockup themes.
- `DiaryPage`: `React.forwardRef` diary page supporting both CSS ruled paper (`theme:cream`, `night`, `pastel`, `grid`, `classic`, `img:...`) and `theme:handmade` (`diary.jpg` overlay) with weekday circle, mood/weather badges, attached photo, `"contd."` marker, and grateful line.
- `ImagePage`: `React.forwardRef` image/PDF page renderer with page number and delete button.
- `TextPage`: `React.forwardRef` plain text upload page renderer.
- `Flipbook` & `buildFlipbookLayout(pages, template, measureEl)`: Builds paginated spreads, inserts a blank filler page when inner pages are odd, and renders `HTMLFlipBook` with zoom (`85%–115%`), `1-page`/`2-page` toggle, keyboard arrows, jump-to-page, and live page counts.
- `TemplateUploadModal({ isOpen, onClose, onSaved })`: Modal for uploading a custom template image, decoding clean regions via `/api/templates/decode`, naming it, and toggling/positioning cover & page fields.
- `FilesUploadModal({ bookId, isOpen, onClose, onUploaded })`: Modal for uploading PDFs, images, `.docx`, and `.txt`/`.md` files with progress bar and per-file errors.
- `MobileNav({ active, onWriteClick, onShareClick })`: Sticky mobile bottom bar (`Home`, `Write`, `Share`, `Guest`).

#### `frontend/src/pages/`
- `LandingPage()`: Hero, interactive 3-entry sample flipbook demo, 3-step cards, and library CTA.
- `LibraryPage()`: Searchable books grid, theme cards, delete modal with page counts, and 512 MB storage meter.
- `NewBookPage()`: Book creation form with live cover preview, `110`-char counter, preset/custom template picker, and 3-font selector.
- `EditorPage()` (and `todayDDMMYYYY()`): 3-column workspace with filterable `Entries` sidebar, `Flipbook`, right `Entry Editor`, mood/weather pickers, photo attach/remove, 8-second Undo toast, export menu, and share dialog.
- `ImportPreviewPage()`: `.txt` file chooser, preview table (`Date`, `Day`, `Chars`, `Starts with`), warning banner with `Fix` action, and duplicate-import handling.
- `SharedViewPage()`: Read-only flipbook viewer for `/view/:token`.

#### `frontend/src/__tests__/`
- `App.test.jsx`: `renderRoute(initialEntry)` helper and 4 route/UI tests (Landing demo, Library storage/delete, NewBook preview/counter, Editor counts/Undo).
- `paginate.test.js`: 3 unit tests covering short, 4,000-character, and unspaced long-word pagination.
