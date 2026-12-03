# Bài 24: Gợi ý từ người dùng và sản phẩm giống nhau

**Mục tiêu:** Hiểu ma trận tương tác thưa và phân biệt cộng tác lọc dựa trên người dùng với dựa trên sản phẩm.

## Ôn lại kiến thức cần có

- **Ma trận:** bảng số có hàng và cột. Ở đây hàng là người dùng, cột là sản phẩm.
- **Trung bình:** tổng chia số lượng. Ví dụ điểm trung bình của $5$ và $1$ là $3$.
- **Cosine similarity** (bài trước): đo hai vector cùng hướng đến mức nào, nằm trong khoảng $-1$ đến $1$.
- **Trung bình có trọng số:** $\dfrac{\sum w_i x_i}{\sum w_i}$; người có trọng số lớn ảnh hưởng nhiều hơn.
- **Giá trị thiếu:** ô chưa có dữ liệu. Khác với giá trị 0.

## Cộng tác lọc dựa vào hành vi chung

Hai người thường cho điểm gần giống nhau hoặc cùng nghe nhiều bài có thể có sở thích gần nhau. **Collaborative filtering** (cộng tác lọc) khai thác mẫu hành vi của nhiều người thay vì chỉ đọc mô tả sản phẩm.

Ta biểu diễn dữ liệu thành bảng: hàng là người dùng, cột là phim/sản phẩm, ô là lượt xem, lượt mua hoặc điểm đánh giá. Bảng thường **thưa**: mỗi người chỉ tương tác với một phần nhỏ món có trong hệ thống.

```text
              Phim A   Phim B   Phim C
Người An         5        4       ?
Người Bình       5        ?        2
Người Chi        ?        4        1
```

Dấu `?` có nghĩa **chưa biết**. Không nên tự đổi nó thành 0 vì người chưa xem phim không đồng nghĩa với ghét phim.

## Hai kiểu tìm "hàng xóm"

- **User-user:** tìm những người có lịch sử giống An; xem họ thích gì mà An chưa xem.
- **Item-item:** tìm phim thường được người xem A cũng xem hoặc đánh giá tương tự; nếu An thích A, gợi ý các phim gần A.

Độ giống có thể tính bằng cosine hoặc tương quan trên các ô cả hai cùng đánh giá. Điểm dự đoán lấy trung bình có trọng số từ hàng xóm, ưu tiên những người hoặc phim giống hơn.

## Ví dụ tìm người hàng xóm giống mình

Ba người chấm hai bộ phim đầu: An chấm A=5, B=1; Bình chấm A=5, B=1; Chi chấm A=1, B=5. An chưa xem phim C; Bình chấm C=4, Chi chấm C=2.

**Bước 1: trừ điểm trung bình của mỗi người** (để so xu hướng thích chứ không so mức chấm dễ hay khó).

| Người | Điểm A, B | Trung bình | Sau khi trừ |
| --- | --- | --- | --- |
| An | 5, 1 | 3 | $+2, -2$ |
| Bình | 5, 1 | 3 | $+2, -2$ |
| Chi | 1, 5 | 3 | $-2, +2$ |

**Bước 2: cosine.** $\cos(\text{An}, \text{Binh}) = \dfrac{2\cdot 2 + (-2)(-2)}{\sqrt{8}\sqrt{8}} = \dfrac{8}{8} = 1$. $\cos(\text{An}, \text{Chi}) = \dfrac{2\cdot(-2) + (-2)\cdot 2}{8} = -1$. Bình giống An hoàn toàn; Chi có gu ngược lại.

**Bước 3: dự đoán điểm C cho An.** Chỉ dùng hàng xóm có độ giống dương (Bình). Bản minh họa đơn giản cho kết quả khoảng 4 vì Bình chấm 4. Hệ thật thường hiệu chỉnh theo mức chấm trung bình của mỗi người và trọng số độ giống, thay vì sao chép nguyên một đánh giá.

## Cần cẩn thận khi dữ liệu thưa

Một người chỉ trùng một phim với An chưa đủ để kết luận họ giống nhau. Thực tế cần số tương tác tối thiểu hoặc co độ giống về gần 0 khi có quá ít dữ liệu.

Người dùng mới chưa có lịch sử tạo ra **cold start**; sản phẩm mới chưa có ai tương tác cũng vậy. Gợi ý theo nội dung có thể giúp giai đoạn đầu.

Dữ liệu còn phản ánh sản phẩm được giới thiệu nhiều hơn, không hẳn sản phẩm được yêu thích hơn; thuật toán có thể củng cố sự phổ biến và làm nội dung ít phổ biến biến mất.

Không lấy đánh giá tương lai để tính hàng xóm khi đánh giá mô hình. Chia train/test theo thời gian nếu sản phẩm dự đoán điều người dùng sẽ thích tiếp theo; chia ngẫu nhiên có thể làm thông tin tương lai rò vào train.

Gợi ý cần tôn trọng quyền riêng tư, giải thích cách dùng dữ liệu và cho phép người dùng điều chỉnh hoặc xóa lịch sử theo chính sách sản phẩm.

## Những chỗ dễ nhầm

- **Coi ô trống là 0.** Đó là "chưa biết", không phải "ghét".
- **So điểm thô** mà không trừ trung bình: người chấm dễ và người chấm khó trông như không giống nhau.
- **Dùng hàng xóm có độ giống âm** như thể họ cùng gu.
- **Đánh giá bằng chia ngẫu nhiên** khi mục tiêu là dự đoán tương lai.

## Tóm tắt

- Cộng tác lọc dùng hành vi của nhiều người, không cần mô tả sản phẩm.
- User-user tìm người giống; item-item tìm sản phẩm giống.
- Dự đoán là trung bình có trọng số từ hàng xóm giống nhất.
- Cold start và dữ liệu thưa là rủi ro chính.

## Tự kiểm tra

1. Một ô trống trong ma trận tương tác cho biết gì?
2. User-user tìm ai giống ai?
3. Dùng ví dụ trên: vì sao không dùng điểm của Chi để dự đoán điểm C của An theo cách tính đơn giản?

**Đáp án.** (1) Chưa biết người đó thích hay không. (2) Tìm người dùng có lịch sử gần nhau. (3) Độ giống giữa An và Chi là $-1$ (gu ngược nhau), nên điểm của Chi không nên được dùng như tín hiệu cùng chiều.

**Nguồn tham khảo:** [Bài 24 về Neighborhood-Based Collaborative Filtering](https://machinelearningcoban.com/).
