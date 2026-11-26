import { Box, Paper, Skeleton, Typography } from '@mui/material';

export default function StatCard({ icon: Icon, value, label, loading }) {
  return (
    <Paper
      variant="outlined"
      sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.25, minWidth: 220, flex: '0 1 222px' }}
    >
      <Box
        aria-hidden
        sx={{
          width: 44,
          height: 44,
          borderRadius: '50%',
          border: '3px solid',
          borderColor: 'success.main',
          display: 'grid',
          placeItems: 'center',
          color: 'primary.main',
          flexShrink: 0,
        }}
      >
        <Icon fontSize="small" />
      </Box>
      <Box>
        <Typography sx={{ fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.1 }}>
          {loading ? <Skeleton width={48} /> : value}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
      </Box>
    </Paper>
  );
}
