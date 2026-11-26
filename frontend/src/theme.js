import { alpha, createTheme } from '@mui/material/styles';

// TrackerHub palette, taken from the product mockup.
const brand = {
  purple: '#8E44AD',
  purpleDark: '#72358B',
  purpleLight: '#B57EDC',
  green: '#1FA463',
};

export function createAppTheme(mode = 'light') {
  const dark = mode === 'dark';
  const primary = dark ? brand.purpleLight : brand.purple;

  return createTheme({
    palette: {
      mode,
      primary: { main: primary, dark: brand.purpleDark, contrastText: dark ? '#17121C' : '#FFFFFF' },
      success: { main: brand.green, contrastText: '#FFFFFF' },
      error: { main: dark ? '#F87171' : '#C62828' },
      warning: { main: dark ? '#FBBF24' : '#B45309' },
      background: dark
        ? { default: '#121218', paper: '#1B1B23' }
        : { default: '#F3F4F6', paper: '#FFFFFF' },
      text: dark
        ? { primary: '#ECECF1', secondary: '#A1A1AE' }
        : { primary: '#1F2333', secondary: '#6B7280' },
      divider: dark ? '#2C2C38' : '#E5E7EB',
      brand,
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: '"Inter", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      h1: { fontSize: '1.25rem', fontWeight: 500, lineHeight: 1.3 },
      h2: { fontSize: '1rem', fontWeight: 700, lineHeight: 1.35 },
      h3: { fontSize: '0.875rem', fontWeight: 600 },
      body1: { fontSize: '0.9375rem' },
      body2: { fontSize: '0.8125rem' },
      caption: { fontSize: '0.75rem' },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true, size: 'small' },
        styleOverrides: {
          root: { borderRadius: 6, paddingInline: 14, minHeight: 32 },
          outlined: ({ theme }) => ({ borderColor: theme.palette.primary.main }),
        },
      },
      MuiPaper: { defaultProps: { elevation: 0 } },
      MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.palette.background.paper,
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: theme.palette.mode === 'dark' ? '#3A3A48' : '#D1D5DB',
            },
          }),
          input: { paddingBlock: 10 },
        },
      },
      MuiInputLabel: {
        styleOverrides: { root: { fontSize: '0.875rem' } },
      },
      MuiTableCell: {
        styleOverrides: {
          head: ({ theme }) => ({ fontWeight: 600, color: theme.palette.text.secondary, fontSize: '0.75rem' }),
          root: { fontSize: '0.8125rem' },
        },
      },
      MuiStepIcon: {
        styleOverrides: { root: { '&.Mui-completed': { color: brand.green } } },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 999,
            '&.Mui-selected, &.Mui-selected:hover': {
              backgroundColor: theme.palette.mode === 'dark' ? '#2A2A36' : '#E5E7EB',
            },
            '&:hover': { backgroundColor: alpha(theme.palette.text.primary, 0.05) },
          }),
        },
      },
    },
  });
}
