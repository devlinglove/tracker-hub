import { Box, Typography } from '@mui/material';

export default function Logo() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
      <Box
        aria-hidden
        sx={{ width: 40, height: 40, borderRadius: '50%', border: '5px solid', borderColor: 'primary.main' }}
      />
      <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, color: 'primary.main', letterSpacing: '-0.02em' }}>
        TrackerHub
      </Typography>
    </Box>
  );
}
