# Bài 12: Bộ phân loại hai lớp và ngưỡng quyết định

**Mục tiêu:** Hiểu rằng bộ phân loại tạo điểm hoặc xác suất rồi dùng ngưỡng để chọn nhãn, và giải thích được đánh đổi khi đổi ngưỡng.

## Ôn lại kiến thức cần có

- **PLA và Logistic Regression** (các bài trước): PLA cho một điểm tuyến tính và lấy dấu; Logistic cho xác suất trong khoảng 0 đến 1.
- **Ma trận nhầm lẫn** (bài Logistic 8 đặc trưng): hàng là nhãn thật, cột là nhãn dự đoán.
- **Phân số và phần trăm:** $2/3 \approx 66{,}7\%$.
- **So sánh bằng bất đẳng thức:** $s \ge 0{,}5$ nghĩa là $s$ lớn hơn hoặc bằng 0,5.
- **Xác suất:** số từ 0 đến 1; càng gần 1 càng có khả năng xảy ra.

## Từ điểm số tới quyết định

Một bộ phân loại nhị phân chọn giữa hai nhãn, ví dụ `+1` là "cần kiểm tra thêm" và `-1` là "chưa cần". Mô hình có thể tạo **điểm** $s(x)$: điểm cao nghiêng về lớp dương, điểm thấp nghiêng về lớp âm. Cách phổ biến là so điểm với một **ngưỡng**:

```text
nếu s(x) ≥ ngưỡng: dự đoán lớp dương
nếu s(x) < ngưỡng: dự đoán lớp âm
```

PLA dùng dấu của một hàm tuyến tính để quyết định phía nào của đường biên. Logistic Regression chuyển điểm tuyến tính thành xác suất trong khoảng 0–1 rồi thường dùng ngưỡng 0,5. Hai cách đều có thể vẽ ranh giới tuyến tính, nhưng cách diễn giải đầu ra khác nhau.

## Bốn loại kết quả

Quy ước một lớp là **dương** (lớp ta quan tâm, ví dụ "có nguy cơ"). So dự đoán với nhãn thật có bốn khả năng:

| | Thật sự dương | Thật sự âm |
| --- | --- | --- |
| **Dự đoán dương** | **TP** (đúng dương) | **FP** (báo nhầm) |
| **Dự đoán âm** | **FN** (bỏ sót) | **TN** (đúng âm) |

Hai độ đo thường dùng:

- **Precision** $= \dfrac{TP}{TP + FP}$: trong số mẫu bị báo dương, bao nhiêu mẫu thật sự dương.
- **Recall** $= \dfrac{TP}{TP + FN}$: trong số mẫu thật sự dương, mô hình tìm ra được bao nhiêu.

**F1** là trung bình điều hòa của hai độ đo: $F1 = \dfrac{2 \cdot \text{precision} \cdot \text{recall}}{\text{precision} + \text{recall}}$.

## Ngưỡng là quyết định theo mục đích

Giả sử hệ thống sàng lọc cảnh báo người có nguy cơ. **Hạ ngưỡng** sẽ bắt được nhiều trường hợp nguy cơ hơn, nhưng cũng có thể báo nhầm nhiều người. **Tăng ngưỡng** thường giảm cảnh báo nhầm nhưng dễ bỏ sót trường hợp thật.

Không có ngưỡng "đúng cho mọi nơi". Chọn nó theo chi phí của hai kiểu sai, khả năng xử lý cảnh báo và mức độ rủi ro. Trong y tế hoặc tài chính, một xác suất mô hình đưa ra không tự thay thế quy trình chuyên môn.

## Vì sao xem cả score lẫn nhãn?

Nếu chỉ lưu nhãn dự đoán, ta mất thông tin về mức độ gần ngưỡng. Mẫu có xác suất 0,51 và 0,99 đều bị gán lớp dương ở ngưỡng 0,5 nhưng mức chắc chắn biểu kiến khác nhau. Tuy nhiên, xác suất 0,99 cũng không đảm bảo đúng; cần kiểm tra cách mô hình được hiệu chỉnh.

