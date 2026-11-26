import { Box } from '@mui/material';
import PowerOutlined from '@mui/icons-material/PowerOutlined';
import MemoryOutlined from '@mui/icons-material/MemoryOutlined';
import StatCard from './StatCard';
import { useGetIntegrationStatsQuery } from '../store/api';

const fmt = new Intl.NumberFormat();

export default function StatsRow() {
  const { data, isLoading, isError } = useGetIntegrationStatsQuery();
  const show = (n) => (isError ? '—' : fmt.format(n ?? 0));

  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 1.5, px: 1 }}>
      <StatCard icon={PowerOutlined} value={show(data?.vendorsRegistered)} label="Vendors Registered" loading={isLoading} />
      <StatCard icon={MemoryOutlined} value={show(data?.devicesRegistered)} label="Devices Registered" loading={isLoading} />
    </Box>
  );
}
