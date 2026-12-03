# Bắt đầu học Trí tuệ nhân tạo từ một ví dụ gần gũi

**Mục tiêu:** Biết AI, học máy, dữ liệu, đặc trưng và nhãn là gì trước khi chạy bất kỳ đoạn mã nào.

## Ôn lại kiến thức cần có

- **Bảng số liệu** giống một trang tính Excel: mỗi hàng là một đối tượng (một người, một chiếc xe), mỗi cột là một thông tin về đối tượng đó (tuổi, thu nhập…).
- **Số hàng × số cột.** Một bảng có 20 hàng và 2 cột viết là $20 \times 2$. Ma trận chính là một bảng số như vậy, và khóa học này dùng chữ "ma trận" cho các bảng số.
- **Phân biệt số liên tục và nhóm.** Cân nặng 56,3 kg là số liên tục (có thể lẻ, đổi dần). Giới tính hay "đậu/trượt" là nhóm (chọn một trong vài giá trị).
- **Quy luật.** Từ nhiều ví dụ, ta rút ra một quy tắc chung (ví dụ "càng học nhiều, điểm càng cao"), rồi dùng quy tắc đó đoán cho trường hợp mới.

## Học từ ví dụ

Khi còn nhỏ, bạn không học "con mèo" bằng định nghĩa mà bằng cách nhìn thật nhiều con mèo. Lần sau gặp một con mèo lạ, bạn vẫn nhận ra. **Học máy** (Machine Learning) làm tương tự: máy xem nhiều ví dụ đã có đáp án, tìm ra một quy luật, rồi áp dụng quy luật đó cho trường hợp mới.

**Trí tuệ nhân tạo (AI)** là lĩnh vực rộng hơn: tạo ra hệ thống làm được những việc thường cần đến suy luận hoặc nhận biết của con người. **Học máy** là *một cách* làm AI, bằng cách học quy luật từ dữ liệu. Ngoài học máy, AI còn có cách tìm kiếm trên đồ thị và giải bài toán ràng buộc (ta sẽ gặp ở phần mở rộng).

## Một ví dụ xuyên suốt khóa học

Giả sử ngân hàng có bảng thông tin khách hàng: thu nhập, điểm tín dụng và quyết định có duyệt khoản vay hay không. Nhân viên có thể đọc từng dòng và rút kinh nghiệm. Chương trình học máy làm tương tự: nhìn nhiều ví dụ đã có đáp án, tìm một quy luật, rồi áp dụng cho khách hàng mới.

Máy không tự biết đúng sai. Nếu dữ liệu hoặc mục tiêu bị đặt sai thì quy luật nó học được cũng sai.

## Đọc một bảng dữ liệu

| Cột | Vai trò | Ví dụ |
| --- | --- | --- |
| `income` | **Đặc trưng** đầu vào | 25 triệu đồng/tháng |
| `credit_score` | **Đặc trưng** đầu vào | 720 điểm |
| `approved` | **Nhãn** cần học | 1 = duyệt, 0 = từ chối |

Một hàng là **một mẫu**. Nếu có 20 khách hàng và 2 đặc trưng thì ma trận đầu vào `X` có kích thước $20 \times 2$: 20 hàng, 2 cột. Mảng nhãn `y` có 20 giá trị, mỗi khách một giá trị. Ký hiệu `X` viết hoa vì là một bảng; `y` viết thường vì chỉ là một cột kết quả.

| Thuật ngữ | Nghĩa dễ hiểu |
| --- | --- |
| **Mẫu** (sample) | Một hàng: một khách hàng, một chiếc xe |
| **Đặc trưng** (feature) | Một cột thông tin đầu vào |
| **Nhãn** (label) | Đáp án mà ta muốn mô hình đoán |
| **Huấn luyện** (train) | Cho mô hình xem các mẫu đã có nhãn để tìm quy luật |

> Mô hình nhìn thu nhập và điểm tín dụng để dự đoán quyết định cho vay không phải là lời khuyên cho vay thật. Đây chỉ là ví dụ học tập; trong thực tế cần dữ liệu đáng tin và kiểm tra tính công bằng.

## Bốn câu hỏi phải trả lời trước khi huấn luyện

1. **Đầu vào là gì?** Ví dụ thu nhập và điểm tín dụng.
2. **Đầu ra là gì?** Một số liên tục như lượng CO₂, hay một nhóm như duyệt hoặc từ chối?
3. **Có bao nhiêu dữ liệu?** Vài chục mẫu chỉ đủ để minh họa, chưa đủ để khẳng định mô hình đáng tin ngoài đời.
4. **Đánh giá trên dữ liệu nào?** Phải giữ lại dữ liệu chưa dùng để huấn luyện.

Cách trả lời câu 2 quyết định bài toán thuộc loại nào:

- Đầu ra là **một con số liên tục**: bắt đầu với **hồi quy tuyến tính**.
- Đầu ra là **một nhóm**: học **Perceptron** và **Logistic Regression**.

Đây cũng là thứ tự các bài thực hành được giao trong nhóm lớp.

## Những chỗ dễ nhầm

- **AI và học máy không phải một.** Học máy chỉ là một nhánh của AI.
- **Nhãn không nằm trong `X`.** Đưa đáp án vào đầu vào là gian lận: mô hình "đoán đúng" chỉ vì đã được đưa đáp án.
- **Mô hình học được quy luật không có nghĩa là hiểu nguyên nhân.** Nó chỉ tìm mối liên hệ trong dữ liệu.

## Tóm tắt

- Học máy: từ nhiều ví dụ có đáp án, tìm quy luật rồi dùng cho trường hợp mới.
- Mỗi hàng là một mẫu; các cột đầu vào là đặc trưng; cột đáp án là nhãn.
- Trước khi huấn luyện, hãy xác định rõ đầu vào, đầu ra, lượng dữ liệu và cách đánh giá.

## Tự kiểm tra

1. Một bảng có 30 xe, mỗi xe có trọng lượng và dung tích động cơ để dự đoán CO₂. `X` có mấy hàng, mấy cột? `y` có bao nhiêu giá trị?
2. Trong bảng khách hàng ở trên, cột nào là nhãn?
3. Dự đoán điểm thi của một sinh viên dựa trên số giờ học là bài toán dự đoán một con số hay một nhóm?

**Đáp án.** (1) `X` là $30 \times 2$; `y` có 30 giá trị. Số cột bằng số đặc trưng, không tính nhãn. (2) Cột `approved`. (3) Một con số liên tục (điểm), nên đây là bài toán hồi quy.

**Nguồn và lộ trình:** [Khóa Trí tuệ nhân tạo trên OLM](https://olm.vn/bg/tri-tue-nhan-tao). Nội dung trên trang nguồn có thể yêu cầu đăng nhập để đọc từng bài.
