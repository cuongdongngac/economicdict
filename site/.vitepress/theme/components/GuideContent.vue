<script setup>
import { useI18n } from '../lib/bilingual.mjs';
import Parallel from './Parallel.vue';
const { mode } = useI18n();
</script>

<template>
  <div class="guide-content" v-if="mode === 'vi'">
    <h1>Hướng dẫn sử dụng</h1>
    <h2>Tra từ</h2>
    <ul>
      <li>Thanh tìm kiếm ghim cố định trên cùng: gõ vào là kết quả lọc ngay ở <strong>sidebar trái</strong>. Gõ tiếng Việt <strong>không cần dấu</strong>: <code>lam phat</code> vẫn tìm ra <strong>lạm phát</strong>.</li>
      <li>Không cần gõ từ đầu: <code>pricing</code> tìm ra mọi mục chứa chuỗi này.</li>
      <li>Bấm một kết quả để đọc ở khung bên phải. Nhấn <strong>Enter</strong> để mở kết quả đầu tiên, <strong>↑/↓</strong> để di chuyển, <strong>Esc</strong> để xóa.</li>
    </ul>
    <h2>Gạt VI | EN</h2>
    <p>Nút gạt trên thanh điều hướng vừa đổi ngôn ngữ hiển thị, vừa đảo chiều tìm kiếm:</p>
    <ul>
      <li>Chế độ <strong>VI</strong>: duyệt và tìm theo thuật ngữ tiếng Việt.</li>
      <li>Chế độ <strong>EN</strong>: duyệt và tìm theo từ tiếng Anh.</li>
    </ul>
    <h2>Đọc mục từ</h2>
    <p>Mỗi mục từ hiện một ngôn ngữ. Bấm nút <strong>+EN/+VI</strong> (hoặc nhấp đúp vào mục từ) để mở ngôn ngữ thứ hai ngay bên dưới. Các tham chiếu gạch chân trong bài bấm là nhảy tới mục từ đó.</p>
    <p>Ví dụ:</p>
    <Parallel enTitle="inflation" viTitle="Lạm phát" en="<p><strong>inflation</strong> A sustained rise in the general price level. See <em>consumer price index</em>.</p>" vi="<p><strong>Lạm phát</strong> (inflation). Sự tăng liên tục của mặt bằng giá chung. Xem <em>chỉ số giá tiêu dùng</em>.</p>" />
    <h2>Duyệt theo chữ cái</h2>
    <p>Dải chữ cái dưới ô tra từ liệt kê toàn bộ mục từ theo chiều đang tra. Địa chỉ trang (<code>?q=</code>, <code>?l=</code> và <code>?id=</code>) giữ nguyên trạng thái tra cứu nên có thể chia sẻ.</p>
    <h2>Dùng ngoại tuyến</h2>
    <p>Bấm nút <strong>Cài app</strong> để cài từ điển như một ứng dụng. Sau lần tải đầu tiên, toàn bộ 4.318 mục từ, công thức và hình minh họa đều tra được khi không có mạng.</p>
  </div>
  <div class="guide-content" v-else>
    <h1>User guide</h1>
    <h2>Looking up words</h2>
    <ul>
      <li>The search bar is pinned at the top: as you type, matches filter instantly in the <strong>left sidebar</strong>. Vietnamese can be typed <strong>without diacritics</strong>: <code>lam phat</code> still finds <strong>lạm phát</strong>.</li>
      <li>No need to start at the beginning: <code>pricing</code> finds every entry containing it.</li>
      <li>Click a result to read it in the right pane. Press <strong>Enter</strong> to open the first result, <strong>↑/↓</strong> to move, <strong>Esc</strong> to clear.</li>
    </ul>
    <h2>The VI | EN switch</h2>
    <p>The switch in the navigation bar changes both the display language and the search direction:</p>
    <ul>
      <li><strong>VI</strong> mode: browse and search by Vietnamese terms.</li>
      <li><strong>EN</strong> mode: browse and search by English headwords.</li>
    </ul>
    <h2>Reading an entry</h2>
    <p>Each entry shows one language. Click the <strong>+EN/+VI</strong> button (or double-click the entry) to open the second language right below. Underlined cross-references jump to their entries.</p>
    <p>Example:</p>
    <Parallel enTitle="inflation" viTitle="Lạm phát" en="<p><strong>inflation</strong> A sustained rise in the general price level. See <em>consumer price index</em>.</p>" vi="<p><strong>Lạm phát</strong> (inflation). Sự tăng liên tục của mặt bằng giá chung. Xem <em>chỉ số giá tiêu dùng</em>.</p>" />
    <h2>Browsing by letter</h2>
    <p>The letter strip under the search box lists all entries in the current direction. The page URL (<code>?q=</code>, <code>?l=</code> and <code>?id=</code>) keeps the lookup state, so it can be shared.</p>
    <h2>Using offline</h2>
    <p>Click <strong>Install app</strong> to install the dictionary as an app. After the first load, all 4,318 entries, formulas and figures work without a network connection.</p>
  </div>
</template>
