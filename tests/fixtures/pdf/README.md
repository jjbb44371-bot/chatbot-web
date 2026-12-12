# Fixture PDF

- `doc.pdf` — file PDF thật (PDF 1.4, 1 trang, font Helvetica chuẩn,
  content stream nén FlateDecode bằng zlib) do `make-pdf.mjs` tạo ra.
- `make-pdf.mjs` — script tạo lại `doc.pdf` ở cùng thư mục. Chạy:

  ```sh
  node tests/fixtures/pdf/make-pdf.mjs
  ```

Nguồn tạo: tự sinh trong test fixture, không chép từ tài liệu ngoài.
Nội dung trang gồm token kiểm chứng `PDF-FIXTURE-7391` cùng hai dòng chữ
mô tả để các test trích xuất chữ từ PDF đối chiếu.
