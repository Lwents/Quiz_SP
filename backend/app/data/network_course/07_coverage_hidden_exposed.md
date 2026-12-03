# Vùng phủ, chuyển vùng, trạm ẩn và trạm lộ

**Mục tiêu:** Đọc được sơ đồ bốn trạm và tự nhận ra hai vấn đề trạm ẩn và trạm lộ bằng cách suy luận, thay vì học thuộc đáp án.

## Ôn lại kiến thức cần có

- **Vùng phủ sóng (cell).** Mỗi AP và mỗi máy trạm chỉ phát và thu được trong một phạm vi nhất định. Ngoài phạm vi đó, nó coi như không nghe thấy gì.
- **Va chạm.** Hai tín hiệu phát cùng lúc tại cùng một nơi sẽ trộn vào nhau. Nơi bị hỏng là nơi **thu** tín hiệu, không phải nơi phát.
- **Nghe trước khi nói** (bài *CSMA/CA*): máy kiểm tra kênh có rảnh không rồi mới phát. Máy chỉ biết kênh bận nếu **nghe được** ai đó đang phát.
- **Máy phát và máy thu** là hai vai khác nhau trong một lần truyền. Mỗi trạm đều có thể đóng cả hai vai ở những lúc khác nhau.

## Vùng phủ không phải hình tròn đẹp

Một AP chỉ phục vụ thiết bị trong vùng phủ của nó. Trong tòa nhà, sàn, tường và tủ kim loại làm vùng phủ méo khỏi hình tròn lý tưởng. **Site survey** là việc thử các vị trí đặt AP, đem máy trạm đi khắp nơi để đo mức thu sóng, nhiễu và tốc độ tại những chỗ thực sự cần dùng.

Khi máy trạm rời vùng của AP này và sang AP khác, quá trình đổi điểm kết nối gọi là **roaming** (chuyển vùng). Thiết kế tốt cần vùng phủ liên tục vừa đủ và cấu hình mạng cho phép chuyển đổi. Đặt các AP quá gần nhau trên cùng kênh có thể làm nhiễu tăng.

## Trạm ẩn: hai người cùng nói với một người nghe

Đặt ba trạm A, B, C trên một đường thẳng. B ở giữa; A và C đều nghe được B, nhưng A và C ở xa nhau nên **không nghe được nhau**.

```text
A ~~~~~ B ~~~~~ C        A và C đều nghe được B, nhưng không nghe được nhau
```

Giả sử A và C cùng muốn gửi cho B. A kiểm tra kênh thấy rảnh, C cũng kiểm tra thấy rảnh, nên cả hai phát cùng lúc. Hai tín hiệu **va chạm tại B**. C "nghe trước khi nói" không giúp được gì vì C không nghe được A.

Đây là lý do khi xét va chạm phải nhìn tại **máy thu B**, không chỉ tại máy phát. Trong bài *CSMA/CA*, cơ chế RTS/CTS giúp giải quyết trạm ẩn: C nghe được CTS của B nên biết kênh sắp bận dù không nghe được A.

## Trạm lộ: nghe tiếng nói nhưng không gây cản trở

Đặt bốn trạm A, B, C, D trên một đường thẳng, mỗi trạm chỉ nghe được trạm kề bên.

```text
A ~~~~~ B ~~~~~ C ~~~~~ D        mỗi trạm chỉ nghe được trạm kề bên
```

Giả sử B đang gửi cho A. C nghe được B nên tưởng kênh bận và không dám phát. Nhưng C muốn gửi cho D, và hai cuộc truyền này **có thể diễn ra đồng thời** mà không hỏng: tín hiệu của B tới A không lan tới D, và tín hiệu của C tới D không lan tới A. Nếu C luôn im lặng thì băng thông bị bỏ phí.

Đây là **trạm lộ**: một trạm trì hoãn dù cuộc truyền riêng của nó có thể an toàn. RTS/CTS không giải quyết được vấn đề này.

| Tình huống | Điều quan trọng tại máy thu | Hậu quả |
| --- | --- | --- |
| Trạm ẩn | Hai tín hiệu va chạm ở cùng một máy thu | Dữ liệu hỏng, phải gửi lại |
| Trạm lộ | Hai máy thu khác nhau có thể nhận được đồng thời | Bỏ phí băng thông vì chờ không cần thiết |

## Cách suy luận mà không cần học thuộc

Với mỗi tình huống, hỏi bốn câu:

1. Ai đang **phát**, ai là **máy thu**?
2. Trạm muốn phát có **nghe được** người đang phát không?
3. Hai tín hiệu có **cùng tới một máy thu** không?
4. Nếu cho phát cùng lúc, tín hiệu tại máy thu nào bị hỏng?

Nếu hai tín hiệu cùng tới một máy thu mà các trạm phát không nghe nhau thì là trạm ẩn. Nếu một trạm phải chờ dù hai máy thu khác nhau nhận được an toàn thì là trạm lộ.

## Những chỗ dễ nhầm

- **Nhầm vị trí xét va chạm.** Va chạm xảy ra ở máy thu, không phải ở máy phát.
- **Cho rằng "nghe trước khi nói" luôn đủ.** Nó không đủ khi hai máy phát không nghe được nhau.
- **Nhầm hai khái niệm.** Trạm ẩn gây ra va chạm; trạm lộ gây ra lãng phí, không gây va chạm.

## Tóm tắt

- Site survey đo thực tế vùng phủ; roaming là đổi AP khi di chuyển.
- Trạm ẩn: hai máy phát không nghe nhau, cùng gửi tới một máy thu, nên va chạm ở máy thu.
- Trạm lộ: một trạm bị chặn vô lý vì nghe thấy người khác, dù hai cuộc truyền có thể chạy song song.
- Luôn phân tích theo vị trí của **máy thu**.

## Tự kiểm tra

1. A và C không nghe nhau nhưng đều gửi B: đây là vấn đề gì?
2. B đang gửi A; C muốn gửi D nhưng C dừng vì nghe thấy B: đây là vấn đề gì?
3. Giải thích cả hai trường hợp bằng vị trí **máy thu**, không chỉ bằng vị trí máy phát.

**Đáp án.** (1) Trạm ẩn: A và C không nghe nhau nên cùng phát, hai tín hiệu va chạm tại B. (2) Trạm lộ: C bị chặn dù tín hiệu của B chỉ tới A và tín hiệu của C chỉ tới D, nên hai cuộc truyền không làm hỏng nhau. (3) Ở trường hợp 1, hai tín hiệu cùng tới **một** máy thu là B nên hỏng. Ở trường hợp 2, hai tín hiệu tới **hai** máy thu khác nhau là A và D nên cả hai nhận được.

*Đọc slide K74 số 3, trang 1–15.*
