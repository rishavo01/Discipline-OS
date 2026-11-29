export const CLERK_PUBLISHABLE_KEY: string =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined)?.trim() ?? '';

export const isClerkConfigured = CLERK_PUBLISHABLE_KEY.length > 0;

export function getDisciplineClerkAppearance(isDark: boolean) {
  return {
    variables: {
      colorPrimary: isDark ? '#C6FF63' : '#141414',
      colorTextOnPrimaryBackground: isDark ? '#101010' : '#F8F8F8',
      colorBackground: isDark ? '#1B1B1B' : '#FFFFFF',
      colorInputBackground: isDark ? '#242424' : '#EFEFEB',
      colorInputText: isDark ? '#F8F8F8' : '#141414',
      colorText: isDark ? '#F8F8F8' : '#141414',
      colorTextSecondary: isDark ? '#999999' : '#5A5A56',
      colorDanger: '#EF4444',
      borderRadius: '1.25rem',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
      fontFamilyButtons: "'Manrope', 'Inter', system-ui, sans-serif",
    },
    elements: {
      rootBox: 'w-full',
      cardBox: 'w-full shadow-none',
      card: isDark
        ? 'bg-[#1B1B1B] border border-[#2C2C2C] rounded-[28px] shadow-none'
        : 'bg-white border border-black/10 rounded-[28px] shadow-sm',
      headerTitle: 'font-display font-extrabold tracking-tight',
      formButtonPrimary: isDark
        ? 'bg-[#C6FF63] text-[#101010] hover:bg-[#d5ff8a] font-bold rounded-full min-h-[46px] shadow-none'
        : 'bg-[#141414] text-[#F8F8F8] hover:bg-[#2c2c2c] font-bold rounded-full min-h-[46px] shadow-none',
      socialButtonsBlockButton: isDark
        ? 'bg-[#242424] border border-[#2C2C2C] text-[#F8F8F8] hover:bg-[#2c2c2c] rounded-2xl min-h-[46px]'
        : 'bg-[#EFEFEB] border border-black/10 text-[#141414] hover:bg-[#e5e5df] rounded-2xl min-h-[46px]',
      formFieldInput: isDark
        ? 'bg-[#242424] border-[#2C2C2C] text-[#F8F8F8] rounded-2xl min-h-[46px]'
        : 'bg-[#EFEFEB] border-black/10 text-[#141414] rounded-2xl min-h-[46px]',
      // Hide public sign-up footer prompt because sign-ups are restricted / invitation-only
      footerAction: 'hidden',
    },
  };
}
