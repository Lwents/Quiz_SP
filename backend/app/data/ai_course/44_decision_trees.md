# Bài 34: Cây quyết định ID3 hỏi câu nào trước?

**Mục tiêu:** Đọc được nút, nhánh và lá của cây quyết định, hiểu entropy và thông tin thu được khi chọn một câu hỏi.

## Ôn lại kiến thức cần có

- **Logarit cơ số 2:** $\log_2 2 = 1$, $\log_2 4 = 2$, $\log_2 \tfrac{1}{2} = -1$. Máy tính: $\log_2 x = \ln x / \ln 2$.
- **Xác suất của nhóm:** nếu 3 trong 4 hồ sơ được duyệt thì $p = 3/4$.
- **Trung bình có trọng số:** nhóm lớn đóng góp nhiều hơn nhóm nhỏ. Ví dụ nhóm 4 mẫu trong tổng 8 có trọng số $4/8$.
- **Cây và nhánh:** mỗi nút có thể tách thành các nút con.
- **Overfitting** (bài overfitting): mô hình học thuộc train nhưng kém trên dữ liệu mới.

## Cây hỏi lần lượt để đi tới dự đoán

Cây quyết định giống bảng câu hỏi. **Nút trong** hỏi một điều về dữ liệu; mỗi câu trả lời đi theo một **nhánh**; **lá** đưa ra dự đoán. Ví dụ duyệt hồ sơ:

```text
Có giấy tờ bắt buộc không?
├─ Không → yêu cầu bổ sung
└─ Có → kiểm tra tiêu chí tiếp theo
```

Cây dễ giải thích cho người mới vì có thể lần theo đúng đường từ dữ liệu tới dự đoán. Nhược điểm là cây sâu có thể ghi nhớ từng hồ sơ train.

## Entropy đo độ lẫn lộn

Nếu một nút toàn mẫu cùng nhãn, nó "thuần"; nếu nhãn chia đều, nó "lẫn" hơn. **Entropy** lượng hóa mức lẫn lộn, đơn vị bit:

$$H = -\sum_k p_k \log_2 p_k$$

Với hai nhãn, $H = 0$ khi nút thuần và $H = 1$ khi chia đều 50/50. Một vài giá trị để nhớ:

| Số mẫu (duyệt, từ chối) | $H$ (bit) |
| --- | --- |
| $(4, 0)$ | 0 |
| $(5, 1)$ | 0,650 |
| $(3, 1)$ | 0,811 |
| $(2, 4)$ hoặc $(4, 2)$ | 0,918 |
| $(3, 5)$ | 0,954 |
| $(7, 5)$ | 0,980 |
| $(3, 3)$ | 1 |

ID3 thử các câu hỏi và chọn câu làm giảm entropy nhiều nhất. Mức giảm đó gọi là **Information Gain**:

$$\text{Gain} = H_0 - \sum_{k} \frac{n_k}{n}\, H_k$$

Trong đó $H_0$ là entropy của nút cha, $n$ là số mẫu của nút cha, $n_k$ và $H_k$ là số mẫu và entropy của nhánh $k$.

## Ví dụ 1: câu hỏi hoàn hảo

Có 8 hồ sơ: 4 được duyệt và 4 từ chối, entropy ban đầu là 1 bit. Câu hỏi "đã nộp đủ giấy tờ chưa?" chia thành hai nhóm đều thuần (4 duyệt, 4 từ chối), nên entropy sau chia bằng 0 và gain bằng 1. Nếu câu hỏi "đến buổi sáng không?" tạo hai nhóm vẫn pha trộn 3/1 và 1/3 thì gain nhỏ hơn nhiều, cây chọn giấy tờ trước.

## Ví dụ 2: hai câu hỏi cạnh tranh

Tám hồ sơ: 3 duyệt và 5 từ chối. Hai đặc trưng: **đủ giấy tờ** (có hoặc không) và **thu nhập** (cao hoặc thấp).

| Đủ giấy tờ | Thu nhập | Kết quả | Số hồ sơ |
| --- | --- | --- | --- |
| Có | Cao | Duyệt | 2 |
| Có | Thấp | Duyệt | 1 |
| Có | Thấp | Từ chối | 1 |
| Không | Cao | Từ chối | 2 |
| Không | Thấp | Từ chối | 2 |

Entropy nút gốc: $H(3, 5) = 0{,}954$.

**Hỏi đủ giấy tờ:** nhánh "Có" có $(3, 1)$ với $H = 0{,}811$; nhánh "Không" có $(0, 4)$ với $H = 0$. Entropy sau chia: $\tfrac{4}{8}(0{,}811) + \tfrac{4}{8}(0) = 0{,}406$. Gain $= 0{,}954 - 0{,}406 = 0{,}549$.

