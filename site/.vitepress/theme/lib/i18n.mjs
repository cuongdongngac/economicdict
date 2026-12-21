// UI strings, keyed by bilingual mode. Pure JS (no vue import) so that
// _tools/check-dict.mjs can assert VI/EN key parity. Components consume
// these through useI18n() in bilingual.mjs.
export const STRINGS = {
  vi: {
    siteTitle: 'Từ điển Kinh tế Oxford',
    navLookup: 'Tra từ',
    navGuide: 'Hướng dẫn',
    docLookup: 'Tra từ điển Kinh tế',
    docGuide: 'Hướng dẫn sử dụng',
    heroTitle: 'Từ điển Kinh tế Oxford Anh–Việt',
    heroTag: '4.318 mục từ song ngữ, tra được ngoại tuyến',
    searchPh: 'Gõ tiếng Việt không dấu, vd: lam phat…',
    browseLetters: 'Duyệt theo chữ cái',
    resultsLabel: 'Kết quả tra cứu',
    loading: 'Đang tải…',
    results: (n) => n + ' kết quả',
    letterCount: (l, n) => 'Chữ ' + l + ' · ' + n + ' mục',
    showMore: (n) => 'Hiện thêm (' + n + ')',
    notFound: 'Không tìm thấy. Thử từ khác hoặc đổi chiều VI/EN.',
    pickHint: 'Chọn một mục từ trong danh sách để xem nghĩa đầy đủ.',
    pwaInstall: 'Cài app',
    pwaGotIt: 'Đã hiểu',
    pwaTitle: 'Cài từ điển thành app',
    pwaIos: 'Trên iPhone/iPad: bấm nút <strong>Chia sẻ</strong> của Safari, chọn <strong>Thêm vào MH chính</strong>.',
    pwaOther: 'Trên Chrome/Edge: bấm biểu tượng <strong>Cài đặt</strong> trên thanh địa chỉ, hoặc menu ⋮ → <strong>Cài đặt ứng dụng</strong>.',
    pwaUpdate: 'Đã có bản từ điển mới.',
    pwaUpdateBtn: 'Cập nhật',
  },
  en: {
    siteTitle: 'Oxford Economics Dictionary',
    navLookup: 'Lookup',
    navGuide: 'Guide',
    docLookup: 'Economics Dictionary Lookup',
    docGuide: 'User Guide',
    heroTitle: 'Oxford English–Vietnamese Economics Dictionary',
    heroTag: '4,318 bilingual entries, works offline',
    searchPh: 'Type English, e.g. inflation…',
    browseLetters: 'Browse by letter',
    resultsLabel: 'Lookup results',
    loading: 'Loading…',
    results: (n) => n + ' results',
    letterCount: (l, n) => 'Letter ' + l + ' · ' + n + ' entries',
    showMore: (n) => 'Show more (' + n + ')',
    notFound: 'No matches. Try another word or switch VI/EN.',
    pickHint: 'Select an entry from the list to see its full meaning.',
    pwaInstall: 'Install app',
    pwaGotIt: 'Got it',
    pwaTitle: 'Install the dictionary as an app',
    pwaIos: 'On iPhone/iPad: tap Safari <strong>Share</strong>, then <strong>Add to Home Screen</strong>.',
    pwaOther: 'On Chrome/Edge: click the <strong>Install</strong> icon in the address bar, or menu ⋮ → <strong>Install app</strong>.',
    pwaUpdate: 'A new dictionary version is available.',
    pwaUpdateBtn: 'Update',
  },
};

export function pick(mode) {
  return STRINGS[mode] || STRINGS.vi;
}
