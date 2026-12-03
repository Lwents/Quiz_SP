# Bài 31: MLE và MAP ước lượng tham số ra sao?

**Mục tiêu:** Phân biệt ước lượng hợp lý cực đại (MLE) với ước lượng hậu nghiệm cực đại (MAP) qua ví dụ tung đồng xu.

## Ôn lại kiến thức cần có

- **Xác suất của dãy sự kiện độc lập:** nhân các xác suất. Tung 3 lần ra N, N, S với $P(N) = p$ thì xác suất là $p \cdot p \cdot (1-p)$.
- **Logarit tự nhiên:** $\ln(ab) = \ln a + \ln b$ và $\ln(a^n) = n \ln a$. Logarit biến tích thành tổng nên dễ lấy đạo hàm.
- **Đạo hàm bằng 0:** điểm làm hàm đạt cực đại hoặc cực tiểu. Đạo hàm của $\ln p$ là $1/p$.
- **Xác suất có điều kiện và Bayes** (bài trước): $P(A \mid B) \propto P(B \mid A) P(A)$.
- **Mode:** giá trị mà phân phối đạt đỉnh cao nhất.

## Tham số nào có thể giải thích dữ liệu?

Giả sử đồng xu có xác suất ngửa chưa biết là $p$. Ta tung 10 lần và thấy 8 lần ngửa. Muốn chọn giá trị $p$ phù hợp với quan sát.

**Likelihood** (hàm hợp lý) không hỏi "xác suất tham số đúng là bao nhiêu"; nó hỏi: *nếu tham số là $p$, dữ liệu đã quan sát dễ xảy ra tới mức nào?* Với đồng xu độc lập, phần phụ thuộc vào $p$ của likelihood là:

$$L(p) = p^8 (1-p)^2$$

## MLE chọn giá trị hợp dữ liệu quan sát nhất

**Maximum Likelihood Estimation (MLE)** chọn $p$ làm likelihood lớn nhất. Để tìm, lấy logarit (bỏ hằng số tổ hợp):

$$\ell(p) = 8 \ln p + 2 \ln(1-p)$$

Đạo hàm: $\dfrac{8}{p} - \dfrac{2}{1-p}$. Cho bằng 0: $8(1-p) = 2p$, suy ra $8 = 10p$, tức $p = 0{,}8$.

Bảng so sánh vài giá trị $p$ (giá trị $L(p) = p^8(1-p)^2$):

| $p$ | $L(p)$ |
| --- | --- |
| 0,5 | 0,00098 |
| 0,7 | 0,00519 |
| 0,8 | 0,00671 |
| 0,9 | 0,00430 |

Đỉnh nằm ở $p = 0{,}8$, đúng với kết quả đạo hàm. Đây là ước lượng hợp lý cho mẫu đã thấy, nhưng nếu chỉ tung hai lần và cả hai đều ngửa, MLE sẽ là 1 dù dữ liệu còn rất ít.

## MAP thêm hiểu biết ban đầu

**Maximum A Posteriori (MAP)** tối đa hóa xác suất hậu nghiệm: likelihood nhân prior (niềm tin hoặc xu hướng ban đầu). Nếu trước thí nghiệm ta tin nhẹ rằng đồng xu không lệch nhiều, prior kéo ước lượng khỏi cực trị khi mẫu ít.

Dùng prior Beta đối xứng $\text{Beta}(2,2)$ cho đồng xu 8 ngửa, 2 sấp: phân phối hậu nghiệm là $\text{Beta}(2 + 8,\ 2 + 2) = \text{Beta}(10, 4)$, mode của nó là:

$$\frac{10 - 1}{10 + 4 - 2} = \frac{9}{12} = 0{,}75$$

MLE cho $0{,}8$; MAP cho $0{,}75$ vì prior thêm ảnh hưởng.

Prior kéo ước lượng về giữa khi mẫu nhỏ, và ảnh hưởng nhỏ dần khi dữ liệu lớn:

| Dữ liệu | MLE | MAP với $\text{Beta}(2,2)$ |
| --- | --- | --- |
| 2 ngửa trên 2 lần | 1,0 | $3/4 = 0{,}75$ |
| 8 ngửa trên 10 lần | 0,8 | $9/12 = 0{,}75$ |
| 800 ngửa trên 1.000 lần | 0,8 | $801/1.002 \approx 0{,}799$ |

Công thức MAP ở đây là $(h + 1)/(n + 2)$ với $h$ là số lần ngửa trong $n$ lần tung.

## Không biến prior thành sự thật

MAP phụ thuộc prior đã chọn. Một prior sai lệch có thể kéo kết quả sai hướng; cần giải thích giả định và xem độ nhạy khi đổi prior. MLE và MAP là cách ước lượng tham số, không tự chứng minh mô hình phù hợp với đời thực.

## Khi nào dùng mỗi cách?

MLE là lựa chọn tự nhiên khi muốn tối đa hóa mức phù hợp dữ liệu và không muốn đặt prior tường minh. MAP hữu ích khi có kiến thức trước hoặc muốn regularize nghiệm, nhưng phải nêu rõ prior và kiểm tra độ nhạy. Cả hai đều dựa trên mô hình xác suất; nếu mô hình không diễn tả được dữ liệu, phép tối ưu chính xác vẫn cho câu trả lời sai mục đích.

## Những chỗ dễ nhầm

- **Hiểu likelihood là xác suất của tham số.** Nó là khả năng của dữ liệu cho một tham số.
- **Tin MLE khi dữ liệu quá ít.**
- **Quên nêu prior** khi báo cáo MAP.
- **Nghĩ MAP luôn tốt hơn MLE.** Prior sai làm MAP tệ hơn.

## Tóm tắt

- MLE chọn tham số làm likelihood lớn nhất: với đồng xu, $\hat{p} = h/n$.
- MAP nhân thêm prior; với $\text{Beta}(2,2)$, $\hat{p} = (h+1)/(n+2)$.
- Prior ảnh hưởng mạnh khi mẫu nhỏ và yếu dần khi mẫu lớn.

## Tự kiểm tra

1. Với 8 lần ngửa trên 10 lần tung, MLE cho $p$ bao nhiêu?
2. Nếu MAP ra 0,75 trong ví dụ, phần khác với MLE đến từ đâu?
3. Tung 5 lần được 4 ngửa. Tính MLE và MAP với $\text{Beta}(2,2)$.

**Đáp án.** (1) $0{,}8$. (2) Prior đã chọn. (3) MLE $= 4/5 = 0{,}8$; MAP $= (4 + 1)/(5 + 2) = 5/7 \approx 0{,}714$.

**Nguồn tham khảo:** [Bài 31 về Maximum Likelihood và Maximum A Posteriori](https://machinelearningcoban.com/).
