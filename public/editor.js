'use strict';
// Trình soạn thảo CKEditor 5 cho ô tiểu sử nhân vật. Nếu CDN không tải được, ô textarea thường vẫn dùng được.
window.bioEditor = null;
if (window.ClassicEditor) {
  ClassicEditor.create(document.getElementById('bio'), {
    toolbar: ['bold', 'italic', '|', 'bulletedList', 'numberedList', 'blockQuote', '|', 'undo', 'redo'],
    placeholder: 'Một lữ khách lang bạt tìm lại quê nhà...',
  }).then(ed => { window.bioEditor = ed; })
    .catch(err => console.warn('Không khởi tạo được CKEditor', err));
}
