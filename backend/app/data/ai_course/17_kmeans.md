# K-means: tự gom nhóm dữ liệu chưa có nhãn

**Mục tiêu:** Tự thực hiện một vòng gán điểm và cập nhật tâm cụm, đồng thời biết các giới hạn quan trọng của K-means.

## Ôn lại kiến thức cần có

- **Trung bình cộng** của một nhóm số là tổng chia cho số phần tử. Trung bình của $2, 3, 4$ là $(2 + 3 + 4)/3 = 3$.
- **Khoảng cách giữa hai điểm.** Trên trục số, khoảng cách giữa $a$ và $b$ là $|a - b|$. Trong mặt phẳng, khoảng cách giữa $(x_1, y_1)$ và $(x_2, y_2)$ là $\sqrt{(x_1 - x_2)^2 + (y_1 - y_2)^2}$ (Toán 10).
- **Tọa độ trung bình của nhiều điểm** trong mặt phẳng là trung bình từng tọa độ riêng. Trung bình của $(1, 2)$ và $(3, 6)$ là $(2, 4)$.
- **Dữ liệu có nhãn và không nhãn** (các bài trước): hồi quy và phân loại có cột đáp án; phân cụm thì không.
- **Chuẩn hóa thang đo:** đổi các cột về thang gần nhau để không cột nào lấn át.

## Khác với các bài có đáp án sẵn

Trong hồi quy và PLA, dữ liệu có nhãn để mô hình so sánh dự đoán với đáp án. Nhưng một cửa hàng có thể chỉ lưu tuổi và số tiền mua hàng, chưa biết khách thuộc nhóm nào. **Phân cụm** (clustering) tìm những nhóm điểm gần nhau mà không cần cột đáp án. Đây là **học không giám sát**.

K-means yêu cầu ta chọn trước $k$, tức số cụm. Nó tìm $k$ **tâm** đại diện sao cho mỗi điểm gần tâm cụm được gán hơn. Chữ "means" nói đến **trung bình**: sau khi gán điểm, mỗi tâm được chuyển tới trung bình của các điểm trong nhóm.

## Làm bằng tay một chiều

Giả sử số tiền chi tiêu hằng tháng của sáu khách (triệu đồng) là:

```text
2, 3, 4, 10, 11, 12
```

Muốn minh họa hai nhóm, đặt $k = 2$ và chọn hai tâm ban đầu là `2` và `10`. Dùng khoảng cách tuyệt đối trong ví dụ một chiều:

| Khách | Khoảng cách tới tâm 2 | Khoảng cách tới tâm 10 | Được gán vào |
| ---: | ---: | ---: | --- |
| 2 | 0 | 8 | Cụm 1 |
| 3 | 1 | 7 | Cụm 1 |
| 4 | 2 | 6 | Cụm 1 |
| 10 | 8 | 0 | Cụm 2 |
| 11 | 9 | 1 | Cụm 2 |
| 12 | 10 | 2 | Cụm 2 |

Cập nhật tâm bằng trung bình:

```text
Tâm cụm 1 = (2 + 3 + 4) / 3 = 3
Tâm cụm 2 = (10 + 11 + 12) / 3 = 11
```

Gán lại từng khách theo tâm 3 và 11 vẫn cho hai nhóm như cũ, nên thuật toán đã ổn định trong ví dụ này. Với dữ liệu thật, quá trình thường lặp nhiều vòng:

1. Gán mỗi điểm cho tâm gần nhất.
2. Tính lại mỗi tâm bằng trung bình của các điểm trong cụm.
3. Dừng khi cách gán gần như không đổi hoặc đã tới số vòng tối đa.

## Làm bằng tay hai chiều

Sáu khách có (tuổi chia 10, chi tiêu): $(1, 2),\ (2, 1),\ (2, 3),\ (8, 8),\ (9, 9),\ (8, 10)$. Chọn $k = 2$ và hai tâm ban đầu là hai điểm đầu của mỗi nhóm: $(1, 2)$ và $(8, 8)$.

**Vòng 1.** Gán mỗi điểm cho tâm gần hơn (khoảng cách Euclid):

- Ba điểm $(1, 2), (2, 1), (2, 3)$ gần tâm $(1, 2)$: ví dụ $(2, 3)$ cách $(1, 2)$ khoảng 1,41 nhưng cách $(8, 8)$ khoảng 7,81.
- Ba điểm $(8, 8), (9, 9), (8, 10)$ gần tâm $(8, 8)$.

Tâm mới là trung bình mỗi nhóm:

- Cụm 1: $\left(\dfrac{1 + 2 + 2}{3},\ \dfrac{2 + 1 + 3}{3}\right) = (1{,}67;\ 2)$.
- Cụm 2: $\left(\dfrac{8 + 9 + 8}{3},\ \dfrac{8 + 9 + 10}{3}\right) = (8{,}33;\ 9)$.

**Vòng 2.** Gán lại theo tâm mới: kết quả hai nhóm không đổi, tâm cũng không đổi, nên K-means dừng. Cách gom này khớp với cái nhìn bằng mắt: một nhóm khách trẻ chi ít, một nhóm khách lớn tuổi chi nhiều.

