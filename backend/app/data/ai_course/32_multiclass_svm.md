# Bài 22: SVM cho nhiều lớp

**Mục tiêu:** Mô tả được cách ghép các bộ SVM nhị phân thành bộ phân loại nhiều lớp và hiểu giới hạn của điểm số SVM.

## Ôn lại kiến thức cần có

- **SVM nhị phân** (các bài trước): phân biệt lớp $+1$ với lớp $-1$ bằng điểm số $f(x)$.
- **Tổ hợp:** số cặp khác nhau chọn từ $K$ phần tử là $K(K-1)/2$. Ví dụ 5 phần tử có $5 \times 4 / 2 = 10$ cặp.
- **Argmax:** chọn phần tử có giá trị lớn nhất, ví dụ điểm lớn nhất trong ba điểm.
- **Bỏ phiếu:** mỗi bộ phân loại bầu cho một lớp; lớp nhiều phiếu nhất thắng.
- **Precision và recall** (bài đánh giá phân loại): đánh giá từng lớp riêng khi có nhiều lớp.

## SVM cơ bản phân biệt hai phía

Một SVM tuyến tính thường được dạy để phân biệt lớp dương với lớp âm. Nếu có ba loại hoa A, B và C, ta cần cách dùng nhiều bộ phân loại nhị phân hoặc một hàm mục tiêu nhiều lớp.

## Hai cách ghép phổ biến

### Một lớp so với phần còn lại (one-vs-rest)

Huấn luyện một SVM cho mỗi lớp. Bộ A học "A so với không-A"; bộ B học "B so với không-B"; tương tự với C. Khi dự đoán, chọn lớp có điểm số cao nhất. Số bộ phân loại bằng số lớp $K$.

Ví dụ: một mẫu mới cho ba điểm số $A = 0{,}2$, $B = 1{,}4$, $C = 0{,}8$. Chọn **B** vì điểm số lớn nhất. Điểm số này không tự động có nghĩa xác suất lớp B là 140%.

### Một lớp so với một lớp (one-vs-one)

Huấn luyện một bộ cho mỗi cặp lớp: A–B, A–C, B–C. Các bộ bỏ phiếu; lớp có nhiều phiếu nhất được chọn. Số bộ là $K(K-1)/2$ nên tăng nhanh theo số lớp, nhưng mỗi bài con chỉ nhìn dữ liệu của hai lớp.

Ví dụ với ba lớp: bộ A–B bầu cho B, bộ A–C bầu cho C, bộ B–C bầu cho B. Phiếu: A có 0, B có 2, C có 1; lớp thắng là **B**. Nếu hai lớp hòa phiếu, cần quy tắc xử lý hòa.

| Số lớp $K$ | one-vs-rest | one-vs-one |
| --- | --- | --- |
| 3 | 3 | 3 |
| 4 | 4 | 6 |
| 5 | 5 | 10 |
| 10 | 10 | 45 |

Thư viện có thể chọn cách ghép mặc định khác nhau; hãy kiểm tra tài liệu và đầu ra thay vì giả định mọi SVM nhiều lớp hoạt động giống nhau. Ví dụ với bộ dữ liệu hoa Iris có 3 lớp, hàm `decision_function` của scikit-learn trả về 3 số cho mỗi mẫu ở cả hai chế độ `ovr` và `ovo`; ý nghĩa của ba số đó khác nhau giữa hai chế độ.

## Điểm quyết định không mặc nhiên là xác suất

SVM tạo **decision score** dựa trên khoảng cách tương đối tới biên. Điểm 2 không có nghĩa "xác suất 200%". Muốn xác suất cần thêm bước hiệu chỉnh phù hợp và đánh giá độ tin cậy trên dữ liệu chưa dùng để huấn luyện.

## Quy trình thực hành

- Chia dữ liệu theo cách giữ đại diện của từng lớp nếu lớp mất cân bằng.
- Chuẩn hóa trong từng fold để dữ liệu validation không lọt vào bước học.
- Chọn kernel và $C$ bằng cross-validation.
- Đánh giá một lần trên test và xem precision/recall từng lớp.

Với nhiều lớp, accuracy tổng thể có thể che một lớp mà mô hình gần như không bao giờ nhận ra.

## Những chỗ dễ nhầm

- **Nhầm số bộ phân loại.** one-vs-rest cần $K$ bộ, one-vs-one cần $K(K-1)/2$ bộ.
- **Đọc điểm số như xác suất.**
- **Chỉ nhìn accuracy tổng.** Cần xem từng lớp.
- **Không xử lý hòa phiếu** khi dùng one-vs-one.

## Tóm tắt

- SVM nhiều lớp được ghép từ các SVM nhị phân.
- one-vs-rest: $K$ bộ, chọn điểm cao nhất; one-vs-one: $K(K-1)/2$ bộ, bỏ phiếu.
- Điểm SVM là điểm quyết định, không phải xác suất.
- Đánh giá theo từng lớp.

## Tự kiểm tra

1. Với bốn lớp, one-vs-rest cần bao nhiêu bộ?
2. Với bốn lớp, one-vs-one cần bao nhiêu cặp?
3. Điểm SVM có phải phần trăm tin cậy không?

**Đáp án.** (1) Bốn. (2) Sáu: AB, AC, AD, BC, BD, CD. (3) Không, thường là điểm quyết định.

**Nguồn tham khảo:** [Bài 22 về SVM nhiều lớp](https://machinelearningcoban.com/) và [tài liệu SVM của scikit-learn](https://scikit-learn.org/stable/modules/svm.html).
