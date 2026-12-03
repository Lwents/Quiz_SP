# Bài 17: Tối ưu lồi và vì sao nghiệm đáng tin

**Mục tiêu:** Giải thích được hàm mục tiêu, miền khả thi, nghiệm tối ưu và vai trò của Gradient Descent trong một bài toán lồi.

## Ôn lại kiến thức cần có

- **Đạo hàm** (Toán 11): đạo hàm của $f(w)$ cho biết hàm đang tăng hay giảm và nhanh tới đâu. Ví dụ $f(w) = (w-3)^2$ có $f'(w) = 2(w-3)$.
- **Cực tiểu:** điểm mà hàm có giá trị nhỏ nhất. Với hàm $(w-3)^2$, cực tiểu tại $w = 3$ vì giá trị bình phương không thể âm.
- **Bất phương trình:** điều kiện như $w \ge 0$ chỉ cho phép một nửa trục số.
- **Hàm lồi** (bài trước): hàm hình cái bát, chỉ có một đáy.
- **Gradient Descent** (bài Gradient Descent): lặp lại $w \leftarrow w - \eta f'(w)$ với $\eta$ là tốc độ học.

## Tối ưu là tìm cách tốt nhất theo một thước đo

Một mô hình có thể dự đoán nhiều kiểu bằng các trọng số khác nhau. Ta cần một con số để so sánh, chẳng hạn tổng bình phương sai số. Con số cần giảm gọi là **hàm mục tiêu** hoặc **hàm mất mát**. Tối ưu hóa nghĩa là tìm trọng số làm con số ấy nhỏ nhất, đồng thời vẫn tuân theo các điều kiện bắt buộc.

Ví dụ chọn kích thước hộp giao hàng: muốn giảm lượng vật liệu dùng nhưng vẫn phải chứa đồ và chịu được tải. "Ít vật liệu nhất" là mục tiêu; "đồ vừa trong hộp" là ràng buộc.

## Từ mất mát sang nghiệm

Trong hồi quy, biến quyết định là trọng số $w$. Hàm mất mát có thể là:

$$J(w) = \frac{1}{N} \sum_{i=1}^{N} (y_i - \hat{y}_i)^2$$

Tức là trung bình của bình phương chênh lệch giữa giá trị thật và giá trị dự đoán.

Tập các trọng số được phép gọi là **miền khả thi**. Nếu không có ràng buộc riêng, miền có thể là toàn bộ các vector trọng số. Trọng số đạt giá trị $J$ nhỏ nhất là **nghiệm tối ưu** của bài toán.

Gradient Descent bắt đầu ở một điểm rồi đi theo hướng làm $J$ giảm. Trên hàm lồi trơn, với tốc độ học thích hợp, phương pháp tiến tới nghiệm toàn cục. Nếu bước quá lớn, có thể nhảy qua đáy; quá nhỏ thì học lâu.

## Không phải mọi bài tối ưu đều lồi

Mạng nơ-ron sâu có hàm mất mát phức tạp, thường không lồi. Gradient Descent vẫn hữu ích trong thực tế nhưng không có cùng bảo đảm tìm đúng đáy toàn cục như bài toán lồi. Ngoài ra, dữ liệu bẩn hoặc mục tiêu đặt sai vẫn tạo ra nghiệm tối ưu cho một bài toán vô ích.

Vì thế cần hỏi hai câu khác nhau: "Thuật toán đã tối ưu được hàm mục tiêu chưa?" và "Hàm mục tiêu có đại diện đúng điều ta muốn không?". Câu thứ nhất là tính toán; câu thứ hai là thiết kế bài toán.

## Ví dụ Gradient Descent trên một chiếc bát

Xét $J(w) = (w-3)^2$. Điểm tốt nhất là $w = 3$ vì khi đó $J = 0$. Đạo hàm là $2(w-3)$, nên quy tắc cập nhật là:

$$w' = w - \eta \cdot 2(w - 3)$$

Trong đó $w'$ là giá trị mới của $w$ sau một bước.

