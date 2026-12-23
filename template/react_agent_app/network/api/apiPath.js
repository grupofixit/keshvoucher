const baseURL = `${process.env.NEXT_PUBLIC_API_BASE_URL}`;

const ApiPath = {
  baseURL,

  //global path
  setting: (settingsKey) => `/get-settings?key=${settingsKey}`,
  allSettings: `/get-settings`,
  allCurrency: `/get-currencies`,
  allCountry: `/get-countries`,
  currencyConvert: (charge, walletCode) =>
    `/convert/${charge}/${walletCode}/true`,
  registerFieldsValidation: `/get-register-fields/agent`,
  exchangeConvert: (charge, toWalletCode, fromWalletCode) =>
    `/convert/${charge}/${toWalletCode}/true/${fromWalletCode}`,

  //authentication path
  login: `/auth/agent/login`,
  logout: `/auth/agent/logout`,
  register: `/auth/agent/register`,
  user: `/auth/agent/profile`,
  emailVerify: `/auth/agent/send-verify-email`,
  verificationValidate: `/auth/agent/validate-verify-email`,
  forgetPassword: `/auth/agent/forgot-password`,
  resetVerifyOtp: `/auth/agent/reset-verify-otp`,
  userProfile: `/agent/settings/profile`,
  changePassword: `/agent/settings/change-password`,
  updatePersonalInfo: `/auth/agent/personal-info-update`,
  documentTypes: `/agent/kyc`,
  idVerification: `/agent/kyc`,
  kycHistory: `/agent/kyc/history`,
  qrCodeGenerate: `/agent/settings/2fa/generate`,
  enable2FA: `/agent/settings/2fa/enable`,
  disable2FA: `/agent/settings/2fa/disable`,
  twoFaVerification: `/auth/agent/2fa/verify`,
  languages: `/get-languages`,
  resetPassword: `/auth/agent/reset-password`,

  //dashboard path
  dashboard: `/dashboard`,
  dashboardData: `/agent/dashboard`,
  notifications: `/get-notifications`,
  markAsReadNotification: `/mark-as-read-notification`,
  wallets: `/agent/wallets`,
  deleteWallet: (walletId) => `/agent/wallets/${walletId}`,
  getMethods: `/agent/add-money`,
  transactionChart: `/agent/transaction-chart`,
  paymentAnalysis: `agent/circle-charts`,
  exchangeConfig: `/agent/exchange/config`,
  exchange: `/agent/exchange`,
  transactions: `/agent/transactions`,
  transactionsTypes: `/get-transaction-types-and-statuses`,
  cashInConfig: `/agent/cashin/config`,
  cashIn: `/agent/cashin`,
  withdrawAccount: `/agent/withdraw-accounts`,
  withdrawAccountID: (accountId) => `/agent/withdraw-accounts/${accountId}`,
  withdraw: `/agent/withdraw`,
  withdrawMethods: `/agent/withdraw-accounts/methods/list`,
  qrCode: `/agent/qrcode`,
  supportTicket: `/agent/ticket`,
  supportChat: (chatId) => `/agent/ticket/${chatId}`,
  replyChat: (chatId) => `/agent/ticket/reply/${chatId}`,
  closeSupportTicket: (chatId) => `/agent/ticket/action/${chatId}`,
  createSupportTicket: `/agent/ticket`,
};

export default ApiPath;
