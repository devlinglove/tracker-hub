import { Box, Divider, Typography } from '@mui/material';

export default function PageHeader({ icon: Icon, title, action }) {
  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75, px: 0.5 }}>
        {Icon && <Icon sx={{ color: 'primary.main' }} fontSize="small" />}
        <Typography variant="h1" component="h1" sx={{ color: 'primary.main', flex: 1 }}>
          {title}
        </Typography>
        {action}
      </Box>
      <Divider sx={{ borderColor: 'text.primary', opacity: 0.8 }} />
    </Box>
  );
}
