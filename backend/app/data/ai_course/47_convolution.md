# Bài 37: Tích chập hai chiều trong CNN

**Mục tiêu:** Diễn giải được kernel, phép trượt, feature map và lý do CNN thường phù hợp ảnh hơn mạng Dense thuần.

## Ôn lại kiến thức cần có

- **Ảnh xám là ma trận số:** mỗi pixel là một số, ví dụ 0 là tối và 1 là sáng; ảnh `28 × 28` có 784 pixel.
- **Tích vô hướng:** nhân từng cặp số tương ứng rồi cộng lại. $(1,2,3) \cdot (4,5,6) = 4 + 10 + 18 = 32$.
- **Ma trận cỡ $m \times n$:** $m$ hàng và $n$ cột.
- **Lớp Dense** (bài Keras): nối mọi đầu vào với mọi nơ-ron, mỗi cặp có một trọng số riêng.
- **ReLU:** $\max(0, z)$.

## Nhìn vùng nhỏ thay vì nối mọi pixel cùng lúc

Ảnh có các pixel gần nhau thường liên quan: cạnh, nét bút và góc được tạo bởi những vùng cục bộ. Lớp **Conv2D** đặt một bộ lọc nhỏ (kernel) lên một vùng ảnh, nhân từng pixel với trọng số tương ứng rồi cộng lại. Sau đó bộ lọc trượt sang vùng kế tiếp và lặp phép tính.

```text
Ảnh đầu vào → kernel trượt qua từng vùng → bản đồ đặc trưng (feature map)
```

Kernel ban đầu có trọng số cần học. Một kernel có thể học phản ứng với cạnh dọc, nét cong hoặc họa tiết; chương trình không cần ta đặt tên cho bộ lọc trước.

## Ví dụ 1: tính một ô của feature map bằng tay

Một vùng ảnh `3 × 3` có phần sáng ở cột phải:

```text
0 0 1
0 0 1
0 0 1
```

Kernel phát hiện cạnh dọc:

```text
-1 0 1
-1 0 1
-1 0 1
```

Nhân từng cặp ô rồi cộng: mỗi hàng cho $(-1)\cdot 0 + 0 \cdot 0 + 1 \cdot 1 = 1$, ba hàng cho tổng $3$. Giá trị phản hồi lớn nghĩa là vùng này có khác biệt rõ giữa trái và phải theo chiều kernel. Nếu dùng ReLU, $\max(0, 3) = 3$ vẫn được giữ. Với vùng toàn một màu (ví dụ toàn 0 hoặc toàn 1), mỗi hàng cho $-1 + 0 + 1 = 0$ hoặc $0$, nên phản hồi bằng 0: kernel này không "thấy" gì ở vùng phẳng.

Trong thư viện ảnh, phép tính thường áp kernel theo dạng tương quan chéo (không lật kernel); tên lớp vẫn gọi là convolution.

## Ví dụ 2: trượt kernel trên cả ảnh 5×5

Ảnh `5 × 5`, mỗi hàng là `0 0 0 1 1` (cạnh sáng-tối giữa cột thứ ba và thứ tư). Kernel cạnh dọc như trên, stride 1, không padding. Kernel có `3 × 3` nên nhìn được ba vị trí theo chiều ngang và ba theo chiều dọc: feature map `3 × 3`.

| Vị trí ngang (cột) | Vùng nhìn thấy mỗi hàng | Phản hồi một hàng | Cộng ba hàng |
| --- | --- | --- | --- |
| Cột 1 đến 3 | `0 0 0` | 0 | 0 |
| Cột 2 đến 4 | `0 0 1` | 1 | 3 |
| Cột 3 đến 5 | `0 1 1` | 1 | 3 |

Vì ba hàng của ảnh giống nhau, feature map `3 × 3` có mỗi hàng là `0 3 3`: giá trị lớn xuất hiện đúng nơi có cạnh. Bộ lọc không cần biết trước vị trí cạnh; nó dò ở mọi chỗ.

## Một ví dụ kích thước

