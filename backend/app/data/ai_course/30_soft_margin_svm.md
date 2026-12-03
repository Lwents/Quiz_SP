# Bài 20: Soft margin khi dữ liệu không hoàn hảo

**Mục tiêu:** Hiểu vì sao SVM cho phép một số mẫu lọt vào lề, vai trò của $C$ và cách đánh đổi giữa biên rộng với lỗi train.

## Ôn lại kiến thức cần có

- **Lề và support vectors** (bài trước): lề là dải giữa $f = -1$ và $f = +1$; support vector nằm trên lề.
- **Điểm số có dấu:** $f(x) = w \cdot x + b$; nhãn $y = \pm 1$. Điểm được phân loại đúng và ngoài lề khi $y f(x) \ge 1$.
- **Hàm $\max(0, t)$:** bằng $t$ nếu $t > 0$, bằng 0 nếu ngược lại. Ví dụ $\max(0, 0{,}4) = 0{,}4$ và $\max(0, -2) = 0$.
- **Đánh đổi (trade-off):** tăng cái này thường làm giảm cái kia, như độ rộng lề và số lỗi.
- **Validation và cross-validation** (bài chia train và test): chọn siêu tham số bằng dữ liệu không dùng để huấn luyện.

## Trong dữ liệu thật, hai lớp hay chồng lên nhau

Điểm đo có nhiễu, ảnh có thể mờ, khách thuộc kiểu lai giữa hai nhóm. Nếu bắt SVM phân loại đúng mọi điểm train bằng một đường thẳng, thuật toán có thể xoay đường rất mạnh theo một mẫu lạ, hoặc không có nghiệm nào. **Soft margin** cho phép một số điểm nằm trong lề hoặc thậm chí ở phía sai, đồng thời phạt mức vi phạm.

Hình dung dải an toàn giữa hai làn đường. Một số xe đi sát hoặc lấn nhẹ qua vạch có thể chấp nhận, miễn là toàn bộ luồng giao thông ổn định hơn. **Hard margin** không cho phép vi phạm; soft margin cân bằng giữa độ rộng dải và số lần lấn.

## Slack: đo mức vi phạm

Với một mẫu có nhãn $y$ và điểm số $f(x)$, mức vi phạm lề (slack) là:

$$\xi = \max(0,\ 1 - y f(x))$$

| $y f(x)$ | $\xi$ | Ý nghĩa |
| --- | --- | --- |
| $\ge 1$ | 0 | Đúng phía và ngoài lề, không vi phạm |
| 0,6 | 0,4 | Đúng phía nhưng nằm trong lề |
| 0 | 1 | Nằm đúng trên đường biên |
| $-0{,}3$ | 1,3 | Sai phía đường biên |

Soft-margin SVM cân bằng hai việc:

$$\min_{w, b, \xi}\ \tfrac{1}{2}\|w\|^2 + C \sum_i \xi_i$$

Thành phần đầu $\tfrac{1}{2}\|w\|^2$ giữ lề rộng (lề $= 2/\|w\|$). Thành phần sau phạt tổng slack, với $C$ là hệ số phạt.

## $C$ đặt mức phạt

- **$C$ lớn:** phạt vi phạm nặng. Mô hình cố phân loại mẫu train đúng hơn, thu hẹp lề và dễ nhạy với nhiễu.
- **$C$ nhỏ:** chấp nhận vi phạm nhiều hơn để ưu tiên lề rộng; có thể bỏ qua cấu trúc thật nếu phạt quá nhẹ.

Không có giá trị $C$ đúng cho mọi bộ dữ liệu. Chọn nó trên tập validation hoặc bằng cross-validation. Tập test chỉ dùng sau cùng để ước lượng kết quả.

## Ví dụ có chạy máy

Chín điểm: lớp $-1$ gồm $(1,1), (2,1), (1,2), (2,2)$; lớp $+1$ gồm $(3,3), (4,3), (3,4), (4,4)$ và một điểm lạ $(1{,}8; 1{,}8)$ cũng được gắn nhãn $+1$ (có thể nhập sai nhãn). Chạy SVM tuyến tính:

