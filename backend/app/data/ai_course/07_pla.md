# Perceptron (PLA): học đường phân chia hai nhóm

**Mục tiêu:** Đọc được nhãn `+1/-1`, công thức cập nhật PLA và vai trò của chuẩn hóa dữ liệu.

## Ôn lại kiến thức cần có

- **Phương trình đường thẳng** $a x + b y + c = 0$ (Toán 10). Đường này chia mặt phẳng thành hai phía: một phía có $a x + b y + c > 0$, phía kia có $< 0$. Ta dùng dấu của biểu thức để biết điểm nằm ở phía nào.
- **Điểm trong mặt phẳng.** Một khách hàng với (thu nhập, điểm tín dụng) là một điểm có hai tọa độ.
- **Nhân với $+1$ hoặc $-1$** giữ nguyên hoặc đổi dấu một số.
- **Phân loại nhị phân:** bài toán chỉ có hai nhóm, ví dụ duyệt hoặc từ chối.
- **Chuẩn hóa thang đo** (bài *Học và kiểm tra*): đổi các cột về thang gần nhau.

## Từ dự đoán số sang chọn nhóm

Trong bài vay vốn, mỗi khách hàng là một điểm với tọa độ `(thu nhập, điểm tín dụng)`. Ta muốn vẽ một đường sao cho khách **duyệt vay** nằm ở một phía, khách **từ chối** nằm ở phía kia. PLA học các trọng số của đường ấy qua một con số gọi là **điểm** (score):

$$\text{score} = w_0 + w_1 \times \text{income} + w_2 \times \text{credit\_score}$$

Quy ước trong **bài PLA của lớp** là: `score ≥ 0` dự đoán `+1` (duyệt), còn `score < 0` dự đoán `-1` (từ chối). Đây là quy ước nhãn của bài này, không phải quy tắc chung cho mọi bộ dữ liệu.

## Mô hình học ra sao?

Ban đầu chọn $w = 0$. Rồi đi qua từng khách hàng trong tập train. Nếu mô hình đoán **sai** (hoặc chưa phân biệt được), sửa trọng số về phía nhãn đúng. Với một mẫu đã thêm cột số 1 vào đầu, công thức cập nhật là:

$$w_{\text{new}} = w_{\text{old}} + \eta \, y_i \, x_i$$

Trong đó $y_i$ là $+1$ hoặc $-1$, và $\eta$ là learning rate (thường chọn 1).

- Khách đáng được duyệt ($+1$) mà bị từ chối: phép cộng đẩy điểm của khách đó **lên**.
- Khách đáng bị từ chối ($-1$) mà được duyệt: phép cộng một số âm kéo điểm **xuống**.

Khi huấn luyện, ta coi mẫu là **chưa đạt** nếu $y_i \times \text{score} \le 0$. Điểm bằng đúng 0 cũng bị tính là chưa đạt, nếu không thì lúc $w = 0$ mọi điểm đều bằng 0 và mô hình không bao giờ bắt đầu học.

## Ví dụ chạy tay: bốn khách hàng

Dùng thang đã chia: điểm tín dụng chia 100. Bốn khách (thu nhập, điểm tín dụng chia 100) và nhãn:

| Khách | (thu nhập, tín dụng/100) | Nhãn |
| --- | --- | --- |
| A | (30; 7,5) | +1 (duyệt) |
| B | (8; 5,5) | -1 (từ chối) |
| C | (25; 7,0) | +1 (duyệt) |
| D | (10; 5,2) | -1 (từ chối) |

Bắt đầu $w = [0, 0, 0]$, $\eta = 1$, mỗi khách có thêm cột 1 ở đầu. Duyệt theo thứ tự A, B, C, D:

