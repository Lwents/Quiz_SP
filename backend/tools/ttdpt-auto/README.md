# TTDPT Auto bằng Rust

Runner và máy chủ web chạy trong cùng một binary. Chrome hoặc Chromium chạy riêng để thao tác trang học. HTML, CSS và JavaScript của giao diện được nhúng vào binary.

## Bố cục mã nguồn

| Đường dẫn | Trách nhiệm |
| --- | --- |
| `src/main.rs` | Điểm vào của lệnh `serve`, `serve-quizsp` và `run` |
| `src/dashboard/` | API điều khiển, trạng thái, duyệt thư mục và tải gói kết quả |
| `src/runner/` | Vòng luyện tập, tìm câu, phiên vượt 80%, chọn đáp án và lưu bằng chứng |
| `src/integrations/` | Điều khiển Chrome và gọi API model |
| `src/storage/` | Cấu hình, KPI, khóa chạy và đọc ghi dữ liệu |
| `assets/dashboard/` | Giao diện dashboard |
| `assets/site/` | Đoạn JavaScript thao tác với DOM của trang luyện tập |
| `assets/references/` | Đáp án tham khảo |
| `tests/` | Kiểm thử thông qua dashboard, Chrome và máy chủ mô phỏng |

## Biên dịch và kiểm thử

Chạy trong thư mục này.

```bash
cargo build --release --locked
cargo test --release --locked
python3 tests/end_to_end.py target/release/ttdpt-auto
```

Bài kiểm thử đầu cuối dùng Chrome thật, trang luyện tập mô phỏng, một thư mục tạm và API model cục bộ. Các tình huống gồm lưu KPI, đạt đúng chuỗi, kiểm tra một câu, đề thiếu câu cần tìm, tải ảnh và gói kết quả, model trả rỗng, dừng khi đang lưu, và khôi phục theo mã lượt khi chưa nhận được trang điểm. Có thể đặt `TTDPT_TEST_CHROME` nếu máy cài trình duyệt ở đường dẫn khác.

## Chạy riêng

```bash
TTDPT_AUTO_CONFIG=/path/to/config.json ./target/release/ttdpt-auto serve
```

Tệp JSON cần `out_dir` trỏ tới thư mục có quyền ghi. Tham khảo cấu trúc tại `quizsp.config.json`. Đặt `TTDPT_AI_BASE_URL`, `TTDPT_AI_API_KEY` và `TTDPT_AI_MODEL` trong môi trường chạy. Dashboard độc lập mở ở `http://127.0.0.1:8766` theo mặc định.

Trong QuizSP, Docker chạy `serve-quizsp` và backend gửi định danh học viên đã xác thực. Xem [hướng dẫn bật công cụ trong QuizSP](../../../README.md#công-cụ-ttdpt-cho-học-viên).

## Cập nhật ngân hàng COMP228

Chạy lệnh với tệp xuất và ba thư mục ngân hàng Learning2ne1 đã lưu nằm cạnh tệp.

```bash
python3 scripts/import_comp228.py /path/to/Tat_ca_cau_hoi_va_dap_an.txt
```

Ngân hàng được ghi vào `assets/references/comp228.json` và nhúng vào binary khi build. Công cụ đối chiếu chủ đề, nội dung và ảnh trước khi dùng lại đáp án. Các đáp án đã được ghi nhận sai được loại trừ trong những lần làm tiếp.
