# Quy tắc vẽ diagram – SWP391

Rút từ hình mẫu trong Report 3 (SRS) và Report 4 (SDD) mà aiden gửi (ngày 26/11/2026). Chép từ bộ quy tắc của dự án Cúp pồ; aiden duyệt dùng cho SWP391 ngày 02/12/2026.
Mọi thread vẽ hoặc sửa sơ đồ phải theo file này. Muốn đổi quy tắc thì lên plan gửi aiden duyệt trước.

## 0. Chung
- Chữ trên sơ đồ viết bằng tiếng Anh (theo quy ước tài liệu).
- Vẽ bằng công cụ vẽ hình (draw.io), xuất ảnh rồi chèn vào .docx như mẫu. Không dùng Mermaid trong tài liệu nộp.
- Lưu file .drawio trong thư mục `diagrams` của tài liệu tương ứng (02_SRS/diagrams, 03_SDD/...).
- Khi chèn sơ đồ vào Google Doc, bên dưới hình phải có dòng chú thích "Figure x.y-z ..." và một dòng link "View full-size diagram" dẫn tới file ảnh .png của sơ đồ đó trong thư mục Diagram trên Drive, để người đọc mở xem hình lớn, rõ chữ. Link đặt trên cả chú thích lẫn dòng "View full-size diagram". Áp dụng cho mọi loại sơ đồ (context, swim-lane, use case, screen flow, ERD, sequence...). (aiden bổ sung ngày 02/12/2026)

## 1. Context diagram (SRS 1.1, mẫu Cafeteria Ordering System)
- Chỉ có 1 hình tròn ở giữa là cả hệ thống, bên trong không vẽ gì (không tab, không DB, không cron).
- Xung quanh là các ô chữ nhật, mỗi ô là một thực thể bên ngoài: người dùng, hệ thống ngoài, thiết bị. Thứ nằm trong hệ thống (DB, host, hàng đợi) không vẽ thành thực thể ngoài.
- Mỗi mũi tên là một luồng dữ liệu, nhãn là danh từ (ví dụ "meal order", "menu"). Luồng hai chiều vẽ hai mũi tên riêng, mỗi cái một nhãn.
- Chỉ có hình tròn, ô chữ nhật, mũi tên và nhãn. Không icon, không màu, không phần "nhìn gần hơn".

## 2. Swim-lane diagram (SRS 1.2 Main Workflows)
- Mỗi làn ngang là một vai trò, tên làn ở cột trái, mỗi làn một màu nền.
- Bước bắt đầu là hình tròn đặc màu đen (filled black circle), có một mũi tên đi ra. Bước kết thúc là hình tròn đích (bullseye): vòng tròn bên ngoài, bên trong có một chấm tròn đặc, có mũi tên đi vào từ phía trên. Không dùng hình bầu dục cho hai bước này. (aiden sửa ngày 02/12/2026 theo file mẫu Report 3)
- Bước xử lý là hình chữ nhật (có thể bo góc), không dùng hình bầu dục, nằm trong làn của người làm bước đó.
- Điều kiện là hình thoi, câu hỏi bên trong, hai nhánh ra có nhãn Yes và No.
- Mũi tên nối các bước theo thứ tự; mũi tên sang làn khác khi việc chuyển cho vai trò khác. Tránh đường vòng và đường cắt qua làn không liên quan.
- Mỗi quy trình chính một sơ đồ, đặt tên riêng (1.2.1, 1.2.2...).

## 3. Use case diagram (SRS 1.3.2, mẫu Guest/Student)
- Mỗi sơ đồ chỉ cho một tác nhân hoặc một luồng nghiệp vụ.
- Tác nhân là hình người que nằm ngoài khung; use case là hình oval nằm trong khung chữ nhật của hệ thống.
- Tên use case là động từ + đối tượng, ngắn (Login System, View Blog List).
- Tác nhân nối use case bằng đường liền, không mũi tên.
- Quan hệ giữa use case chỉ dùng extend: mũi tên nét đứt có nhãn «extend», đi từ use case mở rộng tới use case gốc.
- Quan hệ kế thừa giữa tác nhân dùng mũi tên đầu tam giác rỗng (Student kế thừa Guest).

## 4. Screen flow (SRS 1.4.1)
- Chỉ có ô chữ nhật là màn hình và mũi tên là chuyển màn hình. Không nhãn, không icon, không màu.
- Có một màn hình vào, từ đó đi tới màn đăng nhập và các màn công khai.
- Màn trung tâm toả ra các màn quản lý; mỗi màn danh sách nối sang màn chi tiết, thêm mới hoặc sửa.
- Một hình duy nhất cho cả hệ thống. Các màn con thuộc cùng một màn thì gom trong một khung.
- Kèm bảng Screen Authorization (vai trò nào vào được màn nào).

## 5. ERD (SRS 1.5)
- Ký hiệu Crow-Foot: mỗi bảng là một khung, tên thực thể ở trên, thuộc tính xếp dưới, mỗi dòng một thuộc tính.
- Khoá chính ghi đầu tiên và gạch chân; có đánh dấu khoá ngoại.
- Đường nối giữa các bảng có nhãn là động từ ngắn (having, booking, including).
- Hai đầu đường nối ghi bội số bằng chân quạ: một (gạch), nhiều (chân quạ), tùy chọn (vòng tròn). Tránh đường nối dài vòng quanh.
- Kèm bảng mô tả thực thể bên dưới hình.

## 6. Sequence diagram (SDD, Detailed Design)
- Một sơ đồ cho một tính năng, đặt cùng class diagram của tính năng đó.
- 5 lớp, từ trái sang phải: Actor (hình người que) → View «boundary» → Controller «control» → Service «service» → Entity «entity».
- Tên cột ghi kiểu lớp bên dưới; tiêu đề cột lặp lại ở cuối sơ đồ.
- Mỗi cột có đường đời nét đứt và hộp hoạt động hẹp khi đang xử lý.
- Mũi tên đặc là lời gọi hàm, ghi tên hàm và tham số, ví dụ processRegistration(studentId, courseId). Mũi tên nét đứt là giá trị trả về, ví dụ return "Paid".
- Luồng đi từ trên xuống: Actor gọi View, View gọi Controller, Controller gọi Service, Service gọi Entity, rồi trả ngược lại và View hiển thị kết quả.
- Không dùng câu văn làm nhãn mũi tên.

## 7. Các sơ đồ SDD khác (theo mục lục mẫu Report 4)
- Cần có: sơ đồ kiến trúc, package, component, deployment, class (tổng và theo tính năng), state-chart nếu cần.
- Chưa có quy tắc vẽ chi tiết rút từ mẫu; khi vẽ thì rút quy tắc từ hình mẫu Report 4 và gửi aiden duyệt rồi bổ sung vào file này.