| Lượt | Khách | Điểm | Kết quả | $w$ sau khi xử lý |
| --- | --- | --- | --- | --- |
| 1 | A (+1) | 0 | Chưa đạt: cập nhật | $[1;\ 30;\ 7{,}5]$ |
| 1 | B (-1) | 282,25 | Sai (đoán duyệt): cập nhật | $[0;\ 22;\ 2]$ |
| 1 | C (+1) | 564 | Đúng | không đổi |
| 1 | D (-1) | 230,4 | Sai: cập nhật | $[-1;\ 12;\ -3{,}2]$ |
| 2 | A, B, C, D | 335; 77,4; 37,1; -7,24 | B sai: cập nhật | $[-2;\ 4;\ -8{,}7]$ |
| 3 | A, B, C, D | 52,75; -17,85; 37,1; -7,24 | Cả bốn đều đúng | dừng |

Mô hình cuối cùng là $w = [-2;\ 4;\ -8{,}7]$. Kiểm tra: A có điểm $-2 + 4 \times 30 - 8{,}7 \times 7{,}5 = 52{,}75 > 0$ (đoán duyệt, đúng) và B có điểm $-2 + 4 \times 8 - 8{,}7 \times 5{,}5 = -17{,}85 < 0$ (đoán từ chối, đúng). Chỉ cần 4 lần cập nhật.

PLA dừng khi đi qua **toàn bộ** tập train mà không sai mẫu nào. **Nếu hai nhóm không thể tách hoàn toàn bằng một đường thẳng**, nó có thể không bao giờ dừng, nên phải đặt giới hạn số epoch.

## Vì sao điểm tín dụng chia 100?

Thu nhập trong bảng khoảng 5–40, điểm tín dụng khoảng 500–800. Hai số chênh nhau hàng chục lần khiến một cột lấn át về độ lớn khi cập nhật. Bài thực hành chia `credit_score / 100` để hai cột ở thang gần nhau hơn. Khi dự đoán khách mới `(15, 630)`, phải đưa vào `(15, 6.3)` cho **chính mô hình đã học bằng thang đó**.

## Những chỗ dễ nhầm

- **Dùng thang khác nhau giữa lúc học và lúc dự đoán.** Mô hình học trên điểm chia 100 thì khách mới cũng phải chia 100.
- **Nhầm điểm với xác suất.** `score = -2` không có nghĩa "xác suất 2%".
- **Quên cột số 1** nên mất hệ số tự do $w_0$.
- **Không giới hạn số epoch** với dữ liệu không tách được bằng đường thẳng.

## Tóm tắt

- PLA học một đường thẳng chia hai nhóm; nhãn là $+1$ hoặc $-1$.
- Cập nhật khi đoán sai: $w \leftarrow w + \eta \, y_i \, x_i$.
- Dừng khi không còn mẫu nào sai; phải có giới hạn epoch.
- Chuẩn hóa thang đo và dùng cùng một phép đổi cho cả dữ liệu mới.

## Tự kiểm tra

1. Mô hình tính `score = -2` cho một khách hàng. Kết luận gì?
2. Khách có nhãn $-1$ nhưng mô hình cho điểm $+5$. Phép cập nhật $w + \eta \, y_i \, x_i$ làm điểm của khách đó tăng hay giảm?
3. Vì sao phải chia điểm tín dụng cho 100 cả với khách mới?

**Đáp án.** (1) $-2 < 0$ nên dự đoán nhãn $-1$ (từ chối). Số $-2$ chưa phải "xác suất 2%"; PLA chỉ cho điểm và phía của đường phân chia. (2) Giảm, vì $y_i = -1$ nên ta cộng một vector ngược hướng với $x_i$, kéo điểm xuống. (3) Vì mô hình học trên dữ liệu đã chia 100; đưa vào số chưa chia thì mô hình thấy một khách có điểm tín dụng lớn gấp 100 lần bình thường.

**Nguồn học thêm:** [Perceptron trong tài liệu scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.linear_model.Perceptron.html) và [lộ trình OLM](https://olm.vn/bg/tri-tue-nhan-tao).
