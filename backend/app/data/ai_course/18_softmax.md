# Softmax: phân loại từ ba nhóm trở lên

**Mục tiêu:** Chuyển một bộ điểm của nhiều lớp thành xác suất Softmax và giải thích vì sao các xác suất cộng lại bằng 1.

## Ôn lại kiến thức cần có

- **Sigmoid và Logistic Regression** (bài trước): đổi một điểm $z$ thành xác suất trong khoảng 0 đến 1 cho **hai** lớp.
- **Hàm mũ** $e^x$ (Toán 12): $e \approx 2{,}718$; $e^0 = 1$, $e^1 \approx 2{,}72$, $e^2 \approx 7{,}39$. Hàm mũ luôn cho số dương và tăng rất nhanh khi $x$ tăng.
- **Ký hiệu tổng** $\sum$: $\sum_j a_j$ là tổng mọi số $a_j$. Ví dụ $a_1 + a_2 + a_3$.
- **Xác suất của các khả năng loại trừ nhau và đầy đủ cộng lại bằng 1** (Toán 11). Nếu ảnh chắc chắn là mèo, chó hoặc chim thì $P(\text{mèo}) + P(\text{chó}) + P(\text{chim}) = 1$.
- **Mất mát cross-entropy** (bài Logistic): $-\ln p$, với $p$ là xác suất mô hình gán cho đáp án đúng; mô hình bị phạt nặng khi $p$ nhỏ.

## Khi kết quả có nhiều hơn hai khả năng

Logistic Regression nhị phân trả lời câu hỏi thuộc lớp 0 hay lớp 1, như "có vỡ nợ không?". Nhưng nhận diện ảnh có thể cần chọn mèo, chó hoặc chim. Mô hình cần so sánh một **điểm số cho mỗi lớp** rồi chọn lớp có khả năng cao nhất.

Giả sử mô hình trả về các điểm số (gọi là **logits**):

```text
mèo: 2, chó: 1, chim: 0
```

Điểm cao hơn thường ủng hộ lớp đó, nhưng các số này chưa phải xác suất: 2 không có nghĩa xác suất 200%, và tổng chúng không nhất thiết bằng 1.

## Softmax đổi điểm thành phân phối xác suất

Với điểm $z_i$ của lớp thứ $i$, Softmax tính:

$$P(i) = \frac{e^{z_i}}{\sum_j e^{z_j}}$$

Ta lấy hàm mũ để mọi trọng số đều dương, sau đó chia cho tổng để chuẩn hóa. Với ba lớp ở trên:

| Lớp | Điểm $z$ | $e^z$ gần đúng | Xác suất Softmax |
| --- | ---: | ---: | ---: |
| Mèo | 2 | 7,39 | 0,665 = 66,5% |
| Chó | 1 | 2,72 | 0,245 = 24,5% |
| Chim | 0 | 1,00 | 0,090 = 9,0% |
| **Tổng** | | **11,11** | **1,000 = 100%** |

Vì cùng chia cho tổng, các xác suất cộng thành 1. Dự đoán chọn mèo vì xác suất 0,665 lớn nhất. Điều đó chỉ nói mô hình ưu tiên mèo trong ba lựa chọn đã đưa vào.

### Vài tính chất đáng nhớ

- **Cộng cùng một số vào mọi điểm không làm đổi kết quả.** Điểm $[102, 101, 100]$ cho đúng ba xác suất $0{,}665;\ 0{,}245;\ 0{,}090$ như $[2, 1, 0]$. Chỉ **khoảng cách giữa các điểm** mới quan trọng. Phần mềm tận dụng điều này bằng cách trừ điểm lớn nhất đi trước khi tính để tránh số quá lớn.
- **Các điểm bằng nhau cho xác suất bằng nhau.** $[1, 1, 1]$ cho mỗi lớp $1/3 \approx 0{,}333$.
- **Chênh lệch càng lớn, Softmax càng "chắc chắn".** Điểm $[5, 1, 0]$ cho xác suất $0{,}976;\ 0{,}018;\ 0{,}007$.

## Học từ dữ liệu như thế nào?

Trong huấn luyện, mỗi ảnh có nhãn thật, chẳng hạn "chó". Mô hình tạo ba điểm, Softmax đổi chúng thành xác suất, rồi hàm mất mát đo mức độ mô hình đã đặt xác suất vào đúng lớp. **Cross-entropy** phạt nặng khi mô hình tự tin vào lớp sai. Gradient Descent dùng độ lớn và chiều của lỗi để điều chỉnh trọng số, giống nguyên tắc đã học ở bài hồi quy.

