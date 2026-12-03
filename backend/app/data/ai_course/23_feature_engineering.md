# Bài 11: Biến dữ liệu thô thành đặc trưng hữu ích

**Mục tiêu:** Mô tả được đường đi từ dữ liệu thô qua biến đổi đặc trưng tới mô hình, và tránh rò rỉ thông tin giữa train với test.

## Ôn lại kiến thức cần có

- **Đặc trưng và nhãn** (bài đầu tiên): đặc trưng là các cột đầu vào, nhãn là đáp án cần dự đoán.
- **Dữ liệu số và dữ liệu danh mục.** Số (khối lượng 2,5 kg) có thứ tự và phép cộng. Danh mục (khu vực Bắc, Trung, Nam) chỉ là tên, không có thứ tự hay độ lớn.
- **Chuẩn hóa** $z = (x - \bar x)/\sigma$ với $\bar x$ và $\sigma$ là trung bình và độ lệch chuẩn tính trên tập **train** (bài *Học và kiểm tra*).
- **Rò rỉ dữ liệu:** thông tin của tập test hoặc của đáp án lọt vào lúc huấn luyện, làm điểm kiểm tra đẹp giả.
- **Ngày tháng:** từ một ngày có thể suy ra thứ trong tuần, tháng, cuối tuần hay không.

## Mô hình không đọc dữ liệu như con người

Một người nhìn dòng "đơn đặt hàng ngày 01/10, giao sau 3 ngày" có thể tự hiểu ngày trong tuần và thời gian giao. Phần lớn thuật toán cơ bản cần một biểu diễn số có cấu trúc rõ ràng. **Feature engineering** (kỹ thuật đặc trưng) là bước chọn, tạo và biến đổi các đặc trưng để dữ liệu nói đúng điều liên quan đến mục tiêu.

Ví dụ muốn dự đoán thời gian giao hàng:

| Dữ liệu thô | Đặc trưng có thể tạo |
| --- | --- |
| Ngày đặt | Thứ trong tuần, tháng, cuối tuần hay không |
| Địa chỉ | Khu vực hoặc khoảng cách tới kho |
| "Nhanh", "thường" | Mã hóa loại dịch vụ |
| Cân nặng gói | Số đo đã đổi sang kg và kiểm tra giá trị thiếu |

## Một pipeline dễ kiểm tra

```text
dữ liệu thô → làm sạch → tạo/chọn đặc trưng → học mô hình → dự đoán
```

- **Làm sạch:** xử lý ô trống, đơn vị lẫn lộn và dữ liệu nhập sai.
- **Mã hóa:** đổi danh mục như "sáng/chiều" thành dạng số mà không tạo thứ tự giả.
- **Chọn hoặc tạo đặc trưng:** dùng thông tin phù hợp, chẳng hạn số ngày từ đơn đặt đến ngày giao.
- **Co giãn thang đo:** chuẩn hóa khi thuật toán phụ thuộc khoảng cách hoặc độ lớn hệ số.

## Mã hóa danh mục: one-hot, không đánh số

Giả sử cột `khu_vực` có ba giá trị. Nếu mã hóa thành số `Bắc = 1, Trung = 2, Nam = 3` thì mô hình thấy Bắc và Nam cách nhau 2, còn Bắc và Trung cách nhau 1, dù ba khu vực này vốn **ngang hàng**. Cách an toàn là **one-hot encoding**: mỗi giá trị thành một cột 0 hoặc 1.

| `khu_vực` | Cột Bắc | Cột Trung | Cột Nam |
| --- | ---: | ---: | ---: |
| Bắc | 1 | 0 | 0 |
| Trung | 0 | 1 | 0 |
| Nam | 0 | 0 | 1 |

Giờ khoảng cách giữa hai khu vực khác nhau luôn như nhau và không có thứ tự giả.

## Rò rỉ dữ liệu làm điểm kiểm tra giả đẹp

Chỉ học các phép biến đổi từ tập train. Nếu lấy trung bình của toàn bộ train lẫn test để chuẩn hóa, thông tin test đã lọt vào quy trình. Cùng lỗi xảy ra khi chọn đặc trưng sau khi đã nhìn nhãn test hoặc khi đưa kết quả tương lai vào làm đầu vào.

Giải pháp là đóng gói biến đổi và mô hình trong cùng **pipeline**: gọi `fit` trên train; pipeline tự học phép đổi từ train rồi áp dụng y hệt cho test và dữ liệu mới. Trong hệ thống thực tế, cần lưu pipeline để dùng đúng cùng thứ tự cột khi triển khai.