Bắt đầu tại $w = 0$ với $\eta = 0{,}1$:

| Bước | $w$ | Đạo hàm $2(w-3)$ | $J(w)$ |
| --- | --- | --- | --- |
| 0 | 0 | $-6$ | 9 |
| 1 | 0,6 | $-4{,}8$ | 5,76 |
| 2 | 1,08 | $-3{,}84$ | 3,69 |
| 3 | 1,464 | $-3{,}07$ | 2,36 |
| 4 | 1,7712 | $-2{,}46$ | 1,51 |
| 5 | 2,017 | | 0,97 |

Mỗi bước nhân $J$ với $0{,}64$ (vì $w - 3$ được nhân với $0{,}8$), nên $J$ giảm đều về 0.

### Tốc độ học ảnh hưởng thế nào

Cũng xuất phát từ $w = 0$, năm bước đầu với các $\eta$ khác nhau:

| $\eta$ | Dãy $w$ | Nhận xét |
| --- | --- | --- |
| 0,1 | 0; 0,6; 1,08; 1,464; 1,771; 2,017 | Tiến dần đến 3 |
| 0,5 | 0; 3; 3; 3; 3; 3 | Tới nghiệm ngay bước đầu |
| 1,0 | 0; 6; 0; 6; 0; 6 | Nhảy qua lại, không hội tụ |
| 1,1 | 0; 6,6; $-1{,}32$; 8,18; $-3{,}22$; 10,47 | Phân kỳ, càng lúc càng xa |

Trong bài thật, ta theo dõi loss trên tập train và validation để biết mô hình đang học hay bắt đầu học thuộc.

## Bài tập có lời giải

Với $J(w) = (w-3)^2$, tại $w = 1$, gradient bằng bao nhiêu và bước $\eta = 0{,}1$ đưa $w$ tới đâu?

Gradient là $2(1-3) = -4$; $w' = 1 - 0{,}1 \times (-4) = 1{,}4$. Kết quả tiến gần 3.

Nếu ràng buộc yêu cầu $w \ge 0$ thì đó là phần nào của bài toán? Đó là **miền khả thi**; nếu đề yêu cầu $w$ nguyên nữa, nghiệm còn phải thuộc các số nguyên không âm.

## Những chỗ dễ nhầm

- **Nhầm hàm mục tiêu với ràng buộc.** Mục tiêu là thứ cần làm nhỏ nhất; ràng buộc là điều kiện bắt buộc.
- **Tưởng tăng $\eta$ luôn học nhanh hơn.** Quá lớn thì dao động hoặc phân kỳ.
- **Tưởng nghiệm tối ưu tức là mô hình tốt.** Nó chỉ tốt theo hàm mục tiêu ta đặt.
- **Tưởng Gradient Descent luôn tìm đáy toàn cục.** Chỉ đảm bảo với hàm lồi.

## Tóm tắt

- Tối ưu là chọn trọng số làm hàm mục tiêu nhỏ nhất, trong miền khả thi.
- Với hàm lồi, mọi cực tiểu cục bộ đều là cực tiểu toàn cục.
- Tốc độ học $\eta$ vừa phải mới giúp Gradient Descent hội tụ.
- Tính toán tối ưu tốt chưa chắc bài toán đặt đúng.

## Tự kiểm tra

1. Nếu mục tiêu là giảm sai số nhưng trọng số phải không âm, "trọng số không âm" là gì?
2. Nếu hàm mục tiêu lồi, nó giúp ích ở đâu?
3. Với $J(w) = (w-3)^2$ và $\eta = 1$, bắt đầu từ $w = 0$, điều gì xảy ra?

**Đáp án.** (1) Một ràng buộc (xác định miền khả thi). (2) Một cực tiểu cục bộ cũng là cực tiểu toàn cục, nên việc tìm nghiệm có bảo đảm rõ hơn. (3) $w$ nhảy $0 \to 6 \to 0 \to 6$, không bao giờ tới 3.

**Nguồn tham khảo:** [Bài 17 về bài toán tối ưu lồi](https://machinelearningcoban.com/).