| $C$ | $w$ | $b$ | Độ rộng lề | Số support vectors | Lỗi train |
| --- | --- | --- | --- | --- | --- |
| 0,1 | $(0{,}4;\ 0{,}4)$ | $-1{,}8$ | 3,54 | 8 | 1 |
| 1 | $(0{,}667;\ 0{,}666)$ | $-3{,}0$ | 2,12 | 5 | 1 |
| 1000 | $(0{,}666;\ 0{,}666)$ | $-3{,}0$ | 2,12 | 5 | 1 |

Cả ba đều xếp điểm lạ vào lớp sai (1 lỗi train): không đường thẳng nào vừa tách hai cụm vừa chiều theo điểm đó. Điều đổi theo $C$ là độ rộng lề: $C = 0{,}1$ cho lề rộng hơn nhiều (3,54) và nhiều điểm nằm trong lề hơn (8 support vectors); $C \ge 1$ cho lề hẹp hơn (2,12) và ít điểm vi phạm.

Slack của từng điểm khi $C = 0{,}1$: các điểm $0; 0{,}4; 0{,}4; 0{,}8; 0{,}4; 0; 0; 0; 1{,}36$ (điểm lạ có slack lớn nhất). Khi $C = 1$ slack tập trung chủ yếu vào điểm lạ ($1{,}6$) và điểm $(2,2)$ ($0{,}67$).

## Chọn $C$ có căn cứ

Chuẩn hóa đặc trưng trước, rồi thử vài giá trị $C$ (ví dụ 0,01; 0,1; 1; 10; 100) trên cùng các fold của cross-validation. Chọn theo chỉ số phù hợp mục tiêu, chẳng hạn recall nếu bỏ sót lớp bệnh nguy hiểm là chi phí lớn. Chỉ mở tập test một lần để báo kết quả cuối; nếu dùng test để chọn $C$, điểm test sẽ lạc quan vì ta đã điều chỉnh theo nó.

Slack không phải nhãn "dữ liệu sai". Một điểm có slack có thể là ngoại lệ thật, nhiễu đo, hoặc dấu hiệu mô hình chưa đủ phù hợp. Cần xem lại nguồn dữ liệu.

## Những chỗ dễ nhầm

- **Nghĩ $C$ lớn luôn tốt hơn.** $C$ lớn dễ chiều theo nhiễu.
- **Nghĩ $C$ nhỏ là mô hình tệ.** Nó dung thứ lỗi nhiều hơn, có thể tổng quát hóa tốt hơn.
- **Chọn $C$ theo điểm test.** Phải chọn bằng validation hoặc cross-validation.
- **Hiểu nhầm slack là xác suất.** Slack là mức vi phạm lề, không có ý nghĩa xác suất.

## Tóm tắt

- Soft margin cho phép vi phạm lề, phạt theo slack $\xi = \max(0, 1 - y f(x))$.
- Mục tiêu: $\tfrac{1}{2}\|w\|^2 + C \sum \xi_i$.
- $C$ lớn: nghiêm khắc với lỗi train, lề hẹp; $C$ nhỏ: lề rộng, chấp nhận lỗi.
- Chọn $C$ bằng validation/cross-validation.

## Tự kiểm tra

1. Tăng $C$ sẽ làm mô hình nhạy hơn hay dung thứ hơn với lỗi train?
2. Một mẫu $y = +1$ có $f(x) = 0{,}7$. Slack bằng bao nhiêu?
3. Một mẫu $y = -1$ có $f(x) = 1{,}5$. Slack bằng bao nhiêu và mẫu nằm ở đâu?

**Đáp án.** (1) Nhạy hơn, vì mức phạt vi phạm tăng; điều đó không bảo đảm test tốt hơn. (2) $y f = 0{,}7$ nên $\xi = 1 - 0{,}7 = 0{,}3$. (3) $y f = -1{,}5$ nên $\xi = 1 + 1{,}5 = 2{,}5$; mẫu nằm sai phía đường biên, khá xa.

**Nguồn tham khảo:** [Bài 20 về SVM soft margin](https://machinelearningcoban.com/).
