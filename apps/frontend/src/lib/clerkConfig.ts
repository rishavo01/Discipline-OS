export const CLERK_PUBLISHABLE_KEY: string =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';

export const isClerkConfigured = CLERK_PUBLISHABLE_KEY.length > 0;

export function isDocumentDarkTheme(): boolean {
  if (typeof document !== 'undefined') {
    if (document.documentElement.classList.contains('dark')) return true;
    if (document.documentElement.classList.contains('light')) return false;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

/**
 * Full Discipline OS Clerk theme for both Dark (#101010 / #C6FF63 obsidian neon-lime)
 * and Light (#F5F5F2 / #141414 warm pastel bento) modes across <SignIn /> and <UserProfile />.
 */
export function getDisciplineClerkAppearance(isDark: boolean) {
  return {
    layout: {
      socialButtonsPlacement: 'top' as const,
      socialButtonsVariant: 'blockButton' as const,
      shimmer: true,
    },
    variables: {
      colorPrimary: isDark ? '#C6FF63' : '#141414',
      colorTextOnPrimaryBackground: isDark ? '#101010' : '#F8F8F8',
      colorBackground: isDark ? '#1B1B1B' : '#FFFFFF',
      colorNeutral: isDark ? '#F8F8F8' : '#141414',
      colorInputBackground: isDark ? '#242424' : '#EFEFEB',
      colorInputText: isDark ? '#F8F8F8' : '#141414',
      colorText: isDark ? '#F8F8F8' : '#141414',
      colorTextSecondary: isDark ? '#999999' : '#5A5A56',
      colorDanger: isDark ? '#FCA5A5' : '#DC2626',
      colorSuccess: isDark ? '#C6FF63' : '#4D7C0F',
      colorWarning: isDark ? '#FDBA74' : '#D97706',
      borderRadius: '1.25rem',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif",
      fontFamilyButtons:
        "'Manrope', 'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Display', system-ui, sans-serif",
    },
    elements: {
      // Shared container & card framing
      rootBox: 'w-full',
      cardBox: isDark
        ? 'w-full rounded-[28px] bg-[#1B1B1B] border border-[#2C2C2C] shadow-none overflow-hidden'
        : 'w-full rounded-[28px] bg-white border border-black/10 shadow-[0_8px_30px_rgba(20,20,20,0.06)] overflow-hidden',
      card: isDark
        ? 'bg-[#1B1B1B] text-[#F8F8F8] shadow-none rounded-[28px] px-6 py-7'
        : 'bg-white text-[#141414] shadow-none rounded-[28px] px-6 py-7',
      headerTitle: isDark
        ? 'font-display text-[#F8F8F8] font-extrabold tracking-tight text-xl'
        : 'font-display text-[#141414] font-extrabold tracking-tight text-xl',
      headerSubtitle: isDark ? 'text-[#999999] text-xs' : 'text-[#5A5A56] text-xs',

      // Social OAuth (Google) buttons
      socialButtonsBlockButton: isDark
        ? 'bg-[#242424] border border-[#2C2C2C] text-[#F8F8F8] hover:bg-[#2C2C2C] rounded-2xl min-h-[48px] font-semibold transition-colors shadow-none'
        : 'bg-[#EFEFEB] border border-black/10 text-[#141414] hover:bg-[#E5E5DF] rounded-2xl min-h-[48px] font-semibold transition-colors shadow-none',
      socialButtonsBlockButtonText: isDark
        ? 'text-[#F8F8F8] font-semibold text-sm'
        : 'text-[#141414] font-semibold text-sm',

      // Dividers
      dividerLine: isDark ? 'bg-[#2C2C2C]' : 'bg-black/10',
      dividerText: isDark
        ? 'text-[#727272] text-[11px] uppercase tracking-wider font-semibold'
        : 'text-[#7D7D77] text-[11px] uppercase tracking-wider font-semibold',

      // Form fields & OTP verification codes
      formFieldLabel: isDark
        ? 'text-[#F8F8F8] text-xs font-semibold'
        : 'text-[#141414] text-xs font-semibold',
      formFieldInput: isDark
        ? 'bg-[#242424] border border-[#2C2C2C] text-[#F8F8F8] placeholder:text-[#727272] rounded-2xl min-h-[48px] px-4 focus:border-[#C6FF63] focus:ring-2 focus:ring-[#C6FF63]/25 shadow-none'
        : 'bg-[#EFEFEB] border border-black/10 text-[#141414] placeholder:text-[#7D7D77] rounded-2xl min-h-[48px] px-4 focus:border-[#141414] focus:ring-2 focus:ring-black/10 shadow-none',
      formFieldAction: isDark
        ? 'text-[#C6FF63] hover:text-[#D5FF8A] font-semibold text-xs'
        : 'text-[#141414] hover:text-[#2C2C2C] font-semibold text-xs underline underline-offset-2',
      formFieldHintText: isDark ? 'text-[#999999] text-xs' : 'text-[#5A5A56] text-xs',
      otpCodeFieldInput: isDark
        ? 'bg-[#242424] border border-[#3A3A3A] text-[#F8F8F8] rounded-xl font-bold focus:border-[#C6FF63] focus:ring-2 focus:ring-[#C6FF63]/25'
        : 'bg-[#EFEFEB] border border-black/15 text-[#141414] rounded-xl font-bold focus:border-[#141414] focus:ring-2 focus:ring-black/10',

      // Primary CTA button (pill style matching Discipline OS)
      formButtonPrimary: isDark
        ? 'bg-[#C6FF63] text-[#101010] hover:bg-[#D5FF8A] font-display font-bold rounded-full min-h-[48px] shadow-none transition-all active:scale-[0.98]'
        : 'bg-[#141414] text-[#F8F8F8] hover:bg-[#2C2C2C] font-display font-bold rounded-full min-h-[48px] shadow-none transition-all active:scale-[0.98]',
      formButtonReset: isDark
        ? 'text-[#999999] hover:text-[#F8F8F8] rounded-full font-semibold'
        : 'text-[#5A5A56] hover:text-[#141414] rounded-full font-semibold',

      // Identity preview & alerts
      identityPreview: isDark
        ? 'bg-[#242424] border border-[#2C2C2C] rounded-2xl px-3.5 py-2.5'
        : 'bg-[#EFEFEB] border border-black/10 rounded-2xl px-3.5 py-2.5',
      identityPreviewText: isDark ? 'text-[#F8F8F8] font-medium text-sm' : 'text-[#141414] font-medium text-sm',
      identityPreviewEditButton: isDark
        ? 'text-[#C6FF63] hover:text-[#D5FF8A]'
        : 'text-[#141414] hover:text-[#2C2C2C]',
      alert: isDark
        ? 'bg-[#242424] border border-[#3A3A3A] rounded-2xl text-[#F8F8F8]'
        : 'bg-[#EFEFEB] border border-black/10 rounded-2xl text-[#141414]',
      alertText: isDark ? 'text-[#F8F8F8] text-xs' : 'text-[#141414] text-xs',

      // Footer (seamless dark/light surface & hide public sign-up prompt)
      footer: isDark
        ? 'bg-[#161616] border-t border-[#2C2C2C]'
        : 'bg-[#F5F5F2] border-t border-black/5',
      footerAction: 'hidden',

      // UserProfile ("Account & Devices") modal theming
      modalBackdrop: 'bg-black/70 backdrop-blur-md',
      modalContent: isDark
        ? 'rounded-[28px] overflow-hidden border border-[#2C2C2C] bg-[#1B1B1B] shadow-2xl'
        : 'rounded-[28px] overflow-hidden border border-black/10 bg-white shadow-2xl',
      modalCloseButton: isDark
        ? 'text-[#999999] hover:text-[#F8F8F8] hover:bg-[#242424] rounded-full'
        : 'text-[#5A5A56] hover:text-[#141414] hover:bg-[#EFEFEB] rounded-full',
      navbar: isDark
        ? 'bg-[#161616] border-r border-[#2C2C2C]'
        : 'bg-[#F5F5F2] border-r border-black/10',
      navbarButton: isDark
        ? 'text-[#999999] hover:text-[#F8F8F8] hover:bg-[#242424] rounded-xl font-medium'
        : 'text-[#5A5A56] hover:text-[#141414] hover:bg-[#EFEFEB] rounded-xl font-medium',
      navbarMobileMenuRow: isDark
        ? 'bg-[#161616] border-b border-[#2C2C2C]'
        : 'bg-[#F5F5F2] border-b border-black/10',
      pageScrollBox: isDark ? 'bg-[#1B1B1B] text-[#F8F8F8]' : 'bg-white text-[#141414]',
      profileSectionTitleText: isDark
        ? 'font-display text-[#F8F8F8] font-bold'
        : 'font-display text-[#141414] font-bold',
      profileSectionPrimaryButton: isDark
        ? 'text-[#C6FF63] hover:bg-[#242424] rounded-xl font-semibold'
        : 'text-[#141414] hover:bg-[#EFEFEB] rounded-xl font-semibold',
      badge: isDark
        ? 'bg-[#C6FF63]/15 text-[#C6FF63] border border-[#C6FF63]/25 rounded-full font-semibold'
        : 'bg-[#D5EAB9] text-[#365314] border border-black/5 rounded-full font-semibold',
      menuList: isDark
        ? 'bg-[#242424] border border-[#2C2C2C] rounded-2xl shadow-xl'
        : 'bg-white border border-black/10 rounded-2xl shadow-xl',
      menuItem: isDark
        ? 'text-[#F8F8F8] hover:bg-[#2C2C2C] rounded-xl'
        : 'text-[#141414] hover:bg-[#EFEFEB] rounded-xl',
    },
  };
}
