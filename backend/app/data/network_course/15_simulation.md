# Mô phỏng mạng: thử lớn, đo rõ, hiểu giới hạn

**Mục tiêu:** Biết đặt câu hỏi thí nghiệm mạng, chọn chỉ số đo và đọc được ý nghĩa cơ bản của kịch bản NS-2 trong slide.

## Ôn lại kiến thức cần có

- **Phần trăm.** Nếu gửi 1000 gói mà 920 gói đến nơi thì tỷ lệ đến nơi là $920 / 1000 = 92\%$.
- **Trung bình cộng.** Giá trị trung bình của một chỉ số là tổng các giá trị chia cho số lần đo. Nhiều lần đo cho kết quả đáng tin hơn một lần.
- **Biến ngẫu nhiên.** Trong mô phỏng, nhiều thứ được chọn ngẫu nhiên (vị trí ban đầu của nút, hướng đi). Mỗi lần chạy với "hạt giống ngẫu nhiên" khác nhau cho một kết quả hơi khác.
- **Giao thức AODV và OLSR** (hai bài trước): AODV tìm đường khi cần, OLSR duy trì đường sẵn.
- **Kịch bản (script):** một tệp chứa các lệnh mô tả thí nghiệm để máy chạy tự động.

## Vì sao phải mô phỏng?

Làm thử trên mạng thật với hàng nghìn hoặc hàng trăm nghìn nút rất tốn tiền và khó lặp lại đúng điều kiện cũ. **Mô phỏng** biểu diễn nút, đường truyền, băng thông, độ trễ, lỗi và chuyển động bằng một mô hình, rồi ta đổi từng tham số và so sánh kết quả. Slide nêu **SimGrid**, **GloMoSim** và **NS-2** như những môi trường mô phỏng phục vụ các bài toán khác nhau.

## Thiết kế một thí nghiệm dễ hiểu

Giả sử muốn so sánh AODV với OLSR khi các nút di chuyển:

1. **Chọn điều kiện:** số nút, vùng mô phỏng, cách các nút di chuyển, tốc độ gửi dữ liệu và thời lượng chạy.
2. **Giữ giống nhau** giữa hai lần thử. Chỉ đổi giao thức định tuyến, để biết sự khác biệt là do giao thức.
3. **Chọn chỉ số đo.**
4. **Chạy nhiều lần** với hạt giống ngẫu nhiên khác nhau rồi xem xu hướng, thay vì kết luận từ một lần chạy.

### Bốn chỉ số hay dùng

| Chỉ số | Ý nghĩa | Cách tính |
| --- | --- | --- |
| Tỷ lệ gói đến đích | Mạng tin cậy đến đâu | Gói đến / gói gửi |
| Độ trễ | Gói mất bao lâu để đến | Trung bình thời gian từ gửi đến nhận |
| Thông lượng | Lượng dữ liệu đến được mỗi giây | Số bit đến đích / thời gian |
| Số thông điệp điều khiển | Chi phí vận hành giao thức | Đếm các thông điệp không phải dữ liệu |

### Ví dụ đọc kết quả

Giả sử (số liệu chỉ để minh họa) mỗi giao thức gửi 1000 gói dữ liệu:

| | AODV | OLSR |
| --- | --- | --- |
| Gói đến đích | 920 | 950 |
| Tỷ lệ gói đến đích | 92% | 95% |
| Độ trễ trung bình | 80 ms | 40 ms |
| Thông điệp điều khiển | 3000 | 8000 |
| Thông điệp điều khiển trên mỗi gói đến đích | $3000 / 920 \approx 3{,}3$ | $8000 / 950 \approx 8{,}4$ |

Đọc kết quả: OLSR gửi nhanh hơn và hơi tin cậy hơn, nhưng tốn nhiều thông điệp điều khiển hơn. AODV tiết kiệm thông điệp nhưng độ trễ cao hơn do phải tìm đường. Điều này **khớp với đặc điểm** của hai họ giao thức, nên kết quả hợp lý. Một mô phỏng thật cần nhiều lần chạy để các con số này đáng tin.

## Kịch bản NS-2 trong slide

Slide dùng ngôn ngữ kịch bản của NS-2. Ba dòng cơ bản nhất:

```tcl
set ns [new Simulator]
$ns at 0.1 "$app start"
$ns at 124 "$app stop"
$ns run
```

- `set ns [new Simulator]` tạo đối tượng mô phỏng.
- `$ns at <time> <event>` xếp một sự kiện vào mốc thời gian. Ví dụ trên cho ứng dụng (`$app`, đã được tạo ở các dòng trước đó) bắt đầu ở giây 0,1 và dừng ở giây 124.
- `$ns run` bắt đầu xử lý lịch sự kiện. Nếu quên dòng này, thí nghiệm không chạy.

## Giới hạn cần nhớ

Mô hình chỉ chứa những yếu tố người thiết kế đưa vào. Nhiễu bất ngờ, tường thật, lỗi thiết bị, hành vi người dùng và biến động hệ thống có thể khác giả định. Vì vậy kết quả mô phỏng là **bằng chứng trong điều kiện đã đặt**, và cần đối chiếu thử nghiệm thực tế khi triển khai.

Slide có ví dụ máy ảo và mật khẩu phục vụ buổi thực hành cũ. Phần khóa học này tập trung vào nguyên lý mô phỏng và không dùng những thông tin đó như hướng dẫn cài đặt hiện nay.

## Những chỗ dễ nhầm

- **Kết luận từ một lần chạy.** Cần chạy nhiều lần với hạt giống khác nhau.
- **Đổi nhiều thứ cùng lúc.** Khi so sánh hai giao thức, mọi điều kiện khác phải giữ nguyên.
- **Coi mô phỏng là sự thật.** Mô phỏng chỉ đúng trong những giả định đã đưa vào.
- **Chỉ nhìn một chỉ số.** Giao thức tốt ở độ trễ có thể kém ở số thông điệp điều khiển.

## Tóm tắt

- Mô phỏng cho phép thử mạng lớn rẻ và lặp lại được.
- Thí nghiệm tốt: giữ điều kiện giống nhau, chỉ đổi một yếu tố, đo nhiều chỉ số, chạy nhiều lần.
- Bốn chỉ số: tỷ lệ gói đến, độ trễ, thông lượng, số thông điệp điều khiển.
- Kết quả mô phỏng cần đối chiếu với thực tế.

## Tự kiểm tra

1. Nếu kết quả cho thấy AODV ít thông điệp điều khiển hơn nhưng gói đầu tiên đến chậm hơn OLSR, điều đó có phù hợp đặc điểm hai họ giao thức không? Vì sao?
2. Gửi 2000 gói và 1840 gói đến đích. Tỷ lệ gói đến đích là bao nhiêu?
3. Vì sao phải chạy mô phỏng nhiều lần với hạt giống ngẫu nhiên khác nhau?

**Đáp án.** (1) Có, vì AODV là reactive: chỉ tìm đường khi cần nên ít thông điệp nền, nhưng gói đầu tiên phải chờ khám phá tuyến. OLSR là proactive nên đường có sẵn, gửi nhanh nhưng tốn thông điệp định kỳ. (2) $1840 / 2000 = 92\%$. (3) Vì mỗi lần chạy dùng vị trí và chuyển động ngẫu nhiên khác nhau, một lần chạy có thể tình cờ tốt hoặc xấu; chạy nhiều lần rồi xem xu hướng cho kết luận đáng tin hơn.

*Đọc slide K74 số 7, trang 1–18.*
