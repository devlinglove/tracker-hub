import { Box, Button, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import PageHeader from '../components/PageHeader';

export default function PlaceholderPage({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <Box sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h2" sx={{ mb: 1 }}>
          {title} isn’t built yet
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          This frontend currently covers vendor registration.
        </Typography>
        <Button variant="contained" component={RouterLink} to="/api-vendors">
          Go to API Vendor Registration
        </Button>
      </Box>
    </>
  );
}
