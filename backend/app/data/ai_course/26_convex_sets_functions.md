# Bài 16: Tập lồi và hàm lồi bằng hình dung

**Mục tiêu:** Nhận ra trực giác của tập lồi và hàm lồi, và hiểu vì sao chúng làm bài toán tìm cực tiểu dễ bảo đảm hơn.

## Ôn lại kiến thức cần có

- **Đoạn thẳng nối hai điểm** và **trung điểm** của nó. Trung điểm của hai số $a, b$ là $(a + b)/2$.
- **Đồ thị hàm bậc hai** $y = x^2$ là một parabol hướng lên, có đáy tại $x = 0$. Đồ thị $y = -x^2$ hướng xuống.
- **Cực tiểu của hàm số** (Toán 12): điểm mà giá trị hàm nhỏ nhất xung quanh đó. **Cực tiểu cục bộ** là thấp nhất trong một vùng nhỏ; **cực tiểu toàn cục** là thấp nhất trên toàn miền.
- **Đạo hàm cấp hai.** Nếu $f''(x) \ge 0$ với mọi $x$ thì đồ thị hàm cong lên như cái bát. Ví dụ $f(x) = x^2$ có $f'(x) = 2x$, $f''(x) = 2 > 0$.
- **Hàm mất mát** (bài trước): con số đo mô hình sai bao nhiêu theo trọng số; ta muốn tìm trọng số làm nó nhỏ nhất.

## Tập lồi là vùng không có "lõm"

Chọn hai điểm bất kỳ nằm trong một vùng. Nếu kéo một đoạn thẳng nối chúng mà đoạn ấy **luôn nằm trọn trong vùng**, vùng đó là **tập lồi**.

- Hình chữ nhật đặc, hình tròn đặc và một nửa mặt phẳng đều lồi.
- Hình mặt trăng khuyết hoặc hình chữ C thì **không** lồi: có hai điểm trong hình nhưng đoạn nối chúng đi ra ngoài.

Hãy tưởng tượng người đi bộ trong công viên: với một vùng lồi, nếu hai vị trí được phép đứng thì con đường thẳng nối hai vị trí ấy cũng không phải băng ra khỏi vùng hợp lệ.

## Hàm lồi là "cái bát" không có hố phụ

Hàm số lồi có đồ thị giống một chiếc bát hướng lên. Lấy hai điểm trên đồ thị, đoạn thẳng nối chúng **không nằm dưới** đồ thị. Ví dụ $f(x) = x^2$ là hàm lồi; nó có một đáy thấp nhất tại $x = 0$.

Nói bằng công thức, $f$ lồi nếu với mọi $x, y$ và mọi $t$ từ 0 đến 1:

$$f\big(t x + (1 - t) y\big) \le t f(x) + (1 - t) f(y)$$

Về trực giác: giá trị hàm tại một điểm nằm giữa $x$ và $y$ không vượt quá điểm tương ứng trên dây nối $f(x)$ với $f(y)$.

Điểm mấu chốt cho tối ưu: với hàm lồi trên miền lồi, **một cực tiểu cục bộ cũng là cực tiểu toàn cục**. Không có một "hố thấp hơn nữa" bị che sau ngọn đồi. Nếu có nhiều nghiệm cùng thấp nhất, tất cả đều là nghiệm tối ưu.

## Tại sao học máy quan tâm?

Hãy xem trọng số của mô hình là tọa độ có thể vặn. Hàm mất mát cho biết mỗi cách vặn sai số lớn hay nhỏ. Nếu hàm mất mát theo trọng số là lồi, việc tìm nghiệm tối ưu có cam kết toán học thuận lợi hơn: Gradient Descent không bị mắc lại ở một hố nhỏ rồi tưởng là đáy thật. Hồi quy bình phương tuyến tính có cấu trúc lồi; mạng nơ-ron nhiều lớp nói chung có bề mặt **không lồi**.

Đừng nhầm: dữ liệu có hình dạng lồi không tự làm mọi hàm mất mát thành lồi. Tính lồi là thuộc tính của cả hàm hay mô hình và cách tham số hóa, không chỉ của các điểm dữ liệu.

## Một phép thử bằng nét vẽ

Vẽ $y = x^2$: có một đáy duy nhất. Vẽ hàm lượn sóng $y = \sin x$ trong một khoảng dài: có nhiều đỉnh và đáy địa phương. Nếu đứng ở một đáy nhỏ, chỉ nhìn quanh một đoạn, chưa biết có đáy thấp hơn ở xa hay không. Đó là khác biệt trực quan giữa tối ưu lồi và không lồi.

