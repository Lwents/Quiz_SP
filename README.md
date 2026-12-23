# 🎓 Quiz_SP - Hệ Thống Luyện Tập & Trắc Nghiệm Trực Tuyến

Hệ thống Website Full-stack hoàn chỉnh phục vụ thi và luyện tập trắc nghiệm trực tuyến theo đúng đặc tả kiến trúc hiện đại, type-safe và mở rộng linh hoạt:
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Lucide React, Zustand, React Router v6.
- **Backend**: Python 3.11, FastAPI, SQLAlchemy 2.0 (Async), Pydantic v2, JWT Auth, Bcrypt.
- **Backend Rust** (`server/`, đang chờ thay bản Python): axum, sqlx, cùng API và cơ sở dữ liệu.
- **Database**: PostgreSQL 16 Alpine (Asyncpg driver, UUID, JSONB).
- **DevOps**: Docker, Docker Compose đa container, Nginx alpine reverse proxy.

> 📁 Cấu trúc mã nguồn (chia theo chức năng) và quy ước: xem [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 🚀 Khởi chạy hệ thống bằng Docker Compose

Với cơ sở dữ liệu mới, đặt mật khẩu tạo quản trị viên trong file `.env` (file này được Git bỏ qua):

```dotenv
ADMIN_BOOTSTRAP_PASSWORD=<mật khẩu mạnh do bạn tự chọn>
```

Sau đó khởi chạy:

```bash
cd /home/lwent/projects/Quiz_SP
docker compose up -d --build
```

Sau khi khởi động thành công:
- 🌐 **Frontend (Giao diện người dùng & Giáo viên)**: [http://localhost:5173](http://localhost:5173)
- ⚙️ **Backend API**: [http://localhost:8000](http://localhost:8000)
- 📖 **Swagger API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- 🗄️ **PostgreSQL**: `localhost:5433` (database: `quiz_db`, user: `postgres`, pass: `postgres`)

---

## 👥 Tài khoản và vai trò

- **Học sinh:** Đăng ký tại `/register`; tài khoản mới luôn có vai trò `STUDENT`.
- **Giáo viên:** Quản trị viên tạo tài khoản hoặc đổi vai trò ở *Quản trị hệ thống → Quản lý tài khoản*, rồi giao môn ở *Môn học & giáo viên*. Giáo viên soạn bài, ra đề, mở lớp, giao đề, xem điểm và cấp quyền xem đáp án trong môn được giao.
- **Quản trị viên:** Quản lý tài khoản, hệ thống và danh mục môn học; không soạn đề, không quản lý lớp. Dữ liệu khởi tạo tạo `admin@gmail.com` khi cơ sở dữ liệu mới, với mật khẩu từ `ADMIN_BOOTSTRAP_PASSWORD`. Có thể đổi email ban đầu qua `ADMIN_BOOTSTRAP_EMAIL`. Khởi động lại không đặt lại mật khẩu của tài khoản đã tồn tại.

Các tài khoản mẫu `student@example.com`, `teacher@example.com` và `admin@example.com` không được cấp sẵn. Dữ liệu tài khoản đã tồn tại được giữ nguyên khi khởi động lại.

---

## 💾 Sao lưu và chuyển dữ liệu sang máy khác

### Dùng chung dữ liệu giữa local và website

Đặt `BACKEND_UPSTREAM` trong `.env` ở thư mục gốc thành URL backend HTTPS đã triển khai, gồm cả tiền tố đường dẫn nếu có, không thêm dấu `/` cuối. Ví dụ: `BACKEND_UPSTREAM=https://api.example.com/quiz`.

Frontend Docker và Vite sẽ chuyển cả `/api/` và `/media/` tới backend đó. Để `VITE_API_URL` trống khi chạy local để các yêu cầu đi qua proxy. Đây là dùng chung API/database, không phải đồng bộ hai database: mọi thay đổi dữ liệu qua frontend local sẽ ghi trực tiếp lên máy chủ. Bản database local vẫn được giữ riêng; API ở cổng 8000 vẫn là backend local.

Sau khi đổi cấu hình, chạy `docker compose up -d --build --no-deps frontend`, hoặc khởi động lại `npm run dev` trong thư mục `frontend`. Đăng nhập lại bằng tài khoản của website nếu phiên local cũ không còn hợp lệ. Nếu để `BACKEND_UPSTREAM` trống, Docker và Vite trở lại dùng backend local mặc định. Khi dùng chung dữ liệu, local cần kết nối Internet.

### Chuyển một bản sao dữ liệu

Đăng nhập bằng tài khoản `ADMIN`, vào **Quản trị hệ thống** → tab **Sao lưu & khôi phục** (`/admin/analytics?tab=backup`; link cũ `/settings/backup` tự chuyển tới đây).

1. Ở máy nguồn, chọn **Tải bản sao lưu** và giữ tệp JSON tải về ở nơi riêng tư.
2. Ở máy đích đã cài cùng phiên bản ứng dụng, mở trang này bằng tài khoản admin tạm thời, chọn tệp và bấm **Xem trước bản sao lưu**. Kiểm tra ngày tạo cùng số tài khoản, khóa học, câu hỏi và bài làm.
3. Sao lưu dữ liệu hiện có ở máy đích nếu cần giữ lại. Nhập `KHOI PHUC`, bấm **Khôi phục và thay thế dữ liệu**, rồi đăng nhập lại bằng tài khoản trong bản sao lưu.

Khôi phục thay thế toàn bộ dữ liệu của ứng dụng trong một giao dịch; tệp sai hoặc thao tác thất bại không làm thay đổi dữ liệu cũ. Tệp chứa cả thông tin cá nhân và mã băm mật khẩu, nên không đăng công khai. Giới hạn tệp là 50 MB. Khóa API, JWT secret, biến `.env` và tệp bên ngoài được nhúng bằng URL không được sao lưu; hãy cấu hình lại chúng trên máy đích. Máy chủ chỉ nạp dữ liệu mẫu khi cơ sở dữ liệu trống, nên khởi động lại sau khôi phục không tạo lại dữ liệu mẫu.

---

## Dữ liệu khi cài mới

Cơ sở dữ liệu mới chỉ có tài khoản quản trị từ biến môi trường. Backend không tự tạo môn học, chủ đề, bài học, câu hỏi hay đề thi. Quản trị viên tạo môn và giao cho giáo viên; giáo viên tạo nội dung.

Khởi động lại và triển khai bản mới không nạp lại dữ liệu mẫu hoặc xóa dữ liệu đang có. Dữ liệu đã nạp ở bản cũ cần được xóa riêng nếu muốn bắt đầu trống.

## Triển khai tự động

Xem [DEPLOYMENT.md](docs/DEPLOYMENT.md) để cấu hình GitHub Actions, Cloudflare Pages và Docker trên VPS.

## Công cụ TTDPT cho học viên

Học viên đăng nhập QuizSP rồi chọn **Công cụ → Truyền thông đa phương tiện (COMP228)**. Trang riêng nhận tài khoản Learning2ne1, tự xử lý bài chưa đạt và cho phép dừng an toàn. Chỉ quản trị viên thấy mục kết quả đã lưu và có quyền mở hoặc tải các tệp trong kho của tài khoản mình. Dịch vụ lưu kết quả riêng cho mỗi tài khoản QuizSP và xử lý một phiên tại một thời điểm. Giới hạn mỗi bài có thể chọn từ 1 đến 20 đề.

Mã Rust và hướng dẫn chạy riêng nằm tại [backend/tools/ttdpt-auto](backend/tools/ttdpt-auto/README.md). Để bật trong QuizSP, đặt `TTDPT_SERVICE_TOKEN` ngẫu nhiên tối thiểu 32 ký tự và các biến `TTDPT_AI_BASE_URL`, `TTDPT_AI_API_KEY`, `TTDPT_AI_MODEL` trong `.env` của máy chạy backend. Thêm `COMPOSE_PROFILES=ttdpt` để dịch vụ khởi động cùng QuizSP. Cổng của dịch vụ Rust chỉ dùng trong mạng Compose.

```bash
docker compose --profile ttdpt up -d --build
```

Để dùng cầu nối Rust ở local, đặt `COMPOSE_PROFILES=ttdpt,rust` và `TTDPT_BACKEND=server`
trong `.env`, sau đó chạy `docker compose up -d --build`. Nginx và Vite chỉ chuyển
`/api/v1/tools/ttdpt/` sang Rust (cổng 8001 trên máy). Mặc định vẫn dùng Python.
Khởi động lại Vite sau khi đổi cấu hình.

Khi `BACKEND_UPSTREAM` trỏ tới VPS, frontend local ở cổng `5173` chuyển các API QuizSP thông thường tới VPS. Công cụ TTDPT kiểm tra phiên đăng nhập qua API xác thực của VPS và chạy trong Docker local. Để bật công cụ trên website, cấu hình các biến trên tại VPS và dùng `compose.production.yaml`. Mật khẩu Learning2ne1 được dùng cho phiên Chrome tạm. Thư mục ảnh và dữ liệu của phiên nằm trong volume `ttdpt_results` của máy chạy công cụ.

Trong **Bổ sung đáp án** của COMP228, học viên chỉ cần gửi đáp án. Công cụ dùng tài khoản Learning2ne1 đã cấu hình để tìm câu trong tối đa 20 đề. Khi Learning2ne1 chấm đúng, QuizSP thêm câu vào đề tương ứng và gửi thông báo riêng cho học viên. Khi deploy qua GitHub Actions, cấu hình các GitHub secrets `TTDPT_SERVICE_TOKEN`, `TTDPT_AI_BASE_URL`, `TTDPT_AI_API_KEY`, `TTDPT_AI_MODEL`, `TTDPT_VERIFICATION_USERNAME` và `TTDPT_VERIFICATION_PASSWORD`. Workflow chuyển chúng thành tệp môi trường riêng trên VPS.

---

## 🧪 Chạy Kiểm Thử (Unit Tests)

Hệ thống đi kèm bộ kiểm thử tự động cho Scoring Engine:

```bash
docker run --rm -e PYTHONPATH=/app quiz_sp-backend pytest -v
```
