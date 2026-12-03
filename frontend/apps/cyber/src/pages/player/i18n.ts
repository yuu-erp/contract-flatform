import type { Language } from '../../data/types'

/** Chuỗi giao diện người chơi theo ngôn ngữ (bản demo: menu + vài tiêu đề chính). */
const DICT = {
  vi: {
    mine: 'Của tôi',
    home: 'Trang chủ',
    food: 'Gọi món',
    topup: 'Nạp tiền',
    vouchers: 'Voucher của tôi',
    history: 'Lịch sử chơi',
    account: 'Tài khoản',
    password: 'Đổi mật khẩu',
    language: 'Ngôn ngữ',
    hello: 'Xin chào',
    endSession: 'Kết thúc phiên',
    callStaff: 'Gọi nhân viên',
  },
  en: {
    mine: 'Mine',
    home: 'Home',
    food: 'Order food',
    topup: 'Top up',
    vouchers: 'My vouchers',
    history: 'Play history',
    account: 'Account',
    password: 'Change password',
    language: 'Language',
    hello: 'Hello',
    endSession: 'End session',
    callStaff: 'Call staff',
  },
} satisfies Record<Language, Record<string, string>>

export type I18nKey = keyof (typeof DICT)['vi']
export const t = (lang: Language, key: I18nKey) => DICT[lang][key]
