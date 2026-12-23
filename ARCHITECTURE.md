# Kiến trúc mã nguồn Quiz_SP

Mã nguồn được chia **theo chức năng** (feature), lấy cảm hứng từ cách tổ chức
`codex-rs`: mỗi phần làm một việc, nằm trong một thư mục riêng, test đặt ngay
cạnh code. Muốn sửa "khóa học" thì mở `features/courses/` ở cả backend lẫn
frontend, không phải đi tìm trong nhiều thư mục `api/`, `models/`, `pages/`.

## Backend (`backend/app/`)

```
app/
  main.py          Điểm vào FastAPI: middleware + đăng ký router của mọi feature
  seed.py          Tạo bảng + admin đầu tiên (chạy khi container khởi động)
  db_models.py     Import models của mọi feature để Base.metadata đầy đủ
  core/            Hạ tầng dùng chung, KHÔNG phụ thuộc feature nào
  features/<tên>/  Một thư mục cho mỗi chức năng
  scripts/         Nạp / cập nhật bài học từ data/ vào cơ sở dữ liệu
  data/            Nội dung bài học (Markdown)
```

Mỗi feature dùng cùng một bộ tên file:

| File | Vai trò |
|---|---|
| `router.py` (hoặc `*_router.py`) | Endpoint HTTP: đọc request, kiểm tra quyền, gọi logic, trả response |
| `models.py` | Bảng SQLAlchemy của feature |
| `schemas.py` | Kiểu dữ liệu vào/ra (Pydantic) |
| các file khác | Logic riêng của feature (vd. `access.py`, `scoring.py`) |
| `tests/` | Test của feature |

| Feature | Nội dung |
|---|---|
| `auth` | Đăng nhập, token, phiên đăng nhập, xác minh email, `deps.py` (`get_current_user`, `require_role`) |
| `accounts` | Người dùng, hồ sơ, quản lý tài khoản |
| `admin` | Trung tâm quản trị, chính sách, xác nhận thao tác nguy hiểm, thông báo, audit log |
| `courses` | Khóa học (`subjects_router`), chủ đề, bài học (`lessons_router`), mật khẩu khóa học (`access.py`) |
| `quizzes` | Đề thi, ngân hàng câu hỏi (`questions_router`), chấm điểm (`scoring.py`), dạng hiển thị cho học viên (`student_view.py`) |
| `teaching` | Môn được giao cho giáo viên, lớp học, đề giao cho lớp; `access.py` là nơi duy nhất quyết định giáo viên được quản lý gì |
| `attempts` | Làm bài, lưu đáp án, nộp bài, kết quả |
| `ai` | Giải thích bằng AI, trợ giảng phòng lab mạng |
| `stats` | Số liệu dashboard |
| `backups` | Sao lưu / khôi phục dữ liệu |
| `media` | Tải ảnh câu hỏi |
| `presence` | Ai đang online |
| `switches` | Bật tắt từng chức năng của học viên; thêm chức năng mới thì khai báo ở đây, `switches.rs` và `shared/stores/featureStore.ts` |
| `integrations` | Cấu hình AI / SMTP |

Test liên quan nhiều feature cùng lúc (phân quyền, ranh giới bảo mật) nằm ở
`backend/tests/`.

### Quy tắc

- `core/` không import từ `features/`. Feature được phép import `core/` và
  import `models`/`schemas` của feature khác khi thật sự cần (vd. `quizzes`
  dùng `Subject` của `courses`).
- Ba vai trò không chồng nhau. `ADMIN` lo tài khoản, hệ thống và danh mục môn (tạo môn,
  giao môn). `TEACHER` lo nội dung môn, lớp, đề và đáp án của môn được giao. `STUDENT`
  học và làm bài. `require_role(...)` chỉ nhận đúng vai trò được ghi, không tự cho `ADMIN` qua.
- Quyền của giáo viên: `require_role(TEACHER)` là chưa đủ, endpoint còn phải gọi hàm trong
  `features/teaching/access.py` (`ensure_manages_quiz`, `ensure_manages_subject`,
  `can_review_attempt`...) để giới hạn theo môn và lớp. Lớp mất giáo viên thì các giáo viên
  còn lại của môn thấy và nhận được.
- Thêm bảng mới: khai báo trong `features/<tên>/models.py`, thêm import vào
  `app/db_models.py` và (nếu cần) vào `OPTIONAL_LEGACY_TABLES` của
  `features/backups/router.py` để backup cũ vẫn khôi phục được.
- Thêm router mới: thêm vào danh sách `FEATURE_ROUTERS` trong `main.py`.
- Script đặt trong `app/scripts/`, chạy bằng
  `python -m app.scripts.<tên>`; script phải `from app import db_models`.
- Không đổi đường dẫn `app.main:app` và `app.seed`: server và CI dùng chúng.

### Chạy test

```bash
cd backend
SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')" python -m pytest -q
```

Các test end-to-end (phân quyền giáo viên, khóa học, chấm bài hết giờ) cần một
PostgreSQL dùng tạm, nếu không sẽ bị bỏ qua:
`TEST_POSTGRES_URL=<url> DATABASE_URL=<url> python -m pytest`.