```python
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

# X_train, X_test là DataFrame có các cột khu_vuc, khoi_luong_kg, thu_trong_tuan.
preprocess = ColumnTransformer([
    ("khu_vuc", OneHotEncoder(handle_unknown="ignore"), ["khu_vuc"]),
    ("so", StandardScaler(), ["khoi_luong_kg", "thu_trong_tuan"]),
])
model = make_pipeline(preprocess, LogisticRegression(max_iter=1000))
model.fit(X_train, y_train)            # học phép đổi CHỈ từ train
print(model.score(X_test, y_test))     # test dùng đúng phép đổi đã học
```

Trong đoạn mã này, `OneHotEncoder` biến `khu_vuc` thành các cột 0/1 và `StandardScaler` chuẩn hóa hai cột số, nhưng tất cả đều chỉ học từ `X_train` khi gọi `fit`. Khi gọi `score` trên test, pipeline chỉ **áp dụng** phép đổi đã học, không học lại.

## Cần giữ điều gì khi biến đổi?

Mục đích không phải tạo thật nhiều cột mà là giữ thông tin có liên quan mà mô hình có thể dùng. Nếu dự đoán loại đa giác, số cạnh quan trọng hơn màu; nếu dự đoán màu, cột số cạnh có thể không giúp ích. Trước khi thêm một đặc trưng, hãy hỏi:

1. Nó có sẵn tại **thời điểm cần dự đoán** không?
2. Có thể tính **ổn định** không?
3. Nó có vô tình **tiết lộ đáp án** không?

## Làm thử: dự đoán đơn hàng giao trễ

Giả sử mỗi đơn có `khu_vực`, `khối_lượng_kg`, `ngày_đặt`, còn nhãn cần dự đoán là `giao_trễ`.

1. Kiểm tra dữ liệu thiếu và đơn vị. Đổi mọi khối lượng về kg; không để một số dòng là gam.
2. Từ `ngày_đặt`, tạo `thứ_trong_tuần` và `cuối_tuần`. Đây là thông tin số hóa từ ngày, không đưa nguyên văn ngày vào mô hình mà không suy nghĩ.
3. `khu_vực` là danh mục không có thứ tự. Dùng one-hot encoding, không mã hóa thành 1, 2, 3 vì như vậy có thể khiến mô hình nghĩ Nam "lớn gấp ba" Bắc.
4. Tách train và test. Học giá trị điền thiếu, bộ mã hóa và phép chuẩn hóa chỉ trên train; áp dụng lại các bộ đã học cho validation và test.
5. Mọi đặc trưng phải có tại lúc cần dự đoán. Cột `ngày_giao_thực_tế` tiết lộ thẳng việc giao trễ, nên dùng nó sẽ tạo **rò rỉ mục tiêu**.

Với nhiều cột, pipeline tự động hóa thứ tự bước giúp tránh quên dùng cùng phép biến đổi ở lúc triển khai. Một kỹ sư khác phải có thể nhìn tên đặc trưng và hiểu nó được tính từ dữ liệu nào.

## Những chỗ dễ nhầm

- **Đánh số danh mục** (1, 2, 3) khiến mô hình thấy thứ tự giả.
- **Chuẩn hóa trước khi tách train và test.**
- **Dùng đặc trưng có sau thời điểm dự đoán** (rò rỉ mục tiêu).
- **Tạo thật nhiều cột** mà không cần thiết.

## Tóm tắt

- Feature engineering biến dữ liệu thô thành đặc trưng số có ý nghĩa, theo pipeline: làm sạch, mã hóa, tạo đặc trưng, chuẩn hóa, học.
- Danh mục không có thứ tự nên dùng one-hot.
- Mọi phép biến đổi chỉ học từ train rồi áp dụng cho test; dùng pipeline để chắc chắn.
- Mỗi đặc trưng phải có sẵn khi dự đoán và không tiết lộ đáp án.

## Tự kiểm tra

1. Mục tiêu là dự đoán khách có hủy đăng ký trước cuối tháng không. Cột `ngày_hủy` có được dùng làm đầu vào không?
2. Cột `số_lần_đăng_nhập_7_ngày_gần_nhất` có phù hợp không?
3. Bạn chuẩn hóa toàn bộ dữ liệu trước khi tách train và test. Có vấn đề gì và cách đúng là gì?

**Đáp án.** (1) Không, vì nó chứa chính thời điểm hay sự kiện cần dự đoán. (2) Có thể, nếu bảy ngày ấy nằm trước thời điểm ra quyết định và được tính giống nhau khi dùng thật. (3) Phép chuẩn hóa đã nhìn thấy thống kê của test (rò rỉ dữ liệu). Cách đúng: tách dữ liệu trước, học bộ chuẩn hóa trên train rồi áp dụng lên test.

**Nguồn tham khảo:** [Bài 11 về Feature Engineering](https://machinelearningcoban.com/).