Với ví dụ trên và nhãn thật là chó (xác suất mô hình gán cho chó là 0,245):

- Mất mát là $-\ln 0{,}245 \approx 1{,}41$, khá lớn. Nếu mô hình gán 0,9 cho chó thì mất mát chỉ khoảng 0,105.
- Có một kết quả gọn: gradient của mất mát theo điểm $z_i$ chính là **xác suất dự đoán trừ nhãn thật**, $p_i - y_i$ (nhãn thật viết dạng one-hot: chó là $[0, 1, 0]$). Ở đây là $[0{,}665;\ -0{,}755;\ 0{,}090]$. Trừ gradient nghĩa là **giảm điểm** của mèo và chim, **tăng điểm** của chó.

Quá trình lặp qua nhiều mẫu giúp mô hình học được ranh giới giữa các loại.

## Softmax khác sigmoid nhiều nhãn

- **Một trong nhiều lớp loại trừ nhau:** ảnh chỉ có một nhãn chính trong `{mèo, chó, chim}`. Softmax phù hợp vì xác suất các lớp cạnh tranh nhau và cộng thành 1.
- **Nhiều nhãn có thể cùng đúng:** ảnh có thể vừa có chó vừa có người. Thường dùng một **sigmoid riêng** cho mỗi nhãn; xác suất không cần cộng thành 1.

Chọn sai cách diễn đạt bài toán sẽ làm mô hình buộc các kết quả vào nhau một cách không hợp lý. Ví dụ ảnh có thể chứa cả người và chó, nên không nên ép tổng hai xác suất thành đúng 100% nếu mục tiêu là nhận ra tất cả vật thể.

## Xác suất không tự động là độ tin cậy hoàn hảo

Con số 66,5% là đầu ra của mô hình. Chỉ khi mô hình được hiệu chỉnh và kiểm tra phù hợp mới nên hiểu rằng trong nhiều dự đoán tương tự, khoảng hai phần ba là đúng. Điểm Softmax cao không chứng minh ảnh rõ, dữ liệu đại diện hay hệ thống an toàn. Hãy xem tập kiểm thử và các lỗi theo từng lớp.

## Những chỗ dễ nhầm

- **Coi điểm (logit) là xác suất.** Phải qua Softmax mới thành xác suất.
- **Nhầm Softmax với sigmoid.** Softmax cho các lớp loại trừ nhau, sigmoid riêng lẻ cho nhiều nhãn cùng đúng.
- **Nghĩ xác suất cao là chắc chắn đúng.**
- **Quên rằng chỉ khoảng cách giữa các điểm quan trọng,** không phải độ lớn tuyệt đối.

## Tóm tắt

- Softmax đổi các điểm thành xác suất dương cộng lại bằng 1: $P(i) = e^{z_i} / \sum_j e^{z_j}$.
- Dự đoán là lớp có xác suất lớn nhất.
- Huấn luyện bằng cross-entropy và Gradient Descent; gradient theo điểm là $p_i - y_i$.
- Dùng Softmax khi các lớp loại trừ nhau; dùng sigmoid riêng cho bài nhiều nhãn.

## Tự kiểm tra

1. Nếu Softmax cho $\{0{,}1;\ 0{,}7;\ 0{,}2\}$, lớp nào được dự đoán và tổng ba giá trị là bao nhiêu?
2. Nếu một ảnh được phép có hai nhãn đúng cùng lúc, Softmax có phải lựa chọn mặc định không?
3. Tính Softmax của hai điểm $[0, 0]$.

**Đáp án.** (1) Lớp thứ hai vì 0,7 lớn nhất; tổng là 1,0. (2) Không; cần cách phân loại nhiều nhãn, thường dùng sigmoid độc lập cho từng nhãn. (3) $e^0 = 1$ cho cả hai nên mỗi lớp là $1/(1 + 1) = 0{,}5$.

**Nguồn:** [MLP phân loại nhiều lớp và xác suất Softmax trong tài liệu scikit-learn](https://scikit-learn.org/stable/modules/neural_networks_supervised.html) và [lộ trình AI trên OLM](https://olm.vn/bg/tri-tue-nhan-tao).