## Backend Rust (`server/`)

Bản viết lại của backend bằng Rust (axum, sqlx, PostgreSQL). Nó phục vụ **đúng
các đường dẫn, kiểu dữ liệu và thông báo lỗi của bản Python**, dùng chung cơ sở
dữ liệu, nên frontend không phải đổi gì. Website vẫn chạy bản Python cho tới khi
chuyển `compose.production.yaml` và workflow deploy sang `server/`; trong thời
gian đó, sửa nghiệp vụ thì sửa ở cả hai bản.

```
server/
  migrations/        Cấu trúc cơ sở dữ liệu; chạy tự động khi khởi động, chỉ thêm file mới, không sửa file cũ
  crates/
    domain/          Nghiệp vụ thuần: chấm điểm, đáp án, lịch thi, bài tập lớp. Không HTTP, không SQL
    platform/        Hạ tầng dùng chung: cấu hình, CSDL, lỗi, đọc request, mật khẩu/token, email, AI
    server/          Ứng dụng HTTP
      src/lib.rs       Ghép router, middleware và tiến trình nền
      src/http.rs      Giới hạn kích thước, header bảo mật, CORS
      src/features/    Một thư mục cho mỗi chức năng, cùng tên với bản Python
```

Phụ thuộc chỉ đi một chiều: `server` → `platform` → `domain`.

### Quy tắc

- Mỗi feature có hàm `routes()`; thêm feature thì khai báo trong `features/mod.rs`.
- Luật tính toán đặt ở `domain` kèm test; handler chỉ đọc request, kiểm tra quyền, gọi SQL.
- Người dùng lấy qua `CurrentUser`, `Teacher`, `Admin`, hoặc `Staff` (thứ hiếm hoi cả hai cùng
  dùng, như tải ảnh) trong tham số của handler. Endpoint cho `Teacher` phải lọc thêm bằng
  `features/teaching/access.rs`.
- Kiểu dữ liệu vào khai báo bằng `Payload`; sai thì tự trả lỗi 422 giống Pydantic.
- Thay đổi bảng: thêm file `migrations/000N_<tên>.sql`. Sao lưu tự nhận bảng mới;
  bảng không còn dùng thì ghi vào `backups/catalog.rs`.
- Công cụ TTDPT và phần tự kiểm chứng đáp án trên Learning2ne1 **không** có trong bản
  Rust: server trả lời như khi công cụ chưa được cấu hình. Trang `/docs` cũng không có.

### Chạy và kiểm tra

```bash
cd server
cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
# Chạy cạnh bản Python, ở http://localhost:8001
docker compose --profile rust up -d --build server
```

Khi đặt sau reverse proxy: `TRUST_PROXY=true` và `ROOT_PATH=/quiz` (thay cho
`--proxy-headers` và `--root-path` của uvicorn). `LISTEN` mặc định `0.0.0.0:8000`,
`RUST_LOG` chỉnh mức log.

## Frontend (`frontend/src/`)

```
src/
  App.tsx, main.tsx   Điểm vào + định tuyến
  shared/             Dùng chung cho mọi feature
    api/              apiClient, URL, lỗi đăng nhập
    stores/           authStore, toastStore (Zustand)
    types/            Kiểu dữ liệu chung với backend
    layout/           Navbar, hộp thông báo
    components/       Logo, Toast, MathText, QuestionContent...
    utils/
  features/<tên>/
    pages/            Trang gắn với một route
    components/       Thành phần chỉ feature này dùng
```

| Feature | Nội dung |
|---|---|
| `auth` | Đăng nhập, đăng ký, xác minh email |
| `accounts` | Trang cá nhân |
| `dashboard` | Dashboard học viên và giáo viên |
| `courses` | Danh sách / chi tiết khóa học, học bài, quản lý môn học, mật khẩu khóa học |
| `quizzes` | Danh sách đề, làm bài, kết quả, soạn đề, xem trước |
| `teaching` | Lớp học của giáo viên và học viên, giao môn cho giáo viên |
| `question` | Bộ hiển thị và bộ soạn cho từng dạng câu hỏi |
| `network-lab` | Mô phỏng router (RouterSim) |
| `presence` | Báo trạng thái online |
| `admin` | Trung tâm quản trị, tài khoản, thống kê, sao lưu |

### Quy tắc

- `shared/` không import từ `features/`.
- Một component chỉ một feature dùng thì để trong feature đó; khi feature thứ
  hai cần tới thì mới chuyển lên `shared/components/`.
- File trang quá dài (> ~500 dòng) nên tách hộp thoại / khối giao diện ra
  `components/` (ví dụ `courses/components/CoursePasswordModal.tsx`).

### Kiểm tra

```bash
cd frontend
npm run build              # type-check + build
npm run lint
npm run test:router-sim
node --test src/features/quizzes/components/aiMathTokens.test.mjs src/features/question/renderers/matchingPieces.test.mjs
```