Ảnh xám `28 × 28` qua kernel `3 × 3` với stride 1 và không thêm viền (`valid`): mỗi chiều có $28 - 3 + 1 = 26$ vị trí nên mỗi bộ lọc cho bản đồ `26 × 26`. Với 32 bộ lọc, đầu ra là `26 × 26 × 32`. Với `padding="same"` và stride 1, chiều cao và rộng giữ nguyên `28 × 28`, đầu ra `28 × 28 × 32`; padding thêm giá trị viền để bộ lọc vẫn tính được ở sát mép.

- **Kernel size:** kích thước vùng nhìn một lần.
- **Stride:** số ô dịch chuyển mỗi lần; stride lớn làm đầu ra nhỏ hơn.
- **Padding:** có thêm viền hay không.
- **Số bộ lọc:** số loại mẫu mà lớp có thể phản ứng; đồng thời là số kênh đầu ra.

## Vì sao tiết kiệm tham số?

Cùng một bộ trọng số được dùng ở mọi vị trí. Mạng không cần học một bộ lọc riêng cho từng góc ảnh. So sánh số tham số cho ảnh xám `28 × 28`:

| Lớp | Cách tính | Tham số |
| --- | --- | --- |
| `Conv2D(32, kernel 3×3)` | $3 \times 3 \times 1 \times 32 + 32$ | 320 |
| `Dense(32)` trên 784 pixel | $784 \times 32 + 32$ | 25.120 |

Lớp tích chập dùng ít tham số hơn khoảng 78 lần, vì mỗi bộ lọc chỉ có 9 trọng số (cộng một bias) và chia sẻ trên toàn ảnh. Nó cũng nhận ra cùng một nét ở vị trí khác nhau.

Kernel không được đặt tên sẵn là "cạnh": các trọng số được học từ dữ liệu, và cần đủ ảnh đại diện để phản hồi có ý nghĩa.

## CNN ghép nhiều lớp

Lớp đầu có thể phát hiện cạnh nhỏ; các lớp sau kết hợp chúng thành nét, góc hoặc bộ phận lớn hơn. **Pooling** đôi khi giảm kích thước bản đồ, nhưng đây là phép lấy mẫu gộp riêng, không phải bản thân phép tích chập. Cuối mạng, các đặc trưng được đưa vào lớp phân loại.

CNN không tự hiểu nội dung ảnh và cũng có thể nhầm khi ảnh khác ánh sáng, góc nhìn hoặc nhóm dữ liệu huấn luyện. Cần chuẩn hóa đầu vào, kiểm tra lỗi theo nhóm và dùng tập test độc lập.

## Những chỗ dễ nhầm

- **Nhầm kích thước đầu ra:** quên trừ $k - 1$ khi không padding.
- **Nghĩ mỗi vị trí có kernel riêng.** Kernel được dùng chung.
- **Nhầm pooling với tích chập.**
- **Nghĩ kernel được lập trình sẵn là "cạnh".** Nó được học.

## Tóm tắt

- Kernel nhỏ trượt qua ảnh, mỗi vị trí nhân từng cặp rồi cộng, tạo feature map.
- Kích thước đầu ra mỗi chiều (không padding): $(n - k)/s + 1$, với $n$ là cạnh ảnh, $k$ là cạnh kernel, $s$ là stride.
- Chia sẻ trọng số giúp tiết kiệm tham số và nhận ra mẫu ở mọi vị trí.
- Nhiều lớp ghép lại tạo đặc trưng từ đơn giản đến phức tạp.

## Tự kiểm tra

1. Kernel `3×3` quét trên ảnh để làm gì?
2. Vì sao CNN dùng lại một kernel ở nhiều nơi?
3. Ảnh `10 × 10`, kernel `5 × 5`, stride 1, không padding: bản đồ đầu ra có kích thước bao nhiêu?

**Đáp án.** (1) Tính phản hồi cục bộ tại từng vị trí và tạo feature map. (2) Để phát hiện cùng kiểu mẫu ở các vị trí khác nhau và giảm số trọng số cần học. (3) $10 - 5 + 1 = 6$ mỗi chiều, tức `6 × 6`.

**Nguồn:** [Bài 37 về tích chập hai chiều](https://machinelearningcoban.com/) và [tài liệu Conv2D chính thức của Keras](https://keras.io/api/layers/convolution_layers/convolution2d/).