Khi chấm mô hình, cần nêu rõ lớp dương là lớp nào, ngưỡng nào đã dùng và ma trận nhầm lẫn theo nhãn. Accuracy đơn độc có thể đánh lừa nếu một lớp chiếm đa số.

## Làm thử: đổi ngưỡng thì ai bị cảnh báo?

Có bốn hồ sơ; nhãn thật là `[dương, dương, âm, âm]`, mô hình trả xác suất dương `[0.70, 0.40, 0.30, 0.20]`.

| Ngưỡng | Dự đoán | TP | FP | FN | TN |
| ---: | --- | ---: | ---: | ---: | ---: |
| 0.50 | dương, âm, âm, âm | 1 | 0 | 1 | 2 |
| 0.30 | dương, dương, dương, âm | 2 | 1 | 0 | 1 |

Ở ngưỡng 0,50, mô hình bỏ sót hồ sơ thứ hai. Hạ ngưỡng xuống 0,30 thì bắt được cả hai mẫu dương, nhưng đồng thời gắn nhầm mẫu âm có xác suất 0,30. Tính các độ đo:

| Ngưỡng | Precision | Recall | F1 |
| ---: | ---: | ---: | ---: |
| 0.50 | $1/1 = 100\%$ | $1/2 = 50\%$ | $\approx 0{,}67$ |
| 0.30 | $2/3 \approx 67\%$ | $2/2 = 100\%$ | $0{,}80$ |

**Recall tăng, precision giảm.** Nếu đây là kiểm tra ban đầu rẻ và bỏ sót nguy hiểm, ngưỡng thấp có thể hợp lý. Nếu mỗi cảnh báo rất tốn kém, cần cân nhắc báo nhầm.

## Từ score sang đường biên

Một bộ phân loại tuyến tính dùng $s(x) = w_0 + w_1x_1 + w_2x_2$. Với ngưỡng 0, đường $s(x) = 0$ là ranh giới; hai phía mang hai nhãn khác nhau. Logistic Regression có thể biến $s$ thành xác suất qua sigmoid rồi dùng ngưỡng 0,5 hoặc một ngưỡng khác. **Đổi ngưỡng làm đổi quyết định, không làm các trọng số đã học tự biến thành mô hình mới.**

## Những chỗ dễ nhầm

- **Nghĩ ngưỡng 0,5 là bắt buộc.** Đó chỉ là mặc định.
- **Cho rằng giảm ngưỡng luôn tốt hơn.** Nó đổi bỏ sót lấy báo nhầm.
- **Không nói rõ lớp dương và ngưỡng** khi công bố kết quả.
- **Chỉ báo accuracy** khi hai lớp lệch nhau.

## Tóm tắt

- Bộ phân loại cho điểm hoặc xác suất, rồi so với ngưỡng để chọn nhãn.
- Bốn loại kết quả: TP, FP, FN, TN; từ đó tính precision và recall.
- Hạ ngưỡng thường tăng recall và giảm precision; tăng ngưỡng làm ngược lại.
- Ngưỡng chọn theo chi phí của hai kiểu sai.

## Tự kiểm tra

1. Trong bảng ví dụ, nếu ngưỡng là 0,40 và quy tắc dùng `>=`, mẫu thứ hai (xác suất 0,40) được xếp lớp nào?
2. Cần ghi gì khi công bố kết quả phân loại?
3. Ngưỡng giảm từ 0,5 xuống 0,3. Hệ thống thường gọi nhiều hay ít trường hợp là dương hơn? Điều đó có tự đảm bảo mô hình tốt hơn không?

**Đáp án.** (1) Lớp dương, vì $0{,}40 \ge 0{,}40$. (2) Lớp dương là lớp nào, ngưỡng, cách chia dữ liệu và các số TP, FP, FN, TN. (3) Nhiều hơn. Không tự đảm bảo mô hình tốt hơn: nó đổi số lần bỏ sót và báo nhầm, nên cần đo theo mục tiêu.

**Nguồn tham khảo:** [Bài 12 về bộ phân loại nhị phân](https://machinelearningcoban.com/).