**Hỏi thu nhập:** nhánh "Cao" có $(2, 2)$ với $H = 1$; nhánh "Thấp" có $(1, 3)$ với $H = 0{,}811$. Entropy sau chia: $\tfrac{4}{8}(1) + \tfrac{4}{8}(0{,}811) = 0{,}906$. Gain $= 0{,}954 - 0{,}906 = 0{,}049$.

Gain của giấy tờ (0,549) lớn hơn nhiều gain của thu nhập (0,049), nên ID3 hỏi **giấy tờ trước**.

**Lặp lại ở nhánh "Có giấy tờ"** $(3, 1)$: hỏi thu nhập, nhánh "Cao" có $(2, 0)$ thuần; nhánh "Thấp" có $(1, 1)$. Entropy sau chia $= \tfrac{2}{4}(0) + \tfrac{2}{4}(1) = 0{,}5$. Gain $= 0{,}811 - 0{,}5 = 0{,}311$. Nhánh "Không giấy tờ" đã thuần nên thành lá "từ chối".

```text
Đủ giấy tờ?
├─ Không → từ chối (4 hồ sơ, thuần)
└─ Có → Thu nhập?
         ├─ Cao → duyệt (2 hồ sơ, thuần)
         └─ Thấp → 1 duyệt, 1 từ chối (hai đặc trưng này chưa đủ để tách)
```

Lá cuối vẫn lẫn vì hai hồ sơ giống hệt nhau về đặc trưng nhưng khác kết quả. Cần thêm đặc trưng khác hoặc chấp nhận một lá không thuần.

## Ví dụ 3: tính gain với 12 hồ sơ

Giả sử có 12 hồ sơ: 7 qua và 5 chưa qua. $H(7, 5) \approx 0{,}980$.

- **Câu hỏi A (chuyên cần):** nhánh thứ nhất $(4, 2)$ với $H = 0{,}918$; nhánh kia $(3, 3)$ với $H = 1$. Entropy sau chia $= \tfrac{6}{12}(0{,}918) + \tfrac{6}{12}(1) = 0{,}959$. Gain $\approx 0{,}021$.
- **Câu hỏi B (đã luyện bài):** nhánh thứ nhất $(5, 1)$ với $H = 0{,}650$; nhánh kia $(2, 4)$ với $H = 0{,}918$. Entropy sau chia $= \tfrac{6}{12}(0{,}650) + \tfrac{6}{12}(0{,}918) = 0{,}784$. Gain $\approx 0{,}196$.

B làm giảm độ lẫn nhiều hơn, nên ID3 thử B trước. Số liệu chỉ để luyện cách tính, không phải kết luận về sinh viên thật.

## Lặp lại và dừng

Sau câu hỏi đầu, thuật toán tiếp tục tìm câu có gain tốt nhất trong từng nhánh. Dừng khi nút đủ thuần, hết câu hỏi, hoặc đạt giới hạn đã chọn. Cây thực tế có thể cần xử lý đặc trưng số bằng ngưỡng như `thu_nhập ≤ 20`, cũng như giá trị thiếu.

Nếu cứ chia tới khi mỗi hồ sơ riêng thành một lá, cây ghi nhớ cả nhiễu. Giới hạn độ sâu, yêu cầu số mẫu tối thiểu trong lá hoặc cắt tỉa (pruning) giúp giảm overfitting. Dùng validation để chọn; đừng để cây lớn vô hạn chỉ để tăng điểm train.

## Những chỗ dễ nhầm

- **Quên trọng số** $n_k/n$ khi tính entropy sau chia.
- **Chọn câu hỏi cho nhánh nhiều mẫu nhất** thay vì gain lớn nhất.
- **Đọc entropy 0 là mô hình tốt.** Nó chỉ nói nút thuần trên train.
- **Để cây sâu vô hạn.**

## Tóm tắt

- Cây gồm nút hỏi, nhánh trả lời và lá dự đoán.
- Entropy $H = -\sum p_k \log_2 p_k$ đo độ lẫn lộn.
- ID3 chọn câu có Information Gain lớn nhất, rồi lặp lại ở từng nhánh.
- Giới hạn độ sâu hoặc cắt tỉa để tránh overfitting.

## Tự kiểm tra

1. Nếu mọi hồ sơ trong một lá đều cùng nhãn, entropy của lá gần bao nhiêu?
2. Câu hỏi nào được ID3 ưu tiên?
3. Một nút có 4 mẫu chia $(2, 2)$. Entropy bằng bao nhiêu?

**Đáp án.** (1) 0. (2) Câu làm giảm entropy nhiều nhất, tức có information gain lớn nhất. (3) $-0{,}5\log_2 0{,}5 - 0{,}5 \log_2 0{,}5 = 1$ bit.

**Nguồn tham khảo:** [Bài 34 về Decision Trees (ID3)](https://machinelearningcoban.com/) và [tài liệu cây quyết định của scikit-learn](https://scikit-learn.org/stable/modules/tree.html).