Có thể kiểm tra bằng đạo hàm cấp hai: $f(x) = x^2$ có $f'' = 2 > 0$ nên lồi; $f(x) = \sin x$ có $f'' = -\sin x$ đổi dấu, khi dương khi âm, nên không lồi.

## Ví dụ làm từng bước

**Hàm $f(x) = x^2$** với hai đầu mút 0 và 2. Trung điểm là 1. Ở trung điểm, $f(1) = 1$. Trung bình giá trị hai đầu mút là $(f(0) + f(2))/2 = (0 + 4)/2 = 2$. Ta có $1 \le 2$, đúng như tính lồi dự đoán: điểm trên đồ thị ở giữa không vượt lên trên dây nối hai đầu.

**Hàm $f(x) = -x^2$** với hai đầu mút $-1$ và $1$. Ở trung điểm 0, giá trị là $f(0) = 0$. Trung bình hai đầu mút là $(f(-1) + f(1))/2 = (-1 - 1)/2 = -1$. Bất đẳng thức cần có sẽ là $0 \le -1$, **sai**. Đồ thị úp xuống nên đây là ví dụ **không lồi**.

**Với tập hợp**, chọn hai điểm bất kỳ bên trong một hình tròn đặc. Đoạn thẳng nối chúng vẫn nằm trong hình, vì thế hình tròn là tập lồi. Nếu vùng có hình chữ C, hai điểm ở hai đầu có thể nối bằng đoạn cắt ngang khoảng trống bên ngoài; vùng ấy không lồi.

## Cách tự kiểm tra một lời giải

Khi một bài toán nói là lồi, hãy hỏi:

1. Biến nào được chọn?
2. Miền cho phép có lồi không?
3. Hàm mục tiêu có lồi theo các biến đó không?

Nếu cả miền lẫn hàm đáp ứng điều kiện thích hợp, ta có bảo đảm mạnh rằng cực tiểu cục bộ cũng là cực tiểu toàn cục. Tính lồi không nói rằng dữ liệu sạch, nhãn đúng hay kết quả hữu ích; nó chỉ nói về hình dạng toán học của bài toán.

## Những chỗ dễ nhầm

- **Nhầm "lồi" với "có đáy".** Hàm có một đáy vẫn có thể không lồi nếu có chỗ cong ngược; phải kiểm tra theo định nghĩa hoặc đạo hàm cấp hai.
- **Cho rằng dữ liệu lồi thì hàm mất mát lồi.**
- **Nhầm dấu bất đẳng thức:** hàm lồi có giá trị tại điểm giữa **nhỏ hơn hoặc bằng** trung bình hai đầu.
- **Nghĩ tính lồi bảo đảm mô hình tốt.** Nó chỉ bảo đảm việc tìm cực tiểu.

## Tóm tắt

- Tập lồi: đoạn nối hai điểm bất kỳ trong tập luôn nằm trong tập.
- Hàm lồi: đồ thị như cái bát, đoạn nối hai điểm trên đồ thị không nằm dưới đồ thị.
- Với hàm lồi trên miền lồi, cực tiểu cục bộ cũng là cực tiểu toàn cục.
- Hồi quy bình phương tuyến tính là lồi; mạng nơ-ron nhiều lớp nói chung không lồi.

## Tự kiểm tra

1. Trong một vòng tròn đặc, chọn hai điểm bất kỳ bên trong. Đoạn thẳng nối chúng có ra ngoài không và hình tròn có là tập lồi không?
2. Một hàm có nhiều đáy thấp khác nhau có chắc lồi không?
3. Kiểm tra hàm $f(x) = x^2$ tại hai đầu mút 1 và 5: giá trị tại trung điểm so với trung bình hai đầu mút thế nào?

**Đáp án.** (1) Đoạn nối không ra ngoài, nên hình tròn là tập lồi. (2) Không; nhiều đáy cục bộ thường là dấu hiệu không lồi. (3) Trung điểm là 3, $f(3) = 9$. Trung bình hai đầu mút là $(1 + 25)/2 = 13$. Ta có $9 \le 13$, phù hợp với tính lồi.

**Nguồn tham khảo:** [Bài 16 về tập lồi và hàm lồi](https://machinelearningcoban.com/).