## Vì sao gọi là K-means?

$K$ là số nhóm mong muốn. **Means** là các giá trị trung bình tạo nên tâm của mỗi nhóm. Trong nhiều chiều, một khách có thể có tọa độ `(tuổi, chi_tiêu)`, và khoảng cách được tính từ tất cả các chiều.

## Chọn k không phải là đoán đáp án

Thuật toán sẽ cố tạo đúng $k$ nhóm dù dữ liệu tự nhiên có thể không có ranh giới rõ. Nếu đặt $k = 2$, đó là yêu cầu phân chia thành hai nhóm, không chứng minh rằng khách hàng ngoài đời vốn có hai kiểu.

Có thể thử vài giá trị $k$ rồi xem **tổng bình phương khoảng cách từ mỗi điểm tới tâm cụm của nó** (còn gọi là *inertia*). Với sáu khách một chiều ở trên:

| $k$ | Cách chia tốt nhất | Tổng bình phương khoảng cách |
| --- | --- | --- |
| 1 | Cả sáu khách một cụm (tâm 7) | 100 |
| 2 | $\{2, 3, 4\}$ và $\{10, 11, 12\}$ | 4 |
| 3 | $\{2, 3, 4\}$, $\{10, 11\}$ và $\{12\}$ | 2,5 |

Tổng này luôn giảm khi tăng $k$. Từ $k = 1$ sang $k = 2$ giảm rất mạnh (từ 100 xuống 4), còn từ $k = 2$ sang $k = 3$ chỉ giảm thêm chút ít (4 xuống 2,5). Điểm mà đồ thị "gập khuỷu tay" như vậy là một gợi ý chọn $k = 2$. Đó là phương pháp **elbow**. Nó chỉ là gợi ý, không phải lúc nào cũng cho một lựa chọn duy nhất.

## Ba điều dễ làm kết quả sai lệch

1. **Thang đo không giống nhau.** Chi tiêu tính bằng triệu (0–20), tuổi 18–80. Hãy so khách (tuổi 20, chi 5 triệu) với khách (tuổi 60, chi 5 triệu): khoảng cách là 40. So với khách (tuổi 20, chi 15 triệu): khoảng cách chỉ là 10, dù chênh 10 triệu là rất lớn trong thang chi tiêu. Cột tuổi lấn át nên cần **chuẩn hóa** các cột trước khi tính khoảng cách.
2. **Tâm khởi tạo.** Khởi tạo khác nhau có thể dẫn tới kết quả khác nhau hoặc nghiệm địa phương. Chạy nhiều lần với cách khởi tạo tốt như `k-means++` giúp giảm rủi ro này.
3. **Ngoại lệ và hình dạng cụm.** Một khách có mức chi tiêu cực lớn kéo trung bình đi xa. K-means cũng hợp với cụm tương đối tròn theo khoảng cách; cụm dài, lồng nhau hoặc nhiều ngoại lệ có thể cần cách khác.

Nhóm `0` và `1` chỉ là mã kỹ thuật. Nhóm 0 không có nghĩa là "tốt hơn" nhóm 1. Người phân tích cần nhìn đặc điểm mỗi cụm và kiểm tra việc dùng nhóm có công bằng, hữu ích hay không.

## Những chỗ dễ nhầm

- **Coi $k$ là đáp án có sẵn.** Phải chọn và kiểm tra.
- **Không chuẩn hóa** khi các cột khác thang đo nhiều.
- **Chạy một lần duy nhất** với một cách khởi tạo.
- **Đọc nhãn cụm như thứ hạng** (nhóm 0 hơn nhóm 1).

## Tóm tắt

- K-means gom điểm thành $k$ cụm bằng cách lặp: gán điểm về tâm gần nhất, rồi đặt lại tâm là trung bình của cụm.
- Dừng khi cách gán không đổi hoặc hết số vòng.
- Chọn $k$ bằng thử nhiều giá trị, elbow và mục đích sử dụng.
- Cần chuẩn hóa thang đo, chạy nhiều lần và để ý ngoại lệ.

## Tự kiểm tra

1. Với hai điểm `4` và `8` cùng cụm, tâm mới là bao nhiêu?
2. Nếu không biết số cụm, K-means có tự tìm câu trả lời đúng duy nhất không?
3. Các điểm `1, 2, 9, 10`, tâm ban đầu là `1` và `9`. Gán điểm rồi tính tâm mới.

**Đáp án.** (1) $(4 + 8)/2 = 6$. (2) Không; phải chọn $k$ hoặc so sánh các phương án, và dữ liệu có thể không có đáp án phân nhóm duy nhất. (3) Điểm 1 và 2 gần tâm 1, điểm 9 và 10 gần tâm 9. Tâm mới: $(1 + 2)/2 = 1{,}5$ và $(9 + 10)/2 = 9{,}5$.

**Nguồn:** [Tổng quan phân cụm và K-means trong tài liệu scikit-learn](https://scikit-learn.org/stable/modules/clustering.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
