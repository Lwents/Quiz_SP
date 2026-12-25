# Kiến trúc mã nguồn Quiz_SP

Mã nguồn được chia **theo chức năng** (feature), lấy cảm hứng từ cách tổ chức
`codex-rs`: mỗi phần làm một việc, nằm trong một thư mục riêng, test đặt ngay
cạnh code. Muốn sửa "khóa học" thì mở `features/courses/` ở cả backend lẫn
frontend, không phải đi tìm trong nhiều thư mục `api/`, `models/`, `pages/`.

## Backend Rust (`backend/`)

Backend duy nhất trên local Docker Compose và VPS dùng Rust (axum, SQLx, PostgreSQL).
Local chạy bằng `backend/Dockerfile` (biên dịch từ mã nguồn trong Docker); GitHub Actions
biên dịch `quiz-server` trên Linux x86-64 và đóng gói bản nhẹ bằng `backend/Dockerfile.release`.
Cả hai tự chạy SQLx migrations và khởi tạo tài khoản quản trị ban đầu khi CSDL trống.

```
backend/
  Dockerfile          Build đa tầng từ mã nguồn cho Docker Compose local
  Dockerfile.release  Runtime image gọn cho CI/VPS (nhận binary quiz-server đã build)
  migrations/         Cấu trúc cơ sở dữ liệu; chạy tự động khi khởi động, chỉ thêm file mới, không sửa file cũ
  tools/ttdpt-auto/   Dịch vụ Rust độc lập cho công cụ TTDPT (ngoài Cargo workspace chính)
  crates/
    domain/           Nghiệp vụ thuần: chấm điểm, đáp án, lịch thi, bài tập lớp. Không HTTP, không SQL
    platform/         Hạ tầng dùng chung: cấu hình (`config.rs`), CSDL, lỗi, đọc request, mật khẩu/token, email, AI
    server/           Ứng dụng HTTP
      src/lib.rs        Ghép router, middleware và tiến trình nền
      src/http.rs       Giới hạn kích thước, header bảo mật, CORS
      src/features/     Một thư mục cho mỗi chức năng
```

| Feature | Nội dung |
|---|---|
| `auth` | Đăng nhập, token, phiên đăng nhập, xác minh email, extractor quyền (`CurrentUser`, `Teacher`, `Admin`, `Staff`) |
| `accounts` | Người dùng, hồ sơ, quản lý tài khoản |
| `admin` | Trung tâm quản trị, chính sách, xác nhận thao tác nguy hiểm, thông báo, báo lỗi người dùng, audit log |
| `courses` | Khóa học, chủ đề, bài học, mật khẩu khóa học |
| `quizzes` | Đề thi, ngân hàng câu hỏi, chấm điểm, chế độ làm lại câu hay sai |
| `teaching` | Môn được giao cho giáo viên, lớp học, đề giao cho lớp; `access.rs` quyết định phạm vi quản lý của giáo viên |
| `attempts` | Làm bài, lưu đáp án, nộp bài, kết quả |
| `ai` | Giải thích bằng AI, trợ giảng chat đa phương tiện |
| `stats` | Số liệu dashboard |
| `backups` | Sao lưu / khôi phục dữ liệu |
| `media` | Tải và ký URL ảnh câu hỏi |
| `presence` | Ai đang online |
| `switches` | Bật tắt từng chức năng của học viên; thêm chức năng mới thì khai báo ở `switches.rs` và `frontend/src/shared/stores/featureStore.ts` |
| `integrations` | Cấu hình AI / SMTP |
| `tools` | API kết nối dịch vụ TTDPT (`ttdpt`) và đề xuất bổ sung đáp án |

Phụ thuộc chỉ đi một chiều: `server` → `platform` → `domain`.

### Quy tắc

- `platform` và `domain` không phụ thuộc vào `server`. Luật tính toán đặt ở `domain` kèm test; handler trong `server` chỉ đọc request, kiểm tra quyền, gọi SQL.
- Ba vai trò tách biệt: `ADMIN` lo tài khoản, hệ thống, danh mục môn và kiểm tra chỉ-đọc trang lỗi; `TEACHER` lo nội dung môn, lớp, đề và đáp án của môn được giao; `STUDENT` học và làm bài.
- Mỗi feature có hàm `routes()`; thêm feature thì khai báo trong `crates/server/src/features/mod.rs`.
- Người dùng lấy qua `CurrentUser`, `Teacher`, `Admin`, hoặc `Staff` trong tham số của handler. Endpoint cho `Teacher` phải lọc thêm bằng `features/teaching/access.rs`.
- Kiểu dữ liệu vào khai báo bằng `Payload`; sai thì tự trả lỗi 422.
- Thay đổi bảng: thêm file `backend/migrations/000N_<tên>.sql`. Sao lưu tự nhận bảng mới; bảng không còn dùng thì ghi vào `backups/catalog.rs`.
- `backend/Cargo.toml` khai báo `exclude = ["tools/ttdpt-auto"]` để dịch vụ TTDPT giữ Cargo workspace riêng.

### Chạy và kiểm tra

```bash
cd backend
cargo fmt --check && cargo clippy --all-targets --locked -- -D warnings && cargo test --locked
# Chạy API ở http://localhost:8001
docker compose up -d --build backend
```

Khi đặt sau reverse proxy: `TRUST_PROXY=true` và `ROOT_PATH=/quiz`. `LISTEN` mặc định `0.0.0.0:8000`,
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
