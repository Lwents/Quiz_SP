# Bài 25: Ma trận yếu tố ẩn trong hệ gợi ý

**Mục tiêu:** Mô tả được cách phân rã bảng người dùng–sản phẩm thành vector sở thích và vector đặc tính ẩn để dự đoán tương tác chưa thấy.

## Ôn lại kiến thức cần có

- **Tích vô hướng:** $u \cdot v = u_1 v_1 + u_2 v_2$. Ví dụ $[0{,}9; 0{,}2] \cdot [0{,}8; 0{,}1] = 0{,}72 + 0{,}02 = 0{,}74$.
- **Ma trận và hàng, cột:** ma trận tương tác có hàng là người dùng, cột là sản phẩm.
- **Sai số bình phương:** $(r - \hat{r})^2$ với $r$ là điểm thật, $\hat{r}$ là điểm dự đoán.
- **Gradient Descent** (bài trước): sửa tham số một chút theo hướng làm sai số giảm.
- **Regularization:** thêm một khoản phạt để các tham số không lớn quá mức.

## Từ bảng khổng lồ tới vài sở thích tiềm ẩn

Ta xem mỗi người là một vector sở thích ẩn, mỗi sản phẩm là vector đặc tính ẩn. Ví dụ, hệ thống có thể tự học vài chiều như "ưa phim hành động", "thích nội dung nhẹ nhàng" hoặc "quan tâm khoa học". Các chiều này không nhất thiết có tên rõ ràng; chúng là tọa độ được học để tái tạo tương tác đã quan sát.

Điểm dự đoán của người $u$ với món $i$ là tích vô hướng hai vector:

$$\hat{r}_{ui} = p_u \cdot q_i$$

Trong đó $p_u$ là vector sở thích ẩn của người $u$ và $q_i$ là vector đặc tính ẩn của món $i$. Nếu hai vector cùng hướng ở những chiều quan trọng, tích lớn hơn và hệ thống dự đoán tương tác cao hơn.

## Mô hình học các vector ra sao?

1. Bắt đầu bằng các vector nhỏ được khởi tạo ngẫu nhiên.
2. Chỉ nhìn những đánh giá hoặc lượt tương tác đã biết.
3. Tính sai khác giữa dự đoán với các giá trị đã quan sát.
4. Điều chỉnh vector người dùng và sản phẩm để giảm sai số.
5. Thêm regularization để vector không tăng vô hạn nhằm vừa khớp dữ liệu.

Lượt chưa xảy ra không phải nhãn "không thích". Vì vậy, không coi mọi ô trống như đánh giá 0 khi tính sai số.

## Ví dụ: một dự đoán và một bước học

Mỗi người và mỗi món được mô tả bằng hai con số. Vector người dùng là $p = [0{,}9;\ 0{,}2]$, vector món hàng là $q = [0{,}8;\ 0{,}1]$.

Dự đoán: $\hat{r} = 0{,}9 \times 0{,}8 + 0{,}2 \times 0{,}1 = 0{,}74$. Đây là điểm tương hợp thô: hai vector cùng hướng và có thành phần lớn thì điểm cao.

Giả sử giá trị thật quan sát được là $r = 1$ (trên thang đã chuẩn hóa). Sai số $e = r - \hat{r} = 0{,}26$. Một bước cập nhật với tốc độ học $\eta = 0{,}1$ (bỏ qua regularization cho đơn giản):

$$p' = p + \eta\, e\, q, \qquad q' = q + \eta\, e\, p$$

| | Trước | Sau một bước |
| --- | --- | --- |
| $p$ | $[0{,}9;\ 0{,}2]$ | $[0{,}9208;\ 0{,}2026]$ |
| $q$ | $[0{,}8;\ 0{,}1]$ | $[0{,}8234;\ 0{,}1052]$ |
| Dự đoán | 0,74 | 0,7795 |

Dự đoán đã tiến gần giá trị thật 1. Lặp lại trên nhiều lượt đánh giá và nhiều vòng sẽ dần cho các vector hợp lý.

Điểm 0,74 chưa phải xác suất 74% hay số sao 0,74. Với dữ liệu chấm sao, mô hình thường cộng thêm độ lệch nền của người và món; với nhấp chuột, có thể cần chuyển điểm qua một hàm phù hợp và hiệu chỉnh. Ý nghĩa đầu ra phụ thuộc cách mô hình được huấn luyện.

## Vì sao phải regularize?

Một số người chỉ có một lượt đánh giá. Nếu cho mô hình tự chọn vector bất kỳ để khớp đúng lượt đó, nó có thể ghi nhớ thay vì tìm sở thích lặp lại. Regularization phạt vector quá lớn để nghiệm bớt cực đoan. Chọn mức phạt trên validation, và giữ lượt tương tác cuối làm test nếu mục tiêu là dự đoán tương lai.

## Khác gì với tìm hàng xóm?

Phương pháp láng giềng so người hoặc sản phẩm trực tiếp theo độ giống đã quan sát. Factorization tạo biểu diễn thấp chiều và có thể tìm mối liên hệ gián tiếp. Ví dụ người thích phim A và B có thể gần người thích C và D dù họ chưa cùng xem một phim cụ thể.

## Giới hạn

Người dùng hoặc sản phẩm mới chưa có tương tác để học vector; cần cách xử lý cold start, chẳng hạn dùng đặc trưng nội dung làm bổ sung. Vector ẩn có thể dự đoán tốt nhưng khó giải thích thành lý do cụ thể. Hãy kiểm tra theo người dùng, thời gian và nhóm nội dung để biết mô hình có bỏ quên nhóm ít dữ liệu hay không.

Yếu tố ẩn không nhất thiết ứng với một nhãn dễ gọi tên như "thích phim hành động". Chúng là tọa độ tiện ích toán học.

## Những chỗ dễ nhầm

- **Coi ô trống là 0** khi tính sai số.
- **Đọc tích vô hướng như xác suất.**
- **Tưởng mỗi chiều ẩn có tên rõ ràng.**
- **Quên regularization** khi người dùng có rất ít tương tác.

## Tóm tắt

- Mỗi người và mỗi món có một vector ẩn; dự đoán là tích vô hướng.
- Chỉ học từ các ô đã quan sát, sửa vector để giảm sai số.
- Regularization giữ vector không phình to.
- Khó giải thích và yếu với người hoặc món hoàn toàn mới.

## Tự kiểm tra

1. Hệ thống factorization học cái gì từ ma trận tương tác?
2. Ô trống có nghĩa đánh giá 0 không?
3. Tính dự đoán với $p = [1, 0{,}5]$ và $q = [0{,}6, 0{,}4]$.

**Đáp án.** (1) Vector sở thích người dùng và vector đặc tính sản phẩm trong không gian ẩn. (2) Không; nó thường chỉ là tương tác chưa quan sát. (3) $1 \times 0{,}6 + 0{,}5 \times 0{,}4 = 0{,}6 + 0{,}2 = 0{,}8$.

**Nguồn tham khảo:** [Bài 25 về Matrix Factorization Collaborative Filtering](https://machinelearningcoban.com/).
