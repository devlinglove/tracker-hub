import { Box, CircularProgress, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CheckCircle from '@mui/icons-material/CheckCircle';
import ErrorOutline from '@mui/icons-material/ErrorOutline';

/** The "Connected" pill from the mockup, plus testing and failed states. */
export default function ConnectionStatus({ state, message }) {
  if (state === 'idle') return null;

  const tone =
    state === 'ok' ? 'success' : state === 'failed' ? 'error' : null;

  return (
    <Box
      role="status"
      aria-live="polite"
      sx={(t) => ({
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        minHeight: 36,
        borderRadius: 1,
        border: '1px solid',
        borderColor: tone ? alpha(t.palette[tone].main, 0.45) : 'divider',
        bgcolor: tone ? alpha(t.palette[tone].main, 0.1) : 'transparent',
        color: tone ? t.palette[tone].main : 'text.secondary',
        maxWidth: '100%',
      })}
    >
      {state === 'testing' && <CircularProgress size={14} />}
      {state === 'ok' && <CheckCircle fontSize="small" />}
      {state === 'failed' && <ErrorOutline fontSize="small" />}
      <Typography variant="caption" sx={{ fontWeight: 600, color: 'inherit' }}>
        {state === 'testing' ? 'Testing…' : message}
      </Typography>
    </Box>
  );
}
